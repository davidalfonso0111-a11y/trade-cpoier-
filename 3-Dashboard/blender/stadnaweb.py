from PIL import Image; import numpy as np
P='/home/claude/trade-cpoier-/3-Dashboard/public/gebouw/'
for n in ('laag','hoog'):
    a=np.asarray(Image.open(f'/home/claude/bron/uit/stad_{n}.png').convert('RGB')).astype(np.float32)/255
    a=np.clip((a-.055)/.93,0,1); h=a.shape[0]; y=np.arange(h)/h
    if n=='laag': a*=np.clip(1-(y-.5)*2.6,.28,1)[:,None,None]
    i=Image.fromarray((a*255).astype(np.uint8)); i.save(P+f'stad_{n}.webp',quality=88); i.resize((3072,768),Image.LANCZOS).save(P+f'stad_{n}_klein.webp',quality=84); print(n,i.size)
