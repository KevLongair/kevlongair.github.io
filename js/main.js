(() => {
  // <stdin>
  (function() {
    function numericValue(value) {
      var n = parseFloat(value);
      return isNaN(n) ? Number.POSITIVE_INFINITY : n;
    }
    function compareCards(a, b, sortKey) {
      var titleCmp = (a.getAttribute("data-title") || "").localeCompare(
        b.getAttribute("data-title") || "",
        "en-GB",
        { sensitivity: "base" }
      );
      if (sortKey === "distance" || sortKey === "ascent") {
        var diff = numericValue(a.getAttribute("data-" + sortKey)) - numericValue(b.getAttribute("data-" + sortKey));
        return diff || titleCmp;
      }
      if (sortKey === "date") {
        var aTime = Date.parse(a.getAttribute("data-date") || "");
        var bTime = Date.parse(b.getAttribute("data-date") || "");
        if (isNaN(aTime)) aTime = 0;
        if (isNaN(bTime)) bTime = 0;
        return bTime - aTime || titleCmp;
      }
      return titleCmp;
    }
    function cardMatches(card, area, racetype) {
      if (area && (card.getAttribute("data-area") || "") !== area) {
        return false;
      }
      if (racetype && (card.getAttribute("data-racetype") || "") !== racetype) {
        return false;
      }
      return true;
    }
    function setCardVisible(card, visible) {
      card.hidden = !visible;
      card.style.display = visible ? "" : "none";
    }
    function initRaceList(list) {
      var root = list.parentElement || document;
      var controls = root.querySelector(".RaceListControls");
      var empty = root.querySelector(".RaceListEmpty");
      if (!controls) {
        return;
      }
      var cards = Array.prototype.slice.call(list.querySelectorAll(".RaceCardLink"));
      var sortSelect = controls.querySelector('[name="race-sort"]');
      var areaSelect = controls.querySelector('[name="race-area"]');
      var typeSelect = controls.querySelector('[name="race-racetype"]');
      function apply() {
        var sortKey = sortSelect ? sortSelect.value : "date";
        var area = areaSelect ? areaSelect.value : "";
        var racetype = typeSelect ? typeSelect.value : "";
        var visibleCount = 0;
        cards.sort(function(a, b) {
          return compareCards(a, b, sortKey);
        });
        cards.forEach(function(card) {
          var visible = cardMatches(card, area, racetype);
          setCardVisible(card, visible);
          if (visible) {
            visibleCount += 1;
          }
          list.appendChild(card);
        });
        if (empty) {
          empty.hidden = visibleCount > 0;
        }
      }
      controls.addEventListener("change", apply);
      apply();
    }
    var SVG_NS = "http://www.w3.org/2000/svg";
    function svgEl(name, attrs) {
      var el = document.createElementNS(SVG_NS, name);
      if (attrs) {
        Object.keys(attrs).forEach(function(key) {
          el.setAttribute(key, attrs[key]);
        });
      }
      return el;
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
    function formatMetres(value) {
      return Math.round(value) + " m";
    }
    function formatKm(metres) {
      return (metres / 1e3).toFixed(1) + " km";
    }
    function drawRoute(host, coords) {
      var minLon = coords[0][0];
      var maxLon = coords[0][0];
      var minLat = coords[0][1];
      var maxLat = coords[0][1];
      coords.forEach(function(coord) {
        minLon = Math.min(minLon, coord[0]);
        maxLon = Math.max(maxLon, coord[0]);
        minLat = Math.min(minLat, coord[1]);
        maxLat = Math.max(maxLat, coord[1]);
      });
      var width = 280;
      var height = 220;
      var pad = 18;
      var midLat = (minLat + maxLat) / 2;
      var cosLat = Math.cos(midLat * Math.PI / 180);
      var xSpan = Math.max((maxLon - minLon) * cosLat, 1e-5);
      var ySpan = Math.max(maxLat - minLat, 1e-5);
      var innerW = width - pad * 2;
      var innerH = height - pad * 2;
      var scale = Math.min(innerW / xSpan, innerH / ySpan);
      var usedW = xSpan * scale;
      var usedH = ySpan * scale;
      var offX = pad + (innerW - usedW) / 2;
      var offY = pad + (innerH - usedH) / 2;
      function project(coord) {
        return {
          x: offX + (coord[0] - minLon) * cosLat * scale,
          y: offY + (maxLat - coord[1]) * scale
        };
      }
      var indexes = sampleIndexes(coords.length, 420);
      var points = indexes.map(function(idx) {
        var pt = project(coords[idx]);
        return pt.x.toFixed(1) + "," + pt.y.toFixed(1);
      }).join(" ");
      var start = project(coords[0]);
      var finish = project(coords[coords.length - 1]);
      var svg = svgEl("svg", {
        viewBox: "0 0 " + width + " " + height,
        role: "img",
        "aria-hidden": "true",
        focusable: "false"
      });
      svg.appendChild(
        svgEl("text", {
          class: "RaceCourseNorth",
          x: String(width - 12),
          y: "14",
          "text-anchor": "end"
        })
      ).textContent = "N";
      svg.appendChild(
        svgEl("polyline", {
          class: "RaceCourseRouteLine",
          points
        })
      );
      svg.appendChild(
        svgEl("circle", {
          class: "RaceCourseStart",
          cx: start.x.toFixed(1),
          cy: start.y.toFixed(1),
          r: "6.2"
        })
      );
      svg.appendChild(
        svgEl("circle", {
          class: "RaceCourseFinish",
          cx: finish.x.toFixed(1),
          cy: finish.y.toFixed(1),
          r: "3.2"
        })
      );
      host.replaceChildren(svg);
    }
    function drawElevation(host, coords, distances) {
      var minElev = coords[0][2];
      var maxElev = coords[0][2];
      coords.forEach(function(coord) {
        minElev = Math.min(minElev, coord[2]);
        maxElev = Math.max(maxElev, coord[2]);
      });
      var maxDist = distances[distances.length - 1] || 1;
      var elevSpan = Math.max(maxElev - minElev, 1);
      var width = 640;
      var height = 148;
      var padL = 6;
      var padR = 6;
      var padT = 8;
      var padB = 8;
      var innerW = width - padL - padR;
      var innerH = height - padT - padB;
      function project(idx) {
        var dist = distances[idx] || 0;
        var elev = coords[idx][2];
        return {
          x: padL + dist / maxDist * innerW,
          y: padT + (maxElev - elev) / elevSpan * innerH
        };
      }
      var indexes = sampleIndexes(coords.length, 360);
      var line = indexes.map(function(idx) {
        var pt = project(idx);
        return pt.x.toFixed(1) + "," + pt.y.toFixed(1);
      }).join(" ");
      var first = project(indexes[0]);
      var last = project(indexes[indexes.length - 1]);
      var baseY = padT + innerH;
      var area = first.x.toFixed(1) + "," + baseY.toFixed(1) + " " + line + " " + last.x.toFixed(1) + "," + baseY.toFixed(1);
      var svg = svgEl("svg", {
        viewBox: "0 0 " + width + " " + height,
        role: "img",
        "aria-hidden": "true",
        focusable: "false"
      });
      svg.appendChild(
        svgEl("line", {
          class: "RaceCourseAxis",
          x1: String(padL),
          y1: String(baseY),
          x2: String(padL + innerW),
          y2: String(baseY)
        })
      );
      svg.appendChild(
        svgEl("polygon", {
          class: "RaceCourseElevationFill",
          points: area
        })
      );
      svg.appendChild(
        svgEl("polyline", {
          class: "RaceCourseElevationLine",
          points: line
        })
      );
      host.replaceChildren(svg);
      var panel = host.parentElement;
      var rangeLabel = panel && panel.querySelector("[data-course-elev-range]");
      var distLabel = panel && panel.querySelector("[data-course-elev-dist]");
      if (rangeLabel) {
        rangeLabel.textContent = formatMetres(minElev) + " \u2013 " + formatMetres(maxElev);
      }
      if (distLabel) {
        distLabel.textContent = formatKm(maxDist);
      }
    }
    function initCoursePreview(preview) {
      var track = preview.getAttribute("data-track");
      var routeHost = preview.querySelector("[data-course-route]");
      var elevationHost = preview.querySelector("[data-course-elevation]");
      if (!track || !routeHost || !elevationHost) {
        return;
      }
      fetch(track).then(function(response) {
        if (!response.ok) {
          throw new Error("track missing");
        }
        return response.json();
      }).then(function(geojson) {
        var feature = geojson && geojson.features && geojson.features[0];
        var coords = feature && feature.geometry && feature.geometry.coordinates;
        if (!coords || coords.length < 2 || coords[0].length < 3) {
          throw new Error("track incomplete");
        }
        var distances = feature.properties && feature.properties.coordinateProperties && feature.properties.coordinateProperties.distances;
        if (!distances || distances.length !== coords.length) {
          distances = coords.map(function(_coord, idx) {
            return idx;
          });
        }
        drawRoute(routeHost, coords);
        drawElevation(elevationHost, coords, distances);
        preview.classList.add("is-ready");
      }).catch(function() {
        preview.hidden = true;
      });
    }
    function boot() {
      var lists = document.querySelectorAll(".RaceCardList");
      Array.prototype.forEach.call(lists, initRaceList);
      var previews = document.querySelectorAll("[data-course-preview]");
      Array.prototype.forEach.call(previews, initCoursePreview);
    }
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  })();
})();
