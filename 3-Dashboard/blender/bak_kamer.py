from bak import *; import kamer as K
from kamer import *
px,sp=int(sys.argv[1]),int(sys.argv[2])
random.seed(3); schoon(); materialen(); mod={}
for i in range(-1,4):
    oud=set(bpy.data.objects); random.seed(10+(i>=0)); ruimte(i*L)
    if i>=0:
        for x,y,r in ((-2.15,1.75,.5),(2.15,5.25,-.5)): voet(x,i*L+y,r)
        lounge(i*L)
    else: ontvangst(i*L)
    mod[i]=[o for o in bpy.data.objects if o not in oud and o.type=='MESH']; licht(i*L)
oud=set(bpy.data.objects); eindwand(4*L); eind=[o for o in bpy.data.objects if o not in oud and o.type=='MESH']
doos(-B,B,-L-.1,-L,0,HG,MAT['stuc'],rand=0)      # achterwand, alleen voor het licht
stad(320,120,700,sector=(math.pi*.55,math.pi*1.45),grond=-70)
if not os.path.exists('/home/claude/bron/uit/kamer.hdr'): omgeving((0,L*1.5,1.7),'/home/claude/bron/uit/kamer.hdr')
U='/home/claude/bron/uit'
import bak as BM
BM.WEGREGEL=lambda p,n:(p.z<=.001 and n.z<.5) or (p.z>HG+.02 and n.z>.5) or (p.x>B+.02 and n.x>.5) or (p.x<-B-.04 and n.x<-.5)
klaar=[]
for n,obs,o in (('ontvangst',mod[-1],(0,0,0)),('galerij',mod[1],(0,L,0)),('eind',eind,(0,4*L,0))): klaar.append((n,bak(n,obs,px if n!='eind' else px//2,sp,U,punt_sp=int(sys.argv[3])),o))
for n,obs,o in klaar: export(obs,f'{U}/{n}.glb',o)
