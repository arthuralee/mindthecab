import {migrateCurrentContent} from '../content/migrate';
import {buildStillwell, STILLWELL_LAUNCH_ID, STILLWELL_ROUTE_ID, STILLWELL_PREFIX} from './stillwell';
import { buildIndependentRemaster, REMASTERED_LAUNCH_ID, REMASTERED_ROUTE_ID, REMASTERED_TRAIN_ID, REMASTERED_LIBRARY_PREFIX } from "./remastered";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { routes, trains, selections } from "./config";
import type { ContentLibrary, LibraryItem } from "../../src/content/library";
const library = path.resolve(process.argv[2] ?? "reference-content/library");
const root = path.resolve(process.env.CONTENT_PUBLIC_ROOT ?? "reference-content/staging/public");
for (const [id, config] of Object.entries(selections)) {
    for (const args of [["tools/build-content.ts", library, path.join(root, config.prefix), id], ["tools/verify-content.ts", path.join(root, config.prefix), config.prefix]]) {
        const result = spawnSync(process.execPath, ["--import", "tsx", ...args], { encoding: "utf8" });
        if (result.status !== 0)
            throw new Error(result.stderr || result.stdout);
        console.log(`${id}: ${args[0]} passed`);
    }
}
const islandPackage = await buildIndependentRemaster(root);
const islandDelivery = JSON.parse(readFileSync(path.join(root, islandPackage.presentation!.deliveryManifestUrl!), 'utf8'));
const completeIsland = islandDelivery.worldBindings?.stations?.length === 3;
await buildStillwell(root, undefined, library);
const items = (kind: "Routes" | "Trains", supported: Record<string, {
    source: string;
    title: string;
    shortenedForTesting?: boolean;
}>): LibraryItem[] => {
    const known = Object.entries(supported).map(([id, entry]) => ({ id, title: entry.title, availability: "supported" as const, sourcePath: entry.source, ...(kind === "Routes" && entry.shortenedForTesting !== undefined ? {presentation:{shortenedForTesting:entry.shortenedForTesting}} : {}) }));
    const unsupported = readdirSync(path.join(library, kind), { withFileTypes: true }).filter(e => e.isDirectory() && !Object.values(supported).some(s => s.source.startsWith(`${kind}/${e.name}`))).map(e => ({ id: `unsupported-${kind.toLowerCase()}-${e.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, title: e.name, sourcePath: `${kind}/${e.name}`, availability: "unsupported" as const, reason: kind === "Routes" ? (e.name.includes("NYC") ? "CSV route commands and dependency graph are not implemented. Select a validated RW service." : "Not yet validated: source command syntax and complete dependencies require compatibility work. Select a validated RW service.") : "Animated panel, native plugin and train configuration require separate compatibility validation. Select A246 or A279 browser compatibility mode." }));
    return [...known, ...unsupported];
};
const catalog: ContentLibrary = {
    schemaVersion: 1, defaultLaunchId: REMASTERED_LAUNCH_ID,
    routes: items("Routes", routes), trains: items("Trains", trains),
    launches: Object.entries(selections).map(([id, c]) => {
        const r = routes[c.route], t = trains[c.train];
        if (c.route === "nyc-f") {
            const manifest = JSON.parse(readFileSync(path.join(root, c.prefix, "manifest.json"), "utf8"));
            const service = JSON.parse(readFileSync(path.join(root, manifest.serviceUrl), "utf8"));
            return {
                id, title: `${r.title} · ${t.title}`, routeId: c.route, trainId: c.train, manifestUrl: c.prefix + "manifest.json",
                description: "Original F route, Stillwell Avenue–Coney Island to Neptune Avenue, with source R46 panel artwork, sounds and operating data. Source speed restrictions, timed signals, station dwell and departure cues retained. A pinned official BVE compatibility mountain backdrop replaces the missing source background. Missing decorative props omitted and relocated bundled compatibility substitutes disclosed in the import report. Native ATS/rain/wiper functions unavailable; source 24-unit/984-tonne dynamics retained with 8-car 178.74m source geometry. Later blank timetable targets are authored.",
                notes: "Three stops · source R46 cab. Native rain and wiper controls unavailable.",
                stops: service.serviceStops.map((stop: {
                    name: string;
                }) => stop.name), distanceMeters: r.last - r.start,
                durationSeconds: service.serviceStops.at(-1).departureSeconds,
            };
        }
        return { id, title: `${r.title} · ${t.title}`, routeId: c.route, trainId: c.train, manifestUrl: c.prefix + "manifest.json", description: `Three-stop slice ${r.start}–${r.last}m. Explicit train substitution; authored schedule and training safety.${c.train === "a279" ? " Generic cab; native plugins and animated panel unavailable." : " Source 2D cab."}${c.route === "tsuen-wan" ? " Missing source station departure cue omitted; train door audio retained." : ""}`, stops: r.stops, distanceMeters: r.last - r.start, durationSeconds: c.train === "a246" ? 235 : (c.route === "island-line" ? 307 : 273) };
    }),
};
catalog.routes.unshift({ id: REMASTERED_ROUTE_ID, title: "Island Line — Remastered · Sheung Wan → Central → Admiralty", availability: "supported", sourcePath: "Saved Island Line remaster", presentation:{shortenedForTesting:true, ...(completeIsland ? {remasterNote:"Complete three-stop scenery · source station layouts",badge:"Three-stop remaster · candidate",previewCaption:"SHEUNG WAN · SOURCE STATION ARTWORK RETAINED"} : {})} });
catalog.trains.unshift({ id: REMASTERED_TRAIN_ID, title: "MTR A246 — Remastered cab", availability: "supported", sourcePath: "Saved published M3 package", remasterOfTrainIds:['a246','train-island-line-a246'] });
catalog.launches.unshift({ id: REMASTERED_LAUNCH_ID, title: "Island Line Remastered · A246 Remastered", routeId: REMASTERED_ROUTE_ID, trainId: REMASTERED_TRAIN_ID, manifestUrl: REMASTERED_LIBRARY_PREFIX + "manifest.json", description: completeIsland ? "Complete remastered scenery for Sheung Wan → Central → Admiralty. Original left-hand station platforms, station-specific artwork, source geometry and placement retained; dimensional rails, surface response and moving platform doors added. Saved dimensional A246 cab, source train handling and recordings retained." : "Saved remastered cab and 390–870 m scenery sample; original scenery continues beyond.", notes: completeIsland ? "Three-stop scenery complete. Source artwork retained at its original resolution; platform-door travel approximate. Candidate awaiting visual/gameplay review." : "Partial route remaster; user review pending.", stops: routes["island-line"].stops, distanceMeters: 1825, durationSeconds: 235 });
catalog.routes.push({id:STILLWELL_ROUTE_ID,title:'F — Remastered · Stillwell Avenue → Neptune Avenue',availability:'supported',sourcePath:'Saved NYC source candidate: Stillwell and forward departure scenery',presentation:{shortenedForTesting:true,theme:'orange',previewImage:'/content/ui/library-nyc-f-remastered.png',previewCaption:'FORWARD DEPARTURE REMASTER · ACTUAL STARTING CAB',remasterNote:'Stillwell → West 8th approach',badge:'Partial remaster · candidate'}});
const originalF=catalog.launches.find(launch=>launch.id==='nyc-f-r46')!;
catalog.launches.push({...originalF,id:STILLWELL_LAUNCH_ID,title:'F — Remastered · R46',routeId:STILLWELL_ROUTE_ID,manifestUrl:STILLWELL_PREFIX+'manifest.json',description:'A partial scenery remaster of Stillwell and the forward departure toward West 8th Street, including track, signals, walls and buildings visible from the starting cab. Original R46 cab, train handling and sound.',notes:'Stillwell and forward departure scenery remastered through the West 8th Street approach (about 1145–1723m); later scenery remains original. Original R46 cab and sound. Candidate awaiting your visual review.'});
mkdirSync(path.join(root, "content/library"), { recursive: true });
writeFileSync(path.join(root, "content/library/catalog.json"), JSON.stringify(catalog, null, 2));
console.log(`Published ${catalog.launches.length} validated launches; ${catalog.routes.length} routes and ${catalog.trains.length} trains inventoried.`);

migrateCurrentContent(root, '/content/library/catalog.json', path.resolve('public'));
