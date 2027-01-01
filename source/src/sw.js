const voice='kf-cn-022-v1'
const zipCache='kf-zip-0615-ms1',mediaCache='kf-cn-lessons-v8'
const audioPath=p=>/^voice-(female|male)\.json$/.test(p)||/^examples\/(female|male)\/(supermarket|station|university|park|friends|cafe)\.wav$/.test(p)
const root=new URL('./',self.location.href)
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(version)
 await c.addAll(files.map(name=>new Request(new URL(name,root),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys()
 // Preserve the exact v8 voice banks/lessons that this release still uses.
 if(keys.includes('kf-ui-2bb0075074c5')){const old=await caches.open('kf-ui-2bb0075074c5');const media=await caches.open(mediaCache);for(const q of await old.keys()){if(q.url.startsWith(root.href)&&audioPath(q.url.slice(root.href.length))&&!(await media.match(q))){const value=await old.match(q);if(value)await media.put(q,value)}}}
 await Promise.all(keys.filter(k=>k.startsWith('kf-ui-')&&k!==version).map(k=>caches.delete(k)))
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const req=e.request
 if(req.method!=='GET'||!req.url.startsWith(root.href))return
 const path=req.url.slice(root.href.length).split('?')[0]||'index.html'
 const zip=/^speech\/zip-v1\/(worker\.js|stream\.js|runtime\.js|api\.js|manifest\.json|(?:encoder|decoder|joiner|tokens|wasm)-\d{2}\.bin)$/.test(path)
 const zipCode=zip&&!path.endsWith('.bin')
 const model=/^speech\/(cn-0[0-5]|engine\.js)$/.test(path)
 // Banks and lesson clips are cached only when that voice is selected /
 // the clip is used; opening KeyFlow need not fetch the second voice.
 const recording=audioPath(path)
 if(!model&&!zip&&!recording&&!files.includes(path))return
 e.respondWith((async()=>{
   const cache=await caches.open(zipCode?version:zip?zipCache:model?voice:recording?mediaCache:version)
   const target=new URL(path,root)
   const existing=await cache.match(target)
   if(existing)return existing
   // The new release must not accidentally cache a stale v4 bank from
   // the browser's HTTP cache (e.g. GitHub Pages max-age=600).
   const response=await fetch(recording||zipCode?new Request(req,{cache:'reload'}):req)
   if(response.ok&&response.status===200&&!response.redirected&&!response.headers.get('content-type')?.includes('text/html')){
     try{await cache.put(target,response.clone())}catch{}
   }
   return response
 })())
})
