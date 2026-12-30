// Offline conversion from the fitted model. Keep all coordinates in ship space.
async function prepare(ship,T,opt,catalog,meta){
 await opt.ready
 const V=()=>new T.Vector3(),m=new T.Matrix4(),v=V(),n=V(),a=V(),b=V(),c=V()
 const bins=new Map(),done=new Set(),collision=[]
 // An 18 mm simplification allowance can remove the entire mug handle
 // or flatten a brass hinge. Identify handhelds before splitting into cells.
 const handhelds=new Set()
 for(const {group} of ship.desk.props) group.traverse(o=>{if(o.isMesh)handhelds.add(o)})
 const {J,sails,lids,guns}=ship
 for(const [x0,x1,y0,y1,z0,z1,fixture] of [[-2.7,-.15,5.1,7.2,2.25,4.1,ship.passage],[-16.1,-12.7,-1.68,-.53,-5,5,ship.passage],[-15.16,-13.3,-.64,.18,-5,5,ship.yard.press]]){
   for(let i=Math.floor((x0+33)*16);i<(x1+33)*16;i++)for(let j=Math.floor((y0+6.75)*16);j<(y1+6.75)*16;j++)for(let k=Math.floor((z0+8)*16);k<(z1+8)*16;k++)
     if(fixture.contains((i+.5)/16-33,(j+.5)/16-6.75,(k+.5)/16-8))collision.push((j*256+k)*1088+i)
 }
 const kinds=['paint','wood','deck','metal','cloth','gold','carved','hull','lamp','flame','glass','grating','canvas','copper','ink','ensign','admiral']
 const header={kinds,collision,parts:[],sails:{},guns:[],lids:[],lights:[],prints:[],vessels:ship.lightwork.vesselProfiles}
 // Small sheets need sub-millimetre precision. Sample the fitted surfaces
 // before mesh reduction, preserving the camber, gutter and page artwork.
 function printGrid(o,key){
   const {widthSegments:w,heightSegments:h}=o.geometry.parameters
   const p=o.geometry.attributes.position
   const nx=Math.min(w,12),ny=Math.min(h,8),grid=[]
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
     const k=Math.round(j*h/ny)*(w+1)+Math.round(i*w/nx)
     v.fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld)
     grid.push(Math.round(v.x*10000),Math.round(v.y*10000),Math.round(v.z*10000))
   }
   header.prints.push([key,nx,ny,grid])
 }
 // Transparent architecture is a separate pass in Walk, with no decimation.
 for(const o of catalog)if(['Gallery lights','Cabin lights'].includes(o.name)){
   header.lights.push(...Array.from(o.geometry.attributes.position.array,v=>Math.round(v*10000)/10000))
 }
 if(header.lights.length!==75*18)throw Error('Incomplete glazing export')
 const sash=catalog.find(o=>o.name==='Galley sash glass')
 if(!sash||!ship.yard.stats.gratingBeds?.cuts.soffit||!ship.yard.stats.beakhead?.doors||!ship.yard.stats.beakhead.heads?.soffit)throw Error('Incomplete working spaces')
 const pane=sash.geometry.toNonIndexed().attributes.position
 header.workingSpaces={roundhouses:true,wheel:J.wheel,lamps:ship.J.lamps,sash:Array.from(pane.array,v=>Math.round(v*10000)/10000)}
 for(const [name,s] of Object.entries(sails)){
    const {b,area,centre,axis,tackV,ang0}=s
    header.sails[name]={b,area,centre:centre.toArray(),axis:axis?.toArray(),tackV:tackV?.toArray(),ang0}
 }
 for(const g of guns){
    const {name,k,deck,shift,side,base,l}=g
    header.guns.push({name,k,deck,shift,side,base,l})
 }
 const gunGroups=new Map(),lidGroups=new Map()
 for(const g of guns)for(const caster of g.ms){
   const o=catalog.find(it=>it!==caster&&it.isInstancedMesh&&it.geometry===caster.geometry)
   if(o)gunGroups.set(o,'gun/'+g.k+'/'+g.shift)
 }
 for(const l of lids){
    if(!lidGroups.has(l.im))lidGroups.set(l.im,'lid/'+lidGroups.size)
    header.lids.push({id:lidGroups.get(l.im),m:l.m.toArray(),shut:l.shut,open:l.open})
 }
 const damp=x=>Math.round(Math.min(1,Math.max(0,x))*255)
 // Collapsing an eased edge leaves one corner shared by three faces, with a
 // diagonal normal that shades a flat board like a cushion. Give a face back
 // its own normal where a corner leans more than 40 degrees away from it.
 // Coarse cylinders stay smooth, as do shapes that bend or were carved.
 const rigid=new Set(['paint','wood','metal','gold','deck'])
 const encode=(g,idx,o,kind,tag,world,light)=>{
   const {position,normal,color,uv,uv1}=g.attributes
   const transformed=new Map()
   const flat=V(),corner=V(),edge=V()
   const square=rigid.has(kind)&&normal&&!g.attributes.drink
   const type=kinds.indexOf(kind),plain=!color
   const raw=o.material.color??new T.Color(.27,.19,.09)
   const base=raw.r===1&&raw.g===1&&raw.b===1?[.82,.74,.58]:raw.toArray().map(Math.sqrt)
   const nm=new T.Matrix3().getNormalMatrix(world)
   function put(j,part,face){
     if(face){
       corner.fromBufferAttribute(normal,j)
       const lean=corner.dot(flat)
       if(Math.abs(lean)>=.766*corner.length())face=false
     }
     const k=transformed.get(j)
     if(!face&&k&&k[0]===part){part.idx.push(k[1]);return}
     v.fromBufferAttribute(position,j).applyMatrix4(world)
     if(face)n.copy(flat).applyMatrix3(nm).normalize()
     else if(normal)n.fromBufferAttribute(normal,j).applyMatrix3(nm).normalize()
     else n.set(0,1,0)
     const dst=part.p.length/3
     if(!face)transformed.set(j,[part,dst])
     part.idx.push(dst)
     part.p.push(v.x,v.y,v.z)
     part.normal.push(Math.round(n.x*127),Math.round(n.y*127),Math.round(n.z*127),type)
     let rgb=plain?base:[color.getX(j),color.getY(j),color.getZ(j)]
     let sky=plain?1:uv?.getX(j)??1,lamp=plain?0:1-(uv?.getY(j)??1)
     if(light){sky*=light[0];lamp+=light[1]}
     if(kind==='canvas')rgb=[.95,.887,.745]
     if(kind==='glass')rgb=[.57,.69,.73]
     const dye=g.attributes.drink
     if(dye)rgb=[dye.getX(j),dye.getY(j),dye.getZ(j)].map(Math.sqrt)
     if(kind==='lamp'||kind==='flame')rgb=[1,.73,.28]
     part.col.push(damp(rgb[0]),damp(rgb[1]),damp(rgb[2]),damp(sky))
     const cloth=kind==='canvas'||kind==='ensign'||kind==='admiral'
     // Desktop rope vertices store a discriminator and twist phase in uv1.
     // Decode them here so packed hemp does not become polished metal.
     const laid=kind==='cloth' && uv1 && uv1.getX(j)<-.5
     const roughness = laid ? .87 : (uv1?.getX(j) ?? .6)
     const metal = laid ? 0 : 1-(uv1?.getY(j)??1)
     part.surf.push(damp(lamp),damp(roughness),damp(cloth?uv.getX(j):metal),damp(cloth?uv.getY(j):0))
   }
   for(let i=0;i<idx.length;i+=3){
      let id=tag
      if(!id){
       a.fromBufferAttribute(position,idx[i]);b.fromBufferAttribute(position,idx[i+1]);c.fromBufferAttribute(position,idx[i+2])
       v.copy(a).add(b).add(c).multiplyScalar(1/3).applyMatrix4(world)
       const h=v.y-(v.x<3?1.6*((3-v.x)/31)**2:.95*((v.x-3)/25)**2)*Math.min(1,Math.max(0,(v.y+2)/3))
       const level=h< -1.81?0:h<.54?1:h<2.84?2:h<5.04?3:h<7.19?4:h<10?5:h<15?6:7
       const x=Math.min(5,Math.max(0,Math.floor((v.x+32)/11)))
       id=kind==='hull'?'shell/all':kind==='deck'?'plank/'+level:'cell/'+level+'/'+x+'/'+(v.z>2?1:v.z< -2?-1:0)
      }
      let part=bins.get(id)
      if(!part){part={id,p:[],normal:[],col:[],surf:[],idx:[]};bins.set(id,part)}
      let face=false
      if(square){
       a.fromBufferAttribute(position,idx[i]);b.fromBufferAttribute(position,idx[i+1]);c.fromBufferAttribute(position,idx[i+2])
       flat.copy(b).sub(a).cross(edge.copy(c).sub(a))
       face=flat.lengthSq()>1e-14
       flat.normalize()
      }
      put(idx[i],part,face);put(idx[i+1],part,face);put(idx[i+2],part,face)
   }
 }
 const apertures=[]
 for(let j=0;j<header.lights.length;j+=18){
   const bounds=new T.Box3()
   for(let i=j;i<j+18;i+=3)bounds.expandByPoint(v.fromArray(header.lights,i))
   apertures.push(bounds.expandByScalar(.15))
 }
 // Simplification across the raked return windows can turn two narrow
 // muntins into a triangle across the glass. Pin their boundary in both
 // detail levels. The first pass may still be in local coordinates.
 const bore=boreMask(ship.measured.messLeads)
 function simplify(idx,p,target,error,world,protect){
   const flags=['Prune','Permissive','ErrorAbsolute']
   if(protect){
     const lock=new Uint8Array(p.length/3)
     let count=0
     for(let j=0;j<lock.length;j++){
       v.fromArray(p,j*3)
       if(world)v.applyMatrix4(world)
       const cabin=v.y>6.25&&v.y<7.7&&(
         (Math.abs(v.x+25.2)<.23&&Math.abs(v.z-4.05)<.23)||
         (Math.abs(v.x+23)<.37&&Math.abs(Math.abs(v.z)-2.8)<.72)||
         (Math.abs(v.x+21.5)<1.94&&Math.abs(v.z)<1.45&&v.y>6.26&&v.y<7.52))
       const grille=v.y>-.55&&v.y<.13&&v.x< -13.21&&v.x> -20.25&&Math.abs(Math.abs(v.z)-2.55)<.131
       // Open outlines of the painted name can collapse under area pruning.
       // Use the same curved face as transom.js in both portable detail levels.
       const h=v.y-4.9+.00152*v.z*v.z
       const nameboard=Math.abs(v.z)<4.45&&Math.abs(h)<.36&&Math.abs(v.x+31.045+.34*h-.0143*v.z*v.z)<.003
       if(bore(v.x,v.y,v.z)||nameboard||grille||cabin||(v.y>5&&v.y<12.5&&(v.x< -16||v.x>25)&&apertures.some(box=>box.containsPoint(v)))){
         lock[j]=1
         count++
       }
     }
     if(count)return opt.simplifyWithAttributes(idx,p,3,new Float32Array(),0,[],lock,target,error,['Permissive','ErrorAbsolute'])
   }
   return opt.simplify(idx,p,3,target,error,flags)
 }
 let input=0
 for(const o of catalog){
   // A second reduction of the detailed casks cuts through their hoops.
   // Bake the closed radial mesh once, before visibility culling.
   if(o.userData.cooperage)o.visible=o.userData.cooperage==='far'
   const [name,parent,surface,layer,visible,t,count,attrs]=meta(o)
   if(name==='Moving truck contacts'||layer!==1||!visible||!t||name==='Visibility bounds'||o===ship.ropes||o.geometry.isInstancedBufferGeometry||o.material.colorWrite===false)continue
   let q=o,rootTag=''
   while(q){
     if(!q.visible)break
     for(const key of ['wheel','bell','capMain','capFore','rudder'])if(q===ship.parts[key])rootTag='pivot/'+key
     if(q.name.startsWith('Spar_'))rootTag='yard/'+q.name.slice(5)
     q=q.parent
   }
   if(q)continue
   const g=o.geometry,attr=g.attributes
   let tag=rootTag,kind=surface.replace(/I$/,'')
   if(name.startsWith('Sail_')){tag='sail/'+name.slice(5);kind='canvas'}
   if(name==='ensign'||name==='admiral'){tag='flag/'+name;kind=name}
   const print=o.material.userData.print
   if(print!==undefined&&o.geometry.parameters?.widthSegments<=60){
     printGrid(o,print)
     continue
   }
   if(attr.drink)kind='paint'
   const fine=handhelds.has(o)
   if(fine&&!kind&&o.material.metalness>.3)kind='metal'
   if(!kind){
     if(attr.source)kind='flame'
     else if(attr.tint||o.material.transparent)continue
     else kind='ink'
   }
   if(kind==='pane')continue
   if(gunGroups.has(o))tag=gunGroups.get(o)
   else if(lidGroups.has(o))tag=lidGroups.get(o)
   else if(count&&surface.endsWith('I')&&['woodI','metalI'].includes(surface)&&count<100&&catalog.some(it=>it.geometry===g&&it.name==='Ordnance shadows'))continue
   else if(!o.userData.cooperage&&count&&surface.endsWith('I')&&ship.guns.some(gun=>gun.ms.some(it=>it.count===count))&&['metalI','woodI'].includes(surface))continue
   if(tag.startsWith('gun/')&&done.has(tag+kind))continue
   done.add(tag+kind)
   const p=attr.position
   let idx=g.index?new Uint32Array(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i)
   const staticLevel=parent==='Static_inside'||parent==='Static_outside'||name.startsWith('Section ')&&!!g.attributes.position.normalized
   const shell=['deck','hull'].includes(kind)
   const simple=name.startsWith('Turns ' )?.12:kind==='canvas'?.17:tag.startsWith('gun/')?.65:staticLevel?.44:shell?.65:kind==='ink'?.2:.105
   // Every port shares one of four lids. Keep them whole: their 12 mm boards
   // are thinner than the allowance, which sank corners into the backing.
   if(!o.userData.cooperage&&!tag.startsWith('lid/')&&idx.length>180&&!name.match(/^(ensign|admiral)$/)){
     const error=fine?.0012:shell?.004:kind==='canvas'?.043:staticLevel?.012:kind==='cloth'?.024:.018
     const [next]=simplify(idx,p.array,3*Math.floor(idx.length*simple/3),error,o.matrixWorld,['paint','cloth','wood','metal'].includes(kind)&&!count)
     if(next.length)idx=next
   }
   input+=t
   if(tag.startsWith('gun/')||tag.startsWith('lid/'))encode(g,idx,o,kind,tag,new T.Matrix4())
   else if(count){
    for(let j=0;j<count;j+=name==='Shingle'?12:1){
      o.getMatrixAt(j,m);m.premultiply(o.matrixWorld)
      const l=attr.iLight
      encode(g,idx,o,kind,tag,m,l?[l.getX(j),l.getY(j)]:null)
    }
   }else encode(g,idx,o,kind,tag,o.matrixWorld)
 }

 const chunks=[]
 let total=0,vertices=0
 for(const [id,part] of bins){
    const {p,normal,col,surf,idx}=part
    const xyz=Int16Array.from(p,x=>Math.round(x*450))
    const tri=new Uint32Array(idx)
    let low=new Uint32Array()
    if(id.startsWith('cell/')&&idx.length>5000){
       const [next]=simplify(tri,new Float32Array(p),3*Math.floor(idx.length*.32/3),.055,null,true)
       if(next.length&&next.length<idx.length*.78)low=next
    }
    const num=p.length/3
    if(num%2)chunks.push(new Uint8Array(2))
    chunks.push(xyz,new Int8Array(normal),new Uint8Array(col),new Uint8Array(surf),tri,low)
    header.parts.push([id,num,idx.length,low.length])
    bins.delete(id)
    total+=idx.length/3;vertices+=num
 }
 const attrs=ship.ropes.geometry.attributes
 const rope=[]
 // The portable runtime lays the loose fall after decoding the moving lines.
 for(let i=0;i<ship.guns[0].first+52*ship.guns.length;i++){
   const {rP:P,rQ:Q,rX:X,rY:Y}=attrs
   // Keep the hammock mesh and fine untarred ratlines at portable quality.
   if((P.getW(i)<.009&&Y.getZ(i)!==2&&Y.getZ(i)!==4)||Y.getX(i)>=60||Y.getY(i)>=60)continue
   rope.push(...P.array.subarray(i*4,i*4+4),...Q.array.subarray(i*4,i*4+4),X.getX(i),X.getY(i),Y.getX(i),Y.getY(i),Y.getZ(i))
 }
 header.ropes=rope.length/13
 header.blocks=ship.rigging.blocks.map(row=>row.map(value=>+value.toFixed(5)))
 chunks.push(new Float32Array(rope))
 const info=new TextEncoder().encode(JSON.stringify(header))
 const blob=new Blob([new Uint32Array([info.length]),info,new Uint8Array((4-info.length%4)%4),...chunks])
 const bytes=new Uint8Array(await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())

 return {bytesOut:bytes,total,vertices,input,bytes:bytes.length,raw:blob.size,collision:collision.length,parts:header.parts.length,groups:header.parts.filter(r=>!r[0].startsWith('cell/'))}
}

import {loadShip} from './ship.js'
import {boreMask} from './sectorData.js'
import * as T from 'three/webgpu'
import {MeshoptSimplifier as opt} from 'meshoptimizer/simplifier'
async function exportShip(){
 const noise=await new T.TextureLoader().loadAsync('noise.webp')
 const ship=await loadShip(noise,()=>{})
 ship.root.updateMatrixWorld(true)
 const catalog=[]
 ship.root.traverse(o=>{if(o.isMesh)catalog.push(o)})
 // Lookup by material identity. Keep the first key for shared materials.
 const names=new Map()
 for(const [key,material] of Object.entries(ship.materials)){
   if(!names.has(material))names.set(material,key)
 }
 const meta=o=>[
   o.name,o.parent.name,names.get(o.material)??o.material.name,o.layers.mask,o.visible,
   (o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3,
   o.isInstancedMesh?o.count:0,Object.keys(o.geometry.attributes).join(',')
 ]
 const info=await prepare(ship,T,opt,catalog,meta)
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([info.bytesOut]))
 link.download='walkship.bin'
 link.textContent='Save fitted ship Â· '+info.total.toLocaleString()+' source triangles'
 document.body.replaceChildren(link)
}
exportShip().catch(err=>{document.body.textContent=err.message;console.error(err)})
