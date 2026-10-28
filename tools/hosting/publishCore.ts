import {createHash} from 'node:crypto';
export interface UploadFile { key: string; path: string; sha256: string; size: number; contentType: string; encoding?: string }
export interface RemoteCatalog { bytes: Uint8Array | null; etag: string | null }
export function assertCatalogSnapshot(catalog:RemoteCatalog,expectedSha256?:string){
  if(expectedSha256&&(!catalog.bytes||createHash('sha256').update(catalog.bytes).digest('hex')!==expectedSha256))throw Error('Remote catalog changed since publication review; no objects uploaded.');
}
export interface PublisherRemote {
  readCatalog(): Promise<RemoteCatalog>;
  putImmutable(file: UploadFile): Promise<void>;
  readFile(key: string): Promise<{sha256: string; size: number} | null>;
  putCatalog(bytes: Uint8Array, expectedEtag: string | null): Promise<void>;
}
/** A lost PUT response is ambiguous; read back exact bytes without issuing another write. */
export async function confirmCatalogWrite(write: () => Promise<void>, read: () => Promise<Uint8Array | null>, expected: Uint8Array) {
  try { await write(); }
  catch (error) {
    try {const actual = await read(); if (actual && Buffer.from(actual).equals(Buffer.from(expected))) return;}
    catch { /* Preserve the original write error. */ }
    throw error;
  }
}
export async function publishPrepared(remote: PublisherRemote, before: RemoteCatalog, files: UploadFile[], catalog: Uint8Array, preCommit: () => Promise<void> = async () => {}, concurrency = 4, progress?: (verified:number,total:number)=>void) {
  let cursor = 0, verified=0;
  const workers = Array.from({length: Math.min(concurrency, files.length)}, async () => {
    while (cursor < files.length) {
      const file = files[cursor++];
      try {
        await remote.putImmutable(file);
        const actual = await remote.readFile(file.key);
        if (!actual) throw new Error(`Uploaded file missing: ${file.key}`);
        if (actual.sha256 !== file.sha256 || actual.size !== file.size) throw new Error(`Uploaded file digest mismatch: ${file.key}`);
        progress?.(++verified,files.length);
      } catch(error) {throw new Error(`Package object failed ${file.key}: ${String(error)}`,{cause:error});}
    }
  });
  await Promise.all(workers);
  await preCommit();
  await remote.putCatalog(catalog, before.etag);
  return before;
}
