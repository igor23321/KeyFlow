import {createServer} from 'node:http'
import {createReadStream, statSync} from 'node:fs'
import {extname, resolve, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
const host='127.0.0.1', port=48271
const url='http://'+host+':'+port+'/phone.html'
const base=resolve(fileURLToPath(new URL('./dist',import.meta.url)))
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml','.wav':'audio/wav','.txt':'text/plain; charset=utf-8'}
createServer((req,res)=>{
 const fail=status=>{res.writeHead(status);res.end()}
 if(![host+':'+port,'localhost:'+port].includes(req.headers.host))return fail(403)
 if(!['GET','HEAD'].includes(req.method))return fail(405)
 let file
 try{file=resolve(base,'.'+decodeURIComponent(new URL(req.url,url).pathname))}
 catch{return fail(400)}
 if(file===base)file=resolve(base,'index.html')
 if(!file.startsWith(base+sep))return fail(404)
 let stat
 try{stat=statSync(file)}catch{return fail(404)}
 if(!stat.isFile())return fail(404)
 res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':stat.size})
 if(req.method==='HEAD')return res.end()
 createReadStream(file).on('error',()=>res.destroy()).pipe(res)
}).listen(port,host,()=>{
 console.log('KeyFlow  '+url+'\nCtrl+C to stop')
 if(process.argv.includes('--no-browser'))return
 const [cmd,args]=process.platform==='win32'?['explorer.exe',[url]]:process.platform==='darwin'?['open',[url]]:['xdg-open',[url]]
 spawn(cmd,args,{stdio:'ignore'}).on('error',()=>console.log(url)).unref()
})
