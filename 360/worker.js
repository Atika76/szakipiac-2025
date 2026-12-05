/* Imported by an application-specific service worker. Never deletes another app's cache. */
'use strict';
const APP=self.SP360_APP,CACHE=`sp360:${APP.id}:${APP.version}`,PREFIX=`sp360:${APP.id}:`;
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(async cache=>{
 for(const file of APP.assets){const url=new URL(file,self.registration.scope);const response=await fetch(url,{cache:'reload'});if(!response.ok)throw Error('Offline asset unavailable: '+url.pathname);await cache.put(url,response)}
})));
self.addEventListener('message',event=>{if(event.data?.type==='SP360_ACTIVATE')self.skipWaiting()});
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim()})()));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/rest/')||url.pathname.startsWith('/auth/'))return;
 const privatePage=['/fiokom.html','/admin360.html'].includes(url.pathname);if(privatePage)return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const response=await fetch(event.request);if(response.ok&&APP.assets.some(a=>new URL(a,self.registration.scope).pathname===url.pathname))await cache.put(event.request,response.clone());return response}catch{const cached=await cache.match(event.request,{ignoreSearch:true});if(cached)return cached;if(event.request.mode==='navigate')return await cache.match(new URL(APP.start,self.registration.scope))||new Response('Ez az oldal még nincs letöltve offline használathoz.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});return new Response('',{status:503})}})())});
self.addEventListener('push',event=>{let p={};try{p=event.data.json()}catch{}event.waitUntil(self.registration.showNotification(p.title||'SzakiPiac 360',{body:p.body||'',icon:APP.icon,tag:p.tag||'sp360',data:{url:p.url||'/fiokom.html'}}))});
self.addEventListener('notificationclick',event=>{event.notification.close();let u=new URL(event.notification.data?.url||'/fiokom.html',self.location.origin);if(u.origin!==self.location.origin)u=new URL('/fiokom.html',self.location.origin);event.waitUntil(self.clients.openWindow(u.href))});
