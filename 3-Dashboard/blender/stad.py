# nachtpanorama van de stad: straten met verkeer, water, torens in de nevel
from basis import *; import cv2
schoon(); s=bpy.context.scene
r=np.random.default_rng(2); N=4096; g=np.zeros((N,N,3),np.float32); g[:]=[.004,.006,.010]          # 2400 x 2400 m
P=N/2400; blok=[]
def lijnen():
    p=6; l=[]
    while p<2400: b=float(r.choice([11,14,24],p=[.5,.35,.15])); l.append((p,b)); p+=b+r.uniform(44,74)
    return l
ST=[lijnen(),lijnen()]
for ax in (0,1):
    for p,breed in ST[ax]:
        a,b=int(p*P),int((p+breed)*P); sl=(slice(None),slice(a,b)) if ax else (slice(a,b),slice(None)); g[sl]=np.maximum(g[sl],np.array([1,.60,.28])*.018)
        for q in range(0,2400,21):
            for e in (p+1,p+breed-1): c=(int(e*P),int(q*P)) if ax else (int(q*P),int(e*P)); g[max(0,c[1]-3):c[1]+4,max(0,c[0]-3):c[0]+4]+=np.array([1,.62,.3])*.05; g[c[1]%N,c[0]%N]=[1,.72,.42]
        for q in r.uniform(0,2400,int(190 if breed>20 else 80)):
            k=r.random()<.5; e=p+breed*(.3 if k else .7); c=(int(e*P)%N,int(q*P)%N) if ax else (int(q*P)%N,int(e*P)%N); g[c[1],c[0]]=(1,.93,.8) if k else (1,.05,.02)
cv2.imwrite(T+'straat.png',(np.clip(cv2.GaussianBlur(g,(0,0),.55)*1.25,0,1)**(1/2.2)*255)[...,::-1])
m=mat('straat','#0c0f14',.6,tex='straat.png',licht=6); bpy.ops.mesh.primitive_plane_add(size=2400); q=bpy.context.object; q.data.materials.append(m)

import bmesh
bms=[bmesh.new() for _ in range(4)]; uvs=[b.loops.layers.uv.new('UVMap') for b in bms]; dak=bmesh.new(); rr=random.Random(5)
def toren(x,y,b,d,z0,z1):
    k=rr.randrange(4); bm=bms[k]; q=bmesh.ops.create_cube(bm,size=1); bmesh.ops.transform(bm,matrix=Matrix.Translation((x,y,(z0+z1)/2))@Matrix.Diagonal((b,d,z1-z0,1)),verts=q['verts']); ox,oy=rr.random(),rr.random()
    for f in {f for v in q['verts'] for f in v.link_faces}:
        n=f.normal
        for l in f.loops: p=l.vert.co; l[uvs[k]].uv=((p.x if abs(n.y)>.5 else p.y)/52+ox,p.z/112+oy)
    q=bmesh.ops.create_cube(dak,size=1); bmesh.ops.transform(dak,matrix=Matrix.Translation((x,y,z1+.4))@Matrix.Diagonal((b+.6,d+.6,.9,1)),verts=q['verts'])
    if rr.random()<.5: q=bmesh.ops.create_cube(dak,size=1); bmesh.ops.transform(dak,matrix=Matrix.Translation((x+b*.1,y-d*.12,z1+2.2))@Matrix.Diagonal((b*.35,d*.3,3.4,1)),verts=q['verts'])
for i,(xa,xb) in enumerate(ST[1][:-1]):
    for jj,(ya,yb) in enumerate(ST[0][:-1]):
        x0,x1=xa+xb+3-1200,ST[1][i+1][0]-3-1200; y0,y1=1200-ST[0][jj+1][0]+3,1200-(ya+yb)-3
        cx,cy=(x0+x1)/2,(y0+y1)/2; R=math.hypot(cx,cy)
        if R<88: continue
        nx=1 if x1-x0<40 or rr.random()<.45 else 2; ny=1 if y1-y0<40 or rr.random()<.45 else 2
        for a in range(nx):
            for c in range(ny):
                bx,by=(x1-x0)/nx,(y1-y0)/ny; X,Y=x0+bx*(a+.5),y0+by*(c+.5); hoog=math.exp(-((R-330)/330)**2); h=13+rr.random()*26+(rr.random()**3.2)*(60+190*hoog)
                if R<150: h=min(h,46)
                b_,d_=bx-rr.uniform(2,6),by-rr.uniform(2,6)
                if h>75: b_,d_=min(b_,36),min(d_,36); toren(X,Y,bx-3,by-3,0,rr.uniform(9,17)); toren(X,Y,b_,d_,0,h*.8); toren(X,Y,b_*.76,d_*.76,h*.8,h)
                else: toren(X,Y,b_,d_,0,h)
for k in range(4):
    me=bpy.data.meshes.new('t'); bms[k].to_mesh(me); obj('t',me,mat(f'gevel{k}','#59626e',.25,.1,tex=f'gevel{k}.png',licht=2.4))
me=bpy.data.meshes.new('dak'); dak.to_mesh(me); obj('dak',me,mat('dak','#141a22',.9))

# nevel: verre gebouwen lossen op in de lucht
for mm in bpy.data.materials:
    if not mm.use_nodes: continue
    t=mm.node_tree; o=t.nodes['Material Output']; b=o.inputs[0].links[0].from_socket; c=t.nodes.new('ShaderNodeCameraData'); d=t.nodes.new('ShaderNodeMath'); d.operation='DIVIDE'; d.inputs[1].default_value=-620; e=t.nodes.new('ShaderNodeMath'); e.operation='EXPONENT'; f=t.nodes.new('ShaderNodeMath'); f.operation='SUBTRACT'; f.inputs[0].default_value=1; em=t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value=(.030,.075,.155,1); x=t.nodes.new('ShaderNodeMixShader')
    t.links.new(c.outputs['View Distance'],d.inputs[0]); t.links.new(d.outputs[0],e.inputs[0]); t.links.new(e.outputs[0],f.inputs[1]); t.links.new(f.outputs[0],x.inputs[0]); t.links.new(b,x.inputs[1]); t.links.new(em.outputs[0],x.inputs[2]); t.links.new(x.outputs[0],o.inputs[0])
w=s.world.node_tree; bg=w.nodes['Background']; co=w.nodes.new('ShaderNodeTexCoord'); se=w.nodes.new('ShaderNodeSeparateXYZ'); ra=w.nodes.new('ShaderNodeValToRGB'); w.links.new(co.outputs['Generated'],se.inputs[0]); w.links.new(se.outputs[2],ra.inputs[0]); w.links.new(ra.outputs[0],bg.inputs[0])
el=ra.color_ramp.elements; el[0].position=0; el[0].color=(.045,.105,.20,1); el[1].position=.55; el[1].color=(.004,.009,.026,1); n=el.new(.12); n.color=(.018,.050,.115,1)
c=bpy.data.cameras.new('p'); c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; c.latitude_min=math.radians(-45); c.latitude_max=math.radians(45); c.longitude_min=-math.pi; c.longitude_max=math.pi; o=obj('p',c); o.rotation_euler=(math.pi/2,0,0); s.camera=o; s.view_settings.view_transform='Standard'; s.view_settings.look='None'; s.view_settings.exposure=0
s.cycles.max_bounces=1; s.cycles.diffuse_bounces=0; s.cycles.glossy_bounces=1
b,h,sp=int(sys.argv[1]),int(sys.argv[1])//4,int(sys.argv[2])
for naam,z in (('laag',15),('hoog',62)): o.location=(0,0,z); beeld(f'/home/claude/bron/uit/stad_{naam}.png',b,h,sp)
