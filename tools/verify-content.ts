import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { ContentManifest, ImportedService } from "../src/content/imported";
const output = path.resolve(process.argv[2] ?? path.join(process.env.CONTENT_PUBLIC_ROOT ?? "reference-content/staging/public", "content/island-line"));
const prefix = process.argv[3] ?? "/content/island-line/";
const manifest: ContentManifest = JSON.parse(readFileSync(path.join(output, "manifest.json"), "utf8"));
const disk = (url: string) => {
    if (!url.startsWith(prefix) ||
        url.slice(prefix.length).split("/").includes(".."))
        throw new Error(`Unsafe or nonlocal manifest URL ${url}`);
    return path.join(output, url.slice(prefix.length));
};
const assert = (value: unknown, message: string) => {
    if (!value)
        throw new Error(message);
};
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
assert(manifest.schemaVersion === 2, "Unsupported modern manifest schema");
const urls = new Set<string>();
for (const file of manifest.files) {
    assert(!urls.has(file.url), `Duplicate manifest URL ${file.url}`);
    assert(!/\.(rw|csv|b3d|animated|dat|cfg|dll|exe|so|dylib)$/i.test(file.url), `Source/native file in modern runtime package ${file.url}`);
    urls.add(file.url);
    const bytes = readFileSync(disk(file.url));
    assert(bytes.length === file.bytes && sha(bytes) === file.sha256, `Manifest hash/size mismatch ${file.url}`);
}
const service: ImportedService = JSON.parse(readFileSync(disk(manifest.serviceUrl), "utf8"));
assert(service.schemaVersion === 2, "Unsupported modern service schema");
for (const placement of service.placements) {
    assert(service.assets[placement.assetId], `Unresolved placement ${placement.id}`);
    for (const value of [
        ...Object.values(placement.position),
        placement.yawRadians,
        placement.pitchRadians,
        placement.rollRadians,
    ])
        assert(Number.isFinite(value), `Nonfinite placement ${placement.id}`);
}
assert(new Set(service.placements.map((p) => p.id)).size ===
    service.placements.length, "Duplicate placement IDs");
for (const asset of Object.values(service.assets)) {
    assert(urls.has(asset.url), `Unmanifested asset URL ${asset.url}`);
    if (asset.conversion) {
        const bytes = readFileSync(disk(asset.url));
        const info = asset.conversion;
        const frameBytes = info.channels * info.bitsPerSample / 8;
        assert(asset.kind === "audio" && info.kind === "empty-pcm-silence" && info.sourceFrames === 0 && info.runtimeFrames === 1 && info.peak === 0, "Invalid audio conversion provenance");
        assert(bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE" && bytes.readUInt32LE(4) === bytes.length - 8 && bytes.readUInt32LE(16) === 16 && bytes.readUInt32LE(40) === frameBytes, "Invalid converted WAV header");
        assert(bytes.subarray(44, 44 + frameBytes).every(value => value === (info.bitsPerSample === 8 ? 128 : 0)), "Converted empty sample is not silent");
        assert(bytes.length === 44 + frameBytes + frameBytes % 2, "Invalid converted WAV data padding");
    }
    for (const id of asset.dependencies)
        assert(service.assets[id], `Unresolved asset dependency ${id}`);
    if (asset.kind === "mesh") {
        const gltf = JSON.parse(readFileSync(disk(asset.url), "utf8"));
        for (const dependency of [
            ...(gltf.buffers ?? []),
            ...(gltf.images ?? []),
        ]) {
            const resolved = dependency.uri.startsWith("/")
                ? dependency.uri
                : path.posix.join(path.posix.dirname(asset.url), dependency.uri);
            assert(urls.has(resolved), `Unresolved glTF dependency ${resolved}`);
            assert(!dependency.uri.includes(".."), `Loader-rejected traversal URI ${dependency.uri}`);
        }
    }
}
for (const event of [...service.announcements, ...service.markers])
    assert(service.assets[event.assetId], `Unresolved event asset ${event.assetId}`);
for (const url of [service.trainUrl, service.panelUrl])
    if (url)
        assert(urls.has(url), `Missing JSON ${url}`);
const placements = new Set(service.placements.map(placement => placement.id));
for (const binding of service.signalVisualBindings ?? []) {
    assert(service.routeSignals?.some(signal => signal.id === binding.signalId), `Unknown normalized signal binding ${binding.signalId}`);
    assert(binding.states.length === 2 && new Set(binding.states.map(state => state.visualState)).size === 2 && binding.states.every(state => state.visualState === 0 || state.visualState === 2), `Incomplete signal visual states ${binding.signalId}`);
    for (const state of binding.states)
        for (const id of state.placementIds)
            assert(placements.has(id), `Missing signal state placement ${id}`);
}
for (const stop of service.serviceStops)
    if (stop.departureAssetId) {
        assert(service.assets[stop.departureAssetId]?.kind === "audio", `Missing departure cue ${stop.id}`);
        assert(Number.isFinite(stop.departureSoundDurationSeconds) && stop.departureSoundDurationSeconds! > 0, `Invalid departure cue duration ${stop.id}`);
    }
for (const limit of service.speedLimitEvents ?? [])
    assert(Number.isFinite(limit.positionMeters) && Number.isFinite(limit.speedMps) && limit.speedMps > 0, "Invalid normalized speed restriction");
assert(!("sourceOperations" in service), "Raw source adapter operations leaked into the runtime service");
const train = JSON.parse(readFileSync(disk(manifest.trainUrl), "utf8"));
const panel = JSON.parse(readFileSync(disk(service.panelUrl!), "utf8"));
assert(train.schemaVersion === 1 && panel.schemaVersion === 1, "Unsupported modern train/panel schema");
if (panel.cab) {
    assert(panel.cab.schemaVersion === 1 && panel.cab.projection === "width-bottom", "Unsupported normalized cab schema");
    for (const element of panel.cab.elements)
        for (const id of [element.image.assetId, element.image.nightAssetId].filter(Boolean))
            assert(service.assets[id]?.kind === "texture", `Unbound normalized cab image ${id}`);
    for (const [role, id] of Object.entries(train.sounds))
        assert(service.assets[id as string]?.kind === "audio", `Unbound normalized sound role ${role}`);
}
assert(!service.report.diagnostics.some((d) => d.severity === "error"), "Required import error remains");
const count = (root: string): number => readdirSync(root, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(root, e.name)) : 1), 0);
// Immutable packages may retain older sibling versions. Count only this pinned version.
const serviceRelative=manifest.serviceUrl.slice(prefix.length);
const versionDirectory=serviceRelative.includes('/')?serviceRelative.split('/')[0]:undefined;
if(versionDirectory && /^[a-f0-9]{24}$/.test(versionDirectory)) {
    assert(manifest.files.every(file=>file.url.startsWith(prefix+versionDirectory+'/')), 'Manifest mixes immutable versions');
    assert(count(path.join(output,versionDirectory)) === manifest.files.length + 1, 'Immutable version has unmanifested files');
    assert(readFileSync(path.join(output,versionDirectory,'manifest.json'),'utf8') === readFileSync(path.join(output,'manifest.json'),'utf8'), 'Immutable manifest alias differs');
} else assert(count(output) === manifest.files.length + 1, "Generated output has unmanifested files");
console.log(`PASS build${manifest.buildId}: ${manifest.files.length} file hashes, ${Object.keys(service.assets).length} assets, ${service.placements.length} placements, all glTF/event/dependency references resolve; no required import errors.`);
