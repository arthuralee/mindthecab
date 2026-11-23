"""Prepare a pinned textured OBJ scan as a bounded, ground-centered glTF prop.
Run: blender --background --factory-startup --disable-autoexec --python-exit-code 1
 --python tools/authored/prepare-scanned-prop.py -- <plan.json> <source-root> <fresh-output>
Source textures and UVs are retained; simplification and map limits are explicit in the plan.
"""
import bpy, sys, json, hashlib, math
from pathlib import Path
from mathutils import Vector
import numpy as np

plan_path, source_path, output_path = sys.argv[sys.argv.index('--')+1:]
plan_path=Path(plan_path).resolve(); source=Path(source_path).resolve(); out=Path(output_path).resolve()
cfg=json.loads(plan_path.read_text()); assert cfg['schemaVersion']==1
assert math.isfinite(cfg['metersPerUnit']) and cfg['metersPerUnit']>0, 'Invalid source units'
assert math.isfinite(cfg['headingDegrees']), 'Invalid source orientation'
assert isinstance(cfg['targetTriangles'],int) and 512<=cfg['targetTriangles']<=2000000, 'Invalid geometry budget'
assert isinstance(cfg['textureMaxSize'],int) and 256<=cfg['textureMaxSize']<=4096, 'Invalid map budget'
assert not out.exists(), 'Fresh output directory required'
def pinned(item):
    name=item['file']; relative=Path(name)
    assert not relative.is_absolute() and all(p not in ('','..','.') for p in relative.parts), 'Unsafe source path'
    target=source
    for part in relative.parts:
        target=target/part; assert not target.is_symlink(), 'Symlink source'
    data=target.read_bytes(); assert len(data)==item['bytes'] and hashlib.sha256(data).hexdigest()==item['sha256'], 'Changed scan input '+name
    return target
inputs={key:pinned(value) for key,value in cfg['inputs'].items()}
out.mkdir()
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
# Material libraries are replaced by the plan's pinned PBR maps. Do not let OBJ
# mtllib/usemtl directives pull unpinned files from outside the source graph.
geometry=out/'_geometry-input.obj'
with inputs['geometry'].open() as original, geometry.open('w') as clean:
    for line in original:
        if not line.lstrip().startswith(('mtllib ','usemtl ')): clean.write(line)
bpy.ops.wm.obj_import(filepath=str(geometry),forward_axis='Y',up_axis='Z')
geometry.unlink()
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']; assert len(objects)==1, 'Review multi-object scan'
obj=objects[0]; bpy.context.view_layer.objects.active=obj; obj.select_set(True)
bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
mesh=obj.data; assert len(mesh.uv_layers), 'Photographic UVs required'
original_faces=len(mesh.polygons); original_vertices=len(mesh.vertices)
# Align only the horizontal principal axis. Front direction remains an explicit review decision.
co=np.empty(len(mesh.vertices)*3,dtype=np.float32); mesh.vertices.foreach_get('co',co); co=co.reshape((-1,3))
eigenvalues,eigenvectors=np.linalg.eigh(np.cov(co[:,:2],rowvar=False)); axis=eigenvectors[:,np.argmax(eigenvalues)]
angle=math.pi/2-math.atan2(axis[1],axis[0])+math.radians(cfg['headingDegrees'])
obj.rotation_euler.z=angle; obj.scale=(cfg['metersPerUnit'],)*3
bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
points=[obj.matrix_world@Vector(v) for v in obj.bound_box]
lo=Vector(tuple(min(v[i] for v in points) for i in range(3))); hi=Vector(tuple(max(v[i] for v in points) for i in range(3)))
obj.location=(-(lo.x+hi.x)/2,-(lo.y+hi.y)/2,-lo.z)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
modifier=obj.modifiers.new('Saved scan reduction','DECIMATE'); modifier.ratio=min(1,cfg['targetTriangles']/original_faces); modifier.use_collapse_triangulate=True
bpy.ops.object.modifier_apply(modifier=modifier.name)
mesh=obj.data
for poly in mesh.polygons: poly.use_smooth=True
material=bpy.data.materials.new('Photographic scan PBR'); material.use_nodes=True
nodes=material.node_tree.nodes; links=material.node_tree.links; shader=nodes.get('Principled BSDF')
mesh.materials.clear(); mesh.materials.append(material)
map_report=[]
def texture(role,colorspace):
    image=bpy.data.images.load(str(inputs[role]),check_existing=False); image.colorspace_settings.name=colorspace
    original=list(image.size); limit=cfg['textureMaxSize']; ratio=min(1,limit/max(original))
    if ratio<1:image.scale(max(1,round(original[0]*ratio)),max(1,round(original[1]*ratio)))
    image.filepath_raw=str(out/(role+'.png')); image.file_format='PNG'; image.save()
    node=nodes.new('ShaderNodeTexImage'); node.image=image; node.label=role
    map_report.append({'role':role,'originalDimensions':original,'dimensions':list(image.size)})
    return node
base=texture('baseColor','sRGB'); links.new(base.outputs['Color'],shader.inputs['Base Color'])
for role,socket in [('metallic','Metallic'),('roughness','Roughness')]:
    t=texture(role,'Non-Color'); links.new(t.outputs['Color'],shader.inputs[socket])
normal=texture('normal','Non-Color'); n=nodes.new('ShaderNodeNormalMap'); links.new(normal.outputs['Color'],n.inputs['Color']); links.new(n.outputs['Normal'],shader.inputs['Normal'])
# glTF's occlusion map is bound explicitly after export; it does not modify photographic color pixels.
texture('occlusion','Non-Color')
shader.inputs['Coat Weight'].default_value=cfg.get('clearcoat',0)
shader.inputs['Coat Roughness'].default_value=.16
bpy.ops.export_scene.gltf(filepath=str(out/'model.gltf'),export_format='GLTF_SEPARATE',use_selection=True,export_texcoords=True,export_normals=True,export_tangents=True,export_materials='EXPORT',export_image_format='AUTO',export_yup=True)
# Reuse exported albedo UVs for the source AO map. Every map keeps its original UV envelope.
g=json.loads((out/'model.gltf').read_text()); i=len(g.setdefault('images',[])); g['images'].append({'uri':'occlusion.png'}); t=len(g.setdefault('textures',[])); g['textures'].append({'source':i}); g['materials'][0]['occlusionTexture']={'index':t,'strength':1}
(out/'model.gltf').write_text(json.dumps(g,indent=2)+'\n')
triangles=sum(len(poly.vertices)-2 for poly in mesh.polygons)
assert triangles<=cfg['targetTriangles']*1.05, 'Scan reduction exceeded budget'
assert mesh.uv_layers and len(mesh.vertices)>0, 'Lost textured scan geometry'
files=[]
for file in sorted(out.iterdir()):
    if file.is_file():
        b=file.read_bytes();files.append({'name':file.name,'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest()})
report={'schemaVersion':1,'source':cfg['source'],'inputs':cfg['inputs'],'materialTreatment':'OBJ material libraries ignored; source PBR maps bound explicitly from verified plan inputs','planSha256':hashlib.sha256(plan_path.read_bytes()).hexdigest(),'toolSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'blender':bpy.app.version_string,'originalVertices':original_vertices,'originalTriangles':original_faces,'vertices':len(mesh.vertices),'triangles':triangles,'principalAxisRadians':angle,'metersPerUnit':cfg['metersPerUnit'],'textureMaps':map_report,'files':files,'status':'single-prop-visual-study-awaiting-review'}
(out/'preparation.json').write_text(json.dumps(report,indent=2)+'\n'); print(json.dumps(report),flush=True)
