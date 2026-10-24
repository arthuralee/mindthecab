/** Build a private path-normalized native OpenBVE comparison fixture.
 * Original source files are never edited. Downloaded code is never executed here. */
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  symlinkSync,
  existsSync,
  readdirSync,
} from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { decodeLegacy } from "../src/import/text";
const library = path.resolve(process.argv[2] ?? "reference-content/library");
const destination = path.resolve(
  process.argv[3] ?? "reference-content/reference-fixture",
);
if (existsSync(destination))
  throw new Error(
    `Reference destination already exists: ${destination}; choose a new directory to preserve prior evidence`,
  );
const railway = path.join(
  library,
  "Routes/Island Line - Sheung Wan to Quarry Bay/Railway",
);
const sourceFile = path.join(railway, "Route/HK_MTR/Island Line_up.rw");
const bytes = readFileSync(sourceFile),
  original = decodeLegacy(bytes).text;
const normalized = original
  .replaceAll("isl(shw-tak)", "isl_shw-tak")
  .replace("@station(Central,,,ATS,)", "@station(Central,,,0,ATS,)")
  .replace(/^File=mtr_p1_rn\s*$/m, "File=a246");
mkdirSync(path.join(destination, "Railway/Route/HK_MTR"), { recursive: true });
const normalizedRoute = path.join(
  destination,
  "Railway/Route/HK_MTR/Island Line_up.rw",
);
writeFileSync(normalizedRoute, normalized, "utf8");
const aliases: { path: string; target: string }[] = [];
for (const type of ["Object", "Sound"]) {
  const from = path.join(railway, type),
    to = path.join(destination, "Railway", type);
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const alias = entry.name.replaceAll("isl(shw-tak)", "isl_shw-tak");
    symlinkSync(
      path.join(from, entry.name),
      path.join(to, alias),
      entry.isDirectory() ? "dir" : "file",
    );
    aliases.push({
      path: path.relative(destination, path.join(to, alias)),
      target: path.join(from, entry.name),
    });
  }
}
mkdirSync(path.join(destination, "Train"));
symlinkSync(
  path.join(library, "Trains/Island Line A246"),
  path.join(destination, "Train/a246"),
  "dir",
);
const hash = (value: Uint8Array | string) =>
  createHash("sha256").update(value).digest("hex");
const report = {
  referenceCommit: "7523cdecb9f7fed599d0c0949cb15f6999072dc7",
  sourceFile,
  sourceSha256: hash(bytes),
  normalizedRoute,
  normalizedSha256: hash(normalized),
  overrides: [
    {
      id: "legacy-parenthesis-path-alias",
      reason:
        "Raw native OpenBVE RW parsing truncates commands/indices at nested parentheses in isl(shw-tak). All such path references use isl_shw-tak aliases to the byte-identical source directories.",
    },
    {
      id: "central-forced-red-field",
      reason:
        "Insert missing 0 before ATS in Central station declaration; native raw route logs invalid forced-red argument.",
    },
    {
      id: "explicit-train-a246",
      reason:
        "Source mtr_p1_rn is absent; select a246 alias of supplied Island Line A246 without altering train files.",
    },
  ],
  aliases,
};
writeFileSync(
  path.join(destination, "provenance.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report, null, 2));
