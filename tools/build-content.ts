import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createContentOutput } from "../src/import/output";
import { createHash } from "node:crypto";
import { importRwRoute } from "../src/import/route";
import { ISLAND_COMMAND_OVERRIDES } from "../src/import/overrides";
import { decodeLegacy, tokenizeRw } from "../src/import/text";
import { createPathResolver } from "../src/import/files";
import { parseB3d, type MeshMaterial } from "../src/import/b3d";
import { toGltf } from "../src/import/gltf";
import { decodeBmp, encodePng } from "../src/import/image";
import { parseTrainDat, parsePanelCfg } from "../src/import/train";
import type {
  ImportedAsset,
  ImportedService,
  ContentManifest,
} from "../src/content/imported";

const library = path.resolve(process.argv[2] ?? "reference-content/library");
const requestedOutput = path.resolve(
  process.argv[3] ?? "public/content/island-line",
);
const prefix = "/content/island-line/";
const referenceCommit = "7523cdecb9f7fed599d0c0949cb15f6999072dc7";
const sha = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");
const sourceHashes = new Map<string, string>();
const read = (file: string) => {
  const bytes = readFileSync(file);
  sourceHashes.set(
    path.relative(library, file).split(path.sep).join("/"),
    sha(bytes),
  );
  return bytes;
};
const railway = path.join(
  library,
  "Routes/Island Line - Sheung Wan to Quarry Bay/Railway",
);
const trainRoot = path.join(library, "Trains/Island Line A246");
const resolve = createPathResolver(railway);
const routeFile = resolve(railway, "Route/HK_MTR/Island Line_up.rw");
if (!routeFile) throw new Error("Missing selected Island Line route");
const source = read(routeFile),
  decoded = decodeLegacy(source);
const normalized = importRwRoute(decoded.text, {
  sourceFile: path.relative(library, routeFile),
  sourceSha256: sha(source),
  encoding: decoded.encoding,
  commandOverrides: ISLAND_COMMAND_OVERRIDES,
});
if (normalized.report.diagnostics.some((d) => d.severity === "error"))
  throw new Error(
    JSON.stringify(
      normalized.report.diagnostics.filter((d) => d.severity === "error"),
    ),
  );
const transaction = createContentOutput(
  requestedOutput,
  library,
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
);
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
function texture(file: string, key?: readonly number[]): string {
  const bytes = read(file),
    cacheKey =
      path.relative(library, file).toLowerCase() +
      ":" +
      JSON.stringify(key ?? null),
    cached = textureCache.get(cacheKey);
  if (cached) return cached;
  const image = decodeBmp(bytes),
    png = encodePng(image, key),
    hash = sha(png),
    id = `texture-${sha(cacheKey).slice(0, 20)}`,
    relative = `textures/${hash}.png`;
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
  textureCache.set(cacheKey, id);
  return id;
}
function audio(file: string): string {
  const bytes = read(file),
    hash = sha(bytes),
    id = `audio-${sha(path.relative(library, file).toLowerCase()).slice(0, 20)}`,
    relative = `audio/${hash}.wav`;
  write(relative, bytes);
  assets[id] = {
    id,
    url: prefix + relative,
    kind: "audio",
    sourcePath: path.relative(library, file),
    sourceSha256: hash,
    bytes: bytes.length,
    dependencies: [],
  };
  return id;
}
const meshCache = new Map<string, string>();
for (const placement of normalized.placements) {
  const definition = normalized.objectDefinitions[placement.assetId];
  if (!definition)
    throw new Error(`Missing definition for ${placement.assetId}`);
  const file = resolve(path.join(railway, "Object"), definition.path);
  if (!file)
    throw new Error(
      `${routeFile}:${definition.line}: missing required object ${definition.path}`,
    );
  let id = meshCache.get(file);
  if (!id) {
    const bytes = read(file),
      meshes = parseB3d(
        decodeLegacy(bytes).text,
        path.relative(library, file),
        (line, value, parsed) =>
          normalized.report.diagnostics.push({
            file: path.relative(library, file),
            line,
            severity: "warning",
            scope: "source",
            code: "VB6_NUMERIC_PREFIX",
            message: `Legacy numeric token ${value} parsed as ${parsed}, matching OpenBVE longest-prefix rule`,
          }),
      ),
      dependencies: string[] = [];
    const gltf = toGltf(meshes, (material: MeshMaterial) => {
      if (!material.texture) return undefined;
      const sourceTexture = resolve(path.dirname(file), material.texture);
      if (!sourceTexture)
        throw new Error(
          `Missing required texture ${material.texture} in ${file}`,
        );
      const textureId = texture(sourceTexture, material.transparent);
      dependencies.push(textureId);
      return assets[textureId].url;
    });
    const binaryHash = sha(gltf.binary),
      binaryRelative = `meshes/${binaryHash}.bin`;
    (gltf.json.buffers as { uri: string }[])[0].uri =
      path.basename(binaryRelative);
    const json = JSON.stringify(gltf.json),
      hash = sha(json),
      relative = `meshes/${hash}.gltf`;
    id = `mesh-${sha(path.relative(library, file).toLowerCase()).slice(0, 20)}`;
    write(binaryRelative, gltf.binary);
    write(relative, json);
    assets[id] = {
      id,
      url: prefix + relative,
      kind: "mesh",
      sourcePath: path.relative(library, file),
      sourceSha256: sha(bytes),
      bytes: Buffer.byteLength(json) + gltf.binary.length,
      dependencies: [...new Set(dependencies)].sort(),
    };
    meshCache.set(file, id);
  }
  placement.assetId = id;
}
for (const entry of normalized.pendingAnnouncements) {
  const file = resolve(path.join(railway, "Sound"), entry.path);
  if (!file) throw new Error(`Missing service announcement ${entry.path}`);
  normalized.announcements.push({
    id: entry.id,
    positionMeters: entry.positionMeters,
    assetId: audio(file),
    sourceLine: entry.sourceLine,
  });
}
for (const entry of normalized.pendingMarkers) {
  const file = resolve(path.join(railway, "Object"), entry.path);
  if (!file) throw new Error(`Missing service marker ${entry.path}`);
  normalized.markers.push({
    id: entry.id,
    startMeters: entry.startMeters,
    endMeters: entry.endMeters,
    assetId: texture(file, [0, 0, 255]),
    sourceLine: entry.sourceLine,
  });
}
let backgroundAssetId: string | undefined;
if (normalized.backgroundPath) {
  const file = resolve(path.join(railway, "Object"), normalized.backgroundPath);
  if (!file) throw new Error("Missing route background");
  backgroundAssetId = texture(file);
}
for (const c of tokenizeRw(decoded.text).commands) {
  const dependency =
    c.name === "announce"
      ? c.args[0]
      : c.name === "station"
        ? c.args[5]
        : undefined;
  if (dependency && !resolve(path.join(railway, "Sound"), dependency))
    normalized.report.diagnostics.push({
      severity: "warning",
      code: "MISSING_OUTSIDE_SOUND",
      message: `Unresolved outside-service source sound: ${dependency}`,
      file: path.relative(library, routeFile),
      line: c.line,
      scope: "outside-service",
    });
}
for (const file of readdirSync(trainRoot).sort()) {
  const full = path.join(trainRoot, file);
  if (/\.wav$/i.test(file)) audio(full);
  else if (/\.bmp$/i.test(file)) texture(full, [0, 0, 255]);
}
const trainFile = path.join(trainRoot, "Train.dat"),
  panelFile = path.join(trainRoot, "Panel.cfg");
const train = parseTrainDat(
  decodeLegacy(read(trainFile)).text,
  path.relative(library, trainFile),
);
const panel = parsePanelCfg(decodeLegacy(read(panelFile)).text);
write("train.json", JSON.stringify(train));
write("panel.json", JSON.stringify(panel));
const {
  objectDefinitions,
  pendingAnnouncements,
  pendingMarkers,
  backgroundPath,
  ...imported
} = normalized;
const service: ImportedService = {
  ...imported,
  assets,
  trainUrl: prefix + "train.json",
  panelUrl: prefix + "panel.json",
  runSoundEvents: [{ positionMeters: 0, runIndex: 4 }],
  ...(backgroundAssetId ? { backgroundAssetId } : {}),
};
service.report.overrides.push(
  {
    id: "native-parenthesis-path-normalization",
    reason:
      "Importer balanced-parenthesis parsing recovers intended isl(shw-tak) references. Native OpenBVE comparison requires private isl_shw-tak directory aliases; raw native errors preserved separately.",
    source: { file: path.relative(library, routeFile), line: 0 },
  },
  {
    id: "single-player-service-scope",
    reason:
      "Source Train.Interval=55 preceding train excluded; dedicated restrictive-signal exercise authored separately. Original line gauge1432mm and source asset scale preserved.",
    source: { file: path.relative(library, routeFile), line: 9 },
  },
  {
    id: "selected-train-a246",
    reason:
      "Source default mtr_p1_rn absent; explicit Island Line A246 substitution",
    source: { file: path.relative(library, routeFile), line: 6 },
  },
  {
    id: "authored-schedule",
    reason:
      "Source timetable fields blank: authored15s initial dwell,20s intermediate/final dwell,105/215s arrivals; 80km/h authored speed ceiling, not source restriction",
    source: { file: path.relative(library, routeFile), line: 0 },
  },
);
write(
  "notices/route-Agreement.txt",
  read(path.join(railway, "../Agreement.txt")),
);
write("notices/train-Train.txt", read(path.join(trainRoot, "Train.txt")));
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
  id: "island-line-a246",
  buildId: sha(JSON.stringify(manifestFiles)).slice(0, 20),
  serviceUrl: prefix + "service.json",
  trainUrl: prefix + "train.json",
  referenceCommit,
  files: manifestFiles,
  sources: [...sourceHashes]
    .map(([source, hash]) => ({ path: source, sha256: hash }))
    .sort((a, b) => a.path.localeCompare(b.path, "en")),
};
write("manifest.json", JSON.stringify(manifest, null, 2));
transaction.publish();
console.log(
  JSON.stringify(
    {
      buildId: manifest.buildId,
      blocks: service.geometry.length,
      placements: service.placements.length,
      assets: Object.keys(assets).length,
      files: manifest.files.length,
      bytes: manifest.files.reduce((s, f) => s + f.bytes, 0),
      diagnostics: service.report.diagnostics,
    },
    null,
    2,
  ),
);
