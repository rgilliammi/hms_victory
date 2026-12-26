// Run from the project root with ImageMagick 7 and a fresh output directory.
// Only the small GPU preview levels are generated. The full scans stay intact.
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
if(!process.argv[2])throw Error('Usage: node scripts/folio-previews.mjs NEW_DIRECTORY')
const dir=path.resolve(process.argv[2])
fs.mkdirSync(dir)
for(const name of ['bellin',19,20,51,52,53,54,55,56,59,60,89,90]){
  const input='web/public/history/'+name+'.jpg'
  const result=execFileSync('magick',[input,'-auto-orient','-colorspace','sRGB','-resize',name==='bellin'?'768x':'192x','-strip','-quality','89','webp:-'])
  fs.writeFileSync(path.join(dir,name+'.webp'),result,{flag:'wx'})
}
// Review output before promoting it to web/src/materials/folios.
