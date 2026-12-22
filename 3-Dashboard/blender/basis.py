import bpy, json, math, random, os, sys
import numpy as np
from mathutils import Vector, Matrix
T='/home/claude/bron/tex/'; G='/home/claude/bron/glb/'
def schoon():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.use_denoising=True; c.max_bounces=7; c.diffuse_bounces=4; c.glossy_bounces=4; c.transparent_max_bounces=12; c.sample_clamp_indirect=4; c.caustics_reflective=c.caustics_refractive=False
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.012,.03,.075,1); w.node_tree.nodes['Background'].inputs[1].default_value=1
    MAT.clear(); MOD.clear(); return s
MAT={}; MOD={}
def lin(h):
    if not isinstance(h,str): return tuple(h)
    v=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return tuple(x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4 for x in v)
def mat(n,kl='#ffffff',ruw=.5,met=0,tex=None,licht=0,bump=None,ruwtex=None,sheen=0,clear=0,alpha=None):
    if n in MAT: return MAT[n]
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; k=(*lin(kl),1)
    b.inputs['Base Color'].default_value=k; b.inputs['Roughness'].default_value=ruw; b.inputs['Metallic'].default_value=met
    if sheen: b.inputs['Sheen Weight'].default_value=sheen
    if clear: b.inputs['Coat Weight'].default_value=clear
    def beeld(f,data=False):
        i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(T+f,check_existing=True)
        if data: i.image.colorspace_settings.name='Non-Color'
        return i
    if tex:
        i=beeld(tex); x=t.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; t.links.new(i.outputs[0],x.inputs[6]); x.inputs[7].default_value=k
        t.links.new(x.outputs[2],b.inputs['Base Color'])
        if alpha: t.links.new(i.outputs[1],b.inputs['Alpha'])
        if licht: t.links.new(i.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=licht
    elif licht: b.inputs['Emission Color'].default_value=k; b.inputs['Emission Strength'].default_value=licht
    if bump: i=beeld(bump,True); q=t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value=.25; q.inputs['Distance'].default_value=.004; t.links.new(i.outputs[0],q.inputs['Height']); t.links.new(q.outputs[0],b.inputs['Normal'])
    m['kl']=json.dumps(lin(kl)); m['ruw']=ruw; m['met']=met; m['tex']=tex or ''; m['licht']=licht; MAT[n]=m; return m
def obj(n,me,m=None):
    o=bpy.data.objects.new(n,me); bpy.context.scene.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
# doos met afgeronde randen en uv in meters (tegel = grootte van één textuurherhaling)
def doos(x0,x1,y0,y1,z0,z1,m,tegel=1.0,rand=.006,draai=False,rot=0,n='doos',los=False):
    c=Vector(((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)); hx,hy,hz=abs(x1-x0)/2,abs(y1-y0)/2,abs(z1-z0)/2
    import bmesh
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(hx*2,hy*2,hz*2),verts=bm.verts)
    r=min(rand,hx*.45,hy*.45,hz*.45)
    if r>.001: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=r,segments=2,profile=.7,affect='EDGES')
    uv=bm.loops.layers.uv.new('UVMap'); of=(random.random(),random.random()) if los else (0,0)
    for f in bm.faces:
        nn=f.normal; a=max(range(3),key=lambda i:abs(nn[i]))
        for l in f.loops:
            p=l.vert.co+c; u,v=[(p.y,p.z),(p.x,p.z),(p.x,p.y)][a]
            if draai: u,v=v,u
            l[uv].uv=(u/tegel+of[0],v/tegel+of[1])
        f.smooth=False
    me=bpy.data.meshes.new(n); bm.to_mesh(me); bm.free(); o=obj(n,me,m); o.location=c; o.rotation_euler[2]=rot; return o
def cil(x,y,z0,z1,r,m,r2=None,seg=40,n='cil'):
    bpy.ops.mesh.primitive_cone_add(vertices=seg,radius1=r,radius2=r if r2 is None else r2,depth=z1-z0,location=(x,y,(z0+z1)/2)); o=bpy.context.object; o.data.materials.append(m); o.name=n
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    return o
def bol(x,y,z,r,m,n='bol'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=r,location=(x,y,z)); o=bpy.context.object; o.data.materials.append(m); o.name=n; bpy.ops.object.shade_smooth(); return o
def model(f,x,y,z=0,rot=0,s=1,keuze=None,weg=(),anders=None,dun=None):
    k=f
    if k not in MOD:
        oud=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=G+f+'.glb'); nw=[o for o in bpy.data.objects if o not in oud]
        ms=[]
        for o in nw:
            if o.type=='MESH' and not any(w in o.name for w in weg): o.data=o.data.copy(); o.data.transform(o.matrix_world); ms.append((o.name,o.data))
        for o in nw: bpy.data.objects.remove(o,do_unlink=True)
        if anders:
            for _,d in ms:
                for i,mm in enumerate(d.materials):
                    for zoek,nieuw in anders.items():
                        if mm and zoek in mm.name: d.materials[i]=nieuw
        MOD[k]=ms
    M=Matrix.Translation((x,y,z))@Matrix.Rotation(rot,4,'Z')@Matrix.Scale(s,4); uit=[]
    for n,d in MOD[k]:
        o=obj(n,d); o.matrix_world=M; uit.append(o)
        if dun and len(d.polygons)>dun[0]: q=o.modifiers.new('d','DECIMATE'); q.ratio=dun[1]
    return uit
def boom(naam,blad,x,y,z,h,rot=0,kl='#ffffff',schors='#5b4a3c',bladmaat=1):
    k='b_'+naam+str(kl)
    if k not in MOD:
        j=json.load(open(T+naam+'.json')); l=[]
        for deel,m in (('tak',mat('schors'+schors,schors,.9)),('blad',mat('blad_'+blad+(kl if isinstance(kl,str) else '_%.1f'%kl[1]),kl,.55,tex=blad+'_color.png',alpha=1))):
            p=np.array(j[deel]['p']).reshape(-1,3); p=np.stack([p[:,0],-p[:,2],p[:,1]],1); f=np.array(j[deel]['i']).reshape(-1,3); u=np.array(j[deel]['u']).reshape(-1,2)
            if deel=='tak' and naam=='struik': continue
            if deel=='blad':
                # minder maar iets grotere blaadjes: zelfde volume, een fractie van het rekenwerk
                stap={'struik':4,'eik':3,'binnenboom':2,'boom':1}[naam]; gr={4:1.75,3:1.55,2:1.3,1:1}[stap]; n8=len(p)//8; houd=np.arange(0,n8,stap); v8=p[:n8*8].reshape(n8,8,3)[houd]; c8=v8.mean(1,keepdims=True); v8=c8+(v8-c8)*gr
                nw=-np.ones(len(p),int); nw[(houd[:,None]*8+np.arange(8)).reshape(-1)]=np.arange(len(houd)*8); ok=(nw[f]>=0).all(1); f=nw[f[ok]]; u=u[(houd[:,None]*8+np.arange(8)).reshape(-1)]; p=v8.reshape(-1,3)
            me=bpy.data.meshes.new(naam+deel); me.from_pydata(p.tolist(),[],f.tolist()); uv=me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv',u[f.reshape(-1)].reshape(-1)); me.materials.append(m); me.polygons.foreach_set('use_smooth',[True]*len(f)); l.append((deel,me,p[:,2].max()))
            if deel=='tak': tm=bpy.data.objects.new('tmp',me); bpy.context.scene.collection.objects.link(tm); q=tm.modifiers.new('d','DECIMATE'); q.ratio=.3; n2=bpy.data.meshes.new_from_object(tm.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(tm); l[-1]=(deel,n2,l[-1][2])
        MOD[k]=l
    top=max(q[2] for q in MOD[k]); uit=[]
    for d,me,_ in MOD[k]: o=obj(naam+d,me); o.location=(x,y,z); o.rotation_euler[2]=rot; o.scale=(h/top,)*3; uit.append(o)
    return uit
def vlaklicht(x,y,z,b,d,w,kl='#ffffff',richt=(0,0,-1),spreid=180):
    l=bpy.data.lights.new('l','AREA'); l.shape='RECTANGLE'; l.size=b; l.size_y=d; l.energy=w; l.color=lin(kl); l.spread=math.radians(spreid); o=obj('licht',l); o.location=(x,y,z); o.rotation_euler=Vector(richt).to_track_quat('-Z','Y').to_euler(); return o
def spot(x,y,z,w,doel,hoek=48,kl='#ffd9a8',zacht=.6):
    l=bpy.data.lights.new('s','SPOT'); l.energy=w; l.spot_size=math.radians(hoek); l.spot_blend=zacht; l.color=lin(kl); l.shadow_soft_size=.035; o=obj('licht',l); o.location=(x,y,z); o.rotation_euler=(Vector(doel)-Vector((x,y,z))).to_track_quat('-Z','Y').to_euler(); return o
def stad(n,rmin,rmax,midden=(0,0),grond=-60,zaad=4,sector=None,hmin=30,hmax=190):
    r=random.Random(zaad); import bmesh
    for k in range(4):
        m=mat(f'gevel{k}','#59626e',.25,.1,tex=f'gevel{k}.png',licht=2.4); bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap')
        for i in range(n//4):
            a=r.uniform(*(sector or (0,math.tau))); R=rmin+(rmax-rmin)*math.sqrt(r.random()); b,d=r.uniform(16,38),r.uniform(16,38); h=hmin+(hmax-hmin)*r.random()**2.6; x,y=midden[0]+math.cos(a)*R,midden[1]+math.sin(a)*R; rot=r.choice([0,.3,-.2,.6])
            lagen=[(b,d,0,h)]+([(b*.72,d*.72,h,h*1.18)] if r.random()<.4 else [])
            for b2,d2,z0,z1 in lagen:
                q=bmesh.ops.create_cube(bm,size=1); M=Matrix.Translation((x,y,grond+(z0+z1)/2))@Matrix.Rotation(rot,4,'Z')@Matrix.Diagonal((b2,d2,z1-z0,1)); bmesh.ops.transform(bm,matrix=M,verts=q['verts']); ox,oy=r.random(),r.random()
                for f in {f for v in q['verts'] for f in v.link_faces}:
                    nn=f.normal
                    for l in f.loops:
                        p=l.vert.co; q2=Matrix.Rotation(-rot,3,'Z')@Vector((p.x-x,p.y-y,p.z)); s=q2.x if abs((Matrix.Rotation(-rot,3,'Z')@nn).y)>.5 else q2.y
                        l[uv].uv=(ox,oy) if abs(nn.z)>.5 else (s/52+ox,q2.z/150+oy)
        me=bpy.data.meshes.new('stad'); bm.to_mesh(me); bm.free(); obj('stad',me,m)
def camera(p,k,mm=24,naam='cam'):
    c=bpy.data.cameras.new(naam); c.lens=mm; o=obj(naam,c); o.location=p; o.rotation_euler=(Vector(k)-Vector(p)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o; return o
def beeld(f,b,h,sp=48):
    s=bpy.context.scene; s.render.resolution_x=b; s.render.resolution_y=h; s.cycles.samples=sp; s.render.filepath=f; s.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
