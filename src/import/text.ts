// OpenBVE semantics adapted; source attribution and applicable BSD-2 notice:
// docs/licenses/OpenBVE-BSD-2-Clause.txt
/** Decode source bytes deterministically; TextDecoder supports Big5 in Node/browser. */
export function decodeLegacy(bytes: Uint8Array): {
  text: string;
  encoding: string;
} {
  // A BOM is authoritative. Do not reinterpret malformed Unicode as Big5.
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return { text: new TextDecoder("utf-16le", { fatal: true }).decode(bytes), encoding: "utf-16le" };
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return { text: new TextDecoder("utf-16be", { fatal: true }).decode(bytes), encoding: "utf-16be" };
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  try {
    return {
      text: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      encoding: "utf-8",
    };
  } catch {
    return {
      text: new TextDecoder("big5", { fatal: true }).decode(bytes),
      encoding: "big5",
    };
  }
}
export function splitArguments(text: string): string[] {
  let depth = 0,
    start = 0;
  const result: string[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) {
      result.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  result.push(text.slice(start).trim());
  return result;
}
export interface RouteCommand {
  name: string;
  args: string[];
  distanceMeters: number;
  line: number;
}
export interface RouteDeclaration {
  section: string;
  name: string;
  index: number;
  value: string;
  line: number;
}
export function tokenizeRw(text: string): {
  commands: RouteCommand[];
  declarations: RouteDeclaration[];
  maxChainageMeters?: number;
} {
  const commands: RouteCommand[] = [];
  const declarations: RouteDeclaration[] = [];
  let section = "",
    distance = 0;
  let maxChainageMeters = 0;
  for (const [idx, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.replace(/;.*/, "").trim();
    if (!line) continue;
    const header = line.match(/^\[([^\]]+)\]$/);
    if (header) {
      section = header[1].toLowerCase();
      continue;
    }
    if (section !== "railway") {
      const m = line.match(/^([\w]+)(?:\((\d+)\))?\s*=\s*(.*)$/);
      if (m)
        declarations.push({
          section,
          name: m[1].toLowerCase(),
          index: Number(m[2] ?? 0),
          value: m[3].trim(),
          line: idx + 1,
        });
      continue;
    }
    const start = line.match(/^(-?\d+(?:\.\d+)?)\s*(.*)$/);
    let rest = line;
    if (start) {
      distance = Number(start[1]);
      if (!Number.isFinite(distance) || distance < 0)
        throw new Error(`RW line ${idx + 1}: invalid chainage ${start[1]}`);
      maxChainageMeters = Math.max(maxChainageMeters, distance);
      rest = start[2];
    }
    let cursor = 0;
    while (cursor < rest.length) {
      const at = rest.indexOf("@", cursor);
      if (at < 0) break;
      const match = rest.slice(at).match(/^@([\w]+)\s*\(/);
      if (!match)
        throw new Error(
          `RW line ${idx + 1}: malformed command at ${rest.slice(at)}`,
        );
      const begin = at + match[0].length;
      let depth = 1,
        end = begin;
      for (; end < rest.length && depth; end++) {
        if (rest[end] === "(") depth++;
        else if (rest[end] === ")") depth--;
      }
      if (depth) throw new Error(`RW line ${idx + 1}: unmatched parentheses`);
      commands.push({
        name: match[1].toLowerCase(),
        args: splitArguments(rest.slice(begin, end - 1)),
        distanceMeters: distance,
        line: idx + 1,
      });
      cursor = end;
    }
  }
  return { commands, declarations, maxChainageMeters };
}
/** OpenBVE NumberFormats.TryParseDoubleVb6: longest valid numeric prefix. */
export function parseVb6Number(value: string): number {
  const normalized = value
    .replace(/^[\uFFFD\u2013\u2014]/, "-")
    .replace(/\s/g, "");
  for (let length = normalized.length; length > 0; length--) {
    const prefix = normalized.slice(0, length);
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(prefix)) {
      const n = Number(prefix);
      if (Number.isFinite(n)) return n;
    }
  }
  throw new Error(`Invalid VB6 numeric value ${JSON.stringify(value)}`);
}
