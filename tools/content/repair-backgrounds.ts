import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {sourceBackgroundEvents} from '../../src/import/route';
import {backgroundAtDistance} from '../../src/content/background';

const hash = (bytes: Uint8Array|string) => createHash('sha256').update(bytes).digest('hex');
/** Mechanical repair of an already copied, private canonical tree; never mutates public. */
export function repairSavedBackgrounds(stagedPublicRoot: string, convertedRoot = path.resolve('reference-content/converted')) {
  const root = path.resolve(stagedPublicRoot);
  if (root === path.resolve('public')) throw Error('Background repair requires a private staged public tree');
  const read = (url: string) => JSON.parse(readFileSync(path.join(root,url),'utf8'));
  const catalog = read('/content/catalog.json');
  const report: {routeId:string;events:number;compatibilitySky:boolean}[] = [];
  const urls = new Set<string>(catalog.routes.filter((route:any)=>route.edition!=='remastered').map((route:any)=>route.manifestUrl));
  for (const manifestUrl of urls) {
    const manifest = read(manifestUrl);
    const save = (url:string, value:unknown) => {
      const bytes=JSON.stringify(value,null,2)+'\n'; writeFileSync(path.join(root,url),bytes);
      const pin=manifest.files.find((file:any)=>file.url===url); if(!pin)throw Error(`Missing existing pin ${url}`);
      pin.sha256=hash(bytes);pin.bytes=Buffer.byteLength(bytes);
    };
    let changed=false;
    for (const variant of Object.values(manifest.variants) as any[]) {
      const savedPath=path.join(convertedRoot,'routes',variant.id,'route.json');
      const irPath=path.join(convertedRoot,'routes',variant.id,'source-ir.json');
      if(!existsSync(savedPath)||!existsSync(irPath))continue;
      const saved=JSON.parse(readFileSync(savedPath,'utf8')), ir=JSON.parse(readFileSync(irPath,'utf8'));
      const service=read(variant.serviceUrl), n=saved.normalized;
      const events=sourceBackgroundEvents(ir.operations??ir.commands??[],n.objectDefinitions,service.geometry.at(-1).startMeters+service.geometry.at(-1).lengthMeters);
      if(!events.length)continue;
      const assets=Object.values(service.assets) as any[];
      let compatibilitySky=false;
      const bound=events.flatMap(event=>{
        let asset=assets.find(asset=>asset.kind==='texture'&&asset.sourcePath.replaceAll('\\','/').toLowerCase().endsWith('/'+event.path.replaceAll('\\','/').toLowerCase()));
        // Reuse the already published, pinned curated NYC compatibility image. This is
        // the exact known absent source reference; explicit black/night art stays intact.
        if(!asset&&manifest.id==='nyc-f'&&event.path.replaceAll('\\','/').toLowerCase()==='8thave/back_mt.bmp') {
          const original=read(manifest.variants['nyc-f'].serviceUrl);
          asset=Object.values(original.assets).find((asset:any)=>asset.sourceSha256==='91433531814ac31d27b35343de9c30edfec0a7b718b2934713dc1213c0261ae7');
          if(!asset)throw Error('Pinned existing NYC compatibility sky absent');
          const pin=manifest.files.find((file:any)=>file.url===asset.url), bytes=readFileSync(path.join(root,asset.url));
          if(!pin||hash(bytes)!==pin.sha256)throw Error('Pinned compatibility sky changed');
          service.assets[asset.id]=asset; compatibilitySky=true;
        }
        return asset?[{positionMeters:event.positionMeters,assetId:asset.id,sourceLine:event.sourceLine}]:[];
      });
      if(!bound.length)continue;
      service.backgroundEvents=bound;
      service.backgroundAssetId=backgroundAtDistance({backgroundEvents:bound},service.scenario.startPositionMeters);
      variant.presentation={...variant.presentation,sourceBackground:variant.presentation?.sourceBackground??{repeatX:6,keepAspectRatio:true}};
      const reason='Source background transitions restored by track chainage; explicit tunnel black preserved.'+(compatibilitySky?' Missing 8thAve/Back_Mt.bmp uses the already saved pinned OpenBVE Uchibo Back_Mt.png compatibility image (source SHA256 91433531814ac31d27b35343de9c30edfec0a7b718b2934713dc1213c0261ae7). This is an explicit best-effort substitute, not an original NYC sky.':'');
      service.report.overrides=service.report.overrides.filter((entry:any)=>entry.id!=='source-background-progression');
      service.report.overrides.push({id:'source-background-progression',reason,source:{file:ir.sourceFile,line:0}});
      save(variant.serviceUrl,service);
      if(variant.evidence?.['IMPORT-REPORT.md']) {
        const url=variant.evidence['IMPORT-REPORT.md'];let text=readFileSync(path.join(root,url),'utf8');
        text=text.replace(/\n## Source background recovery\n[\s\S]*$/,'');text+='\n## Source background recovery\n\n'+reason+'\n';
        const bytes=Buffer.from(text);writeFileSync(path.join(root,url),bytes);Object.assign(manifest.files.find((file:any)=>file.url===url),{sha256:hash(bytes),bytes:bytes.length});
      }
      if(variant.evidence?.['IMPORT-REPORT.json']) {const url=variant.evidence['IMPORT-REPORT.json'];const evidence=read(url);evidence.backgroundRecovery={events:bound,compatibilitySky,reason};save(url,evidence);}
      report.push({routeId:variant.id,events:bound.length,compatibilitySky});changed=true;
    }
    if(changed){manifest.buildId=hash(JSON.stringify(manifest.files));writeFileSync(path.join(root,manifestUrl),JSON.stringify(manifest,null,2)+'\n');}
  }
  return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){if(!process.argv[2])throw Error('Usage: repair-backgrounds.ts <private staged public root>');console.log(JSON.stringify(repairSavedBackgrounds(process.argv[2]),null,2));}
