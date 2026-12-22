import sys; from PIL import Image; import shutil,os
P='/home/claude/trade-cpoier-/3-Dashboard/public/gebouw/'
for n in sys.argv[1:]: Image.open(f'/home/claude/bron/uit/{n}.png').save(P+n+'.webp',quality=94,method=6)
for f in ('materialen.json','kamer.hdr','toren.hdr'):
    if os.path.exists('/home/claude/bron/uit/'+f): shutil.copy('/home/claude/bron/uit/'+f,P+f)
