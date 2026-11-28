import {createHash} from 'node:crypto';
import {brotliCompressSync, constants} from 'node:zlib';
import {cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import type {ContentLibrary, LibraryLaunch, LibraryItem} from '../../src/content/library';
import {resolveLibraryLaunch} from '../../src/content/library';
import {verifyCanonicalContent} from '../content/verify';
import {assertCatalogSnapshot,publishPrepared, type UploadFile} from './publishCore';
import {createR2Client, S3Remote} from './s3Remote';
import {assertRetainedFamilyVariants, mergeCatalog} from './publisherCatalog';
import {applyLibraryMetadata} from '../content/libraryMetadata';
import {applyFServiceSelection,pruneRetiredFOwner} from '../content/fServiceSelection';
import {applyPiccadillyRouteSelection} from '../content/piccadillyRouteSelection';
import {assertAppliedAnnouncementCorrections} from '../content/author-announcement-corrections';
import {assertPiccadillyCardPublication} from '../content/piccadilly-card-announcements';
import {contentTypeForPath as contentType} from '../../src/content/mediaTypes';
import {assertFlacPublicationReviewed} from '../content/flac-delivery';
import {buildPlayableDelivery} from '../content/playable-delivery';

const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
function filesIn(root: string): string[] {
  const result: string[] = [];
  const visit = (dir: string) => {for (const name of readdirSync(dir)) { const file = path.join(dir, name), info = lstatSync(file); if (info.isSymbolicLink()) throw Error(`Symlink in package: ${file}`); if (info.isDirectory()) visit(file); else if (info.isFile()) result.push(file); else throw Error(`Unsupported package entry: ${file}`); }};
  visit(root); return result.sort();
}
function parseArgs(args: string[]) {
  const selected: string[] = []; let all = false, dryRun = false, concurrency = 4, publicRoot = path.resolve('public'), audioCache=path.resolve('reference-content/audio-delivery/cache'),expectedCatalogSha256:string|undefined;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--all') all = true;
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--launch' && args[index + 1]) selected.push(args[++index]);
    else if (arg === '--public-root' && args[index + 1]) publicRoot = path.resolve(args[++index]);
    else if (arg === '--audio-cache' && args[index + 1]) audioCache = path.resolve(args[++index]);
    else if (arg === '--expected-catalog-sha256' && /^[a-f0-9]{64}$/.test(args[index + 1]??'')) expectedCatalogSha256=args[++index];
    else if (arg === '--concurrency' && args[index + 1]) {
      concurrency = Number(args[++index]);
      if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16) throw Error('Upload concurrency must be an integer from 1 to 16.');
    }
    else throw Error(`Unknown or incomplete option: ${arg}`);
  }
  if (all === !!selected.length) throw Error('Choose --all or one or more --launch IDs.');
  return {selected, all, dryRun, publicRoot, concurrency,audioCache,expectedCatalogSha256};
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
export function stage(publicRoot: string, source: ContentLibrary, selected: ReturnType<typeof selection>) {
  const root = mkdtempSync(path.join(tmpdir(), 'mtr-hosting-stage-'));
  mkdirSync(path.join(root, 'content'), {recursive: true});
  for (const url of selected.families) {
    const folder = path.dirname(url.slice(1));
    cpSync(path.join(publicRoot, folder), path.join(root, folder), {recursive: true, errorOnExist: true, force: false});
  }
  const stagedCatalog: ContentLibrary = {...source, routes: selected.routes, trains: selected.trains, launches: selected.launches,
    defaultLaunchId: selected.launches.some(item => item.id === source.defaultLaunchId) ? source.defaultLaunchId : selected.launches[0]?.id??''};
  writeFileSync(path.join(root, 'content/catalog.json'), json(stagedCatalog));
  // Compare the complete source copy before pruning intentionally changes the stage.
  const sourceManifestHashes = new Map(selected.families.map(url=>[url,hash(readFileSync(path.join(publicRoot,url)))]));
  for (const url of selected.families) {
    const folder=path.dirname(url.slice(1));
    for(const file of filesIn(path.join(root,folder)))if(hash(readFileSync(file))!==hash(readFileSync(path.join(publicRoot,path.relative(root,file)))))throw Error('Saved package changed while staging: '+file);
  }
  const pruning=pruneRetiredFOwner(root,source);
  const result = verifyCanonicalContent(root);
  validatePreviews(selected.routes, root);
  // Detect a concurrent author replacing any saved package or catalog while staging.
  for (const url of selected.families) {
    const folder = path.dirname(url.slice(1));
    for (const staged of filesIn(path.join(root, folder))) {
      const sourceFile = path.join(publicRoot, path.relative(root, staged));
      const isPrunedMetadata=pruning&&url==='/content/routes/nyc-f-remastered/manifest.json'&&['manifest.json','IMPORT-REPORT.json','IMPORT-REPORT.md','REMASTER.md'].includes(path.basename(staged))&&path.dirname(staged)===path.join(root,folder);
      if (!isPrunedMetadata){const copy=readFileSync(staged),live=readFileSync(sourceFile);if(copy.length!==live.length||hash(copy)!==hash(live))throw Error(`Saved package changed while staging: ${sourceFile}`);}
    }
  }
  for(const[url,digest]of sourceManifestHashes)if(hash(readFileSync(path.join(publicRoot,url)))!==digest)throw Error('Saved manifest changed while staging: '+url);
  return {root, stagedCatalog, result, sourceManifestHashes, pruning};
}
/** Final transport build after source reconciliation, repairs and retirement pruning. */
export function prepareHostedDelivery(staged:ReturnType<typeof stage>,cacheRoot:string,options:Parameters<typeof buildPlayableDelivery>[3]={}){
  const parent=mkdtempSync(path.join(tmpdir(),'mtr-hosting-delivery-')),root=path.join(parent,'public');
  const delivery=buildPlayableDelivery(staged.root,root,cacheRoot,options);
  return {...staged,root,result:delivery.verification,audioDelivery:delivery.audioDelivery,geometryDelivery:delivery.geometryDelivery};
}
async function main() {
  const options = parseArgs(process.argv.slice(2));
  if(!options.dryRun)assertFlacPublicationReviewed(path.resolve('content/audio-delivery-review.json'));
  const sourceBytes = readFileSync(path.join(options.publicRoot, 'content/catalog.json'));
  const source = applyLibraryMetadata(applyPiccadillyRouteSelection(applyFServiceSelection(JSON.parse(sourceBytes.toString()) as ContentLibrary)));
  const selected = selection(source, options.selected, options.all);
  const masters = stage(options.publicRoot, source, selected);
  if(!options.dryRun)assertPiccadillyCardPublication(masters.root);
  const staged = prepareHostedDelivery(masters,options.audioCache);
  assertAppliedAnnouncementCorrections(staged.root,path.resolve('content/f-automatic-announcement-corrections.json'));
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
      if (/\.(json|gltf)$/.test(file)) {
        const compressed = brotliCompressSync(bytes, {params: {[constants.BROTLI_PARAM_QUALITY]: 5}});
        const sidecar = path.join(staged.root, 'compressed', kind, family, version, tail + '.br');
        mkdirSync(path.dirname(sidecar), {recursive: true}); writeFileSync(sidecar, compressed);
        upload.push({key: key + '.br', path: sidecar, sha256: hash(compressed), size: compressed.length, contentType: contentType(file), encoding: 'br'});
      }
    }
  }
  if (options.dryRun) {console.log(JSON.stringify({dryRun: true, stagedAt: staged.root, verification: staged.result,audioDelivery:staged.audioDelivery,geometryDelivery:staged.geometryDelivery, launches: selected.launches.map(item => item.id), versions, uploadFiles: upload.length, uploadBytes: upload.reduce((n, file) => n + file.size, 0)}, null, 2)); return;}
  const endpoint = process.env.R2_ENDPOINT, bucket = process.env.R2_BUCKET;
  if (!endpoint || !/^https:\/\/[a-z0-9-]+\.r2\.cloudflarestorage\.com$/.test(endpoint) || !bucket || !/^[a-z0-9][a-z0-9-]*$/.test(bucket)) throw Error('Set R2_ENDPOINT and R2_BUCKET for the private bucket.');
  if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) throw Error('Set R2 S3 credentials in AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY.');
  const client = createR2Client(endpoint, {accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY});
  try {
    const remote = new S3Remote(client, bucket);
    const before = await remote.readCatalog();
    assertCatalogSnapshot(before,options.expectedCatalogSha256);
    if (before.bytes) writeFileSync(path.join(staged.root, 'remote-catalog-before.json'), before.bytes);
    const old = before.bytes ? JSON.parse(Buffer.from(before.bytes).toString()) as ContentLibrary : null;
    if (old && old.schemaVersion !== 1) throw Error('Remote catalog schema is unsupported.');
    const target = applyPiccadillyRouteSelection(applyFServiceSelection(mergeCatalog(old, selected, source, options.all)));
    const changed = selected.families.map(url => {
      const [, , kind, family] = url.split('/');
      const owner = JSON.parse(readFileSync(path.join(staged.root, url), 'utf8'));
      return {kind: kind as 'routes' | 'trains', family, variants: owner.schemaVersion === 2 ? Object.keys(owner.variants) : [owner.id]};
    });
    assertRetainedFamilyVariants(target, changed);
    validatePreviews(target.routes.filter(item => changed.some(owner => owner.kind === 'routes' && owner.family === item.familyId)), staged.root);
    target.packageVersions = {routes: {...(!options.all ? target.packageVersions?.routes : {}), ...versions.routes}, trains: {...(!options.all ? target.packageVersions?.trains : {}), ...versions.trains}};
    for (const launch of target.launches) {resolveLibraryLaunch(target, launch.id); if (!target.packageVersions.routes[launch.routeFamilyId!] || !target.packageVersions.trains[launch.trainFamilyId!]) throw Error(`Remote catalog lacks a package version for ${launch.id}`);}
    const next = json(target);
    writeFileSync(path.join(staged.root, 'catalog-next.json'), next);
    await publishPrepared(remote, before, upload, next, async () => {
      if (hash(readFileSync(path.join(options.publicRoot, 'content/catalog.json'))) !== hash(sourceBytes)) throw Error('Saved catalog changed during upload; catalog not updated.');
      for (const [url,digest] of staged.sourceManifestHashes) if (hash(readFileSync(path.join(options.publicRoot, url))) !== digest) throw Error(`Saved manifest changed during upload: ${url}`);
    }, options.concurrency,(verified,total)=>{if(verified%500===0||verified===total)console.log(JSON.stringify({verifiedObjects:verified,totalObjects:total}));});
    writeFileSync(path.join(staged.root, 'publish-log.json'), json({publishedAt: new Date().toISOString(), previousCatalogEtag: before.etag, previousCatalogSha256: before.bytes ? hash(before.bytes) : null, catalogSha256: hash(next), verification: staged.result, versions, uploadedFiles: upload.length}));
    console.log(JSON.stringify({published: true, stagedAt: staged.root, catalogSha256: hash(next), versions, uploadedFiles: upload.length}, null, 2));
  } finally { client.destroy(); }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch(error => {console.error(String(error)); process.exitCode = 1;});
