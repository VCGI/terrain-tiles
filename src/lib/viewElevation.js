// Elevation range of the current map view, read from the DEM tiles MapLibre
// has already loaded and decoded for the hillshade (no extra downloads).
//
// This reaches into MapLibre internals (style.tileManagers, tile.dem), which
// are not public API. If they change in a future MapLibre release this returns
// null and the caller keeps the fixed statewide color ramp.

const SAMPLES_PER_TILE_EDGE = 64;
const LOW_PERCENTILE = 0.02;
const HIGH_PERCENTILE = 0.98;
const MIN_SPAN_METERS = 10; // keep some color spread on very flat views

/** @returns {{min:number, max:number} | null} elevation range in meters */
export function viewElevationRange(map, sourceId) {
    const manager = map.style?.tileManagers?.[sourceId];
    if (!manager?.getRenderableIds || !manager.getTileByID) return null;

    const b = map.getBounds();
    const west = b.getWest(), east = b.getEast(), south = b.getSouth(), north = b.getNorth();
    const values = [];

    for (const id of manager.getRenderableIds()) {
        const tile = manager.getTileByID(id);
        const dem = tile?.dem;
        const canonical = tile?.tileID?.canonical;
        if (!dem?.get || !canonical) continue;

        const n = 2 ** canonical.z;
        const step = Math.max(1, Math.floor(dem.dim / SAMPLES_PER_TILE_EDGE));
        for (let py = 0; py < dem.dim; py += step) {
            const lat = tileYToLat((canonical.y + (py + 0.5) / dem.dim) / n);
            if (lat < south || lat > north) continue;
            for (let px = 0; px < dem.dim; px += step) {
                const lon = ((canonical.x + (px + 0.5) / dem.dim) / n) * 360 - 180;
                if (lon < west || lon > east) continue;
                const v = dem.get(px, py);
                // Terrarium no-data / ocean fill shows up as large negatives.
                if (Number.isFinite(v) && v > -100) values.push(v);
            }
        }
    }
    if (values.length < 50) return null;

    values.sort((a, c) => a - c);
    let min = values[Math.floor(LOW_PERCENTILE * (values.length - 1))];
    let max = values[Math.ceil(HIGH_PERCENTILE * (values.length - 1))];
    if (max - min < MIN_SPAN_METERS) {
        const mid = (min + max) / 2;
        min = mid - MIN_SPAN_METERS / 2;
        max = mid + MIN_SPAN_METERS / 2;
    }
    return { min, max };
}

function tileYToLat(t) {
    return (Math.atan(Math.sinh(Math.PI * (1 - 2 * t))) * 180) / Math.PI;
}
