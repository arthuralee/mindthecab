import type {LibraryItem} from '../content/library';

/** Content identities and source paths are opaque to the presentation layer. */
export function isShortenedTestRoute(route: LibraryItem): boolean {
 return route.presentation?.shortenedForTesting === true;
}
export function libraryRouteLabel(route: LibraryItem): string {
 return route.title;
}
/** Edition information is displayed separately from authored titles. */
export function libraryVariantLabel(item: LibraryItem, label = item.title): string {
 return label;
}
