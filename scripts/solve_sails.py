import sys,os,pickle; sys.path.insert(0,'scripts')
import cloth
for f in sys.argv[1:]: P,R,a,b,l,k=pickle.load(open(f,'rb')); cloth.relax(P,R,a,b,l,**k); os.remove(f)
