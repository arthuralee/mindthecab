import {it,expect,afterEach} from 'vitest';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import type {ContentLibrary} from '../src/content/library';
import {applyLibraryMetadata,type LibraryMetadata} from '../tools/content/libraryMetadata';
import {assertMetadataOnly,publishRemoteMetadata} from '../tools/hosting/catalog-metadata';
const roots:string[]=[];afterEach(()=>roots.splice(0).forEach(root=>rmSync(root,{recursive:true,force:true})));
const fixture=():ContentLibrary=>({schemaVersion:1,defaultLaunchId:'launch',packageVersions:{routes:{family:'same-version'},trains:{train:'same-train'}},routes:[{id:'unknown-route',familyId:'family',title:'Source title',sourcePath:'untouched/source.csv',availability:'supported'}],trains:[{id:'train',title:'Source train',sourcePath:'train-source',availability:'supported'}],launches:[{id:'launch',title:'Source launch',routeId:'unknown-route',trainId:'train',manifestUrl:'/content/routes/family/manifest.json',description:'Keep this',scenarioOverride:{serviceStops:[{id:'source-stop'}]} as any}]});
const metadata:LibraryMetadata={schemaVersion:1,routes:{'unknown-route':{title:'Authored route',presentation:{city:'Authored city',shortenedForTesting:false}}},trains:{train:{title:'Authored train'}}};
it('authors labels for unfamiliar content without changing source identities, operations or version pointers',()=>{
 const input=fixture(),before=JSON.stringify(input),next=applyLibraryMetadata(input,metadata);
 expect(next.routes[0].title).toBe('Authored route');expect(next.routes[0].sourcePath).toBe(input.routes[0].sourcePath);
 expect(next.routes[0].presentation?.city).toBe('Authored city');expect(next.launches[0].title).toBe('Authored route · Authored train');
 expect(next.launches[0].scenarioOverride).toEqual(input.launches[0].scenarioOverride);expect(next.packageVersions).toEqual(input.packageVersions);
 expect(()=>assertMetadataOnly(input,next)).not.toThrow();expect(JSON.stringify(input)).toBe(before);expect(applyLibraryMetadata(next,metadata)).toEqual(next);
});
it('rejects metadata attempting to alter identities, assets or operating fields',()=>{
 expect(()=>applyLibraryMetadata(fixture(),{...metadata,routes:{'unknown-route':{title:'X',id:'changed'} as any}})).toThrow('identity');
 expect(()=>applyLibraryMetadata(fixture(),{...metadata,routes:{'unknown-route':{title:'X',presentation:{previewImage:'/other.png'} as any}}})).toThrow('assets');
 const changed=fixture();changed.launches[0].routeId='other';expect(()=>assertMetadataOnly(fixture(),changed)).toThrow('non-label');
});
it('binds all retained F titles and announcement choices in authored data',()=>{
 const input=JSON.parse(readFileSync('public/content/catalog.json','utf8')) as ContentLibrary,next=applyLibraryMetadata(input),routes=next.routes.filter(route=>route.baseFamilyId==='nyc-f');
 expect(routes).toHaveLength(12);expect(new Set(routes.map(route=>route.title)).size).toBe(12);
 for(const route of routes){expect(route.title).toMatch(/ · (?:Local|Express) · /);expect(route.title).toContain(route.sourcePath.includes('/NTT/')?'Automatic announcements':'Manual announcements');expect(route.presentation?.city).toBe('New York');}
});
it('conditionally publishes only metadata, preserving remote content and rejecting concurrent catalog changes',async()=>{
 let bytes=Buffer.from(JSON.stringify(fixture())),etag='before',writes=0;
 const remote={readCatalog:async()=>({bytes,etag}),putCatalog:async(next:Uint8Array,expected:string|null)=>{if(expected!==etag)throw Error('conflict');bytes=Buffer.from(next);etag='after';writes++;}};
 const root=mkdtempSync(path.join(tmpdir(),'catalog-metadata-'));roots.push(root);const out=path.join(root,'evidence');
 const report=await publishRemoteMetadata(remote,out,metadata);expect(writes).toBe(1);expect(report.packageVersionsUnchanged).toBe(true);expect(JSON.parse(bytes.toString()).routes[0].title).toBe('Authored route');
 const stale={...remote,readCatalog:async()=>({bytes,etag:'stale'})},newer={...metadata,routes:{...metadata.routes,'unknown-route':{title:'Next authored title'}}};await expect(publishRemoteMetadata(stale,path.join(root,'conflict'),newer)).rejects.toThrow('conflict');expect(writes).toBe(1);
});
