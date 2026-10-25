/** Source filenames may supply titles, but their formats are not player-facing names. */
export function displayName(value: string): string {
  return value.replace(/\.(?:rw|csv)\b/gi, '');
}
