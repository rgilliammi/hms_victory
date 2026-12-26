import fs from 'node:fs'
import {createRequire} from 'node:module'
import {pathToFileURL,fileURLToPath} from 'node:url'
const web=fileURLToPath(new URL('../../web/',import.meta.url)),require=createRequire(web+'package.json')
const {NodeIO}=require('@gltf-transform/core'),{ALL_EXTENSIONS}=require('@gltf-transform/extensions')
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await require('draco3dgltf').createDecoderModule()})
const input=await io.read(web+'public/ship/ship.glb'),nodes=input.getRoot().listNodes()
const {components}=await import(pathToFileURL(web+'src/components.js'))
const T=await import(pathToFileURL(web+'node_modules/three/build/three.module.js'))
function part(pr){
 const g=new T.BufferGeometry()
 for(const [attr,key] of [['POSITION','position'],['NORMAL','normal'],['COLOR_0','color'],['TEXCOORD_0','uv'],['TEXCOORD_1','uv1']]){
   const a=pr.getAttribute(attr)
   if(a)g.setAttribute(key,new T.BufferAttribute(a.getArray(),a.getElementSize(),a.getNormalized()))
 }
 g.setIndex(new T.BufferAttribute(pr.getIndices().getArray(),1))
 return g
}

import {gzipSync} from 'node:zlib'
const {USDZExporter}=await import(pathToFileURL(web+'node_modules/three/examples/jsm/exporters/USDZExporter.js'))
const {MeshoptSimplifier:opt}=await import(pathToFileURL(web+'node_modules/meshoptimizer/meshopt_simplifier.js'))
await opt.ready
const spec=JSON.parse(fs.readFileSync(web+'public/ship/ship.json')),data=new Float32Array(fs.readFileSync(web+'public/ship/ropes.bin').buffer)
const load=JSON.parse(fs.readFileSync(web+'src/materials/load.json')),dest=process.argv[2]
if(!dest)throw Error('Provide an unused output directory')
fs.mkdirSync(dest)
const all=[],pal=[0x171812,0x29231b,0x482611,0x764324,0x995b33,0xb37342,0xcf8951,0xf2c36f,0x9d8971,0x473d33,0x413229,0x794627,0xa05d39,0x15243e,0x8c181c,0xe5ddc6,0x81929a,0xf0ca87,0xdccea9,0xc4b99d,0x96633f,0xefece2].map(x=>new T.Color(x))
const v=new T.Vector3(),white=pal[21]
function group(id){
 return all[id]??={verts:[],normals:[],colors:[],indices:[]}
}
function emit(g,pr,id,mat=null){
 const a=g.attributes,p=a.position,n=a.normal,col=a.color,raw=g.index.array
 const canvas=id==='canvas',shell=id==='hull'
 let idx=new Uint32Array(raw)
 if(idx.length>300&&id!=='flag'){
   const amount=shell?.53:canvas?.13:id==='carved'?.29:.2
   const [next]=opt.simplify(idx,p.array,3,3*Math.floor(idx.length*amount/3),shell?.012:canvas?.035:.044,['Prune','Permissive','ErrorAbsolute'])
   if(next.length)idx=next
 }
 const color=new T.Color()
 const remaps=new Map(),normal=new T.Vector3()
 const colors=[],pos=[],norms=[]
 for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i)
   if(mat)v.applyMatrix4(mat)
   const {x,y,z}=v
   if(y< -5.6)v.y+=load.keelRise*Math.min(1,(-y-5.6)/2.46)**1.35
   pos.push(v.clone())
   normal.fromBufferAttribute(n,i)
   if(mat)normal.transformDirection(mat)
   norms.push(normal.clone())
   if(canvas){
     const u=a.uv.getX(i),q=a.uv.getY(i)
     color.copy(pal[18]).multiplyScalar(.82+.11*Math.cos(u*1.27)+.028*Math.sin(q*.86))
   }else if(id==='glass'||id==='pane')color.copy(pal[16])
   else if(id==='gold')color.copy(pal[7])
   else if(id==='flag')color.copy(pr)
   else if(col){
     color.setRGB(col.getX(i)**2,col.getY(i)**2,col.getZ(i)**2)
     if(a.uv)color.multiplyScalar(.54+.51*Math.min(1,a.uv.getX(i)**2))
   }else color.copy(pal[4])
   colors.push(color.clone())
 }
 for(let i=0;i<idx.length;i+=3){
   const i0=idx[i],c=colors[i0]
   let bucket=0,d=Infinity
   if(shell){
     const {x,y,z}=v.copy(pos[i0]).add(pos[idx[i+1]]).add(pos[idx[i+2]]).multiplyScalar(1/3)
     const h=y-(x<3?1.6*((3-x)/31)**2:.95*((x-3)/25)**2)
     bucket=y<.17?12:((h>1.17&&h<2.46||h>3.44&&h<4.66||h>5.62&&h<6.74||h>7.7&&h<8.5)&&x<28.25?6:0)
   }else{
     for(let j=0;j<pal.length;j++){
       const r=pal[j],diff=(r.r-c.r)**2+(r.g-c.g)**2+(r.b-c.b)**2
       if(diff<d){d=diff;bucket=j}
     }
   }
   if(shell){
      // Clip faces at the strake boundaries before quantisation. Assigning a
      // single colour at each triangle centre left a sawtooth at the wales.
      const corners=[0,1,2].map(k=>{
        const j=idx[i+k],p=pos[j]
        const h=p.y-(p.x<3?1.6*((3-p.x)/31)**2:.95*((p.x-3)/25)**2)
        return {p,n:norms[j],s:h,y:p.y}
      })
      let upper=corners
      for(const [axis,height,paint] of [['y',.17,12],['s',1.17,0],['s',2.46,6],['s',3.44,0],['s',4.66,6],['s',5.62,0],['s',6.74,6],['s',7.7,0],['s',8.5,6],['s',Infinity,0]]){
        if(!upper.length)break
        const below=[],above=[]
        let a=upper.at(-1)
        for(const b of upper){
          if((a[axis]<height)!==(b[axis]<height)){
            const u=(height-a[axis])/(b[axis]-a[axis])
            const pt={p:a.p.clone().lerp(b.p,u),n:a.n.clone().lerp(b.n,u).normalize(),y:a.y+u*(b.y-a.y),s:a.s+u*(b.s-a.s)}
            below.push(pt);above.push(pt)
          }
          ;(b[axis]<height?below:above).push(b);a=b
        }
        if(below.length>2){
          const k=paint===6&&Math.abs(v.z)<.42?0:paint
          const bin=group(k),base=bin.verts.length/3
          for(const pt of below){
            bin.verts.push(...pt.p.toArray());bin.normals.push(...pt.n.toArray())
            bin.colors.push(...pal[k].toArray())
          }
          for(let j=2;j<below.length;j++)bin.indices.push(base,base+j-1,base+j)
        }
        upper=above
      }
      continue
   }
   const o=group(bucket+(canvas||id==='cloth'||id==='pane'||id==='glass'?32:0))
   for(let k=i;k<i+3;k++){
      const j=idx[k],key=j*32+bucket
      if(!remaps.has(key)){
        remaps.set(key,o.verts.length/3)
        o.verts.push(...pos[j].toArray())
        o.normals.push(...norms[j].toArray())
        o.colors.push(...(shell?pal[bucket]:colors[j]).toArray())
      }
      o.indices.push(remaps.get(key))
   }
 }
}
for(const n of nodes){
 const name=n.getName()
 if(name==='Static_inside')continue
 for(const pr of n.getMesh().listPrimitives()){
   const g=part(pr),id=pr.getMaterial().getName().slice(2)
   if(name.startsWith('Gun_')){
     // The pocket model uses a turned barrel with a dark bore.
     continue
   }
   emit(g,pr,id)
 }
}
const tube=new T.LatheGeometry([[0,-.28],[.28,0],[.23,1.2],[.17,2.72],[.21,2.83],[.21,2.93],[.089,2.93],[.089,2.54],[0,2.54]].map(a=>new T.Vector2(...a)),10).rotateZ(-Math.PI/2)
for(const gun of spec.guns)emit(tube,pal[0],'flag',new T.Matrix4().fromArray(gun.m))
const rope=group(1),a=new T.Vector3(),b=a.clone(),delta=a.clone(),up=new T.Vector3(0,1,0),u=a.clone(),w=a.clone()
for(let i=0;i<data.length;i+=12){
 if(data[i+3]<.021||data[i+1]<5||data[i+5]<5)continue
 a.fromArray(data,i);b.fromArray(data,i+4)
 const l=a.distanceTo(b)
 if(l<.2)continue
 delta.subVectors(b,a).normalize()
 u.crossVectors(delta,Math.abs(delta.y)>.95?new T.Vector3(0,0,1):up).normalize()
 w.crossVectors(delta,u)
 const base=rope.verts.length/3
 for(const point of [a,b])for(let j=0;j<3;j++){
   normalAt(j)
   function normalAt(k){
    const t=k*2*Math.PI/3
    v.copy(u).multiplyScalar(Math.cos(t)).addScaledVector(w,Math.sin(t))
    rope.normals.push(...v.toArray());rope.colors.push(...pal[1].toArray())
    rope.verts.push(...v.multiplyScalar(Math.min(.118,Math.max(.043,data[i+3]))).add(point).toArray())
   }
 }
 for(let j=0;j<3;j++){
    const z=base+j,q=base+(j+1)%3
    rope.indices.push(z,q,z+3,z+3,q,q+3)
 }
}
for(const [key,width,height] of [['ensign',10,5],['admiral',4.6,3]]){
 const [x,y,z]=spec.flags[key],nx=112,ny=56
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
  const r=(i+.5)/nx,t=(j+.5)/ny
  let id=Math.abs(t-.5)<.067||Math.abs(r-.5)<.035?14:21
  if(key==='ensign'&&r<.5&&t<.5){
    const d=Math.min(Math.abs(r-t),Math.abs(r+t-.5))
    id=Math.abs(r-.25)<.034||Math.abs(t-.25)<.045?14:d<.013?14:d<.041||Math.abs(r-.25)<.055||Math.abs(t-.25)<.072?21:13
  }
  const o=group(id+32),s=o.verts.length/3
  for(const [l,h] of [[i,j],[i+1,j],[i+1,j+1],[i,j+1]]){
    const m=l/nx
    o.verts.push(x-width*m,y-h*height/ny-.85*m,z+2*m+.42*Math.sin(m*11)*m)
    o.normals.push(0,0,1);o.colors.push(...pal[id].toArray())
  }
  o.indices.push(s,s+1,s+2,s,s+2,s+3)
 }
}
const {mergeVertices}=await import(pathToFileURL(web+'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js'))
const scene=new T.Scene(),pack=[],out=new T.Group()
scene.add(out);out.scale.setScalar(.009)
let tris=0
for(const [i,o] of all.entries())if(o){
 let g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(o.verts,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(o.normals,3));g.setIndex(o.indices)
 g.setAttribute('color',new T.Float32BufferAttribute(o.colors,3))
 g=mergeVertices(g,.00005)
 o.verts=g.attributes.position.array;o.normals=g.attributes.normal.array
 o.indices=g.index.array;o.colors=g.attributes.color.array
 g.deleteAttribute('color')
 const [quick]=opt.simplify(new Uint32Array(o.indices),o.verts,3,3*Math.floor(o.indices.length*.58/3),.033,['Prune','Permissive','ErrorAbsolute'])
 if(quick.length){
   const [remap,count]=opt.compactMesh(quick)
   const pos=new Float32Array(count*3),nor=new Float32Array(count*3)
   for(let j=0;j<remap.length;j++)if(remap[j]<count){
      pos.set(o.verts.subarray(j*3,j*3+3),remap[j]*3)
      nor.set(o.normals.subarray(j*3,j*3+3),remap[j]*3)
   }
   g=new T.BufferGeometry()
   g.setAttribute('position',new T.BufferAttribute(pos,3))
   g.setAttribute('normal',new T.BufferAttribute(nor,3))
   g.setIndex(new T.BufferAttribute(quick,1))
 }
 // Quick Look has no portable two-sided material. Keep the web stream
 // single-layer and explicitly reverse thin sheets only in the USDZ.
 if(i>=32){
   const back=g.clone(),ids=back.index.array,normals=back.attributes.normal.array
   for(let k=0;k<ids.length;k+=3){
     const temp=ids[k];ids[k]=ids[k+1];ids[k+1]=temp
   }
   for(let k=0;k<normals.length;k++)normals[k]=-normals[k]
   out.add(new T.Mesh(back,new T.MeshStandardMaterial({color:pal[i%32],roughness:.71})))
 }
 out.add(new T.Mesh(g,new T.MeshStandardMaterial({color:pal[i%32],roughness:.71})))
 const length=o.verts.length/3
 pack.push(new Uint32Array([length,o.indices.length]),Int16Array.from(o.verts,x=>Math.round(x*450)),Int8Array.from(o.normals,x=>Math.round(x*127)),Uint8Array.from(o.colors,x=>Math.min(255,Math.round(x*255))),new Uint32Array(o.indices))
 tris+=o.indices.length/3
}
console.log(tris)
const binary=Buffer.concat(pack.map(a=>Buffer.from(a.buffer)))
fs.writeFileSync(dest+'/roadstead.bin',gzipSync(binary),{flag:'wx'})
out.position.y=-new T.Box3().setFromObject(out).min.y
const file=await new USDZExporter().parseAsync(scene,{quickLookCompatible:true})
fs.writeFileSync(dest+'/victory.usdz',file,{flag:'wx'})
console.log(binary.length,file.length)
