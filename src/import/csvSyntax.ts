// OpenBVE expression semantics; see docs/licenses/OpenBVE-BSD-2-Clause.txt.
/** Split source expressions before expanding characters, retaining commas inside argument wrappers. */
export function csvExpressions(raw: string, line: number, section = ''): string[] {
  let depth = 0, start = 0;
  const result: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '(') depth++;
    else if (raw[i] === ')') depth--;
    else if (raw[i] === ',' && depth === 0) { result.push(raw.slice(start, i)); start = i + 1; }
  }
  // Malformed argument wrappers must not turn adjacent commands into filenames.
  if (depth !== 0) {
    // Descriptive metadata is not executable syntax. Retain damaged old descriptions literally.
    if (/^\s*Route\.(?:Comment|Timetable)\b/i.test(raw) || section === 'route' && /^\s*\.(?:Comment|Timetable)\b/i.test(raw)) return [raw];
    throw new Error(`CSV line ${line}: unbalanced expression parentheses`);
  }
  result.push(raw.slice(start));
  return result;
}

/** Remove one complete argument wrapper, never parentheses inside a filename/name. */
function unwrap(value: string, line: number): string {
  if (!value.startsWith('(')) return value;
  let depth = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '(') depth++;
    else if (value[i] === ')') depth--;
    if (depth === 0) {
      if (i !== value.length - 1) throw new Error(`CSV line ${line}: trailing data after argument wrapper`);
      return value.slice(1, -1).trim();
    }
  }
  throw new Error(`CSV line ${line}: unbalanced argument wrapper`);
}

export function csvCommand(token: string, section: string, line: number) {
  const prefix = /^(?:(\w+)\.)?\.?([a-z][\w]*)/i.exec(token);
  if (!prefix) return undefined;
  const namespace = (prefix[1] ?? section).toLowerCase(), name = prefix[2].toLowerCase();
  let rest = token.slice(prefix[0].length).trim(), indices = '0';
  // Track parentheses contain arguments. Declaration parentheses contain indices.
  if (namespace !== 'track') {
    const index = /^\(\s*(\d+(?:\s*[;,]\s*\d+)?)\s*\)/.exec(rest);
    if (index) { indices = index[1].replace(',', ';'); rest = rest.slice(index[0].length).trim(); }
    if (/^\.load\b/i.test(rest)) rest = rest.replace(/^\.load\b/i, '').trim();
  }
  if (rest.startsWith('.')) return undefined; // Unhandled declaration suffix, e.g. Background(n).X.
  const descriptive = namespace === 'route' && ['comment','timetable'].includes(name);
  let value: string;
  try { value = unwrap(rest, line); } catch (error) { if (!descriptive) throw error; value = rest; }
  value = value.replace(/\$chr\(\s*(\d+)\s*\)/gi, (_, number: string) => {
    const n = Number(number);
    if (n > 0x10ffff || n >= 0xd800 && n <= 0xdfff) throw new Error(`CSV line ${line}: invalid character macro`);
    return String.fromCodePoint(n);
  });
  if (value.includes('$') && !descriptive) throw new Error(`CSV line ${line}: unsupported macro; expand and review source before import`);
  return { namespace, name, indices, index: Number(indices.split(';')[0]), value };
}
