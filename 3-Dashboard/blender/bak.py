# licht uitrekenen (Cycles) en vastleggen: lichtkaart voor wanden en vloeren, per hoekpunt voor meubels en planten
from basis import *
import time, cv2
def soort(o):
    ms=[m.name for m in o.data.materials if m]
    if ms and all(m.startswith('lamp') for m in ms): return 'lamp'
    if o.name.split('.')[0] in ('doos','vloer','lat','nis','plank','stijl','plafond','balk','sokkel','eind','kleed','plaat','gevel'): return 'kaart'
    return 'punt'
def ruisvrij(a):
    # zelfde ruisfilter (OIDN) als bij een gewone Blender-render, via de compositor
    s=bpy.context.scene; h,w=a.shape[:2]; im=bpy.data.images.new('ruis',w,h,float_buffer=True,alpha=False); im.colorspace_settings.name='Non-Color'
    b=np.ones((h,w,4),np.float32); b[...,:3]=a[::-1]; im.pixels.foreach_set(b.reshape(-1)); im.update()
    t=bpy.data.node_groups.new('cmp','CompositorNodeTree'); t.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    i=t.nodes.new('CompositorNodeImage'); i.image=im; d=t.nodes.new('CompositorNodeDenoise'); o=t.nodes.new('NodeGroupOutput'); t.links.new(i.outputs[0],d.inputs[0]); t.links.new(d.outputs[0],o.inputs[0])
    old=(s.render.resolution_x,s.render.resolution_y,s.camera,s.cycles.samples,s.view_settings.view_transform,s.render.engine); s.compositing_node_group=t; s.render.use_compositing=True; s.render.resolution_x,s.render.resolution_y=w,h; s.cycles.samples=1
    s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='32'; s.render.filepath='/tmp/ruis.exr'; vis={o:o.hide_render for o in bpy.data.objects}
    for q in bpy.data.objects: q.hide_render=True
    if not s.camera: camera((0,0,2),(0,1,2))
    bpy.ops.render.render(write_still=True)
    for q,v in vis.items(): q.hide_render=v
    r=bpy.data.images.load('/tmp/ruis.exr',check_existing=False); u=np.empty(w*h*4,np.float32); r.pixels.foreach_get(u); r2=u.reshape(h,w,4)[::-1,:,:3].copy(); bpy.data.images.remove(r); bpy.data.images.remove(im)
    s.compositing_node_group=None; s.render.resolution_x,s.render.resolution_y,s.camera,s.cycles.samples,s.view_settings.view_transform,s.render.engine=old; s.render.image_settings.file_format='PNG'; return r2
def opschonen(o):
    # vlakken die niemand ooit ziet (tegen elkaar aan, onder de vloer) weggooien
    import bmesh
    dg=bpy.context.evaluated_depsgraph_get(); sc=bpy.context.scene; bm=bmesh.new(); bm.from_mesh(o.data); weg=[]
    for f in bm.faces:
        p=f.calc_center_median(); n=f.normal
        if f.calc_area()<1e-9: weg.append(f); continue
        if WEGREGEL and WEGREGEL(p,n): weg.append(f); continue
        ok=0
        for l in f.verts:
            q=p.lerp(l.co,.82)+n*.0015; h,_,_,_,_,_=sc.ray_cast(dg,q,n,distance=.012); ok+=not h
        if not ok: weg.append(f)
    k=len(bm.faces); bmesh.ops.delete(bm,geom=weg,context='FACES'); bm.to_mesh(o.data); bm.free(); print('opgeschoond',k,'->',len(o.data.polygons))
WEGREGEL=None
def voeg(obs,naam):
    dg=bpy.context.evaluated_depsgraph_get()
    for o in obs:
        if o.modifiers: me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
        elif o.data.users>1: o.data=o.data.copy()
        while len(o.data.uv_layers)>1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers[0].name='UVMap'
        for c in list(o.data.color_attributes): o.data.color_attributes.remove(c)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=naam; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return o
def bak(module,obs,px,sp,uit,schaal=8.0,punt_sp=None):
    s=bpy.context.scene; s.cycles.use_denoising=True
    g={'lamp':[],'kaart':[],'punt':[]}
    for o in obs: g[soort(o)].append(o)
    klaar=[]
    for k in ('kaart','punt','lamp'):
        if not g[k]: continue
        t0=time.time(); o=voeg(g[k],module+'_'+k); klaar.append(o); me=o.data
        # een metalen of glanzende bovenlaag mag het diffuse licht niet verstoren
        if k=='kaart':
            opschonen(o)
            uv=me.uv_layers.new(name='licht'); me.uv_layers.active=uv
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.0018,area_weight=0,scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,rotate_method='CARDINAL',margin_method='FRACTION',margin=.0011,shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
            img=bpy.data.images.new('lk_'+module,px,px,float_buffer=True); img.colorspace_settings.name='Non-Color'
            for m in me.materials:
                n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=img; n.name='BAK'; m.node_tree.nodes.active=n; n.select=True
            s.cycles.samples=sp; b=s.render.bake; b.use_pass_direct=b.use_pass_indirect=True; b.use_pass_color=False; b.margin=6; b.target='IMAGE_TEXTURES'
            bpy.ops.object.bake(type='DIFFUSE')
            a=np.array(img.pixels[:],dtype=np.float32).reshape(px,px,4)[::-1,:,:3]
            for m in me.materials: m.node_tree.nodes.remove(m.node_tree.nodes['BAK'])
            a=ruisvrij(a); np.save(f'{uit}/{module}.npy',a)
            q=np.clip(a/schaal,0,1); e=np.where(q<=.0031308,q*12.92,1.055*np.maximum(q,1e-9)**(1/2.4)-.055)            # als gewone afbeelding bewaren; de site rekent terug
            e=(e*255+np.random.default_rng(1).uniform(-.5,.5,e.shape)).round().clip(0,255).astype(np.uint8)
            cv2.imwrite(f'{uit}/{module}.png',e[...,::-1]); print(module,k,len(me.polygons),'p50',np.percentile(a,50),'p99',np.percentile(a,99),round(time.time()-t0),flush=True)
        elif k=='punt':
            c=me.color_attributes.new(name='licht',type='FLOAT_COLOR',domain='POINT'); me.color_attributes.active_color=c; me.color_attributes.render_color_index=0
            # de hoeken van bladkaartjes zijn doorzichtig: tijdens het meten even dicht, anders meet je niets
            los=[]
            for m in me.materials:
                for nd in m.node_tree.nodes if m else []:
                    if nd.type=='BSDF_PRINCIPLED' and nd.inputs['Alpha'].is_linked: l=nd.inputs['Alpha'].links[0]; los.append((m,l.from_socket,nd.inputs['Alpha'])); m.node_tree.links.remove(l); nd.inputs['Alpha'].default_value=1
                    # blad: hoekpunt valt op een leeg (zwart) stuk textuur, dus meten met een vaste kleur
                    if nd.type=='BSDF_PRINCIPLED' and ('blad_' in m.name or 'leaves' in m.name) and nd.inputs['Base Color'].is_linked: l=nd.inputs['Base Color'].links[0]; los.append((m,l.from_socket,nd.inputs['Base Color'])); m.node_tree.links.remove(l); nd.inputs['Base Color'].default_value=(.5,.5,.5,1)
            s.cycles.samples=punt_sp or sp; s.render.bake.use_pass_color=False; s.render.bake.target='VERTEX_COLORS'; bpy.ops.object.bake(type='DIFFUSE')
            for m,a_,b_ in los: m.node_tree.links.new(a_,b_)
            v=np.zeros(len(me.vertices)*4,np.float32); c.data.foreach_get('color',v); v=v.reshape(-1,4); print(module,k,len(me.vertices),'p50',np.percentile(v[:,:3],50),'p99',np.percentile(v[:,:3],99),round(time.time()-t0),flush=True)
            # planten: licht valt door het blad heen; ruis tussen buurpunten uitmiddelen
            e=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',e); e=e.reshape(-1,2)
            for _ in range(2):
                q=v[:,:3].copy(); w=np.ones(len(v))
                for a_,b_ in ((0,1),(1,0)): np.add.at(q,e[:,a_],v[e[:,b_],:3]); np.add.at(w,e[:,a_],1)
                v[:,:3]=q/w[:,None]
            bl=[i for i,m in enumerate(me.materials) if m and ('blad_' in m.name or 'leaves' in m.name)]
            pi=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',pi); lt=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('loop_total',lt); lv=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',lv)
            z=np.unique(lv[np.repeat(np.isin(pi,bl),lt)])
            if len(z): m0=v[z,:3].mean(0); v[z,:3]=v[z,:3]*.55+m0*.75
            v[:,:3]=np.clip(v[:,:3]/schaal,0,1); v[:,3]=1; c.data.foreach_set('color',v.reshape(-1))
    return klaar
def export(obs,f,oorsprong=(0,0,0)):
    # eigen materialen gaan als naam mee; de site heeft de texturen zelf
    j='/home/claude/bron/uit/materialen.json'; d=json.load(open(j)) if os.path.exists(j) else {}
    for m in {m for o in obs for m in o.data.materials if m and 'kl' in m}:
        d[m.name]={'kl':json.loads(m['kl']),'ruw':round(m['ruw'],3),'met':round(m['met'],3),'tex':m['tex'],'licht':m['licht']}
        t=m.node_tree; t.nodes.clear(); a=t.nodes.new('ShaderNodeBsdfPrincipled'); b=t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(a.outputs[0],b.inputs[0])
    json.dump(d,open(j,'w'),indent=0)
    for o in obs: o.location-=Vector(oorsprong)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f,use_selection=True,export_format='GLB',export_image_format='AUTO',export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_active_vertex_color_when_no_material=True,export_yup=True,export_apply=False,export_lights=False,export_cameras=False)
    for o in obs: o.location+=Vector(oorsprong)
def omgeving(p,f,b=512):
    c=bpy.data.cameras.new('pano'); c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; o=obj('pano',c); o.location=p; o.rotation_euler=(math.pi/2,0,0); s=bpy.context.scene; s.camera=o
    s.render.resolution_x=b; s.render.resolution_y=b//2; s.cycles.samples=160; s.render.image_settings.media_type='IMAGE' if hasattr(s.render.image_settings,'media_type') else None; s.render.image_settings.file_format='HDR'; s.render.filepath=f; bpy.ops.render.render(write_still=True); s.render.image_settings.file_format='PNG'
