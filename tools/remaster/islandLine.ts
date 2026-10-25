/** Source RW station extents, with authored appearance following the saved study.
 * Colours are taken from shw/cen/adm station textures; this is not a survey.
 */
export const ISLAND_REMASTER = {
    startMeters: 200, endMeters: 2350,
    stations: [
        { id: 'sheung-wan', name: 'Sheung Wan', startMeters: 225, endMeters: 480, stopMeters: 445, accent: 'orange', side: -1 },
        { id: 'central', name: 'Central', startMeters: 1225, endMeters: 1425, stopMeters: 1420, accent: 'red', side: -1 },
        { id: 'admiralty', name: 'Admiralty', startMeters: 2075, endMeters: 2290, stopMeters: 2270, accent: 'blue', side: -1 },
    ],
} as const;
export interface StationArea { id: string; name: string; startMeters: number; endMeters: number; stopMeters: number; accent: string; side?: number }
export interface RouteAppearance { startMeters: number; endMeters: number; stations: readonly StationArea[] }
/** Source construction blocks are 25 m; chunk boundaries retain whole placements. */
export const ISLAND_CHUNKS = Array.from({length: Math.ceil((ISLAND_REMASTER.endMeters - ISLAND_REMASTER.startMeters) / 150)}, (_, i) => ({
    id: `remastered/island-${i}`, startMeters: ISLAND_REMASTER.startMeters + i * 150,
    endMeters: Math.min(ISLAND_REMASTER.endMeters, ISLAND_REMASTER.startMeters + (i + 1) * 150),
    resourceId: `island-${i}/island-${i}.gltf`,
}));
export function stationAt(areas: readonly StationArea[], distance: number) {
    return areas.find(area => distance >= area.startMeters && distance < area.endMeters);
}
