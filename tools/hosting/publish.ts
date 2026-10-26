import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {brotliCompressSync, constants} from 'node:zlib';
import {cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import type {ContentLibrary, LibraryLaunch, LibraryItem} from '../../src/content/library';
import {resolveLibraryLaunch, withCompatibleRemasteredTrains} from '../../src/content/library';
import {verifyCanonicalContent} from '../content/verify';
import {publishPrepared, type PublisherRemote, type RemoteCatalog, type UploadFile} from './publishCore';

const exec = promisify(execFile);
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const contentType = (file: string) => /\.(json|gltf)$/.test(file) ? 'application/json' : /\.png$/.test(file) ? 'image/png' : /\.jpe?g$/.test(file) ? 'image/jpeg' : /\.webp$/.test(file) ? 'image/webp' : /\.ogg$/.test(file) ? 'audio/ogg' : /\.wav$/.test(file) ? 'audio/wav' : 'application/octet-stream';
function filesIn(root: string): string[] {
  const result: string[] = [];
  const visit = (dir: string) => {for (const name of readdirSync(dir)) { const file = path.join(dir, name), info = lstatSync(file); if (info.isSymbolicLink()) throw Error(`Symlink in package: ${file}`); if (info.isDirectory()) visit(file); else if (info.isFile()) result.push(file); else throw Error(`Unsupported package entry: ${file}`); }};
  visit(root); return result.sort();
}
function parseArgs(args: string[]) {
  const selected: string[] = []; let all = false, dryRun = false, publicRoot = path.resolve('public');
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--all') all = true;
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--launch' && args[index + 1]) selected.push(args[++index]);
    else if (arg === '--public-root' && args[index + 1]) publicRoot = path.resolve(args[++index]);
    else throw Error(`Unknown or incomplete option: ${arg}`);
  }
  if (all === !!selected.length) throw Error('Choose --all or one or more --launch IDs.');
  return {selected, all, dryRun, publicRoot};
}
function selection(catalog: ContentLibrary, ids: string[], all: boolean) {
  const launches = all ? catalog.launches : ids.map(id => resolveLibraryLaunch(catalog, id));
  if (new Set(launches.map(item => item.id)).size !== launches.length) throw Error('Duplicate launch selection.');
  for (const launch of launches) if (!launch.routeManifestUrl || !launch.trainManifestUrl || !launch.routeFamilyId || !launch.trainFamilyId) throw Error(`Launch requires canonical family packages: ${launch.id}`);
  const routeIds = new Set(launches.map(item => item.routeId)), trainIds = new Set(launches.map(item => item.trainId));
  const routes = catalog.routes.filter(item => routeIds.has(item.id));
  const trains = catalog.trains.filter(item => trainIds.has(item.id));
  if (routes.length !== routeIds.size || trains.length !== trainIds.size) throw Error('Selected launch is missing a catalog owner.');
  const families = [...new Set(launches.flatMap(item => [item.routeManifestUrl!, item.trainManifestUrl!]))];
  for (const url of families) if (!/^\/content\/(routes|trains)\/[a-z0-9][a-z0-9-]*\/manifest\.json$/.test(url)) throw Error(`Unsafe family URL: ${url}`);
  return {launches, routes, trains, families};
}
function validatePreviews(items: LibraryItem[], stagedRoot: string) {
  for (const item of items) {
    const url = item.presentation?.previewImage;
    if (!url) continue;
    const match = /^\/content\/routes\/([a-z0-9][a-z0-9-]*)\//.exec(url);
    if (!match || match[1] !== item.familyId) throw Error(`Preview escapes selected route family: ${url}`);
    const owner = JSON.parse(readFileSync(path.join(stagedRoot, 'content/routes', match[1], 'manifest.json'), 'utf8'));
    const pin = owner.files.find((file: {url: string}) => file.url === url);
    if (!pin) throw Error(`Unpinned catalog preview: ${url}`);
    const bytes = readFileSync(path.join(stagedRoot, url));
    if (bytes.length !== pin.bytes || hash(bytes) !== pin.sha256) throw Error(`Catalog preview digest mismatch: ${url}`);
  }
}
function stage(publicRoot: string, source: ContentLibrary, selected: ReturnType<typeof selection>) {
  const root = mkdtempSync(path.join(tmpdir(), 'mtr-hosting-stage-'));
  mkdirSync(path.join(root, 'content'), {recursive: true});
  for (const url of selected.families) {
    const folder = path.dirname(url.slice(1));
    cpSync(path.join(publicRoot, folder), path.join(root, folder), {recursive: true, errorOnExist: true, force: false});
  }
  const stagedCatalog: ContentLibrary = {...source, routes: selected.routes, trains: selected.trains, launches: selected.launches,
    defaultLaunchId: selected.launches.some(item => item.id === source.defaultLaunchId) ? source.defaultLaunchId : selected.launches[0].id};
  writeFileSync(path.join(root, 'content/catalog.json'), json(stagedCatalog));
  const result = verifyCanonicalContent(root);
  validatePreviews(selected.routes, root);
  // Detect a concurrent author replacing any saved package or catalog while staging.
  for (const url of selected.families) {
    const folder = path.dirname(url.slice(1));
    for (const staged of filesIn(path.join(root, folder))) {
      const sourceFile = path.join(publicRoot, path.relative(root, staged));
      const copy = readFileSync(staged), live = readFileSync(sourceFile);
      if (copy.length !== live.length || hash(copy) !== hash(live)) throw Error(`Saved package changed while staging: ${sourceFile}`);
    }
  }
  return {root, stagedCatalog, result};
}
class AwsRemote implements PublisherRemote {
  constructor(readonly endpoint: string, readonly bucket: string, readonly scratch: string) {}
  async aws(...args: string[]) {
    try {const result = await exec('aws', ['--no-cli-pager', '--endpoint-url', this.endpoint, '--region', 'auto', 's3api', ...args, '--output', 'json'], {maxBuffer: 8 * 1024 * 1024}); return result.stdout ? JSON.parse(result.stdout) : {};}
    catch (error) {throw new Error(`AWS CLI ${args[0]} failed: ${String((error as {stderr?: string}).stderr ?? error)}`);}
  }
  private async optionalHead(key: string) {try {return await this.aws('head-object', '--bucket', this.bucket, '--key', key);} catch (error) {if (/404|Not Found|NoSuchKey/.test(String(error))) return null; throw error;}}
  async readFile(key: string) {
    if (!await this.optionalHead(key)) return null;
    const file = path.join(this.scratch, 'read-' + hash(Buffer.from(key)).slice(0, 20));
    await this.aws('get-object', '--bucket', this.bucket, '--key', key, file);
    const bytes = readFileSync(file);
    return {sha256: hash(bytes), size: bytes.length};
  }
  async readCatalog(): Promise<RemoteCatalog> {
    const head = await this.optionalHead('content/catalog.json');
    if (!head) return {bytes: null, etag: null};
    const file = path.join(this.scratch, 'remote-catalog-before.json');
    const downloaded = await this.aws('get-object', '--bucket', this.bucket, '--key', 'content/catalog.json', file);
    return {bytes: readFileSync(file), etag: downloaded.ETag};
  }
  async putImmutable(file: UploadFile) {
    const prior = await this.readFile(file.key);
    if (prior) {if (prior.sha256 !== file.sha256 || prior.size !== file.size) throw Error(`Existing immutable object differs: ${file.key}`); return;}
    const args = ['put-object', '--bucket', this.bucket, '--key', file.key, '--body', file.path, '--content-type', file.contentType, '--metadata', `sha256=${file.sha256}`, '--if-none-match', '*'];
    if (file.encoding) args.push('--content-encoding', file.encoding);
    try {await this.aws(...args);} catch (error) {
      // A concurrent publisher may have uploaded the exact same immutable bytes.
      if (!/PreconditionFailed|412|ConditionalRequestConflict|409/.test(String(error))) throw error;
      const actual = await this.readFile(file.key);
      if (!actual || actual.sha256 !== file.sha256 || actual.size !== file.size) throw error;
    }
  }
  async putCatalog(bytes: Uint8Array, expectedEtag: string | null) {
    const file = path.join(this.scratch, 'catalog-next.json'); writeFileSync(file, bytes);
    const args = ['put-object', '--bucket', this.bucket, '--key', 'content/catalog.json', '--body', file, '--content-type', 'application/json', '--cache-control', 'no-store'];
    if (expectedEtag) args.push('--if-match', expectedEtag); else args.push('--if-none-match', '*');
    await this.aws(...args);
  }
}
function mergeCatalog(remote: ContentLibrary | null, selected: ReturnType<typeof selection>, local: ContentLibrary, all: boolean): ContentLibrary {
  if (all || !remote) return {...local, routes: selected.routes, trains: selected.trains, launches: selected.launches,
    defaultLaunchId: selected.launches.some(item => item.id === local.defaultLaunchId) ? local.defaultLaunchId : selected.launches[0].id};
  const merge = <T extends {id: string}>(old: T[], update: T[]) => [...old.filter(item => !update.some(next => next.id === item.id)), ...update];
  const active = new Set(withCompatibleRemasteredTrains(local).launches.map(item => item.id));
  const launches = merge(remote.launches.filter(item => active.has(item.id)), selected.launches);
  const routeIds = new Set(launches.map(item => item.routeId)), trainIds = new Set(launches.map(item => item.trainId));
  const routes = merge(remote.routes.filter(item => routeIds.has(item.id)), selected.routes);
  const trains = merge(remote.trains.filter(item => trainIds.has(item.id)), selected.trains);
  return {...remote, routes, trains, launches,
    defaultLaunchId: launches.some(item => item.id === remote.defaultLaunchId) ? remote.defaultLaunchId : launches[0].id};
}
async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceBytes = readFileSync(path.join(options.publicRoot, 'content/catalog.json'));
  const source = JSON.parse(sourceBytes.toString()) as ContentLibrary;
  const selected = selection(source, options.selected, options.all);
  const staged = stage(options.publicRoot, source, selected);
  if (hash(readFileSync(path.join(options.publicRoot, 'content/catalog.json'))) !== hash(sourceBytes)) throw Error('Saved catalog changed while staging.');
  const versions: NonNullable<ContentLibrary['packageVersions']> = {routes: {}, trains: {}};
  const upload: UploadFile[] = [];
  for (const manifestUrl of selected.families) {
    const [, , kind, family] = manifestUrl.split('/');
    const folder = path.dirname(manifestUrl.slice(1));
    const familyFiles = filesIn(path.join(staged.root, folder));
    const fingerprint = createHash('sha256');
    for (const file of familyFiles) fingerprint.update(path.relative(path.join(staged.root, folder), file).split(path.sep).join('/') + '\0' + hash(readFileSync(file)) + '\n');
    const version = `v-${fingerprint.digest('hex').slice(0, 20)}`;
    versions[kind as 'routes' | 'trains'][family] = version;
    for (const file of familyFiles) {
      const tail = path.relative(path.join(staged.root, folder), file).split(path.sep).join('/');
      const key = `content/packages/${kind}/${family}/${version}/${tail}`;
      const bytes = readFileSync(file);
      upload.push({key, path: file, sha256: hash(bytes), size: bytes.length, contentType: contentType(file)});
      if (bytes.length > 65536 && /\.(json|gltf)$/.test(file)) {
        const compressed = brotliCompressSync(bytes, {params: {[constants.BROTLI_PARAM_QUALITY]: 5}});
        const sidecar = path.join(staged.root, 'compressed', kind, family, version, tail + '.br');
        mkdirSync(path.dirname(sidecar), {recursive: true}); writeFileSync(sidecar, compressed);
        upload.push({key: key + '.br', path: sidecar, sha256: hash(compressed), size: compressed.length, contentType: contentType(file), encoding: 'br'});
      }
    }
  }
  if (options.dryRun) {console.log(JSON.stringify({dryRun: true, stagedAt: staged.root, verification: staged.result, launches: selected.launches.map(item => item.id), versions, uploadFiles: upload.length, uploadBytes: upload.reduce((n, file) => n + file.size, 0)}, null, 2)); return;}
  const endpoint = process.env.R2_ENDPOINT, bucket = process.env.R2_BUCKET;
  if (!endpoint || !/^https:\/\/[a-z0-9-]+\.r2\.cloudflarestorage\.com$/.test(endpoint) || !bucket || !/^[a-z0-9][a-z0-9-]*$/.test(bucket)) throw Error('Set R2_ENDPOINT and R2_BUCKET for the private bucket.');
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) throw Error('Set R2 S3 credentials in AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.');
  const help = await exec('aws', ['s3api', 'put-object', 'help'], {maxBuffer: 8 * 1024 * 1024});
  if (!help.stdout.includes('--if-match') || !help.stdout.includes('--if-none-match')) throw Error('AWS CLI must support conditional put-object (--if-match and --if-none-match).');
  const remote = new AwsRemote(endpoint, bucket, staged.root);
  const before = await remote.readCatalog();
  const old = before.bytes ? JSON.parse(Buffer.from(before.bytes).toString()) as ContentLibrary : null;
  if (old && old.schemaVersion !== 1) throw Error('Remote catalog schema is unsupported.');
  const target = mergeCatalog(old, selected, source, options.all);
  target.packageVersions = {routes: {...(!options.all ? old?.packageVersions?.routes : {}), ...versions.routes}, trains: {...(!options.all ? old?.packageVersions?.trains : {}), ...versions.trains}};
  for (const launch of target.launches) {resolveLibraryLaunch(target, launch.id); if (!target.packageVersions.routes[launch.routeFamilyId!] || !target.packageVersions.trains[launch.trainFamilyId!]) throw Error(`Remote catalog lacks a package version for ${launch.id}`);}
  const next = json(target);
  await publishPrepared(remote, before, upload, next, async () => {
    if (hash(readFileSync(path.join(options.publicRoot, 'content/catalog.json'))) !== hash(sourceBytes)) throw Error('Saved catalog changed during upload; catalog not updated.');
    for (const url of selected.families) if (hash(readFileSync(path.join(options.publicRoot, url))) !== hash(readFileSync(path.join(staged.root, url)))) throw Error(`Saved manifest changed during upload: ${url}`);
  });
  writeFileSync(path.join(staged.root, 'publish-log.json'), json({publishedAt: new Date().toISOString(), previousCatalogEtag: before.etag, previousCatalogSha256: before.bytes ? hash(before.bytes) : null, catalogSha256: hash(next), verification: staged.result, versions, uploadedFiles: upload.length}));
  console.log(JSON.stringify({published: true, stagedAt: staged.root, catalogSha256: hash(next), versions, uploadedFiles: upload.length}, null, 2));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch(error => {console.error(String(error)); process.exitCode = 1;});
