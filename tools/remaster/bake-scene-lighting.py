"""Blender 4.5 offline diffuse transport bake and reflection capture for explicit saved glTF inputs.

Run with blender --background --factory-startup --python <this-file> -- <bake.json>.
No activation, renderer logic, source-file edits or route identity assumptions.
"""
import bpy, bmesh, json, sys, os, math, hashlib, struct
from pathlib import Path
from mathutils import Vector, Matrix
import numpy as np

config_path=Path(sys.argv[sys.argv.index('--')+1]).resolve()
cfg=json.loads(config_path.read_text()); lighting_mode=cfg.get('lightingMode','diffuse'); assert lighting_mode in ['diffuse','irradiance'], 'Invalid saved lighting mode'
out=Path(cfg['output']); out.mkdir(parents=True,exist_ok=False)
for item in cfg['scenes']:
    assert hashlib.sha256(Path(item['input']).read_bytes()).hexdigest()==item['inputSha256'], 'Changed bake input'
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene; scene.render.engine='CYCLES'; scene.cycles.samples=cfg['samples']
scene.cycles.max_bounces=8; scene.cycles.diffuse_bounces=4; scene.cycles.transparent_max_bounces=16
scene.cycles.use_denoising=True
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type='METAL'; prefs.get_devices()
    for device in prefs.devices: device.use=device.type=='METAL'
    if any(d.use for d in prefs.devices): scene.cycles.device='GPU'
except Exception as e: print('CPU fallback:',str(e),flush=True)
scene.world.use_nodes=True; scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.09,.105,.12,1)
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.07
scene.view_settings.view_transform='AgX'; scene.view_settings.look='AgX - Medium High Contrast'
scene.render.image_settings.file_format='PNG'; scene.render.image_settings.color_mode='RGBA'
scene.render.resolution_percentage=100

objects={}
for item in cfg['scenes']:
    bpy.ops.import_scene.gltf(filepath=item['input'],import_pack_images=False)
    prefix='s'+str(item['chunk'])+'-n'
    objects[item['chunk']]=[o for o in scene.objects if o.type=='MESH' and o.name.startswith(prefix)]
    # Bind original default-UV texture lookups before making a separate lightmap UV active.
    for obj in objects[item['chunk']]:
        obj.data=obj.data.copy()
        for material in obj.data.materials:
            if not material or not material.use_nodes: continue
            for node in list(material.node_tree.nodes):
                if node.type=='TEX_IMAGE' and not node.inputs['Vector'].is_linked:
                    uv=material.node_tree.nodes.new('ShaderNodeUVMap'); uv.uv_map=obj.data.uv_layers[0].name
                    material.node_tree.links.new(uv.outputs['UV'],node.inputs['Vector'])

def to_blender(v): return Vector((-v[0],-v[2],v[1]))
for i, f in enumerate(cfg['fixtures']):
    data=bpy.data.lights.new('authored area '+str(i),'AREA'); data.energy=f.get('energy',140); data.color=f['color']; data.shape='RECTANGLE'; data.size=f.get('size',[.16,2.5])[0]; data.size_y=f.get('size',[.16,2.5])[1]
    obj=bpy.data.objects.new(data.name,data); scene.collection.objects.link(obj); obj.location=to_blender(f['position'])
    # Area emitters point along local -Z, toward the floor in Blender's Z-up coordinates.
    obj.rotation_euler=to_blender(f['direction']).to_track_quat('-Z','Y').to_euler() if 'direction' in f else (0,0,0)

def material_id(material,chunk):
    prefix='s'+str(chunk)+'-m'; return int(material.name[len(prefix):].split('.')[0]) if material and material.name.startswith(prefix) else -1

def look(camera,position,direction,up=(0,1,0)):
    f=to_blender(direction).normalized(); u=to_blender(up).normalized(); r=f.cross(u).normalized(); u=r.cross(f).normalized()
    camera.location=to_blender(position); camera.rotation_euler=Matrix((r,u,-f)).transposed().to_euler()

cam_data=bpy.data.cameras.new('review camera'); cam=bpy.data.objects.new('review camera',cam_data); scene.collection.objects.link(cam); scene.camera=cam
cam_data.type='PERSP'; cam_data.lens_unit='FOV'; cam_data.angle=math.radians(45); cam_data.clip_end=150
look(cam,cfg['camera']['position'],cfg['camera']['forward']); scene.render.resolution_x=1200; scene.render.resolution_y=750
scene.render.filepath=str(out/'offline-reference.png'); bpy.ops.render.render(write_still=True)

results=[]
for item in cfg['scenes']:
    if not item['bake']: continue
    atlas_size=item.get('atlasSize',cfg['atlasSize']); assert isinstance(atlas_size,int) and 256<=atlas_size<=8192, 'Invalid chunk atlas size'
    chunk=item['chunk']; target=set(item['bakeMaterials']); dynamic=set(item['dynamicNodes']); selected=[]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects[chunk]:
        node=int(obj.name.split('-n')[1].split('.')[0])
        if node in dynamic or not any(material_id(m,chunk) in target for m in obj.data.materials): continue
        # Split a static bake proxy from the full scene. Non-target surfaces remain
        # in the lighting context but cannot consume atlas area or overwrite it.
        proxy=obj.copy(); proxy.data=obj.data.copy(); scene.collection.objects.link(proxy)
        mesh=bmesh.new(); mesh.from_mesh(proxy.data)
        bmesh.ops.delete(mesh,geom=[f for f in mesh.faces if material_id(proxy.data.materials[f.material_index],chunk) not in target],context='FACES')
        mesh.to_mesh(proxy.data);mesh.free()
        mesh=bmesh.new();mesh.from_mesh(obj.data)
        bmesh.ops.delete(mesh,geom=[f for f in mesh.faces if material_id(obj.data.materials[f.material_index],chunk) in target],context='FACES')
        mesh.to_mesh(obj.data);mesh.free()
        layer=proxy.data.uv_layers.new(name='BakedLighting');proxy.data.uv_layers.active=layer;layer.active_render=True
        proxy.select_set(True);selected.append(proxy)
    assert selected, 'No saved static surfaces selected'
    bpy.context.view_layer.objects.active=selected[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.151917,island_margin=.0003,area_weight=.2,correct_aspect=True,scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    meshes=[]
    for obj in selected:
        mesh=obj.data; mesh.calc_loop_triangles(); groups={}
        for tri in mesh.loop_triangles:
            material=material_id(mesh.materials[tri.material_index],chunk)
            if material not in target: continue
            g=groups.setdefault(material,{'material':material,'position':[],'normal':[],'uv0':[],'uv1':[],'uv2':[]})
            for loop_index in tri.loops:
                co=mesh.vertices[mesh.loops[loop_index].vertex_index].co; normal=mesh.corner_normals[loop_index].vector
                g['position'].append([co.x,co.z,-co.y]); g['normal'].append([normal.x,normal.z,-normal.y])
                for key,index in [('uv0',0),('uv1',1)]:
                    layer=mesh.uv_layers[index] if index<len(mesh.uv_layers) and mesh.uv_layers[index].name!='BakedLighting' else mesh.uv_layers[0]
                    u,v=layer.data[loop_index].uv; g[key].append([u,1-v])
                u,v=mesh.uv_layers['BakedLighting'].data[loop_index].uv; g['uv2'].append([u,1-v])
        meshes.append({'node':int(obj.name.split('-n')[1].split('.')[0]),'primitives':list(groups.values())})
    # Source double-sided sheets can face outward. Baking must evaluate the
    # interior side visible from the authored track references. Exported game
    # triangles/normals above remain untouched; only this offline proxy is flipped.
    references=[to_blender(p) for p in cfg['interiorReferences']]
    for obj in selected:
        mesh=bmesh.new();mesh.from_mesh(obj.data);flip=[]
        for face in mesh.faces:
            material=obj.data.materials[face.material_index]
            if material.use_backface_culling:continue
            center=obj.matrix_world@face.calc_center_median()
            reference=min(references,key=lambda p:(p-center).length_squared)
            normal=obj.matrix_world.to_3x3().inverted().transposed()@face.normal
            if normal.dot(reference-center)<0:flip.append(face)
        bmesh.ops.reverse_faces(mesh,faces=flip);mesh.to_mesh(obj.data);mesh.free()
        print('INTERIOR_FACES',chunk,obj.name,len(flip),flush=True)
    # Preserve per-node game attributes above, then bake a single joined proxy.
    # One atlas writer makes target lifetime explicit and avoids repeated object setup.
    bpy.context.view_layer.objects.active=selected[0]
    bpy.ops.object.join()
    joined=bpy.context.view_layer.objects.active
    joined.data.uv_layers.active=joined.data.uv_layers['BakedLighting']
    joined.data.uv_layers['BakedLighting'].active_render=True
    selected=[joined]
    image=bpy.data.images.new('diffuse transport '+str(chunk),width=atlas_size,height=atlas_size,alpha=False,float_buffer=True)
    image.colorspace_settings.name='Linear Rec.709'
    for obj in selected:
        for material in obj.data.materials:
            if not material: continue
            node=material.node_tree.nodes.new('ShaderNodeTexImage'); node.name='BAKE_TARGET'; node.image=image
            material.node_tree.nodes.active=node
    # Independently verify atlas retention with a white emission pass. Darkness in
    # a diffuse bake is legitimate for tunnel surfaces and cannot measure coverage.
    links=[]; nodes=[]
    for material in joined.data.materials:
        if not material or not material.use_nodes: continue
        tree=material.node_tree; output=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
        old=[(l.from_socket,l.to_socket) for l in output.inputs['Surface'].links]
        emission=tree.nodes.new('ShaderNodeEmission'); emission.inputs['Color'].default_value=(1,1,1,1)
        tree.links.new(emission.outputs[0],output.inputs['Surface']); links.append((tree,old)); nodes.append((tree,emission))
    samples=scene.cycles.samples; scene.cycles.samples=1
    bpy.ops.object.bake(type='EMIT',use_clear=True,margin=12,uv_layer='BakedLighting')
    mask=np.empty(atlas_size*atlas_size*4,dtype=np.float32); image.pixels.foreach_get(mask)
    mask=mask.reshape((atlas_size,atlas_size,4))[::-1,:,0]
    coverage=[]
    for original in meshes:
        values=[]
        for primitive in original['primitives']:
            uv=np.asarray(primitive['uv2'],dtype=np.float32).reshape((-1,3,2)).mean(axis=1)
            xy=np.clip((uv*atlas_size).astype(np.int32),0,atlas_size-1)
            values.extend(mask[xy[:,1],xy[:,0]].tolist())
        coverage.append(float(np.mean(np.asarray(values)>.5)) if values else 0)
    print('COVERAGE_FRACTIONS',coverage,flush=True)
    image.filepath_raw=str(out/('coverage-'+str(chunk)+'.png')); image.file_format='PNG'; image.save()
    assert all(v>.95 for v in coverage), 'Shared lightmap lost source surfaces: '+str(coverage)
    print('ATLAS_COVERAGE',chunk,min(coverage),len(meshes),flush=True)
    for tree,node in nodes: tree.nodes.remove(node)
    for tree,old in links:
        for a,b in old: tree.links.new(a,b)
    scene.cycles.samples=samples
    scene.render.bake.use_pass_direct=True; scene.render.bake.use_pass_indirect=True; scene.render.bake.use_pass_color=lighting_mode=='diffuse'
    scene.render.bake.margin=12; scene.render.bake.use_clear=True
    print('BAKING',chunk,len(selected),atlas_size,flush=True)
    bpy.ops.object.bake(type='DIFFUSE',use_clear=True,margin=12,uv_layer='BakedLighting')
    image.filepath_raw=str(out/('diffuse-'+str(chunk)+'.exr')); image.file_format='OPEN_EXR'; image.save()
    pixels=np.empty(atlas_size*atlas_size*4,dtype=np.float32); image.pixels.foreach_get(pixels)
    assert np.isfinite(pixels).all() and pixels.reshape((-1,4))[:,:3].max()>.001, 'Empty/non-finite diffuse bake'
    linear=pixels.reshape((-1,4))[:,:3]/cfg['radianceScale']; linear=np.clip(linear,0,1)
    encoded=np.where(linear<=.0031308,linear*12.92,1.055*np.power(linear,1/2.4)-.055)
    # Raw top-down sRGB byte payload; the assembly tool writes the authoritative PNG.
    raw=np.round(encoded.reshape((atlas_size,atlas_size,3))[::-1]*255).astype(np.uint8)
    raw.tofile(out/('diffuse-'+str(chunk)+'.rgb'))
    results.append({'chunk':chunk,'meshes':meshes,'size':atlas_size,**({'lightingMode':lighting_mode} if lighting_mode!='diffuse' else {}),'radianceScale':cfg['radianceScale'],'coverage':coverage})
    for material in bpy.data.materials:
        if material.use_nodes:
            for node in list(material.node_tree.nodes):
                if node.name.startswith('BAKE_TARGET'): material.node_tree.nodes.remove(node)
    bpy.data.images.remove(image)
    (out/('mesh-'+str(chunk)+'.json')).write_text(json.dumps(results[-1],separators=(',',':')))

# Capture raw HDR radiance in the engine's +X,-X,+Y,-Y,+Z,-Z cubemap convention.
faces=[([1,0,0],[0,1,0]),([-1,0,0],[0,1,0]),([0,1,0],[0,0,-1]),([0,-1,0],[0,0,1]),([0,0,1],[0,1,0]),([0,0,-1],[0,1,0])]
cam_data.angle=math.pi/2; scene.render.resolution_x=256; scene.render.resolution_y=256; scene.cycles.samples=max(32,cfg['samples']//2)
for i,(direction,up) in enumerate(faces):
    look(cam,cfg['camera']['position'],direction,up)
    scene.render.image_settings.file_format='OPEN_EXR';scene.render.image_settings.color_depth='32';scene.render.filepath=str(out/('probe-'+str(i)+'.exr'));bpy.ops.render.render(write_still=True)
    render=bpy.data.images.load(scene.render.filepath,check_existing=False); p=np.empty(256*256*4,dtype=np.float32); render.pixels.foreach_get(p)
    assert np.isfinite(p).all() and p.max()>.01, 'Empty/non-finite reflection capture'
    p.reshape((256,256,4))[::-1].astype('<f4').tofile(out/('probe-'+str(i)+'.rgba32f'))
    print('PROBE',i,flush=True)
summary={**({'lightingMode':lighting_mode} if lighting_mode!='diffuse' else {}),'bakeMethod':'joined-atlas-v1','coverage':[{ 'chunk':r['chunk'],'fractions':r['coverage']} for r in results],'blender':bpy.app.version_string,'samples':cfg['samples'],'bounces':scene.cycles.max_bounces,'device':scene.cycles.device,'chunks':[r['chunk'] for r in results],'atlasSize':cfg['atlasSize'],'chunkAtlasSizes':[{'chunk':r['chunk'],'size':r['size']} for r in results],'sourceConfigSha256':hashlib.sha256(config_path.read_bytes()).hexdigest()}
(out/'bake-report.json').write_text(json.dumps(summary,indent=2)+'\n')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'lighting-study.blend'))
print('BAKE_COMPLETE',str(out),flush=True)
