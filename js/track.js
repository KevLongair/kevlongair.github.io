(function (global) {
  function isFiniteNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function asNumber(value) {
    var n = typeof value === "number" ? value : parseFloat(value);
    return isFinite(n) ? n : NaN;
  }

  function firstLineStringFeature(geojson) {
    if (!geojson || typeof geojson !== "object") {
      return null;
    }
    if (geojson.type === "Feature" && geojson.geometry) {
      return geojson;
    }
    if (geojson.type === "LineString" && Array.isArray(geojson.coordinates)) {
      return { type: "Feature", geometry: geojson, properties: {} };
    }
    var features = geojson.features;
    if (!Array.isArray(features)) {
      return null;
    }
    for (var i = 0; i < features.length; i += 1) {
      var feature = features[i];
      if (feature && feature.geometry && feature.geometry.type === "LineString") {
        return feature;
      }
    }
    return null;
  }

  function readCoordinate(raw) {
    if (!Array.isArray(raw) || raw.length < 2) {
      return null;
    }
    var lon = asNumber(raw[0]);
    var lat = asNumber(raw[1]);
    if (!isFiniteNumber(lon) || !isFiniteNumber(lat)) {
      return null;
    }
    var elev = raw.length >= 3 ? asNumber(raw[2]) : NaN;
    var hasElevation = isFiniteNumber(elev);
    return {
      coord: [lon, lat, hasElevation ? elev : 0],
      hasElevation: hasElevation,
    };
  }

  function haversineMetres(a, b) {
    var radius = 6371000;
    var lat1 = (a[1] * Math.PI) / 180;
    var lat2 = (b[1] * Math.PI) / 180;
    var dLat = lat2 - lat1;
    var dLon = ((b[0] - a[0]) * Math.PI) / 180;
    var sinDLat = Math.sin(dLat / 2);
    var sinDLon = Math.sin(dLon / 2);
    var h =
      sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
    return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function deriveDistances(coordinates) {
    var distances = [0];
    for (var i = 1; i < coordinates.length; i += 1) {
      distances.push(distances[i - 1] + haversineMetres(coordinates[i - 1], coordinates[i]));
    }
    return distances;
  }

  function numericSeries(values, expectedLength) {
    if (!Array.isArray(values) || values.length !== expectedLength) {
      return null;
    }
    var series = [];
    for (var i = 0; i < values.length; i += 1) {
      var n = asNumber(values[i]);
      if (!isFiniteNumber(n)) {
        return null;
      }
      series.push(n);
    }
    return series;
  }

  function timeSeries(values, expectedLength) {
    if (!Array.isArray(values) || values.length !== expectedLength) {
      return null;
    }
    var series = [];
    for (var i = 0; i < values.length; i += 1) {
      var stamp = values[i];
      if (stamp === undefined || stamp === null || stamp === "") {
        return null;
      }
      var parsed = Date.parse(stamp);
      if (isNaN(parsed)) {
        return null;
      }
      series.push(stamp);
    }
    return series;
  }

  function sampleIndexes(count, maxPoints) {
    var indexes = [];
    if (count <= 0) {
      return indexes;
    }
    if (count <= maxPoints) {
      for (var i = 0; i < count; i += 1) {
        indexes.push(i);
      }
      return indexes;
    }
    var last = count - 1;
    var step = last / (maxPoints - 1);
    var seen = {};
    for (var s = 0; s < maxPoints - 1; s += 1) {
      var idx = Math.round(s * step);
      if (!seen[idx]) {
        seen[idx] = true;
        indexes.push(idx);
      }
    }
    if (!seen[last]) {
      indexes.push(last);
    }
    return indexes;
  }

  function parseTrack(geojson) {
    var feature = firstLineStringFeature(geojson);
    var rawCoords =
      feature && feature.geometry && feature.geometry.coordinates;
    if (!Array.isArray(rawCoords) || rawCoords.length < 2) {
      throw new Error("track requires a LineString with at least 2 coordinates");
    }

    var coordinates = [];
    var hasElevation = false;
    for (var i = 0; i < rawCoords.length; i += 1) {
      var parsedCoord = readCoordinate(rawCoords[i]);
      if (!parsedCoord) {
        throw new Error("track coordinate is incomplete");
      }
      if (parsedCoord.hasElevation) {
        hasElevation = true;
      }
      coordinates.push(parsedCoord.coord);
    }
    if (coordinates.length < 2) {
      throw new Error("track requires a LineString with at least 2 coordinates");
    }

    var properties = (feature && feature.properties) || {};
    var coordProps = properties.coordinateProperties || {};
    var distances = numericSeries(coordProps.distances, coordinates.length);
    if (!distances) {
      distances = deriveDistances(coordinates);
    }
    var times = timeSeries(coordProps.times, coordinates.length);
    var startTime = properties.time || (times && times[0]) || null;

    return {
      coordinates: coordinates,
      distances: distances,
      times: times,
      hasTimes: Boolean(times),
      hasElevation: hasElevation,
      startTime: startTime,
      properties: properties,
    };
  }

  function simplifyTrack(parsed, maxPoints) {
    if (!parsed || !Array.isArray(parsed.coordinates)) {
      throw new Error("simplifyTrack requires a parsed track");
    }
    var count = parsed.coordinates.length;
    var cap = Math.max(2, parseInt(maxPoints, 10) || count);
    if (count <= cap) {
      return parsed;
    }

    var indexes = sampleIndexes(count, cap);
    var coordinates = [];
    var distances = [];
    var times = parsed.times ? [] : null;
    for (var i = 0; i < indexes.length; i += 1) {
      var idx = indexes[i];
      coordinates.push(parsed.coordinates[idx]);
      distances.push(parsed.distances[idx]);
      if (times) {
        times.push(parsed.times[idx]);
      }
    }

    return {
      coordinates: coordinates,
      distances: distances,
      times: times,
      hasTimes: Boolean(times),
      hasElevation: parsed.hasElevation,
      startTime: parsed.startTime,
      properties: parsed.properties,
    };
  }

  function isParsedTrack(value) {
    return Boolean(
      value &&
        Array.isArray(value.coordinates) &&
        Array.isArray(value.distances) &&
        value.coordinates.length >= 2
    );
  }

  global.TrackParser = {
    parseTrack: parseTrack,
    simplifyTrack: simplifyTrack,
    isParsedTrack: isParsedTrack,
  };
})(typeof window !== "undefined" ? window : globalThis);
