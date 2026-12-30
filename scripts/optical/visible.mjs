// Orthographic depth maps: which triangles can be seen from outside, and
// whether a reduced mesh has opened a hole.
import {Worker,isMainThread,workerData} from 'node:worker_threads'

const VIEWS=48,PIXEL=.035,SLACK=.012,THREADS=6

// Even spread over the sphere, looking along the first axis.
function axes(view,views){
  const y=1-2*(view+.5)/views,r=Math.sqrt(1-y*y),t=view*Math.PI*(3-Math.sqrt(5))
  const d=[r*Math.cos(t),y,r*Math.sin(t)],l=Math.hypot(d[0],d[2]),u=[d[2]/l,0,-d[0]/l]
  return [d,u,[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]]]
}
function project(p,[d,u,w],pixel){
  const q=new Float32Array(p.length)
  for(let i=0;i<p.length;i+=3){
    q[i]=(p[i]*u[0]+p[i+1]*u[1]+p[i+2]*u[2])/pixel
    q[i+1]=(p[i]*w[0]+p[i+1]*w[1]+p[i+2]*w[2])/pixel
    q[i+2]=p[i]*d[0]+p[i+1]*d[1]+p[i+2]*d[2]
  }
  return q
}
function bounds(flat){
  const box=[Infinity,Infinity,-Infinity,-Infinity]
  for(const q of flat)for(let i=0;i<q.length;i+=3){
    box[0]=Math.min(box[0],q[i]);box[1]=Math.min(box[1],q[i+1])
    box[2]=Math.max(box[2],q[i]);box[3]=Math.max(box[3],q[i+1])
  }
  return {x:box[0],y:box[1],width:Math.ceil(box[2]-box[0])+2,height:Math.ceil(box[3]-box[1])+2}
}
function plane(q,f,i,box){
  const a=3*f[i],b=3*f[i+1],c=3*f[i+2],ax=q[a]-box.x,ay=q[a+1]-box.y
  const bx=q[b]-box.x-ax,by=q[b+1]-box.y-ay,cx=q[c]-box.x-ax,cy=q[c+1]-box.y-ay
  const area=bx*cy-by*cx,bz=q[b+2]-q[a+2],cz=q[c+2]-q[a+2]
  return {ax,ay,az:q[a+2],bx,by,bz,cx,cy,cz,area,gx:(bz*cy-cz*by)/area,gy:(cz*bx-bz*cx)/area}
}
function fill(flat,ids,box){
  const depth=new Float32Array(box.width*box.height).fill(Infinity)
  for(const [m,f] of ids.entries())for(let i=0;i<f.length;i+=3){
    const {ax,ay,az,bx,by,cx,cy,area,gx,gy}=plane(flat[m],f,i,box)
    if(Math.abs(area)<1e-9)continue
    const x1=Math.floor(ax+Math.max(0,bx,cx)),y1=Math.floor(ay+Math.max(0,by,cy))
    for(let y=Math.ceil(ay+Math.min(0,by,cy));y<=y1;y++)for(let x=Math.ceil(ax+Math.min(0,bx,cx));x<=x1;x++){
      const px=x-ax,py=y-ay,s=(px*cy-py*cx)/area,t=(bx*py-by*px)/area
      if(s<0||t<0||s+t>1)continue
      const z=az+gx*px+gy*py,k=y*box.width+x
      if(z<depth[k])depth[k]=z
    }
  }
  return depth
}

const share=(Type,list)=>{
  const out=new Type(new SharedArrayBuffer(list.length*Type.BYTES_PER_ELEMENT))
  out.set(list)
  return out
}
export async function visible(source,views=VIEWS){
  const meshes=source.map(m=>({p:share(Float32Array,m.p),i:share(Uint32Array,m.i)}))
  const seen=meshes.map(m=>share(Uint8Array,new Uint8Array(m.i.length/3)))
  await Promise.all(Array.from({length:Math.min(THREADS,views)},(_,first)=>new Promise((done,fail)=>{
    new Worker(new URL(import.meta.url),{workerData:{meshes,seen,views,first}}).on('error',fail)
      .on('exit',code=>code?fail(Error('Visibility worker stopped')):done())
  })))
  return seen
}
function look({meshes,seen,views,first}){
  const ids=meshes.map(m=>m.i)
  for(let view=first;view<views;view+=THREADS){
    const basis=axes(view,views),flat=meshes.map(m=>project(m.p,basis,PIXEL)),box=bounds(flat)
    const depth=fill(flat,ids,box)
    for(const [m,f] of ids.entries())for(let i=0;i<f.length;i+=3){
      if(seen[m][i/3])continue
      const {ax,ay,az,bx,by,bz,cx,cy,cz,area,gx,gy}=plane(flat[m],f,i,box)
      if(Math.abs(area)<1e-9)continue
      // The slope allowance covers rounding to a pixel on steep faces.
      const slack=SLACK+Math.min(.08,.75*(Math.abs(gx)+Math.abs(gy)))
      const steps=Math.min(24,Math.max(3,Math.ceil(Math.max(Math.hypot(bx,by),Math.hypot(cx,cy),Math.hypot(bx-cx,by-cy))/3)))
      test:for(let j=0;j<steps;j++)for(let k=0;k<steps-j;k++){
        const s=(j+1/3)/steps,t=(k+1/3)/steps
        const at=Math.round(ay+s*by+t*cy)*box.width+Math.round(ax+s*bx+t*cx)
        if(az+s*bz+t*cz<=depth[at]+slack){seen[m][i/3]=1;break test}
      }
    }
  }
}

// Holes, in square metres, in one skin of the first set that is open in the second.
export function holes(before,after,skin,views=20,pixel=.07){
  const found=[]
  for(let view=0;view<views;view++){
    const basis=axes(view,views),maps=[before,after].map(set=>set.map(m=>project(m.p,basis,pixel)))
    const box=bounds(maps[0]),[a,b]=[before,after].map((set,k)=>fill(maps[k],set.map(m=>m.i),box))
    const own=fill([maps[0][skin]],[before[skin].i],box),open=new Uint8Array(a.length)
    for(let i=0;i<a.length;i++)open[i]=own[i]<a[i]+.01&&b[i]>a[i]+.25
    for(let i=0;i<open.length;i++){
      // Count solid patches only. Lines and edges differ by a pixel.
      const core=k=>open[k]&&open[k-1]&&open[k+1]&&open[k-box.width]&&open[k+box.width]
      if(!core(i))continue
      const todo=[i];let count=0
      open[i]=0
      while(todo.length){
        const k=todo.pop();count++
        for(const n of [k-1,k+1,k-box.width,k+box.width])if(open[n]){open[n]=0;todo.push(n)}
      }
      if(count*pixel*pixel>.03){
        const x=(i%box.width+box.x)*pixel,y=(Math.floor(i/box.width)+box.y)*pixel,z=a[i]
        found.push({area:+(count*pixel*pixel).toFixed(3),view,at:[0,1,2].map(k=>+(x*basis[1][k]+y*basis[2][k]+z*basis[0][k]).toFixed(2))})
      }
    }
  }
  return found.sort((a,b)=>b.area-a.area)
}
if(!isMainThread&&workerData?.meshes)look(workerData)
