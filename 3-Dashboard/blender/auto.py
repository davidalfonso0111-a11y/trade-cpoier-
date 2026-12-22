import bpy
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath='/home/claude/bron/glb/CarConcept.glb')
from mathutils import Matrix
for o in list(bpy.data.objects):
    if o.type!='MESH' or any(w in o.name for w in ('Interior','Engine','Pedal','License')): 
        if o.type=='MESH': bpy.data.objects.remove(o,do_unlink=True)
ms=[o for o in bpy.data.objects if o.type=='MESH']
for o in ms: m=o.matrix_world.copy(); o.data=o.data.copy(); o.parent=None; o.data.transform(m); o.matrix_world=Matrix()
for o in [o for o in bpy.data.objects if o.type!='MESH']: bpy.data.objects.remove(o,do_unlink=True)
for o in ms:
    if len(o.data.polygons)>250: q=o.modifiers.new('d','DECIMATE'); q.ratio=.09
    bpy.context.view_layer.objects.active=o; o.select_set(True)
dg=bpy.context.evaluated_depsgraph_get()
for o in ms:
    if o.modifiers: me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
bpy.ops.object.join(); o=bpy.context.object; print('auto',len(o.data.polygons),[m.name for m in o.data.materials],[round(x,2) for x in o.dimensions])
bpy.ops.export_scene.gltf(filepath='/home/claude/bron/uit/auto.glb',use_selection=True,export_format='GLB',export_texcoords=False,export_image_format='NONE')
