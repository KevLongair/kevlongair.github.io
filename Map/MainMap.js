let routeSourceName = 'route';
let routeLayerName = 'raceLayer';
let routeCasingLayerName = 'raceLayerCasing';
let startFinishSourceName = 'startFinish';
let startFinishLayerName = 'startFinishLayer';
let placesSourceName = 'places';
let placesLayerName = 'placeLayer';
let placesSelectedLayerName = 'placeLayerSelected';
let clusterLayerName = 'placesClusters';
let clusterCountLayerName = 'placesClusterCount';

const DEFAULT_DOCUMENT_TITLE = 'Map | Kev Longair';
const FIT_PADDING = { top: 56, right: 72, bottom: 48, left: 48 };
const UK_OVERVIEW_BOUNDS = [
    [-8.387823421597375, 49.92024040107307],
    [1.7688261027427359, 58.79845924465005]
];

let RouteSim = undefined;
let gSvgGraph = undefined;
let currentRaceName = '';
let currentRaceYear = '';
let currentRaceGeoJson = undefined;
let currentGpxProcessor = undefined;
let placesGeoJson = undefined;
let raceIndexLookup = {};
let mapInstance = undefined;
let replayRunning = false;

function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
}

function formatHugoNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
        return String(value);
    }
    return String(number);
}

function activityKey(year, filename) {
    if (year === undefined || year === null || year === '' || !filename) {
        return '';
    }
    return String(year) + '/' + filename;
}

function featureActivityKey(feature) {
    if (!feature || !feature.properties) {
        return '';
    }
    return activityKey(feature.properties.year, feature.properties.filename);
}

function placesFromRaceIndex(raceIndex) {
    const features = [];
    const lookup = raceIndex || {};

    for (const hugo of Object.values(lookup)) {
        const start = hugo && hugo.start;
        const filename = hugo && hugo.mapname;
        const year = hugo && hugo.year;
        if (!Array.isArray(start) || start.length < 2 || !filename || year === undefined || year === null || year === '') {
            continue;
        }

        const key = activityKey(year, filename);
        features.push({
            type: 'Feature',
            geometry: {
                type: 'Point',
                coordinates: [Number(start[0]), Number(start[1])]
            },
            properties: {
                filename: filename,
                year: year,
                activityId: key,
                title: hugo.title,
                displayDistance: formatHugoNumber(hugo.distance) + ' km',
                displayAscent: formatHugoNumber(hugo.ascent) + ' m',
                permalink: hugo.permalink || '',
                track: hugo.track || '',
                category: hugo.category || '',
                hugoRace: true
            }
        });
    }

    return {
        type: 'FeatureCollection',
        features: features
    };
}

function trackUrlForPlace(placeInfo) {
    const props = placeInfo && placeInfo.properties;
    if (props && props.track) {
        return props.track;
    }
    return '';
}

function findPlaceByActivity(year, filename) {
    if (!placesGeoJson || !year || !filename) {
        return undefined;
    }
    const key = activityKey(year, filename);
    return placesGeoJson.features.find((feature) => featureActivityKey(feature) === key);
}

function emptyFeatureCollection() {
    return { type: 'FeatureCollection', features: [] };
}

function setHidden(element, hidden) {
    if (!element) {
        return;
    }
    element.hidden = hidden;
}

function updateDocumentTitle(raceTitle) {
    document.title = raceTitle ? (raceTitle + ' | Map | Kev Longair') : DEFAULT_DOCUMENT_TITLE;
}

function updateRaceListSelection(activityId) {
    const list = document.getElementById('raceList');
    if (!list) {
        return;
    }

    list.querySelectorAll('li').forEach((item) => {
        const selected = item.dataset.activityId === activityId;
        item.classList.toggle('RaceListItem--selected', selected);
        const button = item.querySelector('button');
        if (button) {
            if (selected) {
                button.setAttribute('aria-current', 'true');
                item.scrollIntoView({ block: 'nearest' });
            } else {
                button.removeAttribute('aria-current');
            }
        }
    });
}

function updateRacePanel(placeInfo) {
    const titleEl = document.getElementById('racePanelTitle');
    const statsEl = document.getElementById('racePanelStats');
    const backLink = document.getElementById('backToRace');
    const replayButton = document.getElementById('replayRoute');
    const showFullButton = document.getElementById('showFullRoute');

    if (!placeInfo) {
        if (titleEl) {
            titleEl.textContent = 'Map';
        }
        if (statsEl) {
            statsEl.textContent = '';
        }
        if (backLink) {
            backLink.hidden = true;
            backLink.setAttribute('href', '/races/');
        }
        setHidden(replayButton, true);
        setHidden(showFullButton, true);
        updateDocumentTitle('');
        updateRaceListSelection('');
        return;
    }

    const props = placeInfo.properties;
    if (titleEl) {
        titleEl.textContent = props.title;
    }
    if (statsEl) {
        statsEl.textContent = props.displayDistance + ' · ' + props.displayAscent;
    }
    if (backLink) {
        const showBack = Boolean(props.hugoRace && props.permalink);
        backLink.hidden = !showBack;
        backLink.textContent = 'Back to race';
        if (showBack) {
            backLink.setAttribute('href', props.permalink);
        }
    }
    setHidden(replayButton, false);
    setHidden(showFullButton, !replayRunning);
    updateDocumentTitle(props.title);
    updateRaceListSelection(featureActivityKey(placeInfo));
}

function populateRaceList(summaries) {
    const list = document.getElementById('raceList');
    if (!list) {
        return;
    }

    list.replaceChildren();
    const features = [...summaries.features].sort((a, b) => {
        return String(a.properties.title).localeCompare(String(b.properties.title), 'en-GB');
    });

    for (const feature of features) {
        const item = document.createElement('li');
        const activityId = featureActivityKey(feature);
        item.dataset.activityId = activityId;
        item.dataset.filename = feature.properties.filename;
        item.dataset.year = String(feature.properties.year);

        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.activityId = activityId;
        button.dataset.filename = feature.properties.filename;
        button.dataset.year = String(feature.properties.year);

        const name = document.createElement('span');
        name.textContent = feature.properties.title;
        button.appendChild(name);

        button.addEventListener('click', () => {
            selectRaceByName(feature.properties.filename, feature.properties.year);
        });

        item.appendChild(button);
        list.appendChild(item);
    }
}

function updateSelectedPlaceLayers(map, activityId) {
    const unclusteredFilter = ['!', ['has', 'point_count']];
    if (map.getLayer(placesLayerName)) {
        if (activityId) {
            map.setFilter(placesLayerName, ['all', unclusteredFilter, ['!=', ['get', 'activityId'], activityId]]);
        } else {
            map.setFilter(placesLayerName, unclusteredFilter);
        }
    }
    if (map.getLayer(placesSelectedLayerName)) {
        if (activityId) {
            map.setFilter(placesSelectedLayerName, ['all', unclusteredFilter, ['==', ['get', 'activityId'], activityId]]);
            map.setLayoutProperty(placesSelectedLayerName, 'visibility', 'visible');
        } else {
            map.setFilter(placesSelectedLayerName, ['==', ['get', 'activityId'], '']);
            map.setLayoutProperty(placesSelectedLayerName, 'visibility', 'none');
        }
    }
}

function setStartFinishMarkers(map, gpxProcessor) {
    let source = map.getSource(startFinishSourceName);
    if (!source) {
        return;
    }

    const start = gpxProcessor.getFirstCoordinate();
    const finish = gpxProcessor.getLastCoordinate();
    source.setData({
        type: 'FeatureCollection',
        features: [
            {
                type: 'Feature',
                properties: { kind: 'start' },
                geometry: { type: 'Point', coordinates: [start[0], start[1]] }
            },
            {
                type: 'Feature',
                properties: { kind: 'finish' },
                geometry: { type: 'Point', coordinates: [finish[0], finish[1]] }
            }
        ]
    });
}

function clearStartFinishMarkers(map) {
    const source = map.getSource(startFinishSourceName);
    if (source) {
        source.setData(emptyFeatureCollection());
    }
}

function clearRoute(map) {
    const source = map.getSource(routeSourceName);
    if (source) {
        source.setData({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: [] }
        });
    }
}

function ensureRouteLayers(map) {
    if (!map.getSource(routeSourceName)) {
        map.addSource(routeSourceName, {
            type: 'geojson',
            data: {
                type: 'Feature',
                geometry: { type: 'LineString', coordinates: [] }
            }
        });
    }

    const beforeId = map.getLayer(clusterLayerName) ? clusterLayerName : undefined;
    const routeColor = cssVar('--focus', '#c2410c');

    if (!map.getLayer(routeCasingLayerName)) {
        map.addLayer({
            id: routeCasingLayerName,
            type: 'line',
            source: routeSourceName,
            layout: {
                'line-join': 'round',
                'line-cap': 'round'
            },
            paint: {
                'line-color': '#ffffff',
                'line-width': 8
            }
        }, beforeId);
    }

    if (!map.getLayer(routeLayerName)) {
        map.addLayer({
            id: routeLayerName,
            type: 'line',
            source: routeSourceName,
            layout: {
                'line-join': 'round',
                'line-cap': 'round'
            },
            paint: {
                'line-color': routeColor,
                'line-width': 4.5
            }
        }, beforeId);
    }
}

function ensureStartFinishLayer(map) {
    if (!map.getSource(startFinishSourceName)) {
        map.addSource(startFinishSourceName, {
            type: 'geojson',
            data: emptyFeatureCollection()
        });
    }

    if (!map.getLayer(startFinishLayerName)) {
        map.addLayer({
            id: startFinishLayerName,
            type: 'circle',
            source: startFinishSourceName,
            paint: {
                'circle-radius': 7,
                'circle-color': [
                    'match',
                    ['get', 'kind'],
                    'start', '#1b7a3a',
                    'finish', '#111111',
                    '#888888'
                ],
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff'
            }
        });
    }
}

function drawElevationPoints(gpxProcessor) {
    const svgElevationLine = document.getElementById('elevationLine');
    if (!svgElevationLine) {
        return;
    }

    const lastSimCoords = gpxProcessor.getLastSimulationCoordinates();
    const lastDistances = gpxProcessor.getLastSimulatedDistances();
    const bounds = gpxProcessor.getBounds();
    const minElevation = bounds[0][2];
    const maxElevation = bounds[1][2];
    const elevationRange = maxElevation - minElevation;
    const totalDistance = gpxProcessor.getDistance();

    const svgContainer = svgElevationLine.parentNode;
    const viewBoxRect = svgContainer.viewBox.baseVal;
    const width = viewBoxRect.width;
    const height = viewBoxRect.height;

    for (let index in lastSimCoords) {
        const elevation = lastSimCoords[index][2];
        const distanceNormalised = totalDistance ? (lastDistances[index] / totalDistance) : 0;
        const elevationNormalised = elevationRange ? ((elevation - minElevation) / elevationRange) : 0;

        const newPoint = svgElevationLine.ownerSVGElement.createSVGPoint();
        newPoint.x = width * distanceNormalised;
        newPoint.y = height * (1.0 - elevationNormalised);
        svgElevationLine.points.appendItem(newPoint);
    }
}

function drawFullElevationPlot(gpxProcessor) {
    const svgElevationLine = document.getElementById('elevationLine');
    if (svgElevationLine) {
        svgElevationLine.points.clear();
    }
    drawElevationPoints(gpxProcessor);
}

function fitRaceBounds(map, bounds) {
    map.fitBounds(bounds, { padding: FIT_PADDING });
}

function showFullRouteOnMap(map) {
    if (!currentRaceGeoJson || !map) {
        return;
    }

    ResetSimulation();
    replayRunning = false;
    currentGpxProcessor = new GPXProcessor(currentRaceGeoJson);
    currentGpxProcessor.simulateToEnd();

    ensureRouteLayers(map);
    map.getSource(routeSourceName).setData(currentGpxProcessor.getGeoJson());
    setStartFinishMarkers(map, currentGpxProcessor);

    if (gSvgGraph) {
        drawFullElevationPlot(currentGpxProcessor);
    }

    const showFullButton = document.getElementById('showFullRoute');
    setHidden(showFullButton, true);
}

function startReplay(map) {
    if (!currentRaceGeoJson || !map) {
        return;
    }

    ResetSimulation();
    replayRunning = true;
    currentGpxProcessor = new GPXProcessor(currentRaceGeoJson);

    ensureRouteLayers(map);
    map.getSource(routeSourceName).setData(currentGpxProcessor.getGeoJson());

    const svgElevationLine = document.getElementById('elevationLine');
    if (svgElevationLine) {
        svgElevationLine.points.clear();
    }

    const showFullButton = document.getElementById('showFullRoute');
    setHidden(showFullButton, false);

    RouteSim = new RouteSimulation(10.0, currentGpxProcessor.getMaxSeconds());
    RouteSim.begin((simulatedTime) => {
        currentGpxProcessor.simulateTo(simulatedTime);
        map.getSource(routeSourceName).setData(currentGpxProcessor.getGeoJson());
        drawElevationPoints(currentGpxProcessor);

        const finished = currentGpxProcessor.isSimulationFinished();
        if (finished) {
            replayRunning = false;
            setStartFinishMarkers(map, currentGpxProcessor);
            setHidden(showFullButton, true);
        }
        return !finished;
    });
}

async function ShowRace(map, raceData) {
    currentRaceGeoJson = raceData;
    currentGpxProcessor = new GPXProcessor(raceData);
    currentGpxProcessor.simulateToEnd();
    replayRunning = false;

    ensureRouteLayers(map);
    map.getSource(routeSourceName).setData(currentGpxProcessor.getGeoJson());

    ensureStartFinishLayer(map);
    setStartFinishMarkers(map, currentGpxProcessor);

    const elevationMin = currentGpxProcessor.getBounds()[0][2];
    const elevationMax = currentGpxProcessor.getBounds()[1][2];
    gSvgGraph = new SvgGraph(elevationMin, elevationMax, currentGpxProcessor.getDistance());

    await waitForReflow();

    drawFullElevationPlot(currentGpxProcessor);
    fitRaceBounds(map, currentGpxProcessor.getBounds());
}

function FindBoundsOfGeoRaceSummaries(raceSummaries) {
    let longitudeList = [ ]
    let latitudeList = [ ]

    // add to the lists every coordinate
    for (let i in raceSummaries.features) {
        let summary = raceSummaries.features[i];

        longitudeList.push( summary.geometry.coordinates[0] );
        latitudeList.push( summary.geometry.coordinates[1] );
    }

    if (!longitudeList.length) {
        return UK_OVERVIEW_BOUNDS;
    }

    // find bounding box of places, we want the map to show the whole lot
    const maxLongitude = Math.max(...longitudeList);
    const minLongitude = Math.min(...longitudeList);
    const maxLatitude = Math.max(...latitudeList);
    const minLatitude = Math.min(...latitudeList);

    // offset the min/max a little so that the markers have room to show
    //  especially for the max, the entire marker can get cutoff if the bound is tight to the data
    return [
        [minLongitude, minLatitude-0.1],
        [maxLongitude, maxLatitude+0.2]
    ];
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function waitForReflow() {
  return new Promise(resolve => {
    requestAnimationFrame(() => {
      requestAnimationFrame(resolve);
    });
  });
}

async function ResetSimulation() {
    if (RouteSim != undefined) {
        RouteSim.end();
        RouteSim = undefined;
    }
    replayRunning = false;
}

async function ResetMap(map) {
    await ResetSimulation();

    currentRaceName = '';
    currentRaceYear = '';
    currentRaceGeoJson = undefined;
    currentGpxProcessor = undefined;

    // Hide elevation
    if (gSvgGraph != undefined) {
        gSvgGraph.Hide();
        gSvgGraph = undefined;
    }

    clearRoute(map);
    clearStartFinishMarkers(map);
    updateSelectedPlaceLayers(map, '');
    updateRacePanel(undefined);

    await waitForReflow();

    map.fitBounds(map.raceBounds, { padding: FIT_PADDING });
}

function pushRaceName(filename, year) {
    const url = new URL(window.location);
    url.searchParams.set('raceName', filename);
    url.searchParams.set('year', String(year));
    window.history.pushState({}, '', url);
}

function selectRaceByName(filename, year) {
    if (!mapInstance || !filename || year === undefined || year === null || year === '') {
        return;
    }
    if (filename != currentRaceName || String(year) != String(currentRaceYear)) {
        pushRaceName(filename, year);
    }
    FocusOnRace(mapInstance, filename, year);
}

async function FocusOnRace(map, raceName, year) {
    if (raceName == undefined || raceName === '' || year == undefined || year === '') {
        await ResetMap(map);
        return;
    }

    const placeInfo = findPlaceByActivity(year, raceName);
    if (!placeInfo) {
        await ResetMap(map);
        return;
    }

    await ResetSimulation();

    currentRaceName = raceName;
    currentRaceYear = String(year);
    updateSelectedPlaceLayers(map, activityKey(year, raceName));
    updateRacePanel(placeInfo);

    try {
        const trackUrl = trackUrlForPlace(placeInfo);
        if (!trackUrl) {
            throw new Error('Track not found');
        }
        const response = await fetch(trackUrl);
        if (!response.ok) {
            throw new Error('Track not found');
        }
        const data = await response.json();
        if (currentRaceName !== raceName || currentRaceYear !== String(year)) {
            return;
        }
        await ShowRace(map, data);
        updateRacePanel(placeInfo);
    } catch (error) {
        await ResetMap(map);
    }
}

function placeSymbolLayout(allowOverlap) {
    let zoomedOutTextFieldFormat = [
        'upcase', ['get', 'title']
        ];
    let zoomedInTextFieldFormat = [
            'format',
            ['concat', ['get', 'title'], '\n'],
            {'font-scale': 1.0},
            ['concat', ['get', 'category'], ': '],
            {'font-scale': 0.75},
            ['concat', ['get', 'displayDistance'], ' / '],
            {'font-scale': 0.75},
            ['get', 'displayAscent'],
            {'font-scale': 0.75},
        ];

    return {
        'text-field': [
            'step', ['zoom'], zoomedOutTextFieldFormat, 12, zoomedInTextFieldFormat
        ],
        'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
        'text-radial-offset': 0.5,
        'text-justify': 'auto',
        'text-font': ['Noto Sans Regular'],
        'text-anchor': 'bottom',
        'text-optional': !allowOverlap,
        'text-allow-overlap': allowOverlap,
        'text-ignore-placement': allowOverlap,
        'icon-image': 'map-pin',
        'icon-size': 1.0,
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-overlap': 'always'
    };
}

function bindPlaceClicks(map, layerId) {
    map.on('click', layerId, (e) => {
        const props = e.features[0].properties;
        selectRaceByName(props.filename, props.year);
    });

    map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = '';
    });
}

async function CreateSymbols(map, raceSummaries) {
    map.addSource(placesSourceName, {
        'type': 'geojson',
        'data': raceSummaries,
        'cluster': true,
        'clusterRadius': 50,
        'clusterMaxZoom': 13
    });

    const paintProperties = {
        'text-halo-color': '#fff',
        'text-halo-width': 1,
    };

    map.addLayer({
        'id': clusterLayerName,
        'type': 'circle',
        'source': placesSourceName,
        'filter': ['has', 'point_count'],
        'paint': {
            'circle-color': '#1d5a8a',
            'circle-radius': [
                'step',
                ['get', 'point_count'],
                16,
                5, 20,
                10, 24
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffff'
        }
    });

    map.addLayer({
        'id': clusterCountLayerName,
        'type': 'symbol',
        'source': placesSourceName,
        'filter': ['has', 'point_count'],
        'layout': {
            'text-field': ['get', 'point_count_abbreviated'],
            'text-font': ['Noto Sans Regular'],
            'text-size': 13,
            'text-allow-overlap': true
        },
        'paint': {
            'text-color': '#ffffff'
        }
    });

    map.addLayer({
        'id': placesLayerName,
        'type': 'symbol',
        'source': placesSourceName,
        'filter': ['!', ['has', 'point_count']],
        'layout': placeSymbolLayout(false),
        'paint': paintProperties
    });

    map.addLayer({
        'id': placesSelectedLayerName,
        'type': 'symbol',
        'source': placesSourceName,
        'filter': ['==', ['get', 'activityId'], ''],
        'layout': Object.assign(placeSymbolLayout(true), {
            'visibility': 'none',
            'icon-size': 1.15
        }),
        'paint': paintProperties
    });

    ensureStartFinishLayer(map);

    map.on('click', clusterLayerName, async (e) => {
        const features = map.queryRenderedFeatures(e.point, { layers: [clusterLayerName] });
        if (!features.length) {
            return;
        }
        const clusterId = features[0].properties.cluster_id;
        const source = map.getSource(placesSourceName);
        const zoom = await source.getClusterExpansionZoom(clusterId);
        map.easeTo({
            center: features[0].geometry.coordinates,
            zoom: zoom
        });
    });

    map.on('mouseenter', clusterLayerName, () => {
        map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', clusterLayerName, () => {
        map.getCanvas().style.cursor = '';
    });

    bindPlaceClicks(map, placesLayerName);
    bindPlaceClicks(map, placesSelectedLayerName);
}

function bindChartExpand(map) {
    const toggle = document.getElementById('chartExpandToggle');
    const wrap = document.querySelector('.chart-wrap');
    if (!toggle || !wrap) {
        return;
    }

    toggle.addEventListener('click', () => {
        const expanded = wrap.classList.toggle('chart-expanded');
        toggle.textContent = expanded ? 'Collapse chart' : 'Expand chart';
        toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        requestAnimationFrame(() => {
            map.resize();
        });
    });
}

function bindReplayControls(map) {
    const replayButton = document.getElementById('replayRoute');
    const showFullButton = document.getElementById('showFullRoute');

    if (replayButton) {
        replayButton.addEventListener('click', () => {
            startReplay(map);
        });
    }
    if (showFullButton) {
        showFullButton.addEventListener('click', () => {
            showFullRouteOnMap(map);
        });
    }
}

async function CreateGeoMap(raceSummaries, selectRace, selectYear) {
    let raceBounds = FindBoundsOfGeoRaceSummaries(raceSummaries);

    const map = new maplibregl.Map({
        container: 'map',
        style: {
            //'https://demotiles.maplibre.org/style.json',
            version: 8,
            sources: {
                osm: {
                    type: 'raster',
                    tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
                    tileSize: 256,
                    attribution: '&copy; OpenStreetMap Contributors',
                    maxzoom: 19
                }
            },
            layers: [
            {
                id: 'osm',
                type: 'raster',
                source: 'osm'
            }],
            glyphs: "./fonts/{fontstack}/{range}.pbf",
        },
        bounds: raceBounds,
        fitBoundsOptions: { padding: FIT_PADDING },
        maxBounds: UK_OVERVIEW_BOUNDS,
        dragRotate: false
    });

    mapInstance = map;

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    // disable rotation for touch controls (mobile)
    map.touchZoomRotate.disableRotation();

    map.raceBounds = raceBounds;

    bindChartExpand(map);
    bindReplayControls(map);

    map.on('load', async () => {
        // Add an image to use as a custom marker
        const pinImage = await map.loadImage('./icons/MapPin.png');
        map.addImage('map-pin', pinImage.data)

        await CreateSymbols(map, raceSummaries);

        window.addEventListener("popstate", (event) => {
            const params = new URLSearchParams(window.location.search);
            let raceName = params.get('raceName');
            let year = params.get('year');
            FocusOnRace(map, raceName, year);
        });

        FocusOnRace(map, selectRace, selectYear);
    });
}

async function LoadedRaceIndex() {
    const params = new URLSearchParams(window.location.search);
    let raceName = params.get('raceName');
    let year = params.get('year');

    let raceIndex = {};
    try {
        const indexResponse = await fetch("raceIndex.json");
        if (indexResponse.ok) {
            raceIndex = await indexResponse.json();
        }
    } catch (error) {
        raceIndex = {};
    }

    raceIndexLookup = raceIndex || {};
    placesGeoJson = placesFromRaceIndex(raceIndexLookup);
    populateRaceList(placesGeoJson);
    await CreateGeoMap(placesGeoJson, raceName, year);
}

LoadedRaceIndex();
