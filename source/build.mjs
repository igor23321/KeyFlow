import {build} from 'esbuild'
import {readFileSync, readdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
await build({entryPoints:['src/app.js'],bundle:true,minify:true,charset:'utf8',format:'iife',target:'es2022',outfile:'dist/app.js'})
const hash=createHash('sha256')
const list=readdirSync('dist',{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>x.parentPath.slice(5).replace(/^(.+)/,'$1/')+x.name).filter(x=>x!=='sw.js'&&!x.startsWith('speech/')&&x!=='voice.json'&&!/^examples\/[^/]+\.wav$/.test(x)).sort()
const precache=list.filter(x=>x!=='neural-voice.js'&&x!=='voice-worker.js'&&!x.startsWith('voices/')&&!/^voice-(female|male)\.json$/.test(x)&&!/^examples\/(female|male)\//.test(x))
for(const x of list)hash.update(readFileSync('dist/'+x))
// Fingerprint ASR code/manifest without adding any of it to the startup precache.
for(const name of ['worker.js','stream.js','api.js','runtime.js','manifest.json'])hash.update(readFileSync('dist/speech/zip-v1/'+name))
const sw=readFileSync('src/sw.js','utf8')
hash.update(sw)
writeFileSync('dist/sw.js','const files='+JSON.stringify(precache)+',version="kf-ui-'+hash.digest('hex').slice(0,12)+'"\n'+sw)
