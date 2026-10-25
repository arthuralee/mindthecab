import {expect,it} from 'vitest';
import {importRwRoute} from '../src/import/route';
import {buildTrackBlocks} from '../src/import/track';
import {transformStructure} from '../src/import/structureTransform';
import {parseB3d} from '../src/import/b3d';
const options={sourceFile:'fixture.rw',sourceSha256:'fixture',encoding:'utf-8',endMeters:50};
it('applies source turn once at its block and carries the new heading forwards',()=>{
 const blocks=buildTrackBlocks([{radiusMeters:0,gradient:0,heightMeters:0,turnRatio:1},{radiusMeters:0,gradient:0,heightMeters:0}]);
 expect(blocks[0].entryHeadingRadians).toBeCloseTo(Math.PI/4);
 expect(blocks[1].entryHeadingRadians).toBeCloseTo(Math.PI/4);
 expect(blocks[1].position.x).toBeCloseTo(25/Math.sqrt(2));
 const route=importRwRoute('[Railway]\n0 @turn(1)\n25 @pitch(0)',options);
 expect(route.geometry[1].entryHeadingRadians).toBeCloseTo(Math.PI/4);
});
it('places platform and roof edges on both rails and stretches center and crack definitions',()=>{
 const declarations=['FormL','FormR','FormCL','FormCR','RoofL','RoofR','RoofCL','RoofCR','CrackL','CrackR'].map(kind=>`${kind}(1)=${kind}.b3d`).join('\n');
 const route=importRwRoute(`[Object]\n${declarations}\n[Railway]\n0 @rail(1,4,0) @form(0,1,1,1) @crack(0,1,1)\n25 @rail(1,6,0)`,options);
 const assets=route.placements.filter(p=>p.kind==='wall').map(p=>p.assetId);
 expect(assets).toContain('formr:1');expect(assets).toContain('forml:1');expect(assets).toContain('roofr:1');expect(assets).toContain('roofl:1');
 expect(Object.values(route.objectDefinitions).filter(d=>d.lateralTransform).map(d=>d.lateralTransform)).toEqual(Array(3).fill({nearMeters:4,farMeters:6}));
 expect(route.placements.find(p=>p.assetId==='forml:1')!.position.x).toBe(4);
 expect(route.report.diagnostics.some(d=>d.code==='UNSUPPORTED_COMMAND')).toBe(false);
});
it('deforms every source vertex across the reference quad using near and far rail separation',()=>{
 const meshes=parseB3d('[MeshBuilder]\nVertex 1,0,0\nVertex 2,0,0\nVertex 1,0,25\nVertex 2,0,25\nVertex 1.5,0,12.5\nFace 0,1,3,2');
 transformStructure(meshes,{nearMeters:6,farMeters:8});
 expect(meshes[0].vertices.map(v=>v.position[0])).toEqual([1,5,1,7,3.5]);
});
it('retains legacy native signal clear aspects and forced station departure holds',()=>{
 const route=importRwRoute('[Railway]\n0 @station(A,,,1,ATS)\n5 @stop(0)\n20 @signal(-2,,2.125,2.5)',options);
 expect(route.routeSignals?.[0]).toMatchObject({clearAspect:4,positionMeters:20,departureStopId:route.serviceStops[0].id});
 expect(route.report.diagnostics.some(d=>d.code==='SOURCE_NATIVE_SIGNAL_PRESENTATION')).toBe(true);
});
