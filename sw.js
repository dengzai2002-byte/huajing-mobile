'use strict';
const base=self.registration.scope;
const path=new URL(base).pathname;
const version='onsite-1.0-r4-'+path;
const url=name=>new URL(name,base).href;
const main=url('index.html');
const launch=url('start.html');
const required=[main,url('icon-180.png'),url('manifest.webmanifest'),url('icon-192.png'),url('icon-512.png'),url('maskable.png')];
const extras=[...Array.from({length:7},(_,n)=>url('samples/'+n+'.jpg')),url('install.html'),url('install-qr.png')];
const recognized=new Set([...required,...extras]);
async function validPage(response){
 if(!response||!response.ok)return false;
 const text=await response.clone().text();
 return text.includes('<!--onsite-frame-4-->') && text.includes('<!--huajing-shell-end-->') && text.includes('id="samples"');
}
async function fetchLimit(resource,ms){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),ms);
 try{
  const response=await fetch(resource,{signal:abort.signal,redirect:'error',credentials:'omit'});
  if(!response.ok)throw Error('Resource unavailable');
  return response
 }finally{clearTimeout(timer)}
}
async function cachePage(){
 const c=await caches.open(version);
 let r=await fetchLimit(main+'?rev=onsite-r4',16000);
 if(!await validPage(r))throw Error('Incomplete startup page');
 await c.put(main,r)
}
async function storeMissing(list){
 const c=await caches.open(version);
 await Promise.all(list.map(async key=>{
  if(await c.match(key))return;
  try{
   const response=await fetchLimit(key,10000);
   await c.put(key,response)
  }catch{}
 }))
}
self.addEventListener('install',event=>event.waitUntil(cachePage().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 await self.clients.claim();
 await Promise.all(['onsite-1.0-r3-','huajing-mobile-v1-','onsite-1.0-r1-','onsite-1.0-r2-'].map(v=>caches.delete(v+path)));
})()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const u=new URL(request.url),retry=u.searchParams.has('retry');
 u.search='';u.hash='';
 const key=u.href===base||u.href===launch?main:u.href;
 if(!recognized.has(key))return;
 event.respondWith((async()=>{
  const c=await caches.open(version).catch(()=>null);
  const saved=c&&await c.match(key).catch(()=>null);
  if(saved&&!retry)return saved;
  try{
   const response=await fetch(request);
   if(c&&response.ok&&(key!==main||await validPage(response)))await c.put(key,response.clone()).catch(()=>{});
   return response.ok?response:(saved||response)
  }catch(e){if(saved)return saved;throw e}
 })())
});
self.addEventListener('message',event=>{
 if(!['check','repair'].includes(event.data)||!event.ports[0])return;
 const port=event.ports[0];
 event.waitUntil((async()=>{
  try{
   const c=await caches.open(version);
   if(event.data==='repair'){
    if(!await validPage(await c.match(main)))await cachePage();
    await storeMissing(required.slice(1))
   }
   const pageOK=await validPage(await c.match(main));
   const existing=new Set((await c.keys()).map(key=>key.url));
   const ready=pageOK&&required.every(key=>existing.has(key));
   port.postMessage(ready);
   if(ready&&extras.some(key=>!existing.has(key)))await storeMissing(extras)
  }catch{port.postMessage(false)}
 })())
});
