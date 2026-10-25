/** Compare runtime diagnostics with canonical, hash-pinned glTF material declarations. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const signalTargets=new Map([
 ['mesh-370d07fff74acf695b1c--departure-signal-state0','mesh-370d07fff74acf695b1c'],
 ['mesh-a50c1a46ec77338ba1e8--departure-signal-state2','mesh-a50c1a46ec77338ba1e8'],
]);
const signature=material=>JSON.stringify({name:material.name,unlit:material.unlit,alpha:material.alpha,environment:material.environment});
export async function verifyDepartureMaterials(report,readUrl){
 const catalog=JSON.parse(await readUrl('/content/catalog.json'));
 const familyFor=async id=>{
  const route=catalog.routes.find(route=>route.id===id);assert.ok(route,`Missing route ${id}`);
  const family=JSON.parse(await readUrl(route.manifestUrl));
  assert.equal(family.schemaVersion,2);assert.equal(family.kind,'route');
  const pins=new Map(family.files.map(file=>[file.url,file]));
  const pinnedJson=async url=>{
   const pin=pins.get(url);assert.ok(pin,`Unpinned material-check resource ${url}`);
   const bytes=Buffer.from(await readUrl(url));assert.equal(bytes.length,pin.bytes);
   assert.equal(createHash('sha256').update(bytes).digest('hex'),pin.sha256,`Changed material-check resource ${url}`);
   return JSON.parse(bytes.toString());
  };
  return {family,pinnedJson,service:await pinnedJson(family.variants[id].serviceUrl)};
 };
 const candidate=await familyFor('nyc-f-remastered'),source=await familyFor('nyc-f');
 assert.equal(report.routeId,'nyc-f-remastered');
 assert.ok(report.buildId.startsWith(candidate.family.buildId+'/'),'Runtime must use the checked candidate family');
 const expectedIds=Object.values(candidate.service.assets).filter(asset=>asset.materialMode==='pbr').map(asset=>asset.id).sort();
 assert.deepEqual([...report.world.pbrAssetIds].sort(),expectedIds,'Every saved PBR asset must be loaded exactly once');
 const expected=[],signals=[];let authoredMaterialCount=0,preservedSignalMaterialCount=0;
 for(const id of expectedIds){
  const asset=candidate.service.assets[id],gltf=await candidate.pinnedJson(asset.url);
  let preserved=0;
  if(signalTargets.has(id)){
   const target=source.service.assets[signalTargets.get(id)];assert.ok(target);
   assert.equal(asset.sourcePath,target.sourcePath);assert.equal(asset.sourceSha256,target.sourceSha256);
   const original=await source.pinnedJson(target.url);preserved=original.materials.length;
   assert.deepEqual(gltf.materials.slice(0,preserved),original.materials,`Changed original signal materials ${id}`);
   assert.ok(gltf.materials.length>preserved,`Missing authored housing ${id}`);
   signals.push({id,sourceUrl:target.url,sourceMaterialCount:preserved});
  }
  for(const [index,material] of gltf.materials.entries()){
   const unlit=!!material.extensions?.KHR_materials_unlit,alpha=material.pbrMetallicRoughness?.baseColorFactor?.[3]??1;
   if(index<preserved)preservedSignalMaterialCount++;
   else {
    authoredMaterialCount++;
    assert.equal(unlit,false,`Authored material must be lit: ${id}/${index}`);
    // Some source-bound scenery retains pinned alpha-cutout textures. It must remain lit
    // with unit alpha; arbitrary blended/translucent authored materials are disallowed.
    assert.ok(['OPAQUE','MASK'].includes(material.alphaMode??'OPAQUE'),`Unexpected authored blending: ${id}/${index}`);
    assert.equal(alpha,1,`Authored material alpha changed: ${id}/${index}`);
    if(signalTargets.has(id)){assert.equal(material.alphaMode??'OPAQUE','OPAQUE');assert.equal(material.extras?.surfaceRole,'append-only-signal-casing');}
   }
   expected.push(signature({name:material.name??`material${index}`,unlit,alpha,environment:true}));
  }
 }
 assert.equal(signals.length,signalTargets.size,'Both source signal states must retain their material prefixes');
 assert.deepEqual(report.world.savedPbrMaterials.map(signature).sort(),expected.sort(),'Runtime materials must match the pinned authored and retained source declarations');
 return {familyBuildId:candidate.family.buildId,materialCount:expected.length,authoredMaterialCount,preservedSignalMaterialCount,signals};
}
