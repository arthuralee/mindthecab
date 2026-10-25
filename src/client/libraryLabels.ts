import type {LibraryItem} from '../content/library';
// These saved curated checkpoints predate explicit coverage metadata. Do not infer
// truncation from stop count or partial remaster artwork: full source variants
// and naturally short services must remain unmarked.
const legacyTestSlices = new Set(['island-line', 'island-line-remastered', 'tsuen-wan', 'nyc-f', 'nyc-f-remastered']);
export function isShortenedTestRoute(route: LibraryItem): boolean {
 return route.presentation?.shortenedForTesting ?? legacyTestSlices.has(route.id);
}
/** Curated names stay compact; bulk source variants retain their distinguishing fields. */
export function libraryRouteLabel(route:LibraryItem):string{
 if(!route.id.startsWith('route-'))return route.title.split(' · ')[0];
 const parts=route.sourcePath.replace(/\\/g,'/').split('/');
 const qualifiers=parts.slice(0,-1).flatMap(part=>/^(?:NTT|SMEE)$/i.test(part)?[part]:[...part.matchAll(/\((\d{4})\)/g)].map(match=>match[1]));
 if(!qualifiers.length)return route.title;
 const variant=parts.at(-1)!.replace(/\.(?:csv|rw)$/i,'');
 return `${variant} · ${qualifiers.join(' · ')}`;
}

/** Editions are variants in one visible route group, with a compact remaster marker. */
export function libraryVariantLabel(item: LibraryItem, label = item.title): string {
 const remastered = item.edition === 'remastered' || (!item.edition && item.id.includes('remastered'));
 if (!remastered) return label;
 const name = label.replace(/\s*[—–-]\s*Remastered\b/i, '').replace(/^Remastered\s+/i, '');
 return `[Remastered] ${name}`;
}

/** City labels follow stable route-family identities, independent of visual themes. */
export function libraryFamilyCity(familyId: string): string | undefined {
 switch (familyId) {
  case 'island-line':
  case 'tsuen-wan':
  case 'kwun-tong':
  case 'tseung-kwan-o':
   return 'Hong Kong';
  case 'nyc-f':
   return 'New York';
  case 'piccadilly-line':
   return 'London';
  default:
   return undefined;
 }
}
