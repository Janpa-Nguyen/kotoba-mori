// Release builder replaces these two constants for each immutable build.
const VERSION='v20-updates-1';
const ASSET_HASHES=null;
const PREFIX='kotoba-mori:'+self.registration.scope+':';
const CACHE=PREFIX+VERSION;
const FILES=['index.html','style.css','cards.js','stroke-data.js','strokes.js','mori.js','flow.js','v13.js','science-content.js','science-memory.js','science.js','app.js','updates.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','kanjivg-license.txt'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const responses=await Promise.all(FILES.map(async name=>{
    const response=await fetch(new URL(name,self.registration.scope),{cache:'reload'});
    if(!response.ok||response.redirected)throw new Error('Incomplete release: '+name);
    if(ASSET_HASHES){
      const digest=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer());
      const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      if(hash!==ASSET_HASHES[name])throw new Error('Release mismatch: '+name);
    }
    return [name,response];
  }));
  const cache=await caches.open(CACHE);
  await Promise.all(responses.map(([name,response])=>cache.put(new URL(name,self.registration.scope),response)));
})()));
// Never replace the running study session without the user's explicit request.
self.addEventListener('message',e=>{
  if(e.data?.type!=='ACTIVATE_UPDATE')return;
  e.waitUntil((async()=>{
    const tabs=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>c.url.startsWith(self.registration.scope));
    if(tabs.length!==1||tabs[0].id!==e.source?.id){e.source?.postMessage({type:'UPDATE_OTHER_TABS'});return;}
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  // Keep unrelated applications' caches intact, including on shared GitHub Pages origins.
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==location.origin||!url.href.startsWith(self.registration.scope))return;
  const name=url.pathname.slice(new URL(self.registration.scope).pathname.length);
  const asset=e.request.mode==='navigate'?'index.html':FILES.includes(name)?name:null;
  if(!asset)return;
  e.respondWith(caches.open(CACHE).then(async c=>(await c.match(new URL(asset,self.registration.scope)))||Response.error()));
});
