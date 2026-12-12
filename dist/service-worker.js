const CACHE='foof-observatoire-v1.0.1';
const SHELL=["./", "./app.js", "./assets/OFL-Cormorant.txt", "./assets/OFL-Inter.txt", "./assets/cabinet.webp", "./assets/cormorant.ttf", "./assets/degats_acide_64.png", "./assets/degats_contondant_64.png", "./assets/degats_feu_64.png", "./assets/degats_force_64.png", "./assets/degats_foudre_64.png", "./assets/degats_froid_64.png", "./assets/degats_necrotique_64.png", "./assets/degats_perforant_64.png", "./assets/degats_poison_64.png", "./assets/degats_psychique_64.png", "./assets/degats_radiant_64.png", "./assets/degats_tonnerre_64.png", "./assets/degats_tranchant_64.png", "./assets/embleme.webp", "./assets/icon-192.png", "./assets/icon-512.png", "./assets/inter.ttf", "./assets/portrait.webp", "./catalogue.js", "./companion-result-card.css", "./companion-result-card.js", "./connect.js", "./documentation/GUIDE.md", "./documentation/RECETTE.md", "./index.html", "./manifest.webmanifest", "./moteur.js", "./observatoire.css", "./rpg-visual-types.js"];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('foof-observatoire-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('./index.html')));return;}
 if(!SHELL.some(path=>new URL(path,self.registration.scope).href===event.request.url))return;
 event.respondWith(caches.match(event.request).then(cached=>cached??fetch(event.request)));
});
