/** Local regression survey, Node 22+. Usage and browser isolation in README. */
import fs from 'node:fs'
import path from 'node:path'
const [url,out,port="19412",names="quarter,galleries,quarterlights,qd,battery,cabin,chart,decanter,orlop,medicine,hold"]=process.argv.slice(2)
const source=new URL(url)
if(source.hostname!=='127.0.0.1'||!/^\d+$/.test(port))throw Error('Run only on a loopback viewer')
const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
const tab=tabs.find(t=>t.type==='page'&&t.url===url)
if(!tab)throw Error('Start the isolated test profile at the exact viewer URL')
fs.mkdirSync(out)
const w=new WebSocket(tab.webSocketDebuggerUrl),pending=new Map(),errors=[]
await new Promise(r=>w.onopen=r)
let id=0
const send=(method,params={})=>new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error(method+' timed out')),60000)
 pending.set(++id,msg=>{clearTimeout(timer);msg.error?reject(Error(msg.error.message)):resolve(msg.result)})
 w.send(JSON.stringify({method,params,id}))
})
w.onmessage=e=>{
 const msg=JSON.parse(e.data)
 if(msg.id){pending.get(msg.id)?.(msg);pending.delete(msg.id)}
 else if(msg.method==='Runtime.exceptionThrown'||msg.params?.type==='error'||msg.params?.entry?.level==='error')
   errors.push(JSON.stringify(msg.params).slice(0,400))
}
const wait=t=>new Promise(r=>setTimeout(r,t))
async function run(expression){
 const reply=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description||reply.exceptionDetails.text)
 return reply.result.value
}
const save=(name,data)=>fs.writeFileSync(path.join(out,name),data,{flag:'wx'})
try {
 await send('Runtime.enable');await send('Log.enable')
 await run("if(!document.getElementById('go').closest('[hidden]'))document.getElementById('go').click();void 0")
 for(let i=0;i<180&&!await run('!!window.victory?.ship?.yard');i++)await wait(250)
 if(!await run('!!window.victory?.ship?.yard'))throw Error('Viewer startup failed')
 await run("document.querySelectorAll('body *').forEach(a=>{if(a.tagName!='CANVAS'&&!a.querySelector('canvas'))a.style.setProperty('visibility','hidden','important')})")
 await wait(1300)
 await run("victory.paused=true;victory.drift=false;victory.snd.stop()")
 const report=await run("({yard:victory.ship.yard.stats,contacts:victory.ship.measured.contacts,pendants:victory.ship.lightwork.pendants.length})")
 report.walk=await run("(()=>{\n const {walker:w,ship,views}=victory\n const floors=ship.J.decks,blocked=[],landings=[],coverage={},offset=[]\n for(const [k,v] of Object.entries(views)){\n   if(!v.bd||v.detail||k==='sprit')continue\n   victory.go(k)\n   const [x,d,z]=v.bd\n   const ok=w.free(w.p.x,w.p.y,w.p.z)\n   if(!ok)blocked.push(k)\n   landings.push([k,ok,Number(Math.hypot(w.p.x-x,w.p.z-z).toFixed(2))])\n }\n for(const [name,height] of Object.entries(floors)){\n   let tests=0,clear=0\n   for(let x=-30;x<26;x+=.5){\n     if(name==='POOP'&&x> -17)continue\n     for(let z=-7;z<=7;z+=.5){\n       if(name==='QD'&&x>.5&&x<12.5&&Math.abs(z)<4.6)continue\n       const sheer=x<3?1.6*((3-x)/31)**2:.95*((x-3)/25)**2,t=Math.max(0,Math.min(1,(height+2)/3.2))\n       const y=height+sheer*t*t*(3-2*t)+.16*(1-(z/7.5)**2)\n       tests++\n       if(w.stable(x,y,z,1.34)!=null)clear++\n     }\n   }\n   coverage[name]=[tests,clear]\n }\n return {blocked,landings,coverage}\n})()")
 report.rig=await run("(()=>{const {walker:w,ship,views,sim}=victory, bad=[],results=[],placements={};let samples=0;for(const key of ['helm','qd','steercompass','belfry','skylight','poop','fcsle','waist']){victory.go(key);const [x,h,z]=views[key].bd;placements[key]=+Math.hypot(w.p.x-x,w.p.z-z).toFixed(2);if(!w.free(w.p.x,w.p.y,w.p.z))bad.push(key)}\nfor(const s of [-1,1])for(let x=-9.37;x< -7.1;x+=.08){const y=7.41+1.6*((3-x)/31)**2;if(!w.at(x,y+1.39,s*1.055))bad.push('hood');samples++}\nfor(const s of [-1,1])for(let x=-32.11;x<-31.58;x+=.05){let y=w.floor(x,11.59,s*2);if(y===null)bad.push('margin');samples++}\nfor(const [ports,rec] of [[1,0],[1,.93],[.5,0],[0,0],[1,0]]){sim.ports=ports;sim.lp=-1;for(const g of ship.guns)g.rec=rec;sim.pose(0);let count=0;for(const g of ship.guns){if(!g.live.elements.every(Number.isFinite))bad.push(g.name);count+=g.studs.filter(Boolean).length}results.push(count)}\nreturn {stats:ship.weather.stats,bad,placements,results,samples,ms:victory.ms,lamps:ship.lightwork.targets.lamps.filter(x=>Math.abs(x[0]+16.39)<.01)}})()")
 report.battery=await run("(()=>{const {guns,lids}=victory.ship,S=victory.sim,errors=[],gaps=[],records=[];for(const [open,rec] of [[1,0],[1,.93],[.5,0],[0,0],[1,0]]){S.ports=open;S.lp=-1;for(const g of guns)g.rec=rec;S.pose(0);let max=0;for(const l of lids){if(!Number.isFinite(l.shut)||!l.im.instanceMatrix.array.slice(l.i*16,l.i*16+16).every(Number.isFinite))errors.push(l.i)}for(const g of guns){if(!g.live.elements.every(Number.isFinite))errors.push(g.name);if(!['LGD','MGD','UGD'].includes(g.deck))continue;for(const [x,r] of [[-.055,.19],[1.24,.216]])for(const z of [-.488,.488]){const p=victory.camera.position.clone().set(x,-1.105,z).applyMatrix4(g.live);const delta=p.y-g.base.deckY(p.x,g.base.level,p.z);if(Math.abs(delta)>max)max=Math.abs(delta);if(Math.abs(delta)>.018)gaps.push([g.name,delta])}}records.push([open,rec,max])}return {errors,records,gaps:gaps.slice(0,5),studs:guns.flatMap(g=>g.studs).filter(Boolean).length}})()")
 await run("victory.go('chart')");await wait(700)
 report.pickup=await run("(()=>{const {ship,grip,camera}=victory;const p=ship.desk.props.find(a=>a.name==='Spyglass'),w=ship.root.matrixWorld,origin=p.home.clone();origin.y+=.56\nconst last=camera.matrix.clone();camera.position.copy(origin.clone().applyMatrix4(w));camera.lookAt(p.home.clone().applyMatrix4(w));camera.updateMatrixWorld(true)\nconst probe={origin,intersectBox(box,h){h.set(origin.x,box.max.y,origin.z);return box.containsPoint(h)?h:null},at(t,h){return h.copy(origin).setY(origin.y-t)}}\nlet choice=grip.pick(probe);choice?.f();let picked=grip.held===p\nfor(let i=0;i<24;i++)grip.step(.016,new Set(['r']))\nconst lift=p.group.position.y-p.home.y,yaw=p.group.rotation.y,held=grip.held===p\nfor(let i=0;i<12;i++)grip.step(.016,new Set(['r','shift']))\nconst reverse=p.group.rotation.y<yaw\ngrip.release();for(let i=0;i<75;i++)grip.step(.016,new Set())\nconst drop=p.group.position.y-p.home.y;grip.reset();last.decompose(camera.position,camera.quaternion,camera.scale);camera.updateMatrixWorld(true)\nreturn {picked,lift,yaw,held,reverse,drop,clear:ship.desk.props.filter(p=>grip.clear(p,p.home)).length,total:ship.desk.props.length}})()")
 // Scan all joined static groups for contacts near deck planes. Keep the raw
 // candidates for review, including intentional penetrations like stairs and flues.
 const helper=fs.readFileSync(process.argv[6]??new URL('../../web/src/components.js',import.meta.url),'utf8').split('export {')[0]
 report.review=await run('(()=>{'+helper+"const o=victory.ship.node.Static_outside.children,a=victory.ship.node.Static_inside.children,fmt=b=>[...b.mid,...b.size,b.faces.length].map(x=>+x.toFixed(3));const sh=victory.ship, levels=[-1.75,.62,2.9,5.1,7.25,9.45]\nconst cross=[],floaters=[];let count=0\nfunction deck(x,z,d){\n const rise=x<3?1.6*((3-x)/31)**2:.95*((x-3)/25)**2\n const t=Math.min(1,(d+2)/3.2)\n return d+rise*t*t*(3-2*t)+.16*(1-(z/7.5)**2)\n}\nfor(const [k,arr] of [['i',a],['o',o]])for(const [i,mesh] of arr.entries()){\n if(!mesh.visible||!mesh.geometry.index)continue\n for(const b of components(mesh.geometry)){\n  const [x,y,z]=b.mid,[w,h,l]=b.size\n  if(x< -30||x>25||Math.abs(z)>6||h<.08||w>2.6||l>2.6||h>3.5)continue\n  count++\n  for(const d of levels){\n    if(d===9.45&&x>-16.82||d===7.25&&x>.48&&x<12.53&&Math.abs(z)<4.6)continue\n    const f=deck(x,z,d),low=b.lo[1]-f,high=b.hi[1]-f\n    if(low>.30||high<-.2)continue\n    const g=mesh.geometry,p=g.attributes.position\n    let below=Infinity,above=-Infinity\n    for(const j of b.faces)for(let k=0;k<3;k++){\n      const i=g.index.getX(j+k),v=p.getY(i)-deck(p.getX(i),p.getZ(i),d)\n      below=Math.min(below,v);above=Math.max(above,v)\n    }\n    const row=[k+i,d,...fmt(b),+below.toFixed(3)]\n    if(below<-.045&&above>.042)cross.push(row)\n    if(below>.018&&below<.11&&h>.24&&w<.2&&l<.2)floaters.push(row)\n  }\n }\n}\nreturn {count,cross,floaters}})()" )
 report.passage=await run("(()=>{\n const {walker:w,ship,stairs}=victory,walks={},ladders=[]\n // Find a clear run in every tier and physically traverse it in both directions.\n // Use the real acceleration, support and clearance tests throughout.\n for(const [deck,h] of Object.entries(ship.J.decks)){\n   let best=0,candidate\n   for(let z=-5.25;z<=5.25;z+=.375){\n     let start=null\n     for(let x=-29;x<=25;x+=.25){\n       const rise=x<3?1.6*((3-x)/31)**2:.95*((x-3)/25)**2,t=Math.min(1,Math.max(0,(h+2)/3.2))\n       const y=deck==='HOLD'?-6.12:h+rise*t*t*(3-2*t)+.16*(1-(z/7.5)**2)\n       const level=w.stable(x,y,z,1.34)\n       if(level===null||Math.abs(level-y)>.29){start=null;continue}\n       if(!start)start={x,y:level,z}\n       if(x-start.x>best){\n         best=x-start.x;candidate=start\n       }\n     }\n   }\n   if(!candidate){walks[deck]=null;continue}\n   const p=candidate\n   w.put(p.x,p.y,p.z)\n   let clear=true,dist=0\n   for(const sign of [1,-1]){\n     const end=p.x+(sign>0?best-.115:.145)\n     for(let i=0;i<=best*65&&sign*(end-w.p.x)>.025;i++){\n       const x=w.p.x\n       w.step(1/60,sign*1.58,0,false)\n       dist+=Math.abs(x-w.p.x)\n       if(!w.free(w.p.x,w.p.y,w.p.z)){clear=false;break}\n       if(x===w.p.x&&i>30)break\n     }\n   }\n   walks[deck]={start:candidate,span:best,walked:+dist.toFixed(3),clear}\n }\n for(const link of stairs.links)for(const down of [false,true]){\n   const from=down?link.b:link.a,to=down?link.a:link.b\n   const yaw=from.x<to.x?0:Math.PI\n   w.put(from.x,from.y,from.z)\n   const pick=stairs.choose(w.p,yaw)\n   const tr=pick&&pick.link===link&&pick.down===down&&stairs.begin(w.p,pick)\n   let max=0\n   if(tr)for(let i=0;i<360;i++){\n     const {x,y,z}=w.p\n     let end=stairs.step(tr,1/60)\n     max=Math.max(max,Math.hypot(w.p.x-x,w.p.y-y,w.p.z-z))\n     if(end)break\n   }\n   ladders.push({from:from.deck,to:to.deck,x:from.x,maxStep:+max.toFixed(4),pass:!!tr&&Math.hypot(w.p.x-to.x,w.p.y-to.y,w.p.z-to.z)<.005&&w.free(w.p.x,w.p.y,w.p.z,1.28)})\n }\n const f=ship.passage,tests=[]\n w.put(-3,7.63,-3)\n const away={p:{x:0,y:10,z:0},eye:1.6}\n for(const o of f.moving){\n   const origin=o.box.getCenter(ship.root.position.clone()).applyMatrix4(o.object.matrix)\n   const inside={p:{x:origin.x,y:origin.y-.66,z:origin.z},eye:1.6}\n   o.goal=1;f.tick(1.1,inside,[])\n   const stop=o.t===0\n   const prop={group:{position:origin},half:origin.clone().set(.04,.05,.07)}\n   f.tick(1.1,away,[prop])\n   const blocked=o.t===0\n   f.tick(1.1,away,ship.desk.props)\n   const open=o.t\n   o.goal=0;f.tick(1.1,away,ship.desk.props)\n   tests.push({name:o.name,stop,blocked,open,closed:o.t})\n }\n return {walks,ladders,tests,loading:victory.sim.loading,inventory:ship.refit}\n})()")
 report.furniture={}
 for(const k of names.split(',')){
   if(!/^[a-zA-Z0-9_]+$/.test(k))throw Error('Unexpected view key')
   await run("victory.go('"+k+"')")
   await wait(1040)
   if(k==='medicine'){
     report.press=await run("victory.use();victory.ship.yard.press.goal")
     await run('victory.paused=false');await wait(1500)
     report.open=await run('victory.paused=true;victory.ship.yard.press.door.rotation.y')
   }
   const fitter=['chest','locker','drawer'].includes(k)
   if(fitter){
     await run('victory.use();victory.paused=false')
     await wait(1750)
     report.furniture[k]=[await run('victory.paused=true;victory.ship.passage.moving.map(q=>q.t)')]
   }
   const frame=await send('Page.captureScreenshot',{format:'jpeg',quality:94})
   save(k+'.jpg',Buffer.from(frame.data,'base64'))
   if(fitter){
     await run('victory.use();victory.paused=false')
     await wait(1750)
     report.furniture[k].push(await run('victory.paused=true;victory.ship.passage.moving.map(q=>q.t)'))
   }
   if(k==='medicine'){
     await run("victory.use();victory.paused=false");await wait(1420)
     report.closed=await run('victory.paused=true;victory.ship.yard.press.door.rotation.y')
   }
 }
 report.profile=await run("(async()=>{let out=[];const v=victory;for(let k of ['hold','battery','beam','cabin']){v.go(k);const frame=()=>new Promise(r=>requestAnimationFrame(r));for(let i=0;i<12;i++)await frame();let t=performance.now();for(let i=0;i<36;i++)await frame();out.push([k,innerWidth,innerHeight,v.q,+((performance.now()-t)/36).toFixed(2),v.renderer.info.render.drawCalls,v.renderer.info.render.triangles])}return out})()")
 report.hydro=await run("(()=>{\n // Independent triangle raster. Y zero is relative to the loaded sea plane.\n const {ship:{node},sim:{loading:L}}=victory\n const d=.04,W=1575,H=210,port=new Float32Array(W*H),star=port.slice()\n let low=0\n for(const o of [...node.Static_outside.children,...node.Rudder.children]){\n   const g=o.geometry,a=g.attributes.position,idx=g.index?.array\n   for(let k=0;k<(idx?.length??a.count);k+=3){\n     const i=idx?idx[k]:k,j=idx?idx[k+1]:k+1,l=idx?idx[k+2]:k+2\n     if(a.getY(i)>=0&&a.getY(j)>=0&&a.getY(l)>=0)continue\n     const X=n=>(a.getX(n)+31)/d-.5,Y=n=>-(a.getY(n)+L.rootY+a.getX(n)*L.pitch)/d-.5\n     const x=X(i),y=Y(i),z=a.getZ(i),b=X(j),c=Y(j),e=X(l),f=Y(l)\n     low=Math.max(low,a.getY(i)*-1,a.getY(j)*-1,a.getY(l)*-1)\n     const den=(b-x)*(f-y)-(e-x)*(c-y)\n     if(Math.abs(den)<1e-8)continue\n     for(let r=Math.max(0,Math.ceil(Math.min(y,c,f)));r<=Math.min(H-1,Math.max(y,c,f));r++){\n       for(let v=Math.max(0,Math.ceil(Math.min(x,b,e)));v<=Math.min(W-1,Math.max(x,b,e));v++){\n         const u=((v-x)*(f-y)-(r-y)*(e-x))/den,t=((r-y)*(b-x)-(v-x)*(c-y))/den\n         if(u< -1e-7||t< -1e-7||u+t>1.0000001)continue\n         const depth=z*(1-u-t)+a.getZ(j)*u+a.getZ(l)*t,key=r*W+v\n         port[key]=Math.max(port[key],-depth)\n         star[key]=Math.max(star[key],depth)\n       }\n     }\n   }\n }\n const mass=arr=>arr.reduce((a,b)=>a+b,0)*d*d*1.025\n return {tonnes:mass(port)+mass(star),transverseDifference:mass(port)-mass(star),keel:low-L.rootY}\n})()")
 report.motion=await run("(()=>{\n const {ship,sim}=victory\n const samples=[]\n for(let i=0;i<720;i++){\n   sim.step(1/30)\n   if(i%12)continue\n   samples.push([ship.root.position.y,sim.roll,sim.pitch,ship.root.rotation.z])\n }\n return {samples:samples.length,min:samples[0].map((_,i)=>Math.min(...samples.map(q=>q[i]))),max:samples[0].map((_,i)=>Math.max(...samples.map(q=>q[i]))),mean:samples[0].map((_,i)=>samples.reduce((a,v)=>a+v[i],0)/samples.length)}\n})()")
 report.connectivity=await run("(()=>{let v=victory,w=v.walker,report={};for(let [d,h] of Object.entries(v.ship.J.decks)){\nlet floor=new Map(),seen=new Map(),sz=[],targets=[];for(let l of v.stairs.links)for(let p of [l.a,l.b])if(p.deck===d)targets.push([p.x,p.z])\nfor(let [k,o] of Object.entries(v.views))if(!o.detail&&o.bd?.[1]===d)targets.push([o.bd[0],o.bd[2],k])\nfor(let i=-124;i<106;i++)for(let j=-28;j<=28;j++){\nlet x=i/4,z=j/4;if(d==='QD'&&x>.5&&x<12.5&&Math.abs(z)<4.6||d==='POOP'&&x> -16.5)continue\nconst f=Math.max(0,Math.min(1,(h+2)/3.2)),y=h+f*f*(3-2*f)*(x<3?1.6*((3-x)/31)**2:.95*((x-3)/25)**2)+.16*(1-(z/7.5)**2)\nlet q=w.stable(x,y,z,1.31);if(q!=null&&Math.abs(q-y)<.38)floor.set(i*100+j,q)}\nfor(let start of floor.keys())if(!seen.has(start)){\nconst todo=[start];seen.set(start,sz.length)\nfor(let n of todo)for(let t of [1,-1,100,-100])if(!seen.has(n+t)&&Math.abs(floor.get(n)-floor.get(n+t))<.32){todo.push(n+t);seen.set(n+t,sz.length)}\nsz.push(todo.length)}\nreport[d]=targets.map(([x,z,k])=>{let D=1.45,id=-1;for(let [n,i] of seen){let a=Math.round(n/100),r=Math.hypot(x-a/4,z-(n-a*100)/4);if(r<D){D=r;id=i}}return [k??x,sz[id]||0]})}\nreturn report})()")
 report.watch=await run("(async()=>{const v=victory,{ship,sim,stairs,walker:w}=v;v.go('qd');await new Promise(r=>setTimeout(r,450));let out={props:ship.yard.stats?.watch,hidden:ship.passage.stats.occluded,gun:v.snd.report?.duration,landings:[],shrouds:[],yard:[]};w.air=false\nfor(const l of stairs.links)for(const down of [true,false]){const a=down?l.b:l.a,b=down?l.a:l.b;out.landings.push(stairs.approach(a,Math.sign(b.x-a.x),0)?.link===l)}\nlet b=sim.brace.main,s=ship.sails.main_t,t=s.set;for(let u of [0,.5,1]){s.set=u;sim.brace.main=u-.5;sim.pose(0);out.yard.push(ship.node.Spar_main_t.matrix.elements.slice())}s.set=t;sim.brace.main=b;sim.pose(0)\nfor(let m of ship.J.masts)for(let sign of [-1,1]){v.go('qd');v.climb(m,sign);v.fp.climb.d=v.fp.climb.L-.05;await new Promise(r=>setTimeout(r,300));out.shrouds.push(!!v.fp.top)}v.go('qd');return out})()")
 report.walkInput=await run("(async()=>{const v=victory,w=v.walker;let out=[];v.go('qd'); const fire=(key,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key}));for(const [index,down] of [[8,true],[8,false],[11,false],[11,true]]){let l=v.stairs.links[index],p=down?l.b:l.a,t=down?l.a:l.b;v.fp.y=p.x<t.x?0:Math.PI;w.put(p.x,p.y,p.z);v.fp.trip=null;fire('w',true);await new Promise(r=>setTimeout(r,2250));fire('w',false);out.push([index,down,!!v.fp.trip,...Object.values(w.p),t.y])}return [out,Object.keys(v.views).filter(x=>x.includes('fore')||x.includes('peak'))]})()")
 console.log(JSON.stringify([report.connectivity,report.watch,report.walkInput]))
 if(!report.watch.landings.every(Boolean)||!report.watch.shrouds.every(Boolean)||report.walkInput[0].some(a=>a[2]||Math.abs(a[4]-a[6])>.48)||new Set(report.watch.yard.map(a=>a[13])).size!==3)process.exitCode=1
 report.ropeInput=await run("(async()=>{const v=victory,w=v.walker,out=[],press=(key,d)=>window.dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{key})),wait=n=>new Promise(r=>setTimeout(r,n));v.snd.start();v.snd.master.gain.cancelScheduledValues(0);v.snd.master.gain.value=0\nfor(let m of v.ship.J.masts)for(let s of [-1,1]){\nv.go(m.name==='mizzen'?'poop':'qd');v.climb(m,s);let p=v.fp.climb.P[0];v.fp.climb=null;w.put(p.x,p.y,p.z-s*.86);v.fp.y=-s*Math.PI/2;press('w',true);await wait(550);let start=v.fp.climb?.d;if(start){v.fp.climb.d=v.fp.climb.L-.2;await wait(300)}press('w',false);let top=!!v.fp.top;press('s',true);await wait(200);if(v.fp.climb)v.fp.climb.d=.11;await wait(240);press('s',false);out.push([m.name,s,start,top,!!v.fp.climb,!!v.fp.perch,w.p.y,p.y])}\nv.snd.gun(20,0);v.snd.stop();return [out,!!v.snd.L.hull,v.snd.report?.duration]})()")
 const [routes,sea,gun]=report.ropeInput
 const {muskets,onions,frames}=report.watch.props
 if(routes.length!==6||routes.some(([,side,start,top,climbing,stuck,y,h])=>!start||!top||climbing||stuck||Math.abs(y-h)>.5)||
    !sea||!gun||muskets!==7||onions!==96||frames!==4||!report.watch.hidden)process.exitCode=1
 report.carving=await run(`(()=>{
    const v=victory, stats=v.ship.yard.stats, turns=[], faults=[]
    v.ship.root.traverse(o=>{
       if(!o.name.startsWith("Turns "))return
       const id=o.name.slice(6),[mast,key]=id.split("_")
       const {d}=v.ship.J.masts.find(m=>m.name===mast).yards[key]
       const a=o.instanceMatrix.array,r=[]
       for(let i=0;i<o.count;i+=2){
          const k=i*16+4
          r.push(Math.hypot(a[k],a[k+1],a[k+2]))
       }
       const peak=Math.max(...r),tip=Math.min(...r)
       if(!(tip>.16*d&&peak<.53*d+.003&&tip<peak))faults.push(id)
       turns.push([id,o.count,tip,peak])
    })
    return {turns,faults,props:stats.carvings,sectors:stats.sectors}
 })()`)
 const {turns,faults,props,sectors}=report.carving
 if(turns.length!==10||faults.length||props.charts!==8||props.screens!==8||props.eyes<1||
    props.pendants<1||!sectors.sections)process.exitCode=1
 report.errors=errors
 const {walks,ladders,tests,loading:L}=report.passage
 console.log(JSON.stringify([report.hydro,report.motion]))
 if(Object.values(walks).some(q=>!q?.clear||q.walked<q.span*1.9)||ladders.length!==26||ladders.some(v=>!v.pass||v.maxStep>.15)||
    tests.length!==6||tests.some(q=>!q.blocked||!q.stop||q.open!==1||q.closed!==0)||
    Math.abs(report.hydro.tonnes-L.loadT)>.7||Math.abs(report.hydro.keel-7.44)>.005||
    Math.abs(L.minSillM-1.37)>.01||!report.motion.mean.every(Number.isFinite)||
    Object.values(report.furniture).some(([a,b])=>a.filter(n=>n===1).length!==1||b.some(Boolean)))process.exitCode=1
 console.log(JSON.stringify([report.furniture,report.profile,report.passage.ladders.filter(v=>!v.pass)]))
 save('inspection.json',JSON.stringify(report,null,2))
 const {walk,rig,battery,pickup,review,open,closed}=report
 console.log(JSON.stringify({walk:walk.blocked,rig:rig.bad,gunFailures:battery.errors,contacts:battery.gaps,pickup,open,closed,errors,review:[review.count,review.cross.length,review.floaters.length]}).slice(0,1500))
 if(walk.blocked.length||rig.bad.length||battery.errors.length||battery.gaps.length||errors.length||
    !pickup.picked||!pickup.held||!pickup.reverse||pickup.lift<.09||pickup.clear!==pickup.total||
    (open!==undefined&&(open> -1.45||Math.abs(closed)>.01)))process.exitCode=1
}finally{w.close()}
