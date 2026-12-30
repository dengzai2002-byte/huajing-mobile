'use strict';
const base=self.registration.scope;
const version='onsite-1.0-r2-'+new URL(base).pathname;
const files=['index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','maskable.png','install.html','install-qr.png'];
const urls=files.map(p=>new URL(p,base).href);
const start=urls[0];
async function precache(){
  const cache=await caches.open(version);
  const entries=await Promise.all(urls.map(async url=>{
    const response=await fetch(url+'?rev=onsite-1-0-r2',{cache:'reload',credentials:'omit',redirect:'error'});
    if(!response.ok) throw Error('Failed asset');
    if(url===start && !(await response.clone().text()).includes('<!--art-correction-1-->'))throw Error('Incomplete app');
    return [url,response];
  }));
  for(const [url,response] of entries)await cache.put(url,response);
}
self.addEventListener('install',evt=>evt.waitUntil(precache().then(()=>self.skipWaiting())));
self.addEventListener('activate',evt=>evt.waitUntil((async()=>{
  await self.clients.claim();
  await caches.delete('onsite-1.0-r1-'+new URL(base).pathname);
  await caches.delete('huajing-mobile-v1-'+new URL(base).pathname);
})()));
// Only the app shell is cached. Photos, exports and drawings are never requested.
self.addEventListener('fetch',evt=>{
  if(evt.request.method!=='GET')return;
  const u=new URL(evt.request.url);
  u.search='';u.hash='';
  const key=u.href===base?start:u.href;
  if(!urls.includes(key))return;
  evt.respondWith((async()=>{
    const cached=await caches.open(version).then(c=>c.match(key)).catch(()=>null);
    if(cached)return cached;
    return fetch(evt.request);
  })());
});
self.addEventListener('message',evt=>{
  if(evt.data!=='check'&&evt.data!=='repair')return;
  const port=evt.ports[0];
  evt.waitUntil((async()=>{
    try{
      if(evt.data==='repair')await precache();
      const c=await caches.open(version);
      const parts=await Promise.all(urls.map(u=>c.match(u)));
      if(parts.some(f=>!f||!f.ok))throw Error('Missing asset');
      const html=await parts[0].text();
      const ok=html.includes('<!--art-correction-1-->') && html.split('data:image/jpeg;base64,').length>=8 && html.length>1600000;
      port.postMessage(ok);
    }catch(e){port.postMessage(false)}
  })());
});
