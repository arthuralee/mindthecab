export interface UploadFile { key: string; path: string; sha256: string; size: number; contentType: string; encoding?: string }
export interface RemoteCatalog { bytes: Uint8Array | null; etag: string | null }
export interface PublisherRemote {
  readCatalog(): Promise<RemoteCatalog>;
  putImmutable(file: UploadFile): Promise<void>;
  readFile(key: string): Promise<{sha256: string; size: number} | null>;
  putCatalog(bytes: Uint8Array, expectedEtag: string | null): Promise<void>;
}
export async function publishPrepared(remote: PublisherRemote, before: RemoteCatalog, files: UploadFile[], catalog: Uint8Array, preCommit: () => Promise<void> = async () => {}, concurrency = 4) {
  let cursor = 0;
  const workers = Array.from({length: Math.min(concurrency, files.length)}, async () => {
    while (cursor < files.length) {
      const file = files[cursor++];
      await remote.putImmutable(file);
      const actual = await remote.readFile(file.key);
      if (!actual) throw new Error(`Uploaded file missing: ${file.key}`);
      if (actual.sha256 !== file.sha256 || actual.size !== file.size) throw new Error(`Uploaded file digest mismatch: ${file.key}`);
    }
  });
  await Promise.all(workers);
  await preCommit();
  await remote.putCatalog(catalog, before.etag);
  return before;
}
