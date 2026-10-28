import {GetObjectCommand, PutObjectCommand, S3Client, type GetObjectCommandOutput, type S3ClientConfig} from '@aws-sdk/client-s3';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {confirmCatalogWrite, type PublisherRemote, type RemoteCatalog, type UploadFile} from './publishCore';

export function createR2Client(endpoint: string, credentials: S3ClientConfig['credentials']) {
  return new S3Client({
    endpoint, region: 'auto', credentials, maxAttempts: 3,
    requestHandler: {connectionTimeout: 10_000, requestTimeout: 300_000, socketTimeout: 60_000, throwOnRequestTimeout: true},
    // Keep optional AWS checksum extensions off; publication verifies SHA-256 itself.
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

function errorStatus(error: unknown): number | undefined {
  return (error as {$metadata?: {httpStatusCode?: number}} | null)?.$metadata?.httpStatusCode;
}

/** S3-compatible transport for R2; credentials and SDK stay in this local Node tool. */
export class S3Remote implements PublisherRemote {
  constructor(private readonly client: S3Client, private readonly bucket: string) {}

  private async get(key: string) {
    try {
      return await this.client.send(new GetObjectCommand({Bucket: this.bucket, Key: key}));
    } catch (error) {
      // Do not turn an access failure or a missing bucket into a missing object.
      if ((error as {name?: string})?.name === 'NoSuchKey') return null;
      throw error;
    }
  }

  private async readObject<T>(key:string,consume:(object:GetObjectCommandOutput)=>Promise<T>):Promise<T|null>{
    for(let attempt=0;;attempt++){
      const object=await this.get(key);if(!object)return null;
      try{return await consume(object);}
      catch(error){
        // SDK request retries end at response headers; restart interrupted bodies too.
        const failure=error as {code?:string;name?:string};
        if(attempt>=2||!(['ECONNRESET','ETIMEDOUT','ERR_STREAM_PREMATURE_CLOSE'].includes(failure.code??'')||failure.name==='AbortError'))throw error;
        await delay(250*2**attempt);
      }
    }
  }

  async readFile(key: string) {
    return this.readObject(key,async object=>{
    if (!object.Body) throw Error(`Missing response body: ${key}`);
    const digest = createHash('sha256');
    let size = 0;
    const reader = object.Body.transformToWebStream().getReader();
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        digest.update(value); size += value.byteLength;
      }
    } finally { reader.releaseLock(); }
    return {sha256: digest.digest('hex'), size};
    });
  }

  async readCatalog(): Promise<RemoteCatalog> {
    return await this.readObject('content/catalog.json',async object=>{
    if (!object.Body) throw Error('Missing catalog response body.');
    const bytes = await object.Body.transformToByteArray();
    if (!object.ETag) throw Error('Remote catalog has no ETag for a conditional update.');
    return {bytes, etag: object.ETag};
    })??{bytes:null,etag:null};
  }

  async putImmutable(file: UploadFile) {
    const matches = (actual: Awaited<ReturnType<S3Remote['readFile']>>) => actual?.sha256 === file.sha256 && actual.size === file.size;
    const prior = await this.readFile(file.key);
    if (prior) {
      if (!matches(prior)) throw Error(`Existing immutable object differs: ${file.key}`);
      return;
    }
    // A byte buffer is replayable for SDK retries; concurrency remains bounded by the publisher.
    const body = await readFile(file.path);
    if (body.length !== file.size || createHash('sha256').update(body).digest('hex') !== file.sha256) {
      throw Error(`Staged upload changed: ${file.key}`);
    }
    try {
      await this.client.send(new PutObjectCommand({
        Bucket: this.bucket, Key: file.key, Body: body, ContentLength: body.length,
        ContentType: file.contentType, ContentEncoding: file.encoding,
        Metadata: {sha256: file.sha256}, IfNoneMatch: '*',
      }));
    } catch (error) {
      // A concurrent writer or a retried successful PUT may have created identical bytes.
      if (![409, 412].includes(errorStatus(error) ?? 0) || !matches(await this.readFile(file.key))) throw error;
    }
  }

  async putCatalog(bytes: Uint8Array, expectedEtag: string | null) {
    await confirmCatalogWrite(
      async () => { await this.client.send(new PutObjectCommand({
        Bucket: this.bucket, Key: 'content/catalog.json', Body: bytes,
        ContentType: 'application/json', CacheControl: 'no-store',
        ...(expectedEtag === null ? {IfNoneMatch: '*'} : {IfMatch: expectedEtag}),
      })); },
      async () => (await this.readCatalog()).bytes,
      bytes,
    );
  }
}
