"""Denoise saved linear diffuse atlases offline with Blender's compositor/OIDN.

blender --background --factory-startup --disable-autoexec --python-exit-code 1
  --python tools/remaster/denoise-saved-lighting.py -- <bake> <fresh-output>
Raw EXR/bakes remain authoritative inputs. No geometry or runtime is changed.
"""
import bpy, json, sys, hashlib, shutil
from pathlib import Path
import numpy as np

source, output = [Path(v).resolve() for v in sys.argv[sys.argv.index('--')+1:]]
report_path = source/'bake-report.json'
report = json.loads(report_path.read_text())
output.mkdir(parents=True, exist_ok=False)
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene.render.engine='CYCLES'; scene.cycles.samples=1
camera=bpy.data.objects.new('offline compositor camera',bpy.data.cameras.new('offline compositor'))
scene.collection.objects.link(camera); scene.camera=camera
scene.world.use_nodes=True; scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value=0
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='OPEN_EXR'; scene.render.image_settings.color_depth='32'
scene.render.image_settings.color_mode='RGBA'; scene.use_nodes=True
tree=scene.node_tree; tree.nodes.clear()
image_node=tree.nodes.new('CompositorNodeImage')
denoise=tree.nodes.new('CompositorNodeDenoise'); denoise.prefilter='ACCURATE'
composite=tree.nodes.new('CompositorNodeComposite')
tree.links.new(image_node.outputs['Image'],denoise.inputs['Image'])
tree.links.new(denoise.outputs['Image'],composite.inputs['Image'])
mappings=[]
for chunk in report['chunks']:
    mesh_path=source/f'mesh-{chunk}.json'; mesh=json.loads(mesh_path.read_text()); size=mesh['size']
    src=source/f'diffuse-{chunk}.exr'; dst=output/f'diffuse-{chunk}.exr'
    image_node.image=bpy.data.images.load(str(src),check_existing=False)
    scene.render.resolution_x=size; scene.render.resolution_y=size; scene.render.filepath=str(dst)
    bpy.ops.render.render(write_still=True)
    result=bpy.data.images.load(str(dst),check_existing=False)
    pixels=np.empty(size*size*4,dtype=np.float32); result.pixels.foreach_get(pixels)
    pixels=pixels.reshape((size,size,4))[:,:,:3]
    assert np.isfinite(pixels).all() and pixels.max()>.001, 'Invalid denoised radiance'
    linear=np.clip(pixels/mesh['radianceScale'],0,1)
    encoded=np.where(linear<=.0031308,linear*12.92,1.055*np.power(linear,1/2.4)-.055)
    raw=np.round(encoded[::-1]*255).astype(np.uint8); rgb=output/f'diffuse-{chunk}.rgb'; raw.tofile(rgb)
    shutil.copyfile(mesh_path,output/mesh_path.name)
    mappings.append({'chunk':chunk,'sourceExrSha256':sha(src),'sourceRgbSha256':sha(source/rgb.name),
                     'outputExrSha256':sha(dst),'outputRgbSha256':sha(rgb),'size':size})
    bpy.data.images.remove(image_node.image); bpy.data.images.remove(result)
proof={'schemaVersion':1,'method':'Blender compositor Denoise / Open Image Denoise, linear HDR, image-only input',
       'blender':bpy.app.version_string,'toolSha256':sha(Path(__file__)),
       'sourceBakeReportSha256':sha(report_path),'mappings':mappings,
       'limitations':'No albedo/normal auxiliary pass. Review atlas edges, text and flat surfaces before delivery.'}
(output/'denoising.json').write_text(json.dumps(proof,indent=2)+'\n')
(output/'bake-report.json').write_text(json.dumps({**report,'denoising':proof},indent=2)+'\n')
print('DENOISE_COMPLETE',str(output),flush=True)
