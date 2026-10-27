/** Content authors supply display text; the client does not interpret source filenames. */
export function displayName(value: string): string {
  return value;
}

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
