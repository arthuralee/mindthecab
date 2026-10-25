import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { routes, trains, selections } from "./config";
import type { ContentLibrary, LibraryItem } from "../../src/content/library";
const library = path.resolve(process.argv[2] ?? "reference-content/library");
const root = path.resolve("public");
for (const [id, config] of Object.entries(selections)) {
  for (const args of [["tools/build-content.ts", library, path.join(root, config.prefix), id], ["tools/verify-content.ts", path.join(root, config.prefix), config.prefix]]) {
    const result = spawnSync(process.execPath, ["--import", "tsx", ...args], {encoding: "utf8"});
    if (result.status !== 0) throw new Error(result.stderr || result.stdout);
    console.log(`${id}: ${args[0]} passed`);
  }
}
const items = (kind: "Routes" | "Trains", supported: Record<string,{source:string;title:string}>): LibraryItem[] => {
 const known = Object.entries(supported).map(([id, entry]) => ({id,title:entry.title,availability:"supported" as const,sourcePath: entry.source}));
 const unsupported = readdirSync(path.join(library,kind), {withFileTypes:true}).filter(e => e.isDirectory() && !Object.values(supported).some(s => s.source.startsWith(`${kind}/${e.name}`))).map(e => ({id:`unsupported-${kind.toLowerCase()}-${e.name.toLowerCase().replace(/[^a-z0-9]+/g,"-")}`,title:e.name,sourcePath:`${kind}/${e.name}`,availability:"unsupported" as const,reason:kind === "Routes" ? (e.name.includes("NYC") ? "CSV route commands and dependency graph are not implemented. Select a validated RW service." : "Not yet validated: source command syntax and complete dependencies require compatibility work. Select a validated RW service.") : "Animated panel, native plugin and train configuration require separate compatibility validation. Select A246 or A279 browser compatibility mode."}));
 return [...known,...unsupported];
};
const catalog: ContentLibrary = {schemaVersion:1,defaultLaunchId:"island-line-a246",routes:items("Routes",routes),trains:items("Trains",trains), launches:Object.entries(selections).map(([id,c])=>{const r=routes[c.route], t=trains[c.train];return {id,title:`${r.title} · ${t.title}`,routeId:c.route,trainId:c.train,manifestUrl:c.prefix+"manifest.json",description:`Three-stop slice ${r.start}–${r.last}m. Explicit train substitution; authored schedule and training safety.${c.train === "a279" ? " Generic cab; native plugins and animated panel unavailable." : " Source 2D cab."}${c.route === "tsuen-wan" ? " Missing source station departure cue omitted; train door audio retained." : ""}`,stops:r.stops,distanceMeters:r.last-r.start,durationSeconds:c.train === "a246" ? 235 : (c.route === "island-line" ? 307 : 273),appearance:"original" as const};})};
mkdirSync(path.join(root,"content/library"),{recursive:true});
writeFileSync(path.join(root,"content/library/catalog.json"),JSON.stringify(catalog,null,2));
console.log(`Published ${catalog.launches.length} validated launches; ${catalog.routes.length} routes and ${catalog.trains.length} trains inventoried.`);
