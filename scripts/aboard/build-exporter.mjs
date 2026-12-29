// Create a local, offline asset preparation page from the current fitted ship.
// Run from the project root with node scripts/aboard/build-exporter.mjs NEW_FOLDER.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const dir=path.dirname(fileURLToPath(import.meta.url))
const web=path.resolve(dir,'../../web')
const {build}=await import(pathToFileURL(path.join(web,'node_modules/vite/dist/node/index.js')))
if(!process.argv[2])throw Error('Supply an unused output folder')
const check=process.argv[2]==='--check'
const outDir=check?undefined:path.resolve(process.argv[2])
if(!check)fs.mkdirSync(outDir)
const virtual='virtual:victory-bake'
await build({root:web,configFile:false,base:'./',
 plugins:[{name:'fitted-export',enforce:'pre',
 resolveId(id){if(id===virtual)return path.join(web,'src/__fitted_export.js').replaceAll('\\','/')},
 load(id){
   if(!id.endsWith('/__fitted_export.js'))return
   return fs.readFileSync(path.join(dir,'prepare.mjs'),'utf8')
 }
 }],build:{target:'esnext',outDir,write:!check,emptyOutDir:false,chunkSizeWarningLimit:4500,
 rollupOptions:{input:virtual,output:{entryFileNames:'prepare.js'}}}})
if(!check)fs.writeFileSync(path.join(outDir,'index.html'),'<meta charset="utf-8"><link rel="icon" href="data:,"><title>Victory export</title><p>Preparing walking mesh…</p><script type="module" src="./prepare.js"></script>',{flag:'wx'})
