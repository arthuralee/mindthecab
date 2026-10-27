import type {LibraryItem} from '../content/library';

/** Content identities and source paths are opaque to the presentation layer. */
export function isShortenedTestRoute(route: LibraryItem): boolean {
 return route.presentation?.shortenedForTesting === true;
}
export function libraryRouteLabel(route: LibraryItem): string {
 return route.title;
}
/** Edition decoration is shared UI, independent of any package or naming convention. */
export function libraryVariantLabel(item: LibraryItem, label = item.title): string {
 return item.edition === 'remastered' ? `[Remastered] ${label}` : label;
}
