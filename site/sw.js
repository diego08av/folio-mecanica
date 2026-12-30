const cacheName='folio-mecanica-8'
const scope=self.registration.scope
const shell=['./','avatar.svg','index.html','app.js','papers.js','papers.css','reader4.js','reader4.css','capabilities.js','edition.css','desk.css','style.css','lume.css','accounts.js','sync.js','icon.svg','icon-night.svg','gravura.svg','catalog.json','daily.json','manifest.webmanifest','folio-192.png','folio-512.png','pdf.min.mjs','pdf.worker.min.mjs','google-translate.png','apache-2.0.txt']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(shell.map(s=>new URL(s,scope)))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('folio-mecanica-')&&k!==cacheName)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const r=e.request
 if(r.method!=='GET'||!r.url.startsWith(scope)||r.headers.has('range'))return
 e.respondWith((async()=>{
  const cache=await caches.open(cacheName)
  const key=r.mode==='navigate'?scope:r.url
  const cached=await cache.match(key)
  if(cached&&r.url.startsWith(scope+'papers/'))return cached
  try{
   const res=await fetch(r)
   if(!res.ok)return cached||res
   if(res.status===200){
    const copy=res.clone()
    const task=(async()=>{
      await cache.put(key,copy)
      if(r.url.startsWith(scope+'papers/')){
       const files=(await cache.keys()).filter(x=>x.url.startsWith(scope+'papers/')&&x.url.endsWith('.pdf'))
       for(const old of files.slice(0,-8))await cache.delete(old)
      }
    })().catch(()=>{})
    e.waitUntil(task)
   }
   return res
  }catch{return cached||Response.error()}
 })())
})
