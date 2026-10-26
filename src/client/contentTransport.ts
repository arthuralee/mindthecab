import type { ContentLibrary } from '../content/library';

const hosted = import.meta.env.VITE_HOSTED === '1';
let versions: ContentLibrary['packageVersions'];
const canonical = /^\/content\/(routes|trains)\/([a-z0-9][a-z0-9-]*)\/(.+)$/;
export function setContentVersions(catalog: ContentLibrary) {
  versions = catalog.packageVersions;
  if (hosted && (!versions || !versions.routes || !versions.trains)) throw new Error('Hosted catalog has no package versions.');
}
export function contentUrl(logical: string): string {
  if (logical === '/content/catalog.json') return logical;
  if (!hosted) return logical;
  const match = canonical.exec(logical);
  if (!match || !match[3].split('/').every(part => part && part !== '.' && part !== '..' && /^[a-zA-Z0-9_.-]+$/.test(part))) throw new Error(`Invalid package URL: ${logical}`);
  const version = versions?.[match[1] as 'routes' | 'trains']?.[match[2]];
  if (!version || !/^[a-z0-9][a-z0-9-]*$/.test(version)) throw new Error(`Missing hosted package version: ${match[1]}/${match[2]}`);
  return `/content/packages/${match[1]}/${match[2]}/${version}/${match[3]}`;
}
/** Resolve a glTF relative URI against its canonical document before transport mapping. */
export function contentDependencyUrl(uri: string, logicalDocument: string): string {
  if (/^(data:|blob:)/.test(uri)) return uri;
  if (/^[a-z][a-z0-9+.-]*:/i.test(uri) || uri.startsWith('//') || /[?#\\]/.test(uri)) throw new Error(`Invalid package dependency: ${uri}`);
  const base = new URL(logicalDocument, 'https://content.invalid');
  const resolved = new URL(uri, base);
  const root = /^\/content\/(routes|trains)\/([a-z0-9][a-z0-9-]*)\//.exec(logicalDocument);
  if (!root || !resolved.pathname.startsWith(root[0])) throw new Error(`Package dependency escapes its owner: ${uri}`);
  return contentUrl(resolved.pathname);
}
