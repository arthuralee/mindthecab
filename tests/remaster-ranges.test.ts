import { describe,it,expect } from 'vitest';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { captureRangeOverride,validateRangeOverrides } from '../tools/remaster/overrides';
import { publishImmutable } from '../tools/remaster/immutable';
import type { ImportedService } from '../src/content/imported';
const service={placements:[{id:'p1',assetId:'wall',positionMeters:445},{id:'p2',assetId:'wall',positionMeters:600},{id:'p3',assetId:'wall',positionMeters:800}],assets:{wall:{sourceSha256:'mesh',dependencies:['tile']},tile:{sourceSha256:'texture',dependencies:[]},unrelated:{sourceSha256:'old',dependencies:[]}}} as unknown as ImportedService;
const capture=(s=service)=>[['a',390,534],['b',534,702],['c',702,870]].map(([id,start,end])=>captureRangeOverride(s,{id:String(id),startMeters:Number(start),endMeters:Number(end),resourceId:String(id)}));
const validate=(s:ImportedService,ranges=capture())=>validateRangeOverrides(s,ranges,['a','b','c']);
describe('reviewed range overlay',()=>{
 it('preserves upgraded mapping on unchanged import and unrelated source rebase',()=>{expect(validate(structuredClone(service))).toEqual([]);const rebase=structuredClone(service);rebase.assets.unrelated.sourceSha256='new';expect(validate(rebase)).toEqual([]);expect(capture()[0].targets.map(t=>t.id)).toEqual(['tile','wall']);});
 it('reports renamed/missing placements and changed source mesh or transitive texture',()=>{for(const mutate of [(s:ImportedService)=>{s.placements[0].id='renamed'},(s:ImportedService)=>{s.placements.shift()},(s:ImportedService)=>{s.assets.wall.sourceSha256='new'},(s:ImportedService)=>{s.assets.tile.sourceSha256='new'},(s:ImportedService)=>{delete s.assets.tile}]){const changed=structuredClone(service);mutate(changed);expect(validate(changed).length).toBeGreaterThan(0)}});
 it('rejects invalid bounds, overlaps, gaps and missing replacements',()=>{for(const mutate of [(r:ReturnType<typeof capture>)=>{r[0].startMeters=NaN},(r:ReturnType<typeof capture>)=>{r[1].startMeters=530},(r:ReturnType<typeof capture>)=>{r[1].startMeters=540},(r:ReturnType<typeof capture>)=>{r[2].endMeters=869},(r:ReturnType<typeof capture>)=>{r[0].resourceId='absent'}]){const ranges=capture();mutate(ranges);expect(validate(service,ranges).length).toBeGreaterThan(0)}});
 it('atomically selects only complete immutable output and rejects overwrite',async()=>{const root=await mkdtemp(join(tmpdir(),'mindthecab-publish-'));try{const files=new Map([['nested/a.bin',new Uint8Array([1,2])]]);await publishImmutable(root,'v1',files,'first');await publishImmutable(root,'v1',files,'first');await expect(publishImmutable(root,'v1',new Map([['nested/a.bin',new Uint8Array([3])]]),'changed')).rejects.toThrow('Refusing to overwrite');expect(await readFile(join(root,'manifest.json'),'utf8')).toBe('first');await publishImmutable(root,'v2',files,'second');expect(await readFile(join(root,'manifest.json'),'utf8')).toBe('second');expect([...await readFile(join(root,'v1/nested/a.bin'))]).toEqual([1,2]);}finally{await rm(root,{recursive:true,force:true})}});
});
