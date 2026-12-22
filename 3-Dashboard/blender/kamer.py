from basis import *
B=4.7; HG=4.1; L=7.0
def materialen():
    mat('vloer','#ffffff',.16,0,tex='marmer_donker.jpg'); mat('steen','#ffffff',.3,0,tex='marmer_licht.jpg'); mat('noten','#8a5d3c',.42,0,tex='hardwood2_diffuse.jpg',bump='hardwood2_bump.jpg'); mat('eiken','#c99e74',.45,0,tex='hardwood2_diffuse.jpg',bump='hardwood2_bump.jpg')
    mat('stuc','#d9dcdf',.85); mat('zwart','#0d0f13',.35,.85); mat('zwartdof','#0c0e12',.7); mat('messing','#c59a5c',.28,1); mat('beton','#ffffff',.8,0,tex='beton.jpg'); mat('kleed','#6f7f95',.95,sheen=.4); mat('stof','#e9e6df',.9); mat('pot','#dfe2e4',.5); mat('aarde','#2a1f18',1)
    mat('lampwarm','#ffd3a0',.5,licht=14); mat('lampkoel','#cfe8ff',.5,licht=9); mat('lampcyaan','#35c9ff',.5,licht=7); mat('boek1','#23406b',.7); mat('boek2','#cfd6dd',.7); mat('boek3','#8b5a3a',.7)
STOF={'Brown':None}
def ruimte(y0,L=L,rechts=True):
    m=MAT
    # vloer in grote platen met voeg
    doos(-B,B,y0,y0+L,-.12,-.004,m['zwartdof'],rand=0)
    for i in range(4):
        for j in range(3):
            b=2*B/4; d=L/3; doos(-B+i*b+.0025,-B+(i+1)*b-.0025,y0+j*d+.0025,y0+(j+1)*d-.0025,-.02,0,m['vloer'],tegel=3.1,rand=.002,draai=(i+j)%2==0,los=True,n='vloer')
    # rechterwand: noten lamellen, om de 3.5 m een stenen nis met licht
    doos(B,B+.12,y0,y0+L,0,HG,m['zwartdof'],rand=0)
    nis=(y0+L*.25-.75,y0+L*.25+.75)
    y=y0+.05
    while y<y0+L-.01:
        if not(nis[0]-.06<y<nis[1]+.03): doos(B-.045,B,y,y+.042,.09,HG-.16,m['noten'],tegel=1.3,rand=.004,los=True,n='lat')
        y+=.0875
    doos(B-.03,B,y0,y0+L,0,.09,m['zwart'],rand=.002)
    for z in (0.09,): doos(B-.012,B-.002,y0,y0+L,HG-.165,HG-.15,m['lampwarm'],rand=0,n='lamp')
    a,b=nis; doos(B-.02,B+.06,a,b,.09,3.0,m['steen'],tegel=2.4,rand=.002,n='nis')
    for zz in (.95,1.55,2.15): doos(B-.34,B,a+.03,b-.03,zz,zz+.045,m['noten'],tegel=1.3,draai=True,n='plank'); doos(B-.03,B-.018,a+.05,b-.05,zz-.016,zz-.004,m['lampwarm'],rand=0,n='lamp')
    r=random.Random(int(y0*10)+5)
    yy=a+.12
    for t in range(9): w=r.uniform(.022,.045); doos(B-.29,B-.29+r.uniform(.17,.22),yy,yy+w,1.595,1.595+r.uniform(.21,.29),m[r.choice(['boek1','boek2','boek3'])],rand=.002); yy+=w+.002
    cil(B-.17,b-.35,2.195,2.42,.055,m['messing'],.035); cil(B-.17,a+.4,.995,1.23,.085,m['pot'],.05); bol(B-.17,b-.32,1.08,.085,m['messing'])
    model('GlassVaseFlowers',B-.17,b-.42,1.595,0,1.9,weg=('GlassTransmission',))
    # linkerwand: ramen van vloer tot plafond in zwart metaal
    for k in range(5):
        y=y0+k*L/4
        if k<4: doos(-B-.07,-B+.05,y-.03,y+.03,0,HG,m['zwart'],rand=.003,n='stijl')
    doos(-B-.07,-B+.05,y0,y0+L,0,.07,m['zwart'],rand=.003); doos(-B-.07,-B+.05,y0,y0+L,HG-.09,HG,m['zwart'],rand=.003); doos(-B-.04,-B+.03,y0,y0+L,2.86,2.9,m['zwart'],rand=.003)
    # gordijn in plooien
    import bmesh
    bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); N=150; pts=[]
    for i in range(N+1): t=i/N; y=y0+L-.62+t*1.24; pts.append((-B+.2+.055*math.sin(t*math.tau*9.5)+.012*math.sin(t*41),y))
    v=[[bm.verts.new((x,y,z)) for z in (.015,HG*.5,HG-.1)] for x,y in pts]
    for i in range(N):
        for j in range(2): f=bm.faces.new((v[i][j],v[i+1][j],v[i+1][j+1],v[i][j+1])); f.smooth=True
    me=bpy.data.meshes.new('gordijn'); bm.to_mesh(me); bm.free(); obj('gordijn',me,m['stof'])
    # plafond: stuc met verdiepte lichtgoten, houten balken en spots
    for x0,x1 in ((-B,-1.62),(-1.38,1.38),(1.62,B)): doos(x0,x1,y0,y0+L,HG,HG+.1,m['stuc'],rand=0,n='plafond')
    for s in (-1,1): doos(s*1.5-.125,s*1.5+.125,y0,y0+L,HG+.13,HG+.16,m['stuc'],rand=0); doos(s*1.5-.02,s*1.5+.02,y0,y0+L,HG+.085,HG+.12,m['lampkoel'],rand=0,n='lamp'); 
    for s in (-1,1):
        for q in (-1,1): doos(s*1.5+q*.125-.006,s*1.5+q*.125+.006,y0,y0+L,HG-.004,HG+.14,m['zwart'],rand=0)
    for k in range(2): doos(-B,B,y0+k*L/2-.07,y0+k*L/2+.07,HG-.2,HG+.0,m['noten'],tegel=1.3,rand=.006,n='balk')
    for x,y in ((-2.9,1.75),(2.9,1.75),(-2.9,5.25),(2.9,5.25)):
        cil(x,y0+y,HG-.09,HG+.01,.05,m['zwart']); cil(x,y0+y,HG-.094,HG-.09,.036,m['lampwarm'],n='lamp')
def licht(y0):
    for s in (-1,1): vlaklicht(s*1.5,y0+L/2,HG+.07,.2,L,85,'#d6e8ff',spreid=150)
    vlaklicht(B-.06,y0+L/2,HG-.17,.04,L,60,'#ffc98f',richt=(-.12,0,-1),spreid=95)
    for x,y,d in ((-2.15,1.75,1),(2.15,5.25,1)): spot(x*1.0,y0+y-1.5,HG-.1,330,(x,y0+y,1.3),46)       # op de tradepanelen
    for x,y in ((-3.7,5.25),(3.5,1.75)): spot(x*.92,y0+y,HG-.1,300,(x,y0+y,.4),62)
    vlaklicht(-B-.25,y0+L/2,2.2,3.6,L,60,'#7fb4ff',richt=(1,0,-.05))
    vlaklicht(B-.2,y0+L*.25,.93,.12,1.4,2.2,'#ffc98f'); vlaklicht(B-.2,y0+L*.25,1.53,.12,1.4,2.2,'#ffc98f'); vlaklicht(B-.2,y0+L*.25,2.13,.12,1.4,2.2,'#ffc98f')
def voet(x,y,rot):
    # sokkel waar het glazen tradepaneel in staat (het paneel zelf tekent de site live)
    c,s=math.cos(rot),math.sin(rot)
    o=doos(x-.98,x+.98,y-.17,y+.17,0,.44,MAT['steen'],tegel=2.4,rand=.012,rot=rot,n='sokkel'); doos(x-.95,x+.95,y-.035,y+.035,.44,.47,MAT['zwart'],rand=.004,rot=rot)
def booglamp(x,y,dx,dy):
    m=MAT; cil(x,y,0,.05,.17,m['steen'])
    pts=[(x,y,.05),(x,y,1.3),(x+dx*.12,y+dy*.12,2.05),(x+dx*.5,y+dy*.5,2.42),(x+dx*.9,y+dy*.9,2.2),(x+dx,y+dy,2.0)]
    c=bpy.data.curves.new('boog','CURVE'); c.dimensions='3D'; c.bevel_depth=.011; c.resolution_u=10; c.bevel_resolution=2; q=c.splines.new('BEZIER'); q.bezier_points.add(len(pts)-1)
    for b,p in zip(q.bezier_points,pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    o=bpy.data.objects.new('boog',c); bpy.context.scene.collection.objects.link(o); me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); obj('boog',me,m['messing'])
    cil(x+dx,y+dy,1.83,2.0,.19,m['messing'],.07); cil(x+dx,y+dy,1.832,1.836,.17,m['lampwarm'],n='lamp')
    l=bpy.data.lights.new('p','POINT'); l.energy=38; l.color=lin('#ffcf9a'); l.shadow_soft_size=.1; o=obj('licht',l); o.location=(x+dx,y+dy,1.76)
def lounge(y0):
    # zithoek aan het raam rechts-achter, leeshoek voor de wand links-voor
    m=MAT
    doos(-4.35,-2.35,y0+4.1,y0+6.4,.002,.018,m['kleed'],rand=.004,n='kleed')
    model('GlamVelvetSofa',-3.95,y0+5.25,0,math.pi/2,1.06,anders={'fabric':mat('fluweel','#23508f',.8,sheen=.6),'legs':m['messing'],'feet':m['zwart']})
    cil(-2.75,y0+5.25,.30,.335,.42,m['steen']); cil(-2.75,y0+5.25,0,.3,.05,m['messing']); cil(-2.75,y0+5.25,0,.02,.24,m['messing'])
    doos(-2.92,-2.68,y0+5.1,y0+5.42,.336,.36,m['boek1'],rand=.003,rot=.3); model('GlassVaseFlowers',-2.72,y0+5.02,.336,.6,1.5)
    booglamp(-4.3,y0+3.95,1.35,.95)
    model('SheenChair',3.8,y0+1.35,0,-math.pi/2+.35,1.22,dun=(9000,.3),anders={'fabric':mat('fluweel2','#c9d6e4',.8,sheen=.6),'wood':m['noten'],'metal':m['messing']}); model('SpecularSilkPouf',3.2,y0+2.35,0,0,1.3,dun=(5000,.08),anders={'silk':mat('fluweel','#23508f')})
    for x,y,h,r in ((-4.15,y0+2.0,2.5,1),(4.1,y0+3.6,2.7,2.4)):
        cil(x,y,0,.52,.2,m['pot'],.27); cil(x,y,.5,.505,.25,m['aarde']); boom('binnenboom','ash',x,y,.48,h,r,(1.7,2.1,1.3))
def ontvangst(y0):
    m=MAT
    doos(1.75,4.35,y0+2.2,y0+6.0,.002,.02,m['kleed'],rand=.004,n='kleed')
    fl={'fabric':mat('fluweel','#23508f'),'legs':m['messing'],'feet':m['zwart']}
    model('GlamVelvetSofa',4.0,y0+4.1,0,-math.pi/2,1.12,anders=fl)
    cil(2.75,y0+4.1,.30,.335,.5,m['steen']); cil(2.75,y0+4.1,0,.3,.05,m['messing']); cil(2.75,y0+4.1,0,.02,.27,m['messing']); model('GlassVaseFlowers',2.7,y0+4.2,.336,1,1.9); doos(2.62,2.9,y0+3.72,y0+3.96,.336,.36,m['boek1'],rand=.003,rot=-.3)
    model('SheenChair',2.6,y0+5.75,0,.35,1.2,dun=(9000,.3),anders={'fabric':mat('fluweel2','#c9d6e4'),'wood':m['noten'],'metal':m['messing']}); booglamp(4.35,y0+2.6,-1.2,.85)
    # tradingdesk: noten blad op stenen wangen, drie schermen (beeld komt live van de site)
    x,y=-2.75,y0+4.4; r=.42; c,s=math.cos(r),math.sin(r); P=lambda a,b:(x+a*c-b*s,y+a*s+b*c)
    def d(a0,a1,b0,b1,z0,z1,mm,**k):
        px,py=P((a0+a1)/2,(b0+b1)/2); return doos(px-(a1-a0)/2,px+(a1-a0)/2,py-(b1-b0)/2,py+(b1-b0)/2,z0,z1,mm,rot=r,**k)
    d(-1.2,1.2,-.42,.42,.71,.76,m['noten'],tegel=1.3,draai=True); d(-1.12,-1.04,-.38,.38,0,.71,m['steen'],tegel=2.4); d(1.04,1.12,-.38,.38,0,.71,m['steen'],tegel=2.4); d(-1.04,1.04,-.36,-.33,.2,.71,m['zwart'])
    for a,q in ((-.66,.3),(0,0),(.66,-.3)):
        px,py=P(a,.12-abs(a)*.18); o=doos(px-.32,px+.32,py-.014,py+.014,.92,1.31,m['zwart'],rand=.006,rot=r+q); px2,py2=P(a,.17); doos(px2-.02,px2+.02,py2-.02,py2+.02,.76,1.05,m['zwart'],rot=r)
    d(-.24,.24,-.2,-.06,.762,.778,m['zwart']); d(.32,.4,-.2,-.09,.762,.79,m['zwart']); model('DiffuseTransmissionPlant',*P(-1.0,.05),.76,0,.5,weg=('firefly',),dun=(4000,.35))
    model('SheenChair',*P(0,-.72),0,r+math.pi+.15,1.2,dun=(9000,.3))
    for xx,yy,h,q in ((-4.1,y0+6.35,2.8,1),(4.15,y0+.9,2.8,2.4),(-4.1,y0+1.3,2.6,4)):
        cil(xx,yy,0,.52,.2,m['pot'],.27); cil(xx,yy,.5,.505,.25,m['aarde']); boom('binnenboom','ash',xx,yy,.48,h,q,(1.7,2.1,1.3))
def eindwand(y):
    m=MAT
    for i in range(6): doos(-B+i*2*B/6+.002,-B+(i+1)*2*B/6-.002,y,y+.1,0,HG,m['steen'],tegel=2.8,rand=.002,los=True,n='eind')
    doos(-B,B,y-.02,y,0,.09,m['zwart'],rand=0); vlaklicht(0,y-.25,HG-.05,8.6,.08,70,'#ffd8ac',richt=(0,.25,-1),spreid=110)
    bpy.ops.object.text_add(location=(0,y-.05,1.9),rotation=(math.pi/2,0,0)); t=bpy.context.object; t.data.body='DALFON'; t.data.align_x='CENTER'; t.data.size=1.05; t.data.extrude=.03; t.data.bevel_depth=.004; t.data.space_character=1.12
    try: t.data.font=bpy.data.fonts.load('/home/claude/bron/letter.ttf')
    except Exception as e: print('letter',e)
    bpy.ops.object.convert(target='MESH'); t=bpy.context.object; t.data.materials.clear(); t.data.materials.append(m['messing']); t.name='letters'
if __name__=='__main__':
    random.seed(3); schoon(); materialen()
    for i in range(-1,3):
        ruimte(i*L); licht(i*L)
        if i>=0:
            for x,y,r in ((-2.15,1.75,.5),(2.15,5.25,-.5)): voet(x,i*L+y,r)
        (lounge if i>=0 else ontvangst)(i*L)
    eindwand(3*L)
    stad(320,120,700,sector=(math.pi*.55,math.pi*1.45),grond=-70)
    bpy.context.scene.view_settings.exposure=.55; camera((0,-6.6,1.72),(0.1,6,1.45),20); beeld('/home/claude/bron/uit/proef.png',1100,620,40)
