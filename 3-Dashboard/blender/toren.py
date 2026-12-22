# de toren van buiten: elke verdieping is een los stuk dat de site op elkaar stapelt. Voorkant = -y.
from bak import *; import bak as BM; import kamer as K
W,D,H=14.0,10.0,3.4
def doe_mat():
    K.materialen(); m=MAT
    mat('gevelsteen','#c9ccd0',.55); mat('parket','#b58a62',.4,0,tex='hardwood2_diffuse.jpg',bump='hardwood2_bump.jpg'); mat('wit','#dfe2e6',.8); mat('fluweel','#23508f',.8,sheen=.5); mat('fluweel2','#c9d6e4',.8,sheen=.5)
    mat('schermlicht','#7fd0ff',.4,licht=3); mat('gras','#33502d',1); mat('tegel','#ffffff',.42,0,tex='beton.jpg'); mat('tegeldonker','#59626e',.5,0,tex='beton.jpg'); mat('asfalt','#15181d',.8); mat('streep','#c9ced6',.7); mat('blauwwater','#0a4b6e',.08,licht=.35); mat('lampzacht','#ffd3a0',.5,licht=5)
def balustrade(x0,x1,y,z):
    doos(x0,x1,y-.02,y+.02,z+1.02,z+1.06,MAT['zwart'],rand=.003,n='punt')
    doos(x0,x1,y-.03,y+.03,z,z+.05,MAT['zwart'],rand=0,n='punt')
def bak_plant(x0,x1,y,z,zaad):
    doos(x0,x1,y-.22,y+.22,z,z+.48,MAT['beton'],tegel=2,rand=.01,n='plaat'); r=random.Random(zaad); x=x0+.35
    while x<x1-.2: boom('struik','ash',x,y+r.uniform(-.06,.06),z+.40,r.uniform(.55,.85),r.uniform(0,6),(1.6,2.0,1.2)); x+=r.uniform(.55,.75)
def verdieping(i,aan):
    m=MAT; z=i*H; zij=1 if i%2 else -1; r=random.Random(i+1)
    # vloerplaat met slanke rand
    doos(-W/2-.35,W/2+.35,-D/2-.35,D/2+.35,z-.30,z-.02,m['gevelsteen'],rand=.03,n='plaat'); doos(-W/2+.06,W/2-.06,-D/2+.06,D/2-.06,z-.02,z,m['parket' if aan else 'wit'],tegel=1.6,rand=0,n='vloer')
    doos(-W/2+.06,W/2-.06,-D/2+.06,D/2-.06,z+H-.34,z+H-.305,m['wit'],rand=0,n='plafond')
    # kern
    doos(-3.2,3.2,.3,3.4,z,z+H-.34,m['noten' if aan else 'wit'],tegel=1.8,rand=0,n='plaat')
    if aan:
        x=-3.15
        while x<3.15: doos(x,x+.05,.25,.3,z,z+H-.34,m['noten'],tegel=1.4,rand=0,n='lat',los=True); x+=.12
        doos(-1.0,1.0,.2,.26,z+1.0,z+2.2,m['zwart'],rand=.01,n='plaat'); doos(-.96,.96,.19,.2,z+1.04,z+2.16,m['schermlicht'],rand=0,n='lamp')
    # gevel: slanke zwarte stijlen
    for k in range(7):
        x=-W/2+k*W/6
        for y in (-D/2,D/2): doos(x-.035,x+.035,y-.06,y+.06,z,z+H-.3,m['zwart'],rand=0,n='punt')
    for k in range(1,5):
        y=-D/2+k*D/5
        for x in (-W/2,W/2): doos(x-.06,x+.06,y-.035,y+.035,z,z+H-.3,m['zwart'],rand=0,n='punt')
    for y in (-D/2,D/2): doos(-W/2,W/2,y-.05,y+.05,z,z+.07,m['zwart'],rand=0,n='punt'); doos(-W/2,W/2,y-.05,y+.05,z+H-.38,z+H-.3,m['zwart'],rand=0,n='punt')
    for x in (-W/2,W/2): doos(x-.05,x+.05,-D/2,D/2,z,z+.07,m['zwart'],rand=0,n='punt'); doos(x-.05,x+.05,-D/2,D/2,z+H-.38,z+H-.3,m['zwart'],rand=0,n='punt')
    # terras met groen
    bx0,bx1=(.4,6.6) if zij>0 else (-6.6,-.4); by=-D/2
    doos(bx0,bx1,by-2.5,by-.3,z-.26,z-.03,m['gevelsteen'],rand=.03,n='plaat'); doos(bx0+.1,bx1-.1,by-2.4,by-.35,z-.03,z,m['eiken'],tegel=1.5,rand=0,n='vloer'); balustrade(bx0+.05,bx1-.05,by-2.42,z); bak_plant(bx0+.25,bx1-.25,by-2.08,z,i)
    doos(bx0+.2,bx1-.2,by-2.52,by-2.505,z-.2,z-.17,m['lampzacht'],rand=0,n='lamp')
    if aan:
        for x0,x1,y in ((-6.2,6.2,-3.2),(-6.2,-3.8,1.8),(3.8,6.2,1.8)): doos(x0,x1,y-.03,y+.03,z+H-.36,z+H-.345,m['lampwarm'],rand=0,n='lamp'); vlaklicht((x0+x1)/2,y,z+H-.38,x1-x0,.12,170 if x1-x0>5 else 80,'#ffdcb0')
        for x in (-5,-2.5,0,2.5,5): spot(x,-1.6,z+H-.4,150,(x,-.6,z+1.2),75)
        s=zij
        model('GlamVelvetSofa',-s*4.0,-1.4,z,math.pi,1.15,anders={'fabric':m['fluweel'],'legs':m['messing'],'feet':m['zwart']}); doos(-s*4.0-1.9,-s*4.0+1.9,-4.0,-1.3,z+.003,z+.02,m['kleed'],rand=0,n='kleed')
        cil(-s*4.0,-2.9,z+.3,z+.34,.55,m['steen']); cil(-s*4.0,-2.9,z,z+.3,.06,m['messing']); model('SheenChair',-s*5.5,-3.1,z,.9 if s<0 else -.9,1.2,dun=(9000,.15),anders={'fabric':m['fluweel2'],'wood':m['noten'],'metal':m['messing']})
        K.booglamp(-s*2.1,-1.0,-s*1.2,-1.0) if False else None
        for a in (0,1):
            x=s*(2.1+a*2.9); y=-3.0
            doos(x-1.1,x+1.1,y-.42,y+.42,z+.71,z+.76,m['noten'],tegel=1.3,rand=0,n='plank'); doos(x-1.05,x-.98,y-.38,y+.38,z,z+.71,m['zwart'],rand=0); doos(x+.98,x+1.05,y-.38,y+.38,z,z+.71,m['zwart'],rand=0)
            for q in (-.6,0,.6): doos(x+q-.29,x+q+.29,y-.16,y-.13,z+.9,z+1.27,m['zwart'],rand=0); doos(x+q-.27,x+q+.27,y-.13,y-.125,z+.92,z+1.25,m['schermlicht'],rand=0,n='lamp')
            model('SheenChair',x,y+.85,z,.1,1.2,dun=(9000,.15),anders={'fabric':m['fluweel2'],'wood':m['noten'],'metal':m['messing']})
        for x,y,h in ((-6.2,-4.2,2.5),(6.2,-4.2,2.5),(-6,3.9,2.4),(6,3.9,2.4),(s*.2,-4.1,2.2)):
            cil(x,y,z,z+.5,.18,m['pot'],.25); boom('binnenboom','ash',x,y,z+.46,h,x,(1.7,2.1,1.3))
        doos(-6.4,-3.9,2.2,2.5,z,z+2.0,m['noten'],tegel=1.4,rand=0,n='plaat'); model('SheenWoodLeatherSofa',5.2,2.6,z,math.pi/2,.8,dun=(3000,.12)) if False else None
        model('GlamVelvetSofa',bx0+1.6 if s>0 else bx1-1.6,by-1.1,z,math.pi,.8,anders={'fabric':m['fluweel']})
    else:
        l=bpy.data.lights.new('p','POINT'); l.energy=110; l.color=lin('#ffc48a'); l.shadow_soft_size=.2; o=obj('licht',l); o.location=(zij*4.2,-1.5,z+2.3)
        for k in range(6):
            if r.random()<.62: h=r.uniform(.35,.9)*(H-.45); doos(-W/2+k*W/6+.06,-W/2+(k+1)*W/6-.06,-D/2+.16,-D/2+.17,z+H-.38-h,z+H-.38,m['stof'],rand=0,n='plaat')
def lobby():
    m=MAT; z=0
    doos(-W/2+.06,W/2-.06,-D/2+.06,D/2-.06,-.05,0,m['vloer'],tegel=3,rand=0,n='vloer'); doos(-W/2+.06,W/2-.06,-D/2+.06,D/2-.06,H-.34,H-.305,m['wit'],rand=0,n='plafond')
    doos(-4.6,4.6,.8,3.4,0,H-.34,m['steen'],tegel=2.6,rand=0,n='plaat')
    for k in range(7):
        for y in (-D/2,D/2):
            x=-W/2+k*W/6
            if not(y<0 and k==3): doos(x-.045,x+.045,y-.07,y+.07,0,H-.3,m['zwart'],rand=0,n='punt')
    for k in range(1,5):
        for x in (-W/2,W/2): y=-D/2+k*D/5; doos(x-.07,x+.07,y-.045,y+.045,0,H-.3,m['zwart'],rand=0,n='punt')
    doos(-2.2,2.2,-1.35,-.55,0,1.05,m['noten'],tegel=1.5,rand=.01,n='plaat'); doos(-2.3,2.3,-1.45,-.5,1.05,1.12,m['steen'],tegel=2,rand=.01,n='plaat'); doos(-2.15,2.15,-1.37,-1.355,.06,.1,m['lampwarm'],rand=0,n='lamp')
    for y in (-3.6,-1.9): doos(-6,6,y-.03,y+.03,H-.36,H-.345,m['lampwarm'],rand=0,n='lamp'); vlaklicht(0,y,H-.38,12,.12,230,'#ffdcb0')
    vlaklicht(0,.6,H-.4,9,.1,120,'#ffd3a0',richt=(0,.25,-1),spreid=100)
    for s in (-1,1):
        model('GlamVelvetSofa',s*4.9,-2.1,0,math.pi if s<0 else math.pi,1.1,anders={'fabric':m['fluweel'],'legs':m['messing'],'feet':m['zwart']}); cil(s*4.9,-3.4,.32,.36,.5,m['steen']); cil(s*4.9,-3.4,0,.32,.05,m['messing'])
        cil(s*2.9,-3.9,0,.55,.24,m['pot'],.32); boom('binnenboom','ash',s*2.9,-3.9,.5,2.5,s,(1.7,2.1,1.3))
    # luifel en ingang
    doos(-3.4,3.4,-D/2-3.4,-D/2,H-.52,H-.32,m['zwart'],rand=.02,n='plaat'); doos(-3.2,3.2,-D/2-3.2,-D/2-.1,H-.535,H-.52,m['noten'],tegel=1.6,rand=0,n='plaat')
    for s in (-1,1): doos(s*3.2-.07,s*3.2+.07,-D/2-3.2,-D/2-3.06,0,H-.5,m['zwart'],rand=0,n='punt')
    for x in (-2,0,2):
        for y in (-6,-7.4): cil(x,y,H-.545,H-.535,.06,m['lampwarm'],n='lamp'); spot(x,y,H-.56,110,(x,y,0),95)
def dak(n):
    m=MAT; z=n*H
    doos(-W/2-.5,W/2+.5,-D/2-.5,D/2+.5,z-.32,z-.02,m['gevelsteen'],rand=.03,n='plaat'); doos(-W/2-.2,W/2+.2,-D/2-.2,D/2+.2,z-.02,z,m['eiken'],tegel=1.6,rand=0,n='vloer')
    for y in (-D/2-.35,D/2+.35): balustrade(-W/2-.4,W/2+.4,y,z)
    for x in (-W/2-.35,W/2+.35): doos(x-.02,x+.02,-D/2-.35,D/2+.35,z+1.02,z+1.06,m['zwart'],rand=0,n='punt')
    doos(1.2,6.6,-4.3,-1.7,z,z+.5,m['steen'],tegel=2.6,rand=.02,n='plaat'); doos(1.45,6.35,-4.05,-1.95,z+.44,z+.505,m['blauwwater'],rand=0,n='lamp'); vlaklicht(3.9,-3,z+.52,4.8,2,45,'#5fc8ff',richt=(0,0,1))
    # paviljoen
    doos(-4.6,3.2,.8,4.4,z,z+.04,m['parket'],tegel=1.6,rand=0,n='vloer'); doos(-5.0,3.6,-.2,4.8,z+2.9,z+3.12,m['gevelsteen'],rand=.03,n='plaat'); doos(-4.9,3.5,-.1,4.7,z+2.885,z+2.9,m['noten'],tegel=1.6,rand=0,n='plaat'); doos(-4.6,3.2,4.3,4.4,z,z+2.9,m['noten'],tegel=1.6,rand=0,n='plaat')
    for k in range(6): x=-4.6+k*7.8/5; doos(x-.035,x+.035,.76,.84,z,z+2.9,m['zwart'],rand=0,n='punt')
    doos(-3.6,1.8,2.9,3.6,z,z+1.08,m['steen'],tegel=2,rand=.01,n='plaat'); vlaklicht(-.7,2.6,z+2.85,7,2.6,260,'#ffd3a0'); doos(-4.2,2.8,2.3,2.36,z+2.87,z+2.884,m['lampwarm'],rand=0,n='lamp')
    model('GlamVelvetSofa',-4.6,-1.6,z,math.pi/2,1.1,anders={'fabric':m['fluweel'],'legs':m['messing'],'feet':m['zwart']}); model('GlamVelvetSofa',-2.6,-.7,z,math.pi,1.1,anders={'fabric':m['fluweel']}); cil(-2.9,-2.2,z+.3,z+.35,.5,m['steen']); cil(-2.9,-2.2,z,z+.3,.05,m['messing'])
    for x,y,h in ((-6.3,-4.3,3.4),(-6.2,3.9,3.9),(5.6,3.6,4.2),(6.4,-.4,3.2)): doos(x-.5,x+.5,y-.5,y+.5,z,z+.62,m['beton'],tegel=2,rand=.02,n='plaat'); boom('boom','aspen',x,y,z+.55,h,x*3,(1.7,2.1,1.25)); spot(x+.42,y-.42,z+.65,320,(x,y,z+2.6),90,'#ffd9a8')
    bak_plant(-5.2,.4,-D/2-.05,z,9)
    bpy.ops.object.text_add(location=(-.7,-.25,z+3.12),rotation=(math.pi/2,0,0)); t=bpy.context.object; t.data.body='DALFON'; t.data.align_x='CENTER'; t.data.size=1.7; t.data.extrude=.07; t.data.space_character=1.12; t.data.font=bpy.data.fonts.load('/home/claude/bron/letter.ttf'); bpy.ops.object.convert(target='MESH'); t=bpy.context.object; t.data.materials.clear(); t.data.materials.append(mat('lampletters','#dff4ff',.5,licht=6)); t.name='letters'; vlaklicht(-.7,-.6,z+4,7,1.4,60,'#cfeaff',richt=(0,-1,0))
def plein():
    m=MAT; import bmesh
    def ring(r0,r1,z,mm,tegel,n='vloer',seg=96):
        bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); k=8; vs=[[bm.verts.new((math.cos(a/seg*math.tau)*(r0+(r1-r0)*j/k),math.sin(a/seg*math.tau)*(r0+(r1-r0)*j/k),z)) for a in range(seg)] for j in range(k+1)]
        for j in range(k):
            for a in range(seg):
                f=bm.faces.new((vs[j][a],vs[j+1][a],vs[j+1][(a+1)%seg],vs[j][(a+1)%seg]))
                for l in f.loops: l[uv].uv=(l.vert.co.x/tegel,l.vert.co.y/tegel)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        me=bpy.data.meshes.new(n); bm.to_mesh(me); bm.free(); o=obj(n,me,mm)
        if o.data.polygons[0].normal.z<0: o.data.flip_normals()
    ring(4.2,27.6,-.002,m['tegel'],4); ring(27.6,28.0,.10,m['steen'],2); ring(28.0,35.4,-.06,m['asfalt'],4); ring(35.4,35.8,.10,m['steen'],2); ring(35.8,48,.02,m['gras'],4); 
    for a in range(0,360,6): t=math.radians(a); o=doos(-.9,.9,-.06,.06,-.058,-.05,m['streep'],rand=0,n='plaat',rot=0); o.location=(math.cos(t)*31.7,math.sin(t)*31.7,-.054); o.rotation_euler[2]=t+math.pi/2
    # loper naar de ingang met lijnlicht, waterpartijen
    doos(-2.6,2.6,-27.5,-8.6,-.001,.012,m['tegeldonker'],tegel=3,rand=0,n='plaat')
    for s in (-1,1):
        doos(s*2.75-.04,s*2.75+.04,-27.5,-8.6,0,.03,m['lampwarm'],rand=0,n='lamp'); vlaklicht(s*2.75,-18,.05,.1,18,60,'#ffd3a0',richt=(0,0,1))
        doos(s*8.6-3.6,s*8.6+3.6,-19,-8.8,0,.42,m['steen'],tegel=2.6,rand=.03,n='plaat'); doos(s*8.6-3.3,s*8.6+3.3,-18.7,-9.1,.37,.425,m['blauwwater'],rand=0,n='lamp'); vlaklicht(s*8.6,-13.9,.5,6.4,9.4,190,'#4fbfff',richt=(0,0,1))
        for k in range(5): y=-11-k*3.7; cil(s*3.6,y,0,.85,.05,m['zwart']); cil(s*3.6,y,.85,.93,.052,m['lampwarm'],n='lamp'); l=bpy.data.lights.new('p','POINT'); l.energy=70; l.color=lin('#ffcf9a'); l.shadow_soft_size=.08; o=obj('licht',l); o.location=(s*3.6,y,1.05)
        for k in range(2): x,y=s*14.6,-10.5-k*6; doos(x-1.1,x+1.1,y-.3,y+.3,.40,.48,m['noten'],tegel=1.4,rand=.01,n='plank'); doos(x-.9,x-.8,y-.28,y+.28,0,.4,m['beton'],tegel=2,rand=0); doos(x+.8,x+.9,y-.28,y+.28,0,.4,m['beton'],tegel=2,rand=0)
    r=random.Random(6)
    for k in range(15):
        a=math.radians(-90+24*k+12); R=19.5+(k%3)*2.4; x,y=math.cos(a)*R,math.sin(a)*R
        if abs(x)<4.4 and y<0: continue
        doos(x-1.1,x+1.1,y-1.1,y+1.1,0,.5,m['beton'],tegel=2.4,rand=.03,n='plaat',rot=a); boom(*(('boom','aspen') if k%2 else ('eik','ash')),x,y,.45,r.uniform(5.6,8.2),r.uniform(0,6),(1.7,2.1,1.25)); spot(x+math.cos(a+1)*1.0,y+math.sin(a+1)*1.0,.55,900,(x,y,5),95,'#ffdcae')
        for q in range(3): boom('struik','ash',x+math.cos(q*2.1)*.72,y+math.sin(q*2.1)*.72,.42,.7,q,(1.6,2.0,1.2))
    for k in range(26):
        a=k/26*math.tau+.1; R=r.uniform(38,45); boom(*(('boom','aspen') if k%2 else ('eik','ash')),math.cos(a)*R,math.sin(a)*R,0,r.uniform(8,12),k,(1.3,1.6,1.0))
    for k in range(12):
        a=k/12*math.tau+.2; x,y=math.cos(a)*36.6,math.sin(a)*36.6; cil(x,y,0,7,.09,m['zwart'],.05); doos(-.9,.25,-.09,.09,-.04,.04,m['zwart'],rand=0); o=bpy.context.scene.collection.objects[-1]; o.location=(x-math.cos(a)*.7,y-math.sin(a)*.7,7); o.rotation_euler[2]=a; bol(x-math.cos(a)*1.2,y-math.sin(a)*1.2,6.93,.11,m['lampwarm'],n='lamp'); spot(x-math.cos(a)*1.2,y-math.sin(a)*1.2,6.85,2600,(x-math.cos(a)*4,y-math.sin(a)*4,0),125,'#ffc98c')
AANTAL=6
def bouw():
    st={}
    def neem(n,f,*a): oud=set(bpy.data.objects); f(*a); st[n]=[o for o in bpy.data.objects if o not in oud and o.type=='MESH']
    neem('lobby',lobby)
    for i in range(1,AANTAL): neem(i,verdieping,i,i>=3)
    neem('dak',dak,AANTAL); neem('plein',plein); return st
if __name__=='__main__':
    random.seed(1); s=schoon(); doe_mat(); st=bouw(); s.view_settings.exposure=.7
    if sys.argv[1]=='proef':
        camera((17,-38,13),(1,0,9),32); beeld('/home/claude/bron/uit/toren.png',1100,760,int(sys.argv[2]))
    else:
        U='/home/claude/bron/uit'; f=float(sys.argv[2]); sp=int(sys.argv[3]); omgeving((0,-22,9),U+'/toren.hdr')
        BM.WEGREGEL=lambda p,n:(p.z<-.02 and n.z<.5)
        kl=[]
        for naam,sl,px,z in (('t_lobby','lobby',1024,0),('t_vrij1',1,704,H),('t_vrij0',2,704,2*H),('t_woon1',3,1024,3*H),('t_woon0',4,1024,4*H),('t_dak','dak',1024,AANTAL*H),('t_plein','plein',1792,0)): kl.append((naam,BM.bak(naam,st[sl],int(px*f),sp,U,punt_sp=sp),(0,0,z)))
        for n,o,p in kl: export(o,f'{U}/{n}.glb',p)
