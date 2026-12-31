// The newest version when online, the saved one when not.
const CACHE='google-hub-v6';
const CORE=['./','./index.html','./sync.js','./vendor/supabase-js-2.121.0.js','./manifest.webmanifest','./icon-192.png','./icon-512.png',
  ...'gmail calendar drive docs sheets slides keep tasks meet chat contacts voice photos youtube youtube-music maps earth translate flights search gemini notebooklm scholar forms sites analytics ads business admin cloud books news shopping arts trends passwords account adsense blogger remote chromestore find firebase aistudio alerts classroom finance fonts developers groups home hotels labs messages one patents play store vids wallet looker merchant searchconsole youtube-kids youtube-studio youtube-tv'.split(' ').map(k=>'./icons/'+k+'.png')];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys()
  // Other sites on the same github.io address share this storage.
  .then(all=>Promise.all(all.filter(k=>k.startsWith('google-hub-')&&k!==CACHE).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{
    if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)));}
    return r;
  }).catch(async()=>(await caches.match(e.request))||Response.error()));
});
