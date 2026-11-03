"""Inspect and freeze explicitly pinned FBX figures for saved, static scenery.

Run Blender --background --factory-startup --disable-autoexec --python-exit-code 1
--python <this-file> -- <input-pins.json> <fresh-output> [--inspect].
All poses and geometry are prepared offline; this tool never publishes content.
"""
import bpy, sys, json, hashlib, math, argparse
from pathlib import Path
from mathutils import Vector, Matrix, Quaternion

parser=argparse.ArgumentParser();parser.add_argument('pins');parser.add_argument('output');parser.add_argument('--inspect',action='store_true');parser.add_argument('--triangles',type=int,default=2400)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
assert 500<=args.triangles<=10000,'Invalid triangle budget'
pin_file=Path(args.pins).resolve(); root=pin_file.parent; output=Path(args.output).resolve()
assert not output.exists(), 'Use a fresh output directory'
output.mkdir(parents=True)
pins=json.loads(pin_file.read_text()); models=[];frozen=[]

def rotate_world(arm,bone,rotation):
    world=arm.matrix_world@bone.matrix;head=world.translation.copy()
    bone.matrix=arm.matrix_world.inverted()@Matrix.Translation(head)@rotation.to_matrix().to_4x4()@Matrix.Translation(-head)@world
    bpy.context.view_layer.update()

def aim(arm,bone,child,direction):
    start=arm.matrix_world@bone.head;end=arm.matrix_world@child.head
    rotate_world(arm,bone,(end-start).normalized().rotation_difference(direction.normalized()))

def freeze(pin):
    arm=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE');source=next(o for o in bpy.context.scene.objects if o.type=='MESH')
    assert len([o for o in bpy.context.scene.objects if o.type=='MESH'])==1,'Select an explicit source mesh before authoring'
    pb=arm.pose.bones;original={b.name:b.matrix_basis.copy() for b in pb}
    required=['Bip01 '+side+' '+part for side in ['L','R'] for part in ['UpperArm','Forearm','Hand']]+['Bip01 Head']
    assert all(name in pb for name in required),'Review incompatible skeleton'
    left=((arm.matrix_world@pb['Bip01 L UpperArm'].head)-(arm.matrix_world@pb['Bip01 R UpperArm'].head));left.z=0;left.normalize()
    up=Vector((0,0,1));forward=left.cross(up).normalized()
    textures={}
    for material in source.data.materials:
        assert material and material.name.rsplit('_',1)[-1] in ['body','head','opacity'],'Review source material region'
        region=material.name.rsplit('_',1)[-1]
        matches=[p for p in pins['files'] if p['name']==pin['name'] and Path(p['file']).name==material.name+'_color.tga'];assert len(matches)==1
        image=bpy.data.images.load(str(root/matches[0]['file']),check_existing=False)
        assert image.size[0]>0 and len(image.pixels)>0,'Cannot decode pinned figure texture'
        image.filepath_raw=str(output/(pin['name']+'-'+region+'.png'));image.file_format='PNG';image.save()
        data=Path(image.filepath_raw).read_bytes()
        textures[region]={'file':Path(image.filepath_raw).name,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'sourceSha256':matches[0]['sha256']}
    for pose in range(2):
        for b in pb:b.matrix_basis=original[b.name].copy()
        bpy.context.view_layer.update()
        for side,sign in [('L',1),('R',-1)]:
            aim(arm,pb['Bip01 '+side+' UpperArm'],pb['Bip01 '+side+' Forearm'],left*(sign*.10)+forward*.06-up)
            aim(arm,pb['Bip01 '+side+' Forearm'],pb['Bip01 '+side+' Hand'],left*(sign*.04)+forward*(.24 if pose and side=='R' else .10)-up)
        rotate_world(arm,pb['Bip01 Head'],Quaternion(up,math.radians(-12 if pose==0 else 18)))
        deps=bpy.context.evaluated_depsgraph_get();mesh=bpy.data.meshes.new_from_object(source.evaluated_get(deps),preserve_all_data_layers=True,depsgraph=deps)
        obj=bpy.data.objects.new('static proxy',mesh);bpy.context.scene.collection.objects.link(obj);obj.matrix_world=source.matrix_world.copy()
        bpy.context.view_layer.objects.active=obj;obj.select_set(True)
        triangles=sum(len(f.vertices)-2 for f in mesh.polygons);decimate=obj.modifiers.new('explicit static budget','DECIMATE');decimate.ratio=min(1,args.triangles/triangles);decimate.use_collapse_triangulate=True
        result=bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()),preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get());result.calc_loop_triangles()
        positions=[obj.matrix_world@v.co for v in result.vertices];low=min(v.z for v in positions);high=max(v.z for v in positions);height=high-low
        feet=[v for v in positions if v.z<low+height*.04];center=sum(feet,Vector())/len(feet);center.z=low
        normal_matrix=obj.matrix_world.to_3x3().inverted().transposed();groups={};lookups={}
        for tri in result.loop_triangles:
            region=result.materials[tri.material_index].name.rsplit('_',1)[-1]
            group=groups.setdefault(region,{'region':region,'position':[],'normal':[],'uv':[],'indices':[]});lookup=lookups.setdefault(region,{})
            for loop in tri.loops:
                world=positions[result.loops[loop].vertex_index]-center;normal=(normal_matrix@result.corner_normals[loop].vector).normalized();uv=result.uv_layers[0].data[loop].uv
                p=[world.dot(left)/height,world.z/height,world.dot(forward)/height];n=[normal.dot(left),normal.z,normal.dot(forward)];t=[uv.x,1-uv.y]
                key=tuple(round(v,7) for v in p+n+t)
                if key not in lookup:
                    lookup[key]=len(group['position']);group['position'].append(p);group['normal'].append(n);group['uv'].append(t)
                group['indices'].append(lookup[key])
        actual=sum(len(g['indices'])//3 for g in groups.values());assert actual<=args.triangles+16,'Static triangle budget exceeded'
        frozen.append({'id':pin['name']+'-pose-'+str(pose),'sourceId':pin['name'],'sourceSha256':pin['sha256'],'pose':pose,'heightMeters':height,'triangles':actual,'textures':textures,'primitives':list(groups.values())})
        bpy.data.objects.remove(obj,do_unlink=True);bpy.data.meshes.remove(result)
        print('FROZEN',pin['name'],pose,actual,flush=True)
for pin in pins['files']:
    file=root/pin['file']; data=file.read_bytes()
    assert hashlib.sha256(data).hexdigest()==pin['sha256'] and len(data)==pin['bytes'], 'Changed model input: '+str(file)
    if file.suffix.lower()!='.fbx': continue
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.import_scene.fbx(filepath=str(file),use_anim=False)
    meshes=[];armatures=[]
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH':
            meshes.append({'name':obj.name,'vertices':len(obj.data.vertices),'triangles':sum(len(f.vertices)-2 for f in obj.data.polygons),'materials':[m.name for m in obj.data.materials],'bounds':[list(obj.matrix_world@__import__('mathutils').Vector(p)) for p in obj.bound_box]})
        if obj.type=='ARMATURE':armatures.append({'name':obj.name,'bones':[{'name':b.name,'head':list(b.head_local),'tail':list(b.tail_local)} for b in obj.data.bones]})
    models.append({'id':pin['name'],'file':pin['file'],'sourceSha256':pin['sha256'],'meshes':meshes,'armatures':armatures})
    print('INSPECTED',pin['name'],[(m['name'],m['triangles']) for m in meshes],flush=True)
    if not args.inspect:freeze(pin)
(output/'inventory.json').write_text(json.dumps({'inputPinsSha256':hashlib.sha256(pin_file.read_bytes()).hexdigest(),'blender':bpy.app.version_string,'models':models},indent=2)+'\n')
if not args.inspect:
    (output/'figures.json').write_text(json.dumps({'schemaVersion':1,'inputPinsSha256':hashlib.sha256(pin_file.read_bytes()).hexdigest(),'toolSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'blender':bpy.app.version_string,'triangleBudget':args.triangles,'figures':frozen},separators=(',',':'))+'\n')
