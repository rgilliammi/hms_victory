// Build the miniature and the Quick Look model from the fitted ship.
// node scripts/optical/bake-mobile.mjs Victory-Fitted.glb NEW_FOLDER
// Everything seen from outside is kept, at the scale of a table model.
import fs from 'node:fs'
import {createRequire} from 'node:module'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
import {holes,visible} from './visible.mjs'

const web=fileURLToPath(new URL('../../web/',import.meta.url)),require=createRequire(web+'package.json')
const {NodeIO}=require('@gltf-transform/core')
const load=(path)=>import(pathToFileURL(web+path))
const T=await load('node_modules/three/build/three.module.js')
const {USDZExporter}=await load('node_modules/three/examples/jsm/exporters/USDZExporter.js')
const {MeshoptSimplifier:opt}=await load('node_modules/meshoptimizer/meshopt_simplifier.js')
await opt.ready
const [source,dest]=process.argv.slice(2)
if(!source||!dest)throw Error('Supply the fitted GLB and an unused output folder')
fs.mkdirSync(dest)
const spec=JSON.parse(fs.readFileSync(web+'public/ship/ship.json'))

// Mean linear colour of the timber map, lifted to the brightness it has on deck.
const TIMBER=[.23,.194,.153]
const RED=[.53,.016,.011],IVORY=[.95,.91,.79],BLUE=[.017,.043,.145],PANE=[.1,.13,.15]
const flat={gold:[.62,.36,.075],glass:PANE}
const sheet=new Set(['canvas','flag','glass'])
const groups=new Map()
function group(kind){
  if(!groups.has(kind))groups.set(kind,{p:[],n:[],c:[],i:[]})
  return groups.get(kind)
}

const a=new T.Vector3(),b=new T.Vector3(),u=new T.Vector3(),w=new T.Vector3(),v=new T.Vector3()
function rod(ends,radius,color){
  const o=group('cordage'),base=o.p.length/3
  v.subVectors(ends[1],ends[0])
  if(v.lengthSq()<1e-6)return
  v.normalize()
  u.crossVectors(v,Math.abs(v.y)>.95?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize()
  w.crossVectors(v,u)
  for(const end of ends)for(let k=0;k<3;k++){
    v.copy(u).multiplyScalar(Math.cos(k*Math.PI*2/3)).addScaledVector(w,Math.sin(k*Math.PI*2/3))
    o.n.push(v.x,v.y,v.z);o.c.push(...color)
    v.multiplyScalar(radius).add(end)
    o.p.push(v.x,v.y,v.z)
  }
  for(let k=0;k<3;k++){
    const x=base+k,y=base+(k+1)%3
    o.i.push(x,y,x+3,x+3,y,y+3)
  }
}
// The fitted model draws each length of line as two rings of six corners.
// Lengths that continue in a nearly straight line become one rod.
function lines(p,c){
  let run=null
  const flush=()=>{if(run)rod([run.points[0],run.points.at(-1)],run.radius,run.color);run=null}
  for(let i=0;i<p.length/3;i+=12){
    const ends=[a,b].map((end,k)=>{
      end.set(0,0,0)
      for(let j=0;j<6;j++)end.add(v.fromArray(p,3*(i+6*k+j)))
      return end.multiplyScalar(1/6)
    })
    const radius=v.fromArray(p,3*i).distanceTo(a),color=[c[4*i]/255,c[4*i+1]/255,c[4*i+2]/255]
    const ratline=Math.abs(color[0]-.17)<.01&&Math.abs(color[1]-.125)<.01
    if(Math.max(a.y,b.y)<5||(!ratline&&radius<.0195))continue
    // Thicken lines enough to read on a model 60 cm long.
    const thick=ratline?.02:Math.min(.118,Math.max(.036,radius)),[start,end]=ends.map(x=>x.clone())
    if(run&&run.points.at(-1).distanceTo(start)<.02&&Math.abs(run.radius-thick)<.006&&run.color.join()===color.join()){
      const chord=end.clone().sub(run.points[0]).normalize()
      const bend=Math.max(...run.points.slice(1).map(x=>v.subVectors(x,run.points[0]).cross(chord).length()))
      if(bend<.045&&v.subVectors(end,start).dot(chord)>0){run.points.push(end);continue}
    }
    flush()
    run={points:[start,end],radius:thick,color}
  }
  flush()
}
function flag(key){
  const scale=key==='ensign'?5.2:2.45,nx=112,ny=56,o=group('flag'),[ox,oy,oz]=spec.flags[key]
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const x=(i+.5)/nx,y=(j+.5)/ny
    let color=Math.abs(x-.5)<.036||Math.abs(y-.5)<.067?RED:IVORY
    if(key==='ensign'&&x<=.5&&y<=.5){
      const dx=Math.abs(x-.25),dy=Math.abs(y-.25),d=Math.abs(dx-dy)
      color=dx<.031||dy<.045?RED:dx<.048||dy<.064?IVORY:d<.014?RED:d<.044?IVORY:BLUE
    }
    const s=o.p.length/3
    for(const [k,l] of [[i,j],[i+1,j],[i+1,j+1],[i,j+1]]){
      const x=k/nx,y=l/ny
      o.p.push(ox-scale*1.94*x,oy-scale*(y+.27*x*x),oz+scale*x*(.38+.12*Math.sin(9.5*x-1.2*y)+.039*Math.sin(19*x+3*y)))
      o.n.push(0,0,1);o.c.push(...color)
    }
    o.i.push(s,s+1,s+2,s,s+2,s+3)
  }
}

const document=await new NodeIO().read(source)
const {ship}=document.getRoot().getAsset().extras??{}
if(!ship)throw Error('Export the fitted ship with models/export.py first')
const normal=new T.Matrix3(),world=new T.Matrix4()
for(const node of document.getRoot().listNodes()){
  const mesh=node.getMesh()
  if(!mesh)continue
  world.fromArray(node.getWorldMatrix());normal.getNormalMatrix(world)
  for(const part of mesh.listPrimitives()){
    let kind=part.getMaterial().getName()
    if(kind==='ensign'||kind==='admiral'){flag(kind);continue}
    if(kind==='vessel'||kind.startsWith('page '))continue
    const p=part.getAttribute('POSITION').getArray(),n=part.getAttribute('NORMAL').getArray()
    const c=part.getAttribute('COLOR_0').getArray(),ids=part.getIndices().getArray()
    if(kind==='cordage'){lines(p,c);continue}
    const o=group(kind),base=o.p.length/3,tone=['wood','deck','carved'].includes(kind)?TIMBER:[1,1,1]
    for(let i=0;i<p.length/3;i++){
      v.fromArray(p,3*i).applyMatrix4(world);o.p.push(v.x,v.y,v.z)
      v.fromArray(n,3*i).applyMatrix3(normal).normalize();o.n.push(v.x,v.y,v.z)
      for(let k=0;k<3;k++)o.c.push(flat[kind]?.[k]??c[4*i+k]/255*tone[k])
    }
    for(const id of ids)o.i.push(id+base)
  }
}

// Remove what no outside view reaches, then simplify each finish.
const names=[...groups.keys()]
const before=names.map(k=>groups.get(k).i.length/3)
const seen=await visible(names.map(k=>groups.get(k)))
const LIMIT={paint:.013,hull:.01,canvas:.035,flag:.004,cordage:.004,cloth:.05,metal:.03,gold:.018,carved:.018}
// A change of paint counts as this many metres, so small coloured parts survive.
const PAINT=[.12,.12,.12]
function reduce(p,c,ids,error){
  const [next]=opt.simplifyWithAttributes(ids,p,3,c,3,PAINT,null,0,error,['Prune','Permissive','ErrorAbsolute'])
  return next
}
// A reduced face can keep a corner normal from round an edge, which shades it black.
// Return one normal per corner, taken from the face where the two disagree.
function facing(p,n,ids){
  const out=new Float32Array(ids.length*3)
  for(let i=0;i<ids.length;i+=3){
    a.fromArray(p,3*ids[i]);b.fromArray(p,3*ids[i+1]).sub(a);w.fromArray(p,3*ids[i+2]).sub(a)
    b.cross(w).normalize()
    for(let k=0;k<3;k++){
      v.fromArray(n,3*ids[i+k])
      ;(v.dot(b)<.5&&b.lengthSq()>.5?b:v).toArray(out,3*(i+k))
    }
  }
  return out
}
const soups=[]
for(const [k,kind] of names.entries()){
  const o=groups.get(kind),p=new Float32Array(o.p),c=new Float32Array(o.c)
  const ids=Uint32Array.from(o.i.filter((_,i)=>seen[k][Math.floor(i/3)]))
  // A colour edge must survive, so each hull colour is reduced by itself.
  // The red linings lie on thin black port lids and need the same care.
  const sets=new Map()
  for(let i=0;i<ids.length;i+=3){
    const dye=o.c.slice(3*ids[i],3*ids[i]+3)
    const key=kind==='hull'||kind==='flag'?dye.join():kind==='paint'&&dye[0]>.1&&dye[0]>3*dye[1]?'red':''
    if(!sets.has(key))sets.set(key,[])
    sets.get(key).push(ids[i],ids[i+1],ids[i+2])
  }
  let count=0
  for(const [key,set] of sets){
    const next=reduce(p,c,new Uint32Array(set),key==='red'?.003:LIMIT[kind]??.024)
    if(next.length)soups.push({kind,p,n:facing(p,o.n,next),c:o.c,ids:next})
    count+=next.length/3
  }
  console.log(kind.padEnd(9),before[k],'->',ids.length/3,'seen ->',count)
}
const open=holes(names.map(k=>groups.get(k)),soups.map(s=>({p:s.p,i:s.ids})),names.indexOf('hull'))
if(open[0]?.area>.06)throw Error('Holes in the hull '+JSON.stringify(open.slice(0,5)))

// Quick Look has no vertex colour, so sort the faces into a small palette.
const swatch=[]
for(const {kind,p,c,ids} of soups)for(let i=0;i<ids.length;i+=3){
  a.fromArray(p,3*ids[i]);b.fromArray(p,3*ids[i+1]).sub(a);w.fromArray(p,3*ids[i+2]).sub(a)
  const color=[0,1,2].map(k=>Math.cbrt((c[3*ids[i]+k]+c[3*ids[i+1]+k]+c[3*ids[i+2]+k])/3))
  swatch.push({kind,color,area:Math.sqrt(b.cross(w).length()/2)})
}
const far=(x,y)=>(x[0]-y[0])**2+(x[1]-y[1])**2+(x[2]-y[2])**2
const palette=[[.25,.257,.271]]
const nearest=new Float32Array(swatch.length).fill(Infinity)
while(palette.length<24){
  const last=palette.at(-1)
  let best=-1,score=0
  swatch.forEach((s,i)=>{
    nearest[i]=Math.min(nearest[i],far(s.color,last))
    if(nearest[i]*s.area>score){score=nearest[i]*s.area;best=i}
  })
  if(best<0)break
  palette.push(swatch[best].color)
}
const choose=(color)=>palette.reduce((best,x,i)=>far(x,color)<far(palette[best],color)?i:best,0)
for(let round=0;round<6;round++){
  const sum=palette.map(()=>[0,0,0,0])
  for(const s of swatch){
    s.pick=choose(s.color)
    s.color.forEach((x,k)=>{sum[s.pick][k]+=x*s.area});sum[s.pick][3]+=s.area
  }
  sum.forEach((s,i)=>{if(s[3])palette[i]=[0,1,2].map(k=>s[k]/s[3])})
}

const out=new T.Group(),scene=new T.Scene(),pack=[],binned=new Map()
let at=0,total=0,low=Infinity
for(const {kind,p,n,c,ids} of soups){
  const map=new Map(),pos=[],nor=[],col=[]
  const index=Uint32Array.from(ids,(id,i)=>{
    // Merge corners that cannot be told apart after rounding.
    const place=[0,1,2].map(k=>Math.round(p[3*id+k]*450)),lean=[0,1,2].map(k=>Math.round(n[3*i+k]*127))
    const dye=[0,1,2].map(k=>Math.min(255,Math.round(c[3*id+k]*255))),key=[place,lean,dye].join()
    if(!map.has(key)){map.set(key,map.size);pos.push(...place);nor.push(...lean);col.push(...dye);low=Math.min(low,place[1]/450)}
    return map.get(key)
  })
  pack.push(new Uint32Array([map.size,index.length]),Int16Array.from(pos),Int8Array.from(nor),Uint8Array.from(col),index)
  total+=index.length/3
  for(let i=0;i<index.length;i+=3){
    const key=swatch[at++].pick+(sheet.has(kind)?100:0)
    if(!binned.has(key))binned.set(key,{map:new Map(),p:[],n:[],i:[]})
    const o=binned.get(key)
    for(let k=0;k<3;k++){
      const j=index[i+k],corner=pos.slice(3*j,3*j+3).concat(nor.slice(3*j,3*j+3)).join()
      if(!o.map.has(corner)){
        o.map.set(corner,o.map.size)
        for(let m=0;m<3;m++){o.p.push(pos[3*j+m]/450);o.n.push(nor[3*j+m]/127)}
      }
      o.i.push(o.map.get(corner))
    }
  }
}
for(const [key,o] of [...binned].sort(([x],[y])=>x-y)){
  const color=new T.Color(...palette[key%100].map(x=>x**3))
  const shape=(turn)=>{
    const g=new T.BufferGeometry(),ids=turn?o.i.map((_,i)=>o.i[i%3===2?i:i%3?i-1:i+1]):o.i
    g.setAttribute('position',new T.Float32BufferAttribute(o.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(turn?o.n.map(x=>-x):o.n,3))
    g.setIndex(ids)
    out.add(new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.71})))
  }
  shape(false)
  // Quick Look has no portable two-sided material. Turn thin sheets over instead.
  if(key>=100)shape(true)
}
out.scale.setScalar(.009)
out.position.y=-low*.009
scene.add(out)
const binary=Buffer.concat(pack.map(x=>Buffer.from(x.buffer)))
fs.writeFileSync(dest+'/roadstead.bin',gzipSync(binary,{level:9}),{flag:'wx'})
// The exporter pads every number to seven digits. Write them to the millimetre.
const long=Number.prototype.toPrecision
Number.prototype.toPrecision=function(){return String(+this.toFixed(3))}
const file=await new USDZExporter().parseAsync(scene,{quickLookCompatible:true}).finally(()=>{Number.prototype.toPrecision=long})
fs.writeFileSync(dest+'/victory.usdz',file,{flag:'wx'})
fs.writeFileSync(dest+'/ship.txt',ship+'\n',{flag:'wx'})
console.log(total,'triangles',fs.statSync(dest+'/roadstead.bin').size,'bytes for the web',file.length,'bytes for Quick Look')
