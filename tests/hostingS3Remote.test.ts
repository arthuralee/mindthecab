import {afterEach, describe, expect, it, vi} from 'vitest';
import {createHash} from 'node:crypto';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Readable} from 'node:stream';
import {createR2Client, S3Remote} from '../tools/hosting/s3Remote';
import {publishPrepared, type UploadFile} from '../tools/hosting/publishCore';

type Reply = {status?: number; bytes?: Uint8Array | string; headers?: Record<string, string>; streamError?:boolean};
type Sent = {method: string; path: string; headers: Record<string, string>; body?: Uint8Array};
const missing: Reply = {status: 404, bytes: '<Error><Code>NoSuchKey</Code></Error>'};
const conflict: Reply = {status: 412, bytes: '<Error><Code>PreconditionFailed</Code></Error>'};
const cleanups: (() => void)[] = [];
afterEach(() => {for (const clean of cleanups.splice(0)) clean(); vi.restoreAllMocks();});

function fixture(replies: Reply[]) {
  const client = createR2Client('https://example.r2.cloudflarestorage.com', {accessKeyId: 'test-key', secretAccessKey: 'test-secret'});
  cleanups.push(() => client.destroy());
  const sent: Sent[] = [];
  // Exercise the real SDK serializer, signer and response/error parser without networking.
  vi.spyOn(client.config.requestHandler, 'handle').mockImplementation(async request => {
    sent.push(request as Sent);
    const reply = replies.shift();
    if (!reply) throw Error('Unexpected SDK request');
    const body=reply.streamError?Readable.from((async function*(){yield Buffer.from(reply.bytes??'partial');throw Object.assign(Error('aborted'),{code:'ECONNRESET'});})()):Readable.from([Buffer.from(reply.bytes ?? '')]);
    return {response: {statusCode: reply.status ?? 200, headers: reply.headers ?? {}, body}};
  });
  return {remote: new S3Remote(client, 'private-preview'), client, sent};
}

function upload(bytes = Buffer.from([11, 22, 33, 44])): UploadFile {
  const root = mkdtempSync(path.join(tmpdir(), 'hosting-sdk-test-'));
  cleanups.push(() => rmSync(root, {recursive: true, force: true}));
  const file = path.join(root, 'asset.br'); writeFileSync(file, bytes);
  return {key: 'content/packages/routes/island/v1/asset.json.br', path: file,
    sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, contentType: 'application/json', encoding: 'br'};
}

describe('R2 AWS SDK transport', () => {
  it('restarts interrupted response bodies with a fresh digest and retries catalog reads',async()=>{
    const f=fixture([{bytes:'partial',streamError:true},{bytes:'complete'},{bytes:'partial',streamError:true},{bytes:'catalog',headers:{etag:'"new"'}}]);
    expect(await f.remote.readFile('asset')).toEqual({sha256:createHash('sha256').update('complete').digest('hex'),size:8});
    expect(await f.remote.readCatalog()).toEqual({bytes:new TextEncoder().encode('catalog'),etag:'"new"'});
    expect(f.sent.map(request=>request.method)).toEqual(['GET','GET','GET','GET']);
  });
  it('stops after three interrupted body attempts',async()=>{
    const f=fixture(Array.from({length:3},()=>({streamError:true})));
    await expect(f.remote.readFile('asset')).rejects.toMatchObject({code:'ECONNRESET'});expect(f.sent).toHaveLength(3);
  });
  it('verifies raw encoded bytes and writes the catalog last with conditional headers', async () => {
    const file = upload(), raw = Buffer.from([11, 22, 33, 44]);
    const f = fixture([
      {bytes: 'old catalog', headers: {etag: '"opaque-etag"'}}, missing, {},
      {bytes: raw, headers: {'content-encoding': 'br'}}, {},
    ]);
    const before = await f.remote.readCatalog();
    expect(before.etag).toBe('"opaque-etag"');
    await publishPrepared(f.remote, before, [file], Buffer.from('new catalog'));
    expect(f.sent.map(request => request.method)).toEqual(['GET', 'GET', 'PUT', 'GET', 'PUT']);
    expect(f.sent[2].headers).toMatchObject({'if-none-match': '*', 'content-encoding': 'br', 'x-amz-meta-sha256': file.sha256});
    expect(Buffer.from(f.sent[2].body!)).toEqual(raw);
    expect(f.sent[4].headers).toMatchObject({'if-match': '"opaque-etag"', 'cache-control': 'no-store'});
    expect(f.sent[4].headers['if-none-match']).toBeUndefined();
    expect(f.sent[2].headers['x-amz-sdk-checksum-algorithm']).toBeUndefined();
    expect(await f.client.config.maxAttempts()).toBe(3);
  });

  it('creates a first catalog conditionally and confirms a lost-success response by readback', async () => {
    const f = fixture([conflict, {bytes: 'new', headers: {etag: '"new-etag"'}}]);
    await f.remote.putCatalog(Buffer.from('new'), null);
    expect(f.sent[0].headers['if-none-match']).toBe('*');
    expect(f.sent[0].headers['if-match']).toBeUndefined();
    expect(f.sent.map(request => request.method)).toEqual(['PUT', 'GET']);
  });

  it('propagates a conflicting catalog update without an unconditional retry', async () => {
    const f = fixture([conflict, {bytes: 'someone else', headers: {etag: '"other-etag"'}}]);
    await expect(f.remote.putCatalog(Buffer.from('new'), '"old-etag"')).rejects.toMatchObject({name: 'PreconditionFailed'});
    expect(f.sent.map(request => request.method)).toEqual(['PUT', 'GET']);
  });

  it('resumes identical objects and rejects different immutable bytes', async () => {
    const file = upload();
    const f = fixture([{bytes: Buffer.from([11, 22, 33, 44])}, {bytes: 'different'}]);
    await f.remote.putImmutable(file);
    await expect(f.remote.putImmutable(file)).rejects.toThrow('Existing immutable object differs');
    expect(f.sent.map(request => request.method)).toEqual(['GET', 'GET']);
  });

  it('accepts an identical concurrent create only after reading its bytes', async () => {
    const file = upload();
    const f = fixture([missing, conflict, {bytes: Buffer.from([11, 22, 33, 44])}]);
    await f.remote.putImmutable(file);
    expect(f.sent.map(request => request.method)).toEqual(['GET', 'PUT', 'GET']);
  });

  it('distinguishes a missing key from access failure or a missing bucket', async () => {
    const f = fixture([missing,
      {status: 403, bytes: '<Error><Code>AccessDenied</Code></Error>'},
      {status: 404, bytes: '<Error><Code>NoSuchBucket</Code></Error>'},
    ]);
    expect(await f.remote.readCatalog()).toEqual({bytes: null, etag: null});
    await expect(f.remote.readFile('asset')).rejects.toMatchObject({name: 'AccessDenied'});
    await expect(f.remote.readFile('asset')).rejects.toMatchObject({name: 'NoSuchBucket'});
  });
});
