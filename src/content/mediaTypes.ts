/** Shared HTTP types for saved package files; source recording names are unrelated. */
export function contentTypeForPath(file: string): string {
  const extension = /\.[a-z0-9]+$/i.exec(file.split(/[?#]/, 1)[0])?.[0].toLowerCase();
  return ({
    '.json': 'application/json', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.svg': 'image/svg+xml', '.flac': 'audio/flac', '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.opus': 'audio/ogg',
    '.md': 'text/plain; charset=utf-8',
  } as Record<string, string>)[extension ?? ''] ?? 'application/octet-stream';
}
