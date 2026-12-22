import numpy as np, cv2
N=1536
def fbm(seed,b,octv=6,sx=1,sy=1):
    r=np.random.default_rng(seed); f=np.fft.fft2(r.standard_normal((N,N)))
    ky,kx=np.meshgrid(np.fft.fftfreq(N)*N*sy,np.fft.fftfreq(N)*N*sx,indexing='ij'); k=np.sqrt(kx**2+ky**2); k[0,0]=1
    a=k**-b; a[k<1.5]=0; x=np.real(np.fft.ifft2(f*a)); return (x-x.mean())/x.std()
def warp(img,dx,dy):
    y,x=np.mgrid[0:N,0:N].astype(np.float32); return cv2.remap(img.astype(np.float32),(x+dx.astype(np.float32))%N,(y+dy.astype(np.float32))%N,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def marmer(seed,basis,ader,wolk,fijn=.05):
    dx,dy=fbm(seed,1.7)*75,fbm(seed+1,1.7)*75
    v=np.zeros((N,N))
    for i,(w,b) in enumerate([(1,.018),(.6,.012),(.38,.008)]):
        n=warp(fbm(seed+3+i,2.0-.12*i),dx,dy); v+=w*np.exp(-np.abs(n)/ (b*2.2))*np.clip(.55+.5*fbm(seed+9+i,1.9),0,1.2)
    v=np.clip(v,0,1); c=np.clip(.5+.28*warp(fbm(seed+20,1.8),dx,dy),0,1)[...,None]
    img=np.array(basis)*(1-c*.5)+np.array(wolk)*(c*.5); img=img*(1-v[...,None])+np.array(ader)*v[...,None]; img*=1+fijn*.35*fbm(seed+30,.7)[...,None]
    return np.clip(img,0,1)
w=lambda n,i:cv2.imwrite(n,(i[...,::-1]*255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,92])
w('tex/marmer_donker.jpg',marmer(3,(.075,.10,.15),(.50,.60,.72),(.035,.05,.085)))
w('tex/marmer_licht.jpg',marmer(11,(.80,.81,.82),(.36,.42,.50),(.66,.69,.73),.03))
b=np.clip(.5+.12*fbm(50,1.5)+.05*fbm(51,.8),0,1)[...,None]; w('tex/beton.jpg',np.array([.55,.57,.60])*(.72+.45*b))
