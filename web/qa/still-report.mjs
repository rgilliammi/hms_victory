// Pair two stationary captures. Refuse to compare frames when playback,
// camera or exposure differs, even if the station labels match.
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { captureWriter } from '../../scripts/capture-budget.mjs'

const [out, before, after] = process.argv.slice(2)
const root = realpathSync(path.dirname(path.resolve(out)))
const runs = [before, after].map((dir) => {
  const absolute = realpathSync(dir)
  const name = path.basename(absolute)
  assert.equal(path.dirname(absolute), root)
  assert.match(name, /^[\w-]+$/)
  return { name, ...JSON.parse(readFileSync(path.join(absolute, 'results.json'), 'utf8')) }
})
const [a, b] = runs
for (const key of ['width', 'height', 'fps', 'frames', 'device']) assert.deepEqual(a[key], b[key])
const titles = {
  upper: 'Upper gun deck',
  outside: 'Head rails',
  broadside: 'Broadside',
  lower: 'Lower gun deck',
  seams: 'Plank seams',
  middle: 'Middle gun deck',
  cabin: 'Great cabin',
  hold: 'Hold',
  forward: 'Forward battery',
}
const stations = []
for (const [id, title] of Object.entries(titles)) {
  if (!a.results[id]) continue
  const left = a.results[id],
    right = b.results[id]
  assert.deepEqual(left.pose, right.pose)
  assert.equal(left.records.length, a.frames)
  assert.equal(right.records.length, b.frames)
  const counts = [[], []]
  const files = []
  const offsets = []
  for (const [side, run] of runs.entries()) {
    const file = run.name + '/' + id + '.mp4'
    const stream = JSON.parse(
      execFileSync(
        'ffprobe',
        [
          '-v',
          'error',
          '-select_streams',
          'v:0',
          '-count_frames',
          '-show_entries',
          'stream=width,height,nb_read_frames,avg_frame_rate,start_time',
          '-of',
          'json',
          path.join(root, file),
        ],
        { encoding: 'utf8', windowsHide: true }
      )
    ).streams[0]
    assert.deepEqual(
      [stream.width, stream.height, Number(stream.nb_read_frames), stream.avg_frame_rate],
      [a.width, a.height, a.frames, a.fps + '/1']
    )
    files.push('../' + file)
    // Fragmented MP4 with reordered pictures can start two frames late.
    offsets.push(Number(stream.start_time))
    counts[side] = Array.from(
      { length: a.frames },
      (_, i) => run.results[id].records[i + 1]?.peak?.unknown ?? 0
    )
  }
  for (let i = 0; i < a.frames; i++)
    for (const key of ['camera', 't', 'exposure'])
      assert.deepEqual(left.records[i][key], right.records[i][key], id + ' ' + i + ' ' + key)
  const peak = Math.max(...counts[0])
  assert(Number.isFinite(offsets[0]))
  assert.equal(offsets[0], offsets[1])
  stations.push({ id, title, files, counts, offset: offsets[0], frame: peak ? counts[0].indexOf(peak) : 0 })
}
assert(stations.length)
const { width, height, frames, fps, device } = a
const save = captureWriter(out)
save(
  'index.html',
  `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HMS Victory · Stationary camera review</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:3vw;background:#0c1417;color:#eee6d6;max-width:2180px;font:16px/1.45 system-ui}
header{display:flex;align-items:baseline;gap:1em;border-bottom:1px solid #485052;flex-wrap:wrap}
h1,h2{font:normal clamp(22px,3vw,44px) Georgia,serif;margin:.25em 0}h2{font-size:1.45rem}
header span,.gold,a{color:#efc37e}header span{letter-spacing:.12em;font-size:.84em}
nav,.control{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:1.1em 0}
button,select{border:1px solid #566768;background:#122025;color:#eee6d6;font:inherit;padding:.48em .9em;border-radius:3px;cursor:pointer}
button:hover,button[aria-pressed=true]{background:#efc37e;color:#121615}
.panes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1vw}
section div{display:flex;justify-content:space-between;align-items:center;padding-bottom:.55em;gap:8px;flex-wrap:wrap}
video{width:100%;aspect-ratio:16/9;display:block;object-fit:contain;background:#06090a;cursor:pointer}
input{accent-color:#efc37e;flex:1;min-width:185px}output{min-width:158px;font-variant-numeric:tabular-nums}
small,p{color:#bbcbce;display:block;max-width:88ch}b{font-variant-numeric:tabular-nums}
@media(max-width:780px){.panes{grid-template-columns:1fr}body{font-size:14px}button{padding:.4em .6em}}
</style>
<header><span>HMS VICTORY &nbsp; / &nbsp; 1805</span><h1>One frame of light</h1></header>
<nav id="stations" aria-label="Camera"></nav>
<div class="panes">${['Before', 'After'].map((label) => `<section><div><strong>${label}</strong><b class="gold"></b><a>Open video ↗</a></div><video playsinline muted preload="auto" aria-label="${label}"></video></section>`).join('')}</div>
<div class="control">
<button id="play">Play</button><button id="back" aria-label="Previous frame">−1</button><button id="next" aria-label="Next frame">+1</button>
<input aria-label="Video frame" type="range" id="frame" min="0" max="${frames - 1}">
<output></output><select aria-label="Playback speed"><option value="0.25">¼ speed</option><option value="0.5">½ speed</option><option selected value="1">1× speed</option></select>
<button id="peak">Jump to flash</button></div>
<h2 id="title"></h2><p id="detail"></p>
<p>Counts show pixels that brightened for a single frame and remained bright when water and spray were hidden separately. The comparison uses the original render before video compression. Small counts can come from moving edges. The first and last frames have no two-sided measurement.</p>
<small>${stations.length} camera pairs · ${frames} frames each · ${fps} fps simulated · WebGPU High · ${device.vendor} · ${device.buffer.join(' × ')} rendered · ${width} × ${height} video · ${device.time / 60}h · ${device.wind} kn wind · ${Math.round(device.cloud * 100)}% cloud</small>
<script>
const stations=${JSON.stringify(stations)},fps=${fps},last=${frames - 1}
const $=s=>document.querySelector(s),videos=[...document.querySelectorAll('video')],frame=$('#frame')
let index=0,playing=false,sequence=0
function label(i){
 frame.value=i
 $('output').textContent='Frame '+i+' · '+(i/fps).toFixed(3)+' s'
 document.querySelectorAll('b').forEach((b,n)=>b.textContent=i>0&&i<last?stations[index].counts[n][i].toLocaleString()+' pixels':'—')
}
function stop(){playing=false;sequence++;videos.forEach(v=>v.pause());$('#play').textContent='Play'}
function seek(n){
 stop(); const i=Math.max(0,Math.min(last,n))
 for(const v of videos)v.currentTime=stations[index].offset+(i+.15)/fps
 label(i)
}
function loop(id){
 if(!playing||sequence!==id)return
 const [a,b]=videos
 if(a.ended||b.ended)return seek(last)
 if(!b.seeking&&Math.abs(a.currentTime-b.currentTime)>.85/fps)b.currentTime=a.currentTime
 label(Math.max(0,Math.min(last,Math.floor((a.currentTime-stations[index].offset)*fps))))
 requestAnimationFrame(()=>loop(id))
}
async function toggle(){
 if(playing)return seek(+frame.value)
 if(+frame.value===last)seek(0)
 const id=++sequence
 playing=true;$('#play').textContent='Pause'
 try {await Promise.all(videos.map(v=>v.play()));loop(id)}catch(e){if(sequence===id){stop();$('#detail').textContent=e.message}}
}
function choose(n){
 stop();index=n
 const s=stations[n]
 document.querySelectorAll('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',i===n))
 $('#title').textContent=s.title
 $('#detail').textContent='Peak before the fix at frame '+s.frame+'  ·  '+s.counts[0][s.frame].toLocaleString()+' pixels before, '+s.counts[1][s.frame].toLocaleString()+' after at the same instant. Largest count after the fix across this view was '+Math.max(...s.counts[1]).toLocaleString()+'.'
 videos.forEach((v,i)=>{
   v.parentElement.querySelector('a').href=s.files[i]
   v.onloadedmetadata=()=>{if(n===index&&!playing)v.currentTime=s.offset+(+frame.value+.15)/fps}
   v.src=s.files[i];v.load()
 })
 label(s.frame)
}
stations.forEach((s,n)=>{const b=document.createElement('button');b.textContent=s.title;b.onclick=()=>choose(n);$('nav').appendChild(b)})
$('#play').onclick=toggle;videos.forEach(v=>v.onclick=toggle)
$('#next').onclick=()=>seek(+frame.value+1);$('#back').onclick=()=>seek(+frame.value-1)
$('#peak').onclick=()=>seek(stations[index].frame);frame.oninput=()=>seek(+frame.value)
$('select').onchange=e=>videos.forEach(v=>v.playbackRate=+e.target.value)
choose(0)
</script></html>`
)
console.log(stations.length + ' aligned video pairs')
