/** Local regression survey, Node 22+. Usage and browser isolation in README. */
import fs from 'node:fs'
import path from 'node:path'
const [url,out,port]=process.argv.slice(2)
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
 const timer=setTimeout(()=>reject(Error(method+' timed out')),120000)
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
 await send("Emulation.setDeviceMetricsOverride",{width:1400,height:900,deviceScaleFactor:1,mobile:false})
 await send('Page.reload',{ignoreCache:true});await wait(650)
 for(let i=0;i<500&&!await run("!!document.querySelector('#go')&&!document.querySelector('#go').hidden&&!!window.victory?.ui===false&&!!window.victory?.frame");i++)await wait(200)
 if(!await run('!!window.victory?.frame'))throw Error(await run('document.querySelector("#loadmsg").textContent'))
 await run("if(!document.getElementById('go').closest('[hidden]'))document.getElementById('go').click();void 0")
 for(let i=0;i<180&&!await run('!!window.victory?.ship?.yard');i++)await wait(250)
 if(!await run('!!window.victory?.ship?.yard'))throw Error('Viewer startup failed')
 await run("document.querySelectorAll('body *').forEach(a=>{if(a.tagName!='CANVAS'&&!a.querySelector('canvas'))a.style.setProperty('visibility','hidden','important')})")
 await wait(1300)
 await run("victory.paused=true;victory.drift=false;victory.snd.stop()")

const test=async ()=>{
 const v=victory,m=v.metrics,sh=v.ship,sec=sh.yard.stats.sectors,frame=()=>new Promise(r=>requestAnimationFrame(r))
 const wait=async n=>{for(let i=0;i<n;i++)await frame()}
 const checks={},assert=(k,x)=>checks[k]=!!x
 v.go('qd');v.paused=true
 await wait(12)
 assert("cached waves and shadows",!m.shadow&&!m.waves)
 const w={...v.w}
 v.weather({...w,time:1100,wind:23,swell:1.5})
 let ran=0
 for(let i=0;i<25;i++){await frame();if(m.waves)ran++}
 assert("paused weather",ran>=1&&!m.waves)
 const counts=[]
 for(let i=0;i<21;i++){
   v.quality(i%3);await wait(3)
   counts.push([v.renderer.info.memory.geometries,v.renderer.info.memory.textures,v.sun.shadow.map?.width,v.q,v.renderer.getPixelRatio()])
 }
 assert("manual quality",!m.auto&&v.q===2&&counts.every((a,i)=>a[2]===[1024,2048,4096][i%3]))
 assert("resource stability",counts[20][0]<=counts[8][0]+1&&counts[20][1]<=counts[8][1]+1)
 v.go('beam')
 for(const cut of [-1,1,0]){
   v.cut(cut,.4,cut?4:7);await wait(10)
   if(cut)assert('cutaway '+cut,sec.culled===0&&sec.queries===0)
 }
 v.go('canvaswork');v.weather(w);await wait(25)
 assert('adaptive canvas',m.refined>0)
 const edges=[]
 for(const s of Object.values(sh.sails)){
   const g=s.mesh.geometry
   assert('cloth attributes '+s.name,['position','normal','uv','uv1'].every(k=>g.attributes[k]?.count===g.attributes.position.count))
   const idx=g.index?.array
   if(idx)assert('cloth indices '+s.name,idx.every(x=>x<g.attributes.position.count))
   edges.push([s.name,g.attributes.position.count])
 }
 v.go('battery')
 v.ports(false)
 v.fixed=1/25;v.paused=false
 const sail=sh.sails.main_course;sail.want=0
 await wait(135)
 const ports=v.sim.ports,reef=sail.set
 v.ports(true);sail.want=1
 await wait(155)
 assert('sail and ports',ports<1&&reef<1&&v.sim.ports>ports&&sail.set>reef)
 assert('underway',m.waves&&m.shadow)
 v.paused=true;v.quality(-1);v.go("hold")
 await wait(20)
 assert('resume auto',m.auto&&m.halfFloat)
 return {checks,edges,counts,ran,ports,reef,sectors:sec}
}
const data=await run('('+test.toString()+')()')
save('test.json',JSON.stringify({data,errors}))
console.log(Object.entries(data.checks).filter(x=>!x[1]),data.counts.at(-1),data.ran,data.ports,data.reef,errors.length,JSON.stringify(errors).slice(0,280))
if(errors.length||!Object.values(data.checks).every(Boolean))process.exitCode=1
}finally{w.close()}
