import {verifyStillwell, STILLWELL_LAUNCH_ID} from './stillwell';
import { verifyIndependentRemaster, REMASTERED_LAUNCH_ID } from "./remastered";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { resolveLibraryLaunch, type ContentLibrary } from "../../src/content/library";
const catalog: ContentLibrary = JSON.parse(readFileSync("public/content/library/catalog.json", "utf8"));
for (const entry of catalog.launches) {
    const launch = resolveLibraryLaunch(catalog, entry.id);
    if(entry.id===STILLWELL_LAUNCH_ID) verifyStillwell();
    const prefix = path.posix.dirname(launch.manifestUrl) + "/";
    if (entry.id === REMASTERED_LAUNCH_ID) {
        verifyIndependentRemaster();
        console.log(`${entry.id}: independent immutable delivery verified`);
        continue;
    }
    const result = spawnSync(process.execPath, ["--import", "tsx", "tools/verify-content.ts", path.join("public", prefix), prefix], { encoding: "utf8" });
    if (result.status !== 0)
        throw new Error(result.stderr || result.stdout);
    console.log(`${entry.id}: ${result.stdout.trim()}`);
    const manifest = JSON.parse(readFileSync(`public${launch.manifestUrl}`, "utf8"));
    const service = JSON.parse(readFileSync(`public${manifest.serviceUrl}`, "utf8"));
    const train = JSON.parse(readFileSync(`public${manifest.trainUrl}`, "utf8"));
    if (service.scenario.trainId !== launch.trainId || train.definition.id !== launch.trainId)
        throw new Error(`Train identity mismatch: ${entry.id}`);
    if (service.scenario.routeId !== launch.routeId)
        throw new Error(`Route identity mismatch: ${entry.id}`);
    if (Object.values(service.assets).some((a: any) => /\.(dll|exe|so|dylib)$/i.test(a.url)))
        throw new Error("Native executable in browser package");
}
verifyIndependentRemaster();
console.log("Independent saved remaster: identity, pinned delivery resources, glTF dependencies and original continuation verified.");
