import { readdirSync } from "node:fs";
import path from "node:path";
/** Resolve legacy Windows paths case-insensitively, retaining ../ semantics,
 * within a caller-approved package root. Never fetch a file from another package. */
export function createPathResolver(root: string) {
  const absolute = path.resolve(root),
    index = new Map<string, string>();
  const visit = (directory: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort(
      (a, b) => a.name.localeCompare(b.name, "en"),
    )) {
      const p = path.join(directory, entry.name);
      if (entry.isSymbolicLink())
        throw new Error(`Symlink not allowed inside content package: ${p}`);
      if (entry.isDirectory()) visit(p);
      else if (entry.isFile()) {
        const key = path
          .relative(absolute, p)
          .split(path.sep)
          .join("/")
          .toLowerCase();
        if (index.has(key))
          throw new Error(`Ambiguous case-insensitive source path ${key}`);
        index.set(key, p);
      }
    }
  };
  visit(absolute);
  return (base: string, legacy: string): string | undefined => {
    const normalized = legacy.replace(/\\/g, "/");
    if (normalized.startsWith("/") || /^[a-z]:/i.test(normalized))
      throw new Error(`Absolute source dependency forbidden: ${legacy}`);
    const target = path.resolve(base, normalized),
      relative = path.relative(absolute, target);
    if (relative === ".." || relative.startsWith(`..${path.sep}`))
      throw new Error(`Dependency escapes source package: ${legacy}`);
    return index.get(relative.split(path.sep).join("/").toLowerCase());
  };
}
