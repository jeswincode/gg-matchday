"""Blender 4.5: blender -b Riverfront.blend -P scripts/export-riverfront.py
Export the approved camera and a lossless mesh index pass. No edits to source."""
import bpy
import json
from pathlib import Path

out = Path(__file__).resolve().parents[1] / 'public' / 'earth' / 'riverfront'
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
assert scene.camera.data.type == 'ORTHO'
assert (scene.render.resolution_x,scene.render.resolution_y)==(1672,941)
def render(name):
    scene.render.filepath=str(out / name)
    bpy.ops.render.render(write_still=True)

render('dusk.png')
scene.view_settings.view_transform='Raw'
scene.render.dither_intensity=0
scene.render.image_settings.color_mode='RGB'
manifest={}
for obj in scene.objects:
    if obj.type!='MESH': continue
    key=obj.pass_index
    assert 0<key<256 and key not in manifest
    manifest[key]=obj.name
    mat=bpy.data.materials.new('ID '+str(key))
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    nodes.clear()
    shader=nodes.new('ShaderNodeEmission')
    shader.inputs[0].default_value=(key/255,0,0,1)
    mat.node_tree.links.new(shader.outputs[0],nodes.new('ShaderNodeOutputMaterial').inputs[0])
    obj.data.materials[0]=mat
assert len(manifest)==56
render('surfaces.png')
(out.parents[2]/'src/features/earth/surfaces.json').write_text(json.dumps(manifest,indent=2,sort_keys=True)+'\n',encoding='utf8')
