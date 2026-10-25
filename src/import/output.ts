import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
} from "node:fs";
import path from "node:path";
const contains = (parent: string, child: string) => {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
};
function canonical(target: string): string {
  if (existsSync(target)) return realpathSync(target);
  return path.join(canonical(path.dirname(target)), path.basename(target));
}
/** Only replace our own generated output. Stage first so failed conversion leaves
 * a working demo intact; never recursively erase a user-specified input folder. */
export function createContentOutput(
  requested: string,
  sourceLibrary: string,
  repositoryRoot: string,
  expectedManifestId = "island-line-a246",
) {
  const destination = canonical(path.resolve(requested)),
    library = canonical(path.resolve(sourceLibrary)),
    repository = canonical(path.resolve(repositoryRoot));
  if (
    contains(library, destination) ||
    contains(destination, library) ||
    contains(destination, repository)
  )
    throw new Error(
      `Unsafe content output overlaps source library or repository root: ${destination}`,
    );
  if (existsSync(destination) && readdirSync(destination).length) {
    let manifest: { schemaVersion?: number; id?: string };
    try {
      manifest = JSON.parse(
        readFileSync(path.join(destination, "manifest.json"), "utf8"),
      );
    } catch {
      throw new Error(
        `Refusing to replace unrelated nonempty output: ${destination}`,
      );
    }
    if (manifest.schemaVersion !== 2 || manifest.id !== expectedManifestId)
      throw new Error(
        `Refusing output without matching generated manifest: ${destination}`,
      );
  }
  const stage = destination + `.staging-${process.pid}`;
  if (existsSync(stage))
    throw new Error(`Staging path already exists: ${stage}`);
  mkdirSync(stage, { recursive: true });
  return {
    directory: stage,
    publish() {
      const previous = destination + `.previous-${process.pid}`;
      if (existsSync(previous))
        throw new Error(
          `Previous-output backup path already exists: ${previous}`,
        );
      const existed = existsSync(destination);
      if (existed) renameSync(destination, previous);
      try {
        renameSync(stage, destination);
      } catch (error) {
        if (existed) renameSync(previous, destination);
        throw error;
      }
      if (existed) rmSync(previous, { recursive: true });
    },
    discard() {
      if (existsSync(stage)) rmSync(stage, { recursive: true });
    },
  };
}
