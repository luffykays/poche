// La page s'ouvre tout de suite, même sans réseau : elle vient toujours de la copie du téléphone.
// À chaque publication la version change, et la nouvelle copie est prise d'un seul bloc.
const C='carnet-e12b8301eb',F=['./','style.css','page.js','gabarito.woff2','manifest.webmanifest','icone-192.png','icone-180.png'];
addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))));skipWaiting()});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k.startsWith('carnet-')&&k!==C).map(k=>caches.delete(k)))).then(()=>clients.claim())));
// « Partager » depuis une autre appli : le texte reste dans le téléphone, il ne passe pas par l'adresse de la page.
const range=v=>new Promise((ok,ko)=>{const r=indexedDB.open('carnet-poche',1);r.onupgradeneeded=()=>{r.result.createObjectStore('notes',{keyPath:'id'});r.result.createObjectStore('divers')};r.onerror=()=>ko(r.error);r.onsuccess=()=>{const t=r.result.transaction('divers','readwrite');t.objectStore('divers').put(v,'partage');t.oncomplete=()=>{r.result.close();ok()};t.onerror=()=>ko(t.error)}});
async function partage(q){try{const f=await q.formData(),p=f.get('photo');await range({texte:[f.get('title'),f.get('text'),f.get('url')].filter(Boolean).join('\n'),photo:p?.size?p:null})}catch{}return Response.redirect('./?partage',303)}
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==location.origin)return;if(e.request.method==='POST'&&u.pathname.endsWith('/partage'))return e.respondWith(partage(e.request));if(e.request.method!=='GET')return;
  e.respondWith(caches.open(C).then(async c=>await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'&&await c.match('./'))||fetch(e.request)))});
