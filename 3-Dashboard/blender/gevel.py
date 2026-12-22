import numpy as np, cv2
# kantoorgevels bij nacht: elk raam eigen licht, jaloezie en diepte
for k in range(4):
    r=np.random.default_rng(100+k); W,H=1024,2048; cx,cy=[(32,42),(48,36),(26,50),(64,40)][k]; img=np.zeros((H,W,3),np.float32); img[:]=[.012,.017,.028]
    nx,ny=W//cx,H//cy; rij=r.random(ny)
    for y in range(ny):
        for x in range(nx):
            h=.6 if rij[y]>.88 else (.05 if rij[y]<.3 else .24); aan=r.random()<h
            t=r.random(); kl=np.array([1.,.72,.42]) if t<.55 else np.array([1.,.88,.70]) if t<.8 else np.array([.62,.82,1.])
            s=(r.uniform(.25,1)**1.6)*.9 if aan else r.uniform(.002,.010)
            if not aan: kl=np.array([.35,.55,.9])
            x0,y0=x*cx+3,y*cy+5; w,hh=cx-6,cy-11
            g=np.linspace(1.15,.55,hh)[:,None]*np.ones((1,w)); 
            if aan and r.random()<.35: b=int(hh*r.uniform(.2,.75)); g[:b]*=.42+.12*(np.arange(b)[:,None]%4<2)
            if aan and r.random()<.4: q=int(w*r.uniform(.2,.6)); g[int(hh*.62):,q:q+max(3,w//6)]*=.25
            img[y0:y0+hh,x0:x0+w]=g[...,None]*kl*s
    img=cv2.GaussianBlur(img,(0,0),.7); cv2.imwrite(f'tex/gevel{k}.png',(np.clip(img,0,1)**(1/2.2)*255)[...,::-1])
