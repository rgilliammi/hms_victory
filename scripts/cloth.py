"""Position-based cloth solver for sails (numpy, multi-level). Canvas is nearly inextensible,
so gusts, gravity and the shorter bolt rope make real creases instead of drawn-on ones."""
import numpy as np
def upn(rs,shape,k):
    """smooth noise, k cells across, range about -1..1"""
    g=rs.normal(size=(k+3,k+3)); a=np.linspace(0,k,shape[0]); b=np.linspace(0,k,shape[1])
    def B(t):
        i=np.minimum(t.astype(int),k-1); f=t-i; return i,np.stack([(1-f)**3,3*f**3-6*f**2+4,-3*f**3+3*f**2+3*f+1,f**3],-1)/6
    ia,wa=B(a); ib,wb=B(b); r=np.zeros(shape)
    for m in range(4):
        for n in range(4): r+=g[np.ix_(ia+m,ib+n)]*np.outer(wa[:,m],wb[:,n])
    return r/max(r.std(),1e-6)*.5
def _proj(p,w,a,b,L,k,kc):
    d=p[b]-p[a]; l=np.sqrt((d*d).sum(-1))+1e-9; s=w[a]+w[b]+1e-9; c=(l-L)/(l*s); c*=np.where(c>0,k,kc); d*=c[...,None]
    p[a]+=d*w[a][...,None]; p[b]-=d*w[b][...,None]
def normals(p):
    n=np.cross(np.gradient(p,axis=0),np.gradient(p,axis=1)); return n/(np.linalg.norm(n,axis=-1,keepdims=True)+1e-9)
def relax(P,R,pin,pin_full,lee,**k):
    """cached: identical inputs reuse the settled shape in cache/"""
    import hashlib,os
    h=hashlib.sha1(open(__file__,'rb').read()); [h.update(np.ascontiguousarray(np.round(np.asarray(a,float),5)).tobytes()) for a in(P,R,pin,pin_full,lee)]; h.update(repr(sorted((a,np.round(b,6).tolist() if b is not None else None) for a,b in k.items())).encode())
    os.makedirs('cache',exist_ok=True); f='cache/'+h.hexdigest()+'.npy'
    if os.path.exists(f): return np.load(f)
    if os.environ.get('COLLECT'):                 # first pass: only write the job down, solve_sails.py runs them side by side
        import pickle; pickle.dump((P,R,pin,pin_full,lee,k),open(f[:-3]+'job','wb')); return np.asarray(P,np.float32)
    p=_relax(P,R,pin,pin_full,lee,**k); np.save(f,p); return p
def _relax(P,R,pin,pin_full,lee,press=1.,grav=.16,seed=0,edge=.968,seam=None,seam_k=.988,bag=.014,flutter=.5,stiff=.03,gust=.5,corner=.075,tight=None,steps=(260,220,260)):
    """P start (nu,nv,3), R flat cut pattern (nu,nv,2), both (4k+1). returns settled positions caught mid-gust"""
    rs=np.random.RandomState(seed); nu,nv=P.shape[:2]; P=P.astype(np.float32); lee=np.asarray(lee,np.float32); p=None
    noise=[upn(rs,(nu,nv),k) for k in(3,6,11)]; I_,J_=np.meshgrid(np.linspace(0,1,nu),np.linspace(0,1,nv),indexing='ij'); sx=np.linalg.norm(P[-1,-1]-P[0,-1]); sy=np.linalg.norm(P[0,-1]-P[0,0])
    slack=sum(k_*np.exp(-np.hypot((I_-a_)*sx,(J_-b_)*sy)/(.20*(sx+sy)/2)) for a_,b_,k_ in((0,1,1.),(1,1,1.),(0,0,.5),(1,0,.5)))      # spare cloth at the corners gathers into drag folds
    slack=corner*slack+.035*np.exp(-np.minimum(I_,1-I_)*sx/.9)*(1+.6*upn(rs,(nu,nv),7)); bagN=upn(rs,(nu,nv),9); ph=rs.uniform(0,6,4); U=np.linspace(-1,1,nu)[:,None]*np.ones((1,nv)); T=np.ones((nu,1))*np.linspace(0,1,nv)[None]
    for L,ns in zip((4,2,1),steps):
        q=P[::L,::L].copy()
        if p is None: p=q.copy()
        else:
            z=np.zeros(q.shape,np.float32); z[::2,::2]=p; z[1::2,::2]=(p[1:]+p[:-1])/2; z[:,1::2]=(z[:,2::2]+z[:,:-1:2])/2; p=z+rs.normal(size=z.shape).astype(np.float32)*.004
        pm=(pin if L==1 else pin_full)[::L,::L]; w=np.where(pm,0,1).astype(np.float32); p[pm]=q[pm]
        r=R[::L,::L]; n,m=q.shape[:2]; bg=1+bag*bagN[::L,::L]+slack[::L,::L]
        ln=lambda a,b:np.sqrt(((r[b]-r[a])**2).sum(-1))
        cons=[]
        def add(a,b,k,kc,mul=None): cons.append((a,b,(ln(a,b)*(bg[a]+bg[b])/2*(1 if mul is None else mul)).astype(np.float32),k,kc))
        A=slice(None)
        mv=np.ones((n,m)); mu=np.ones((n,m)); mv[0]=mv[-1]=edge; mu[:,-1]=edge
        if L==1 and seam: mv[seam//2::seam]*=seam_k
        if tight is not None and L<=2:
            for i,k in tight: mv[min(n-1,round(i/L))]*=k
        for c in(0,1): a,b=np.s_[c:n-1:2,:],np.s_[c+1:n:2,:]; add(a,b,1.,.55,mu[a]); a,b=np.s_[:,c:m-1:2],np.s_[:,c+1:m:2]; add(a,b,1.,.55,mv[a])
        for c in(0,1): add(np.s_[c:n-1:2,0:m-1],np.s_[c+1:n:2,1:m],.4,.12); add(np.s_[c:n-1:2,1:m],np.s_[c+1:n:2,0:m-1],.4,.12)
        for c in range(4): add(np.s_[c:n-2:4,:],np.s_[c+2:n:4,:],.0,stiff); add(np.s_[:,c:m-2:4],np.s_[:,c+2:m:4],.0,stiff)
        N=[k[::L,::L] for k in noise]; u,t=U[::L,::L],T[::L,::L]; h=1/110 if L>1 else 1/220; v=np.zeros_like(p); it=4 if L>1 else 5
        gl=np.exp(-((1-np.abs(u))/.16))+.6*np.exp(-(1-t)/.10)
        for s in range(ns):
            tm=s*h; nn=normals(p); nn*=np.sign((nn*lee).sum(-1,keepdims=True)+1e-6) if s<40 else sg;
            if s==39: sg=np.sign((normals(p)*lee).sum(-1,keepdims=True)+1e-6).mean(); sg=1. if sg>0 else -1.
            f=press*(1+gust*(1.2*N[0]*np.cos(1.3*tm+ph[0])+N[1]*np.cos(2.7*tm+ph[1])+.8*N[2]))
            f=f+press*flutter*gl*(np.sin(9*t*3.1+2.5*u-7*tm+ph[2])+.6*np.sin(17*t*3.1-11*tm+ph[3]+3*u))
            a=(nn*(10*f)[...,None]).astype(np.float32); a[...,2]-=10*grav
            o=p.copy(); v=v*(.985 if s<ns*.6 else .97)+a*h; sp=np.sqrt((v*v).sum(-1,keepdims=True)); v*=np.minimum(1,6/(sp+1e-6)); p=p+v*h*w[...,None]
            for _ in range(it):
                for a_,b_,l_,k_,kc_ in cons: _proj(p,w,a_,b_,l_,k_,kc_)
            v=(p-o)/h
    return p
class Surf:
    """bilinear lookup on the settled cloth; u in [u0,1], v in [0,1]"""
    def __init__(s,p,u0=-1.,flip=None):
        s.p=np.asarray(p,float); s.u0=u0; n=normals(s.p); s.n=n if (n*np.asarray(flip)).sum()>0 else -n
    def at(s,A,u,v):
        a=min(max((u-s.u0)/(1-s.u0),0),1)*(A.shape[0]-1); b=min(max(v,0),1)*(A.shape[1]-1); i=min(int(a),A.shape[0]-2); j=min(int(b),A.shape[1]-2); a-=i;b-=j
        return A[i,j]*(1-a)*(1-b)+A[i+1,j]*a*(1-b)+A[i,j+1]*(1-a)*b+A[i+1,j+1]*a*b
