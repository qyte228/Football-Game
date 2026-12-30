import { readdirSync, writeFileSync } from "node:fs";
const files = readdirSync("dist", { recursive: true })
  .filter((f) => f.includes(".") && !f.endsWith("sw.js"))
  .map((f) => "./" + f);
writeFileSync(
  "dist/sw.js",
  `
const version='strike-'+${Date.now()}
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(${JSON.stringify(files)})).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('strike-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{
if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))
 e.respondWith(caches.open(version).then(async c=>(await c.match(e.request.mode==='navigate'?'./index.html':e.request,{ignoreVary:true}))||fetch(e.request)))
}`,
);
