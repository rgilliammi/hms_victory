"""cloud panorama and tileable noise for the web scene"""
import sys,os; import bpy,numpy as np
im=bpy.data.images.load(os.path.abspath('cache/clouds.exr')); w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(h,w,4)
print('clouds',w,h,'max',a.max((0,1)),'mean',a.mean((0,1)))
a=a.reshape(h//2,2,w//2,2,4).mean((1,3))[::-1]; rgb=a[...,:3]; rgb=rgb/(1+rgb); np.save('cache/clouds_web.npy',np.concatenate([rgb,a[...,3:]],-1).astype(np.float32))
