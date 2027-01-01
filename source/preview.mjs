import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml','.wav':'audio/wav'}
const base=path.resolve('dist')
http.createServer((req,res)=>{
 let file
 try{file=path.resolve(base,'.'+decodeURIComponent(new URL(req.url,'http://preview').pathname))}
 catch{res.writeHead(400);return res.end()}
 if(file===base)file+='/index.html'
 if(!file.startsWith(base+'/')||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':fs.statSync(file).size,'Cache-Control':'no-cache'})
 fs.createReadStream(file).pipe(res)
}).listen(Number(process.argv[process.argv.indexOf('--port')+1])||4173,process.argv.includes('--host')?process.argv[process.argv.indexOf('--host')+1]:'127.0.0.1',()=>console.log('KeyFlow is ready'))
