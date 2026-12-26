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
 const helper=fs.readFileSync(new URL('../../web/src/components.js',import.meta.url),'utf8').split('export {')[0]
 report.review=await run('(()=>{'+helper+"const o=victory.ship.node.Static_outside.children,a=victory.ship.node.Static_inside.children,fmt=b=>[...b.mid,...b.size,b.faces.length].map(x=>+x.toFixed(3));const sh=victory.ship, levels=[-1.75,.62,2.9,5.1,7.25,9.45]\nconst cross=[],floaters=[];let count=0\nfunction deck(x,z,d){\n const rise=x<3?1.6*((3-x)/31)**2:.95*((x-3)/25)**2\n const t=Math.min(1,(d+2)/3.2)\n return d+rise*t*t*(3-2*t)+.16*(1-(z/7.5)**2)\n}\nfor(const [k,arr] of [['i',a],['o',o]])for(const [i,mesh] of arr.entries()){\n if(!mesh.visible||!mesh.geometry.index)continue\n for(const b of components(mesh.geometry)){\n  const [x,y,z]=b.mid,[w,h,l]=b.size\n  if(x< -30||x>25||Math.abs(z)>6||h<.08||w>2.6||l>2.6||h>3.5)continue\n  count++\n  for(const d of levels){\n    if(d===9.45&&x>-16.82||d===7.25&&x>.48&&x<12.53&&Math.abs(z)<4.6)continue\n    const f=deck(x,z,d),low=b.lo[1]-f,high=b.hi[1]-f\n    if(low>.30||high<-.2)continue\n    const g=mesh.geometry,p=g.attributes.position\n    let below=Infinity,above=-Infinity\n    for(const j of b.faces)for(let k=0;k<3;k++){\n      const i=g.index.getX(j+k),v=p.getY(i)-deck(p.getX(i),p.getZ(i),d)\n      below=Math.min(below,v);above=Math.max(above,v)\n    }\n    const row=[k+i,d,...fmt(b),+below.toFixed(3)]\n    if(below<-.045&&above>.042)cross.push(row)\n    if(below>.018&&below<.11&&h>.24&&w<.2&&l<.2)floaters.push(row)\n  }\n }\n}\nreturn {count,cross,floaters}})()" )
 for(const k of names.split(',')){
   if(!/^[a-zA-Z0-9_]+$/.test(k))throw Error('Unexpected view key')
   await run("victory.go('"+k+"')")
   await wait(1040)
   if(k==='medicine'){
     report.press=await run("victory.use();victory.ship.yard.press.goal")
     await run('victory.paused=false');await wait(1500)
     report.open=await run('victory.paused=true;victory.ship.yard.press.door.rotation.y')
   }
   const frame=await send('Page.captureScreenshot',{format:'jpeg',quality:94})
   save(k+'.jpg',Buffer.from(frame.data,'base64'))
   if(k==='medicine'){
     await run("victory.use();victory.paused=false");await wait(1420)
     report.closed=await run('victory.paused=true;victory.ship.yard.press.door.rotation.y')
   }
 }
 report.errors=errors
 save('inspection.json',JSON.stringify(report,null,2))
 const {walk,rig,battery,pickup,review,open,closed}=report
 console.log(JSON.stringify({walk:walk.blocked,rig:rig.bad,gunFailures:battery.errors,contacts:battery.gaps,pickup,open,closed,errors,review:[review.count,review.cross.length,review.floaters.length]}).slice(0,1500))
 if(walk.blocked.length||rig.bad.length||battery.errors.length||battery.gaps.length||errors.length||
    !pickup.picked||!pickup.held||!pickup.reverse||pickup.lift<.09||pickup.clear!==pickup.total||
    (open!==undefined&&(open> -1.45||Math.abs(closed)>.01)))process.exitCode=1
}finally{w.close()}
