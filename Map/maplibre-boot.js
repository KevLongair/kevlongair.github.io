import * as maplibregl from './vendor/maplibre-gl/maplibre-gl.mjs';

window.maplibregl = maplibregl;
maplibregl.setWorkerUrl(new URL('./vendor/maplibre-gl/maplibre-gl-worker.mjs', import.meta.url).href);
