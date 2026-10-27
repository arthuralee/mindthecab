import type {LibraryItem} from '../content/library';
import {displayName} from './displayNames';
// These saved curated checkpoints predate explicit coverage metadata. Do not infer
// truncation from stop count or partial remaster artwork: full source variants
// and naturally short services must remain unmarked.
const legacyTestSlices = new Set(['island-line', 'island-line-remastered', 'tsuen-wan', 'nyc-f', 'nyc-f-remastered']);
export function isShortenedTestRoute(route: LibraryItem): boolean {
 return route.presentation?.shortenedForTesting ?? legacyTestSlices.has(route.id);
}
function fullFRouteLabel(variant: string): string {
 const match = /^F \[(CI|KH) To 179 - (.+)\]$/.exec(variant);
 if (!match) return variant;
 const start = match[1] === 'CI' ? 'Coney Island–Stillwell Avenue' : 'Kings Highway';
 const local = /^Culver LCL - /.test(match[2]) && / - Hillside LCL$/.test(match[2]);
 const express = /^Culver EXP - /.test(match[2]) && !/ - Hillside LCL$/.test(match[2]);
 if (local || express) return `F · ${start} → 179th Street · ${local ? 'Local' : 'Express'}${match[2].includes('6 Av-53rd St') ? ' · via 53rd Street' : ''}`;
 const pattern = match[2]
  .replace(/\bLCL & EXP\b/g, 'Local then Express')
  .replace(/\bLCL\b/g, 'Local')
  .replace(/\bEXP\b/g, 'Express')
  .replace(/\b6 Av-53rd St\b/g, 'Sixth Avenue / 53rd Street')
  .replace(/\b6 Av\b/g, 'Sixth Avenue')
  .replace(/ - /g, ' · ');
 return `F · ${start} → 179th Street · ${pattern}`;
}
/** Curated names stay compact; bulk source variants retain their distinguishing fields. */
export function libraryRouteLabel(route:LibraryItem):string{
 if(!route.id.startsWith('route-'))return displayName(route.title.split(' · ')[0]);
 const parts=route.sourcePath.replace(/\\/g,'/').split('/');
 const qualifiers=parts.slice(0,-1).flatMap(part=>/^NTT$/i.test(part)?['Automatic announcements']:/^SMEE$/i.test(part)?['Manual announcements']:[...part.matchAll(/\((\d{4})\)/g)].map(match=>match[1]));
 if(!qualifiers.length)return displayName(route.title);
 const sourceVariant=displayName(parts.at(-1)!);
 const variant=parts.some(part=>/^NYCT-F\b/.test(part))?fullFRouteLabel(sourceVariant):sourceVariant;
 return `${variant} · ${qualifiers.join(' · ')}`;
}

/** Editions are variants in one visible route group, with a compact remaster marker. */
export function libraryVariantLabel(item: LibraryItem, label = item.title): string {
 label = displayName(label);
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
