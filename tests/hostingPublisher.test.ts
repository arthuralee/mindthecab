import {describe, expect, it} from 'vitest';
import {createHash} from 'node:crypto';
import {assertCatalogSnapshot,confirmCatalogWrite, publishPrepared, type UploadFile, type PublisherRemote} from '../tools/hosting/publishCore';

const bytes = (value: string) => new TextEncoder().encode(value);
const files: UploadFile[] = [{key: 'content/packages/routes/island/v1/manifest.json', path: '/tmp/manifest', sha256: 'good', size: 8, contentType: 'application/json'}];
function fixture() {
  const events: string[] = [], stored = new Map<string, {sha256: string; size: number}>(); let catalog: Uint8Array = bytes('old'), etag = 'one';
  const remote: PublisherRemote = {
    readCatalog: async () => ({bytes: catalog, etag}),
    putImmutable: async file => {events.push('upload'); stored.set(file.key, {sha256: file.sha256, size: file.size});},
    readFile: async key => {events.push('verify'); return stored.get(key) ?? null;},
    putCatalog: async (next, expected) => {events.push('catalog'); if (expected !== etag) throw new Error('conflict'); catalog = next; etag = 'two';},
  };
  return {remote, events, stored, get catalog() {return new TextDecoder().decode(catalog);}, conflict() {etag = 'other';}};
}
describe('hosted publisher ordering', () => {
  it('requires the reviewed remote catalog before starting a snapshot-bound publication', async () => {
    const f=fixture(),before=await f.remote.readCatalog(),digest=createHash('sha256').update(before.bytes!).digest('hex');
    expect(()=>assertCatalogSnapshot(before,digest)).not.toThrow();
    expect(()=>assertCatalogSnapshot({...before,bytes:bytes('changed')},digest)).toThrow('Remote catalog changed');
    expect(()=>assertCatalogSnapshot({bytes:null,etag:null},digest)).toThrow('Remote catalog changed');
    expect(()=>assertCatalogSnapshot(before)).not.toThrow();expect(f.events).toEqual([]);
  });
  it('verifies uploaded bytes before updating the catalog', async () => {
    const f = fixture();
    await publishPrepared(f.remote, await f.remote.readCatalog(), files, bytes('new'));
    expect(f.events).toEqual(['upload', 'verify', 'catalog']); expect(f.catalog).toBe('new');
  });
  it('leaves the catalog alone when verification fails', async () => {
    const f = fixture();
    f.remote.readFile = async () => ({sha256: 'wrong', size: 8});
    await expect(publishPrepared(f.remote, await f.remote.readCatalog(), files, bytes('new'))).rejects.toThrow('digest mismatch');
    expect(f.catalog).toBe('old'); expect(f.events).not.toContain('catalog');
  });
  it('rejects a concurrent catalog change', async () => {
    const f = fixture();
    const put = f.remote.putImmutable; f.remote.putImmutable = async file => {await put(file); f.conflict();};
    await expect(publishPrepared(f.remote, await f.remote.readCatalog(), files, bytes('new'))).rejects.toThrow('conflict');
    expect(f.catalog).toBe('old');
  });
  it('resolves an ambiguous catalog PUT only when exact intended bytes are visible', async () => {
    const expected = bytes('new');
    await expect(confirmCatalogWrite(async () => {throw Error('lost response');}, async () => expected, expected)).resolves.toBeUndefined();
    await expect(confirmCatalogWrite(async () => {throw Error('conflict');}, async () => bytes('other'), expected)).rejects.toThrow('conflict');
  });
});
