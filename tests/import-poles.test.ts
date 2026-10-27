import {expect,it} from 'vitest';
import {importCsvRoute,tokenizeCsvRoute} from '../src/import/csvRoute';
import {mirrorStructure} from '../src/import/structureTransform';
import {parseB3d} from '../src/import/b3d';
const options={sourceFile:'route.csv',sourceSha256:'fixture',encoding:'utf-8',endMeters:175};
const head='With Structure\n.Rail(0) rail.csv\n.Ground(0) ground.csv\n.Pole(0;3).Load third-rail.csv\n.Pole(1;2) spanning.csv\nWith Track\n';
it('retains both pole structure indices and repeats on absolute native interval boundaries',()=>{
 const parsed=tokenizeCsvRoute(head+'25,.Pole 0;0;-1;50;3\n125,.PoleEnd 0');
 expect(parsed.declarations.find(d=>d.name==='pole:0')).toMatchObject({index:3,value:'third-rail.csv'});
 const route=importCsvRoute(head+'25,.Pole 0;0;-1;50;3\n125,.PoleEnd 0',options);
 expect(route.placements.filter(p=>p.assetId==='pole:0:3').map(p=>p.positionMeters)).toEqual([50,100]);
 expect(route.report.diagnostics.filter(d=>d.code==='UNSUPPORTED_COMMAND'||d.code==='UNSUPPORTED_DECLARATION')).toEqual([]);
});
it('carries pole attributes through termination/restart and mirrors only positive mode-zero locations',()=>{
 const route=importCsvRoute(head+'0,.Pole 0;0;-1;25;3\n25,.Pole 0;;1\n50,.PoleEnd 0\n75,.Pole 0\n100,.PoleEnd 0',options);
 expect(route.placements.filter(p=>p.assetId.startsWith('pole:')).map(p=>[p.positionMeters,p.assetId])).toEqual([[0,'pole:0:3'],[25,'pole:0:3-mirrored'],[75,'pole:0:3-mirrored']]);
 expect(route.objectDefinitions['pole:0:3-mirrored']).toEqual({path:'third-rail.csv',line:4,mirrorX:true});
});
it('follows secondary rails, shifts multi-rail modes by native 3.8m spacing, and omits inactive rails',()=>{
 const route=importCsvRoute(head+'0,.RailStart 1;4;2;0,.Pole 1;1;1;25;2\n50,.RailEnd 1',options);
 const poles=route.placements.filter(p=>p.assetId==='pole:1:2');
 expect(poles.map(p=>p.positionMeters)).toEqual([0,25]);
 expect(poles[0].position).toEqual({x:4-3.8,y:2,z:0});
});
it('rejects malformed pole intervals/indices rather than emitting invalid or guessed placements',()=>{
 expect(()=>importCsvRoute(head+'0,.Pole 0;0;-1;0;3',options)).toThrow(/invalid pole/);
 expect(()=>importCsvRoute(head+'0,.Pole 0;1.5;-1;25;3',options)).toThrow(/invalid pole/);
 expect(()=>importCsvRoute(head+'0,.Pole 0;0;NaN;25;3',options)).toThrow(/not finite/);
 expect(()=>tokenizeCsvRoute('With Structure\n.Rail(0;3) bad.csv')).toThrow(/unsupported multi-index/);
});
it('mirrors vertex positions, normals and face winding while retaining UV/material data',()=>{
 const meshes=parseB3d('[MeshBuilder]\nVertex 1,0,0,1,0,0\nVertex 2,0,0,1,0,0\nVertex 1,1,0,1,0,0\nFace 0,1,2');
 const material=meshes[0].faces[0].material,uv=[...meshes[0].vertices[0].uv];
 mirrorStructure(meshes);
 expect(meshes[0].vertices[0].position).toEqual([-1,0,0]);
 expect(meshes[0].vertices[0].normal).toEqual([-1,0,0]);
 expect(meshes[0].vertices[0].uv).toEqual(uv);
 expect(meshes[0].faces[0].indices).toEqual([2,1,0]);
 expect(meshes[0].faces[0].material).toBe(material);
});
