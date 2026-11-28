import {bindLegacyPanelImages} from '../src/import/legacyPanel';
import { normalizeBrowserWav, wavDurationSeconds } from "../src/import/audio";
import { routes, trains, selections } from "./library/config";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createContentOutput } from "../src/import/output";
import { createHash } from "node:crypto";
import { importRwRoute } from "../src/import/route";
import { importCsvRoute, type CsvNormalizedRoute } from "../src/import/csvRoute";
import { parseAnimatedParts, compileAnimatedState, transformAnimatedPart } from "../src/import/animated";
import type { LegacyMesh } from "../src/import/b3d";
import { decodePng } from "../src/import/png";
import { ISLAND_COMMAND_OVERRIDES } from "../src/import/overrides";
import { decodeLegacy, tokenizeRw } from "../src/import/text";
import { createPathResolver } from "../src/import/files";
import { parseB3d, combineLegacyMeshes, type MeshMaterial } from "../src/import/b3d";
import { toGltf } from "../src/import/gltf";
import { decodeBmp, encodePng } from "../src/import/image";
import { parseTrainDat, parsePanelCfg } from "../src/import/train";
import { parsePanel2Cfg, panelImagePaths, bindPanelImages } from "../src/import/panel2";
import { parseSoundCfg } from "../src/import/trainSounds";
import { applyExtensionsFormation } from "../src/import/formation";
import type { ImportedAsset, ImportedService, ContentManifest, } from "../src/content/imported";
const library = path.resolve(process.argv[2] ?? "reference-content/library");
const requestedOutput = path.resolve(process.argv[3] ?? path.join(process.env.CONTENT_PUBLIC_ROOT ?? "reference-content/staging/public", "content/island-line"));
const selection = process.argv[4] ?? "island-line-a246";
if (!(selection in selections))
    throw new Error(`Unsupported service ${selection}; choose an explicit validated library launch.`);
const config = selections[selection as keyof typeof selections];
const routeConfig = routes[config.route], trainConfig = trains[config.train];
const additional = config.route !== "island-line";
const alternateTrain = config.train !== "a246";
const baseline = selection === "island-line-a246";
const prefix = config.prefix;
const referenceCommit = "7523cdecb9f7fed599d0c0949cb15f6999072dc7";
const sha = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const sourceHashes = new Map<string, string>();
const read = (file: string) => {
    const bytes = readFileSync(file);
    sourceHashes.set(path.relative(library, file).split(path.sep).join("/"), sha(bytes));
    return bytes;
};
const railway = path.join(library, routeConfig.source);
const trainRoot = path.join(library, trainConfig.source);
const resolve = createPathResolver(railway);
const routeFile = resolve(railway, routeConfig.file);
if (!routeFile)
    throw new Error(`Missing selected route ${routeConfig.file}`);
const source = read(routeFile), decoded = decodeLegacy(source);
const csvRoute = "format" in routeConfig && routeConfig.format === "csv";
const normalized = (csvRoute ? importCsvRoute : importRwRoute)(decoded.text, {
    sourceFile: path.relative(library, routeFile),
    sourceSha256: sha(source),
    encoding: decoded.encoding,
    commandOverrides: additional ? [] : ISLAND_COMMAND_OVERRIDES,
    endMeters: routeConfig.end, service: { id: baseline ? "island-first-service" : selection, title: routeConfig.title, routeId: config.route, routeName: routeConfig.title, trainId: config.train, startMeters: routeConfig.start, lastStopMeters: routeConfig.last },
});
// Curated checkpoint timetables are an explicit authored selection contract.
// General imports derive their entire schedule from source fields or reported fallback.
if (!csvRoute) {
    const schedule = [{arrival:0,departure:15,dwell:15},{arrival:105,departure:125,dwell:20},{arrival:215,departure:235,dwell:20}];
    if (normalized.serviceStops.length !== schedule.length || normalized.serviceStops.some((stop,index)=>stop.name !== routeConfig.stops[index]))
        throw new Error(`Curated ${selection} source stop selection changed; review its authored timetable before rebuilding.`);
    for (const [index,stop] of normalized.serviceStops.entries()) {
        stop.arrivalSeconds=schedule[index].arrival;stop.departureSeconds=schedule[index].departure;stop.dwellSeconds=schedule[index].dwell;
        normalized.route.stations[index].dwellSeconds=stop.dwellSeconds;
    }
    normalized.report.diagnostics=normalized.report.diagnostics.filter(d=>d.code!=="TIMETABLE_REPAIR");
    normalized.report.overrides.push({id:"curated-checkpoint-timetable",reason:"Explicit three-stop curated checkpoint: arrivals 0/105/215s, departures 15/125/235s. General full imports use source or reported distance timetable.",source:{file:path.relative(library,routeFile),line:0}});
}
if (normalized.report.diagnostics.some((d) => d.severity === "error"))
    throw new Error(JSON.stringify(normalized.report.diagnostics.filter((d) => d.severity === "error")));
const transaction = createContentOutput(requestedOutput, library, path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), selection);
const output = transaction.directory;
process.once("exit", () => transaction.discard());
const files = new Map<string, Uint8Array>();
const write = (relative: string, bytes: Uint8Array | string) => {
    const content = typeof bytes === "string" ? Buffer.from(bytes) : bytes;
    files.set(relative, content);
    const target = path.join(output, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
};
const assets: Record<string, ImportedAsset> = {};
const textureCache = new Map<string, string>();
const textureAlpha = new Map<string, "MASK" | "BLEND">();
function texture(file: string, key?: readonly number[]): string {
    const bytes = read(file), cacheKey = path.relative(library, file).toLowerCase() +
        ":" +
        JSON.stringify(key ?? null), cached = textureCache.get(cacheKey);
    if (cached)
        return cached;
    const image = bytes[0] === 137 && bytes[1] === 80 ? decodePng(bytes) : decodeBmp(bytes), png = encodePng(image, key), hash = sha(png), id = `texture-${sha(cacheKey).slice(0, 20)}`, relative = `textures/${hash}.png`;
    write(relative, png);
    assets[id] = {
        id,
        url: prefix + relative,
        kind: "texture",
        sourcePath: path.relative(library, file),
        sourceSha256: sha(bytes),
        bytes: png.length,
        dependencies: [],
        width: image.width,
        height: image.height,
    };
    if (image.pixels.some((value, index) => index % 4 === 3 && value < 255))
        textureAlpha.set(id, image.pixels.some((value, index) => index % 4 === 3 && value > 0 && value < 255) ? "BLEND" : "MASK");
    textureCache.set(cacheKey, id);
    return id;
}
function audio(file: string): string {
    const sourceBytes = read(file), normalizedAudio = normalizeBrowserWav(sourceBytes), bytes = normalizedAudio.bytes, hash = sha(bytes), id = `audio-${sha(path.relative(library, file).toLowerCase()).slice(0, 20)}`, relative = `audio/${hash}${[".wav", ".flac", ".mp3"].includes(path.extname(file).toLowerCase()) ? path.extname(file).toLowerCase() : ".wav"}`;
    write(relative, bytes);
    assets[id] = {
        id,
        url: prefix + relative,
        kind: "audio",
        sourcePath: path.relative(library, file),
        sourceSha256: sha(sourceBytes),
        ...(normalizedAudio.conversion ? { conversion: normalizedAudio.conversion } : {}),
        bytes: bytes.length,
        dependencies: [],
    };
    return id;
}
const meshCache = new Map<string, string>();
const signalVisualBindings: NonNullable<ImportedService["signalVisualBindings"]> = [];
const csvOperations = csvRoute ? (normalized as CsvNormalizedRoute).sourceOperations : undefined;
function sourceMeshes(file: string, visualState?: 0 | 2, clearAspect = 4, timer?: {
    distanceMeters: number;
    secondsToClear: number;
}): LegacyMesh[] {
    const text = decodeLegacy(read(file)).text;
    if (!/\.animated$/i.test(file)) {
        const meshes = parseB3d(text, path.relative(library, file), (line, value, parsed) => normalized.report.diagnostics.push({ file: path.relative(library, file), line, severity: "warning", scope: "source", code: "VB6_NUMERIC_PREFIX", message: `Legacy numeric token ${value} parsed as ${parsed}, matching OpenBVE longest-prefix rule` }));
        if (csvRoute)
            for (const mesh of meshes)
                for (const face of mesh.faces)
                    if (face.material.texture && !path.isAbsolute(face.material.texture)) {
                        const textureFile = resolve(path.dirname(file), face.material.texture);
                        if (!textureFile)
                            throw new Error(`Missing required texture ${face.material.texture} in ${file}`);
                        face.material.texture = textureFile;
                    }
        return meshes;
    }
    const result: LegacyMesh[] = [];
    for (const part of parseAnimatedParts(text, path.relative(library, file))) {
        const state = compileAnimatedState(part, { visualState, clearAspect, timer });
        const statePath = part.states[state];
        if (!statePath)
            continue;
        const dependency = resolve(path.dirname(file), statePath);
        if (!dependency || /\.animated$/i.test(dependency))
            throw new Error(`${file}:${part.sourceLine}: missing or nested unsupported state ${statePath}`);
        const meshes = sourceMeshes(dependency);
        transformAnimatedPart(meshes, part);
        result.push(...meshes);
    }
    return result;
}
function meshAsset(file: string, visualState?: 0 | 2, clearAspect = 4, timer?: {
    distanceMeters: number;
    secondsToClear: number;
}): string | undefined {
    const key = file + (visualState === undefined ? "" : `:visual-${visualState}:aspect-${clearAspect}`);
    const cached = meshCache.get(key);
    if (cached)
        return cached;
    const bytes = read(file), sourceBuilders = sourceMeshes(file, visualState, clearAspect, timer), meshes = csvRoute ? combineLegacyMeshes(sourceBuilders) : sourceBuilders, dependencies: string[] = [];
    if (!meshes.some(mesh => mesh.faces.length))
        return undefined;
    const gltf = toGltf(meshes, (material: MeshMaterial) => {
        if (!material.texture)
            return undefined;
        // Animated parts have their own object-relative texture directories; sourceMeshes binds absolute sources.
        const sourceTexture = path.isAbsolute(material.texture) ? material.texture : resolve(path.dirname(file), material.texture);
        if (!sourceTexture)
            throw new Error(`Missing required texture ${material.texture} in ${file}`);
        const textureId = texture(sourceTexture, material.transparent);
        dependencies.push(textureId);
        if (textureAlpha.has(textureId))
            material.alphaMode = textureAlpha.get(textureId);
        return assets[textureId].url;
    });
    const binaryRelative = `meshes/${sha(gltf.binary)}.bin`;
    (gltf.json.buffers as {
        uri: string;
    }[])[0].uri = path.basename(binaryRelative);
    const json = JSON.stringify(gltf.json), relative = `meshes/${sha(json)}.gltf`;
    const id = `mesh-${sha(path.relative(library, key).toLowerCase()).slice(0, 20)}`;
    write(binaryRelative, gltf.binary);
    write(relative, json);
    assets[id] = { id, url: prefix + relative, kind: "mesh", sourcePath: path.relative(library, file), sourceSha256: sha(bytes), bytes: Buffer.byteLength(json) + gltf.binary.length, dependencies: [...new Set(dependencies)].sort() };
    meshCache.set(key, id);
    return id;
}
const resolvedPlacements: ImportedService["placements"] = [];
for (const placement of normalized.placements) {
    const definition = normalized.objectDefinitions[placement.assetId];
    if (!definition)
        throw new Error(`Missing definition for ${placement.assetId}`);
    const file = resolve(path.join(railway, "Object"), definition.path);
    if (!file)
        throw new Error(`${routeFile}:${definition.line}: missing required object ${definition.path}`);
    const signal = normalized.routeSignals?.find(entry => entry.placementId === placement.id);
    if (signal) {
        const states: NonNullable<ImportedService["signalVisualBindings"]>[number]["states"] = [];
        for (const visualState of [0, 2] as const) {
            const assetId = meshAsset(file, visualState, signal.clearAspect, signal.approachTimer);
            if (!assetId)
                throw new Error(`Source signal has empty required state ${signal.id}/${visualState}`);
            const id = `${placement.id}-state-${visualState}`;
            resolvedPlacements.push({ ...placement, id, assetId });
            states.push({ visualState, placementIds: [id] });
        }
        signalVisualBindings.push({ signalId: signal.id, states });
    }
    else {
        const id = meshAsset(file);
        if (id)
            resolvedPlacements.push({ ...placement, assetId: id });
    }
}
normalized.placements = resolvedPlacements;
for (const entry of normalized.pendingAnnouncements) {
    const file = resolve(path.join(railway, "Sound"), entry.path);
    if (!file)
        throw new Error(`Missing service announcement ${entry.path}`);
    normalized.announcements.push({
        id: entry.id,
        positionMeters: entry.positionMeters,
        assetId: audio(file),
        sourceLine: entry.sourceLine,
    });
}
if (csvOperations)
    for (const cue of csvOperations.stationSounds) {
        const stop = normalized.serviceStops.find(entry => entry.id === cue.stopId);
        if (!stop)
            throw new Error(`Unknown station cue stop ${cue.stopId}`);
        if (cue.arrivalPath)
            throw new Error(`Station arrival sound ${cue.arrivalPath} requires reviewed timing semantics`);
        if (cue.departurePath) {
            const file = resolve(path.join(railway, "Sound"), cue.departurePath);
            if (!file)
                throw new Error(`Missing required station departure cue ${cue.departurePath}`);
            stop.departureAssetId = audio(file);
            stop.departureSoundDurationSeconds = wavDurationSeconds(read(file));
        }
    }
for (const entry of normalized.pendingMarkers) {
    const file = resolve(path.join(railway, "Object"), entry.path);
    if (!file)
        throw new Error(`Missing service marker ${entry.path}`);
    normalized.markers.push({
        id: entry.id,
        startMeters: entry.startMeters,
        endMeters: entry.endMeters,
        assetId: texture(file, [0, 0, 255]),
        sourceLine: entry.sourceLine,
    });
}
function bindBackground(backgroundPath: string) {
    let file = resolve(path.join(railway, "Object"), backgroundPath);
    if (!file && csvRoute && sha(source) === "fd4c76b49dde06c079c646c4a5b79d5a213d7fc4e695ed8941c2f7e6313cc3a2" && backgroundPath.replaceAll("\\", "/").toLowerCase() === "8thave/back_mt.bmp") {
        const compatibilityFile=path.resolve(library,"../OpenBVE/assets/Compatibility/Uchibo/Back_Mt.png");
        if(sha(read(compatibilityFile))!=="91433531814ac31d27b35343de9c30edfec0a7b718b2934713dc1213c0261ae7")throw new Error("Pinned official compatibility background changed");
        file=compatibilityFile;
        normalized.report.overrides.push({id:"nyc-f-official-compatibility-background",reason:"Source 8thAve/Back_Mt.bmp is missing. Explicit pinned same-basename OpenBVE Uchibo Back_Mt.png compatibility background is used; not verified-identical original scenery or a real NYC skyline.",source:{file:path.relative(library,routeFile),line:1811}});
    }
    if (!file) throw new Error("Missing route background");
    return texture(file);
}
const backgroundAssetId = normalized.backgroundPath ? bindBackground(normalized.backgroundPath) : undefined;
const backgroundEvents = normalized.pendingBackgrounds?.map(({path, ...event}) => ({...event, assetId: bindBackground(path)}));
for (const c of csvRoute ? [] : tokenizeRw(decoded.text).commands) {
    const dependency = c.name === "announce"
        ? c.args[0]
        : c.name === "station"
            ? c.args[5]
            : undefined;
    if (dependency && !resolve(path.join(railway, "Sound"), dependency))
        normalized.report.diagnostics.push({
            severity: "warning",
            code: additional && c.distanceMeters <= 1560 ? "OMITTED_STATION_DEPARTURE_SOUND" : "MISSING_OUTSIDE_SOUND",
            message: `Unresolved outside-service source sound: ${dependency}`,
            file: path.relative(library, routeFile),
            line: c.line,
            scope: additional && c.distanceMeters <= 1560 ? "service" : "outside-service",
        });
}
const trainResolve = createPathResolver(trainRoot);
const requiredTrainFile = (legacy: string) => {
    const file = trainResolve(trainRoot, legacy);
    if (!file)
        throw new Error(`Missing required train file ${legacy}`);
    return file;
};
const sourcePanel2 = "format" in trainConfig && trainConfig.format === "panel2";
const trainText = (file: string) => {
    const bytes = read(file);
    if (!sourcePanel2)
        return decodeLegacy(bytes).text;
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    }
    catch {
        return new TextDecoder("windows-1252", { fatal: true }).decode(bytes);
    }
};
for (const file of readdirSync(trainRoot).sort()) {
    const full = path.join(trainRoot, file);
    if (/\.wav$/i.test(file))
        audio(full);
    else if (!alternateTrain && /\.bmp$/i.test(file))
        texture(full, [0, 0, 255]);
}
const trainFile = requiredTrainFile("Train.dat");
let train = parseTrainDat(trainText(trainFile), path.relative(library, trainFile), alternateTrain ? { id: config.train, name: trainConfig.title } : undefined, sourcePanel2 ? { cabSectionAlias: true } : undefined);
if (sourcePanel2) {
    train.diagnostics = train.diagnostics.filter(message => !/animated cab|sourcepanel logic/i.test(message));
    train.diagnostics.push("Source panel2 subset normalized to typed image, lamp, digit and needle primitives. Native ATS/rain/wiper, night transitions and needle damping remain unsupported; aggregate brake-pipe propagation is approximate.");
    train = applyExtensionsFormation(train, trainText(requiredTrainFile("extensions.cfg")), 8);
    const sourceSounds = parseSoundCfg(trainText(requiredTrainFile("sound.cfg")));
    train.sounds = Object.fromEntries(Object.entries(sourceSounds).map(([role, soundPath]) => [role, audio(requiredTrainFile(soundPath))]));
}
else {
    const available = readdirSync(trainRoot).filter((name) => /\.wav$/i.test(name));
    train.sounds = Object.fromEntries(Object.entries(train.sounds).flatMap(([key, name]) => {
        const actual = available.find(file => file.toLowerCase() === name.toLowerCase());
        return actual ? [[key, audio(path.join(trainRoot, actual))]] : [];
    }));
    for (const file of available) {
        const match = /^(motor|run)(\d+)\.wav$/i.exec(file);
        if (match) train.sounds[match[1].toLowerCase() + match[2]] ??= audio(path.join(trainRoot, file));
    }
}
if (alternateTrain) {
    const available = readdirSync(trainRoot).filter((name) => /\.wav$/i.test(name));
    train.sounds = Object.fromEntries(Object.entries(train.sounds).flatMap(([key, name]) => {
        const actual = available.find((file) => file.toLowerCase() === name.toLowerCase());
        return actual ? [[key, actual]] : [];
    }));
    for (const file of available) {
        const match = /^motor(\d+)\.wav$/i.exec(file);
        if (match)
            train.sounds[`motor${match[1]}`] = file;
    }
}
if (alternateTrain)
    for (const [name, table] of Object.entries(train.motorTables))
        for (const entry of table) {
            if (entry.sampleIndex >= 0 && !train.sounds[`motor${entry.sampleIndex}`])
                throw new Error(`Missing required ${name} motor sample ${entry.sampleIndex}`);
        }
let panel = sourcePanel2
    ? parsePanel2Cfg(trainText(requiredTrainFile("Panel2.cfg")))
    : alternateTrain ? { schemaVersion: 1 as const, elements: [] }
        : parsePanelCfg(trainText(requiredTrainFile("Panel.cfg")));
if (sourcePanel2) {
    const imageIds = new Map(panelImagePaths(panel).map(imagePath => [imagePath, texture(requiredTrainFile(imagePath))]));
    panel = bindPanelImages(panel, imagePath => imageIds.get(imagePath)!);
} else if (!alternateTrain) {
    const available = readdirSync(trainRoot);
    panel = bindLegacyPanelImages(panel, name => {
        const candidates = [name.toLowerCase(), name.toLowerCase() + '.bmp', name.toLowerCase() + '.png'];
        const file = available.find(entry => candidates.includes(entry.toLowerCase()));
        return file ? texture(path.join(trainRoot, file), [0, 0, 255]) : undefined;
    });
}
write("train.json", JSON.stringify(train));
write("panel.json", JSON.stringify(panel));
const { objectDefinitions, pendingAnnouncements, pendingMarkers, pendingBackgrounds, backgroundPath, ...imported } = normalized;
// Source adapter operations are build-time evidence; only typed normalized fields enter the browser.
if ("sourceOperations" in imported)
    delete imported.sourceOperations;
const service: ImportedService = {
    ...imported,
    assets,
    ...(signalVisualBindings.length ? { signalVisualBindings } : {}),
    trainUrl: prefix + "train.json",
    panelUrl: prefix + "panel.json",
    ...(!csvRoute ? { runSoundEvents: [{ positionMeters: 0, runIndex: 4 }] } : {}),
    ...(backgroundAssetId ? { backgroundAssetId } : {}),
    ...(backgroundEvents?.length ? { backgroundEvents } : {}),
};
if (baseline)
    service.report.overrides.push({
        id: "native-parenthesis-path-normalization",
        reason: "Importer balanced-parenthesis parsing recovers intended isl(shw-tak) references. Native OpenBVE comparison requires private isl_shw-tak directory aliases; raw native errors preserved separately.",
        source: { file: path.relative(library, routeFile), line: 0 },
    }, {
        id: "single-player-service-scope",
        reason: "Source Train.Interval=55 preceding train excluded; dedicated restrictive-signal exercise authored separately. Original line gauge1432mm and source asset scale preserved.",
        source: { file: path.relative(library, routeFile), line: 9 },
    }, {
        id: "selected-train-a246",
        reason: "Source default mtr_p1_rn absent; explicit Island Line A246 substitution",
        source: { file: path.relative(library, routeFile), line: 6 },
    }, {
        id: "authored-schedule",
        reason: "Source timetable fields blank: authored15s initial dwell,20s intermediate/final dwell,105/215s arrivals; 80km/h authored speed ceiling, not source restriction",
        source: { file: path.relative(library, routeFile), line: 0 },
    });
if (!additional)
    write("notices/route-Agreement.txt", read(path.join(railway, "../Agreement.txt")));
write("notices/train-Train.txt", read(requiredTrainFile("Train.txt")));
if (sourcePanel2)
    for (const notice of ["R46 Readme.pdf", "NYCTBATSS-3.pdf"])
        write("notices/" + notice, read(requiredTrainFile(notice)));
if (!baseline)
    service.report.overrides.push({ id: "browser-compatibility-mode", reason: [
            `Explicit ${trainConfig.title} route substitution. Authored 15/20s dwells, 105/215s target arrivals and 80km/h ceiling; actual driving time varies by train.`,
            sourcePanel2 ? "Source panel2 cab, sounds and operating data converted to the common browser format. Native plugin/rain functions unavailable; source cab diagnostics retained." : alternateTrain ? "Native DLLs, animated panel and external ATS unavailable: generic browser cab and authored training safety. Authored eye height 2.4m because source has no cockpit coordinates." : "Source A246 2D panel and dynamics retained.",
            csvRoute ? "CSV route commands converted through the shared route geometry and service schema; source operational signals compiled to typed rules." : additional ? "Source station Door_close.wav missing; route departure cue omitted and reported. Train door sounds remain independent." : "Island route station cues retained."
        ].join(" "), source: { file: path.relative(library, routeFile), line: 0 } });
write("service.json", JSON.stringify(service));
const manifestFiles = [...files.entries()]
    .map(([file, bytes]) => ({
    url: prefix + file,
    sha256: sha(bytes),
    bytes: bytes.length,
}))
    .sort((a, b) => a.url.localeCompare(b.url, "en"));
const manifest: ContentManifest = {
    schemaVersion: 2,
    id: selection,
    buildId: sha(JSON.stringify(manifestFiles)).slice(0, 20),
    serviceUrl: prefix + "service.json",
    trainUrl: prefix + "train.json",
    referenceCommit,
    ...(!baseline ? { presentation: { cabKind: trainConfig.cabKind, assetSourcePrefix: trainConfig.source + "/", ...(csvRoute && backgroundAssetId ? {sourceBackground:{repeatX:6,keepAspectRatio:false}} : {}), ...(sourcePanel2 ? { cameraEye: train.cockpit, cameraPitchRadians: 0 } : alternateTrain ? { cameraEye: { xMeters: 0, yMeters: 2.4, zMeters: 0 }, cameraPitchRadians: 0 } : {}) } } : {}),
    files: manifestFiles,
    sources: [...sourceHashes]
        .map(([source, hash]) => ({ path: source, sha256: hash }))
        .sort((a, b) => a.path.localeCompare(b.path, "en")),
};
write("manifest.json", JSON.stringify(manifest, null, 2));
transaction.publish();
console.log(JSON.stringify({
    buildId: manifest.buildId,
    blocks: service.geometry.length,
    placements: service.placements.length,
    assets: Object.keys(assets).length,
    files: manifest.files.length,
    bytes: manifest.files.reduce((s, f) => s + f.bytes, 0),
    diagnostics: service.report.diagnostics,
}, null, 2));
