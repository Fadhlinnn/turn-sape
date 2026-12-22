// Opens from the saved copy at once, and fetches a newer one in the background for next time.
const NAME='turnsape-1',FILES=['./','index.html','style.css','config.js','rota.js','sync.js','app.js','font.woff2','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES)).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('turnsape-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(NAME).then(async c=>{
    const had=await c.match(e.request,{ignoreSearch:true});
    const fresh=fetch(e.request).then(r=>{if(r.ok)c.put(e.request.url.split('?')[0],r.clone());return r});
    if(had){e.waitUntil(fresh.catch(()=>{}));return had}
    return fresh;
  }));
});
