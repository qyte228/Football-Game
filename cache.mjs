import { readdirSync, writeFileSync } from "node:fs";
const files = readdirSync("dist", { recursive: true })
  .filter((f) => f.includes(".") && !f.endsWith("sw.js"))
  .map((f) => "./" + f);
writeFileSync(
  "dist/sw.js",
  `
const prefix='strike-'+self.registration.scope
const version=prefix+'-${Date.now()}'
self.oninstall=e=>e.waitUntil((async()=>{
 const c=await caches.open(version)
 await c.addAll(${JSON.stringify(files)}.map(path=>new Request(path,{cache:'reload'})))
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil((async()=>{
 const old=(await caches.keys()).filter(k=>(k.startsWith(prefix)||/^strike-\\d+$/.test(k))&&k!==version)
 await Promise.all(old.slice(0,-1).map(k=>caches.delete(k)))
 await self.clients.claim()
})())
self.onfetch=e=>{
 const r=e.request
 if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
 const c=await caches.open(version)
 const key=r.mode==='navigate'?'./index.html':r
 const hit=await c.match(key,{ignoreVary:true})
 if(hit)return hit
 if(r.url.includes('/assets/')){
 const previous=await caches.match(key,{ignoreVary:true})
 if(previous)return previous
 }
 return fetch(r)
 })())
}
`,
);
