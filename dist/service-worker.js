const scope=new URL(self.registration.scope);
const cachePrefix='foof-observatoire:'+scope.pathname+':';
const CACHE=cachePrefix+'v1.2.7-spell-preview';
const indexURL=new URL('index.html',scope);
const SHELL=[
 "./assets/sorts/absorption.webp",
 "./assets/sorts/amis.webp",
 "./assets/sorts/armure.webp",
 "./assets/sorts/banni.webp",
 "./assets/sorts/bouclier.webp",
 "./assets/sorts/boule.svg",
 "./assets/sorts/charme.webp",
 "./assets/sorts/contre.webp",
 "./assets/sorts/fouet.webp",
 "./assets/sorts/immo.webp",
 "./assets/sorts/instinct.webp",
 "./assets/sorts/main.webp",
 "./assets/sorts/mains.webp",
 "./assets/sorts/monstre.svg",
 "./assets/sorts/piqure.webp",
 "./assets/sorts/presti.svg",
 "./assets/sorts/regard.webp",
 "./assets/sorts/sommeil.webp",
 "./assets/sorts/suggestion.svg",
 "./assets/sorts/tele.webp",
 "./assets/sorts/trait.svg",
 "./dice/THREE-LICENSE.txt",
 "./dice/dice-engine.js",
 "./dice/social-dice.css",
 "./dice/social-dice.js",
 "./dice/three.min.js",
 "./spell-fx.js",
 "./premium-fx.js",
 "./premium-shader.js",
 "./",
 "./app.js",
 "./catalogue.js",
 "./companion-result-card.css",
 "./companion-result-card.js",
 "./connect.js",
 "./documentation/GUIDE.md",
 "./documentation/RECETTE.md",
 "./index.html",
 "./manifest.webmanifest",
 "./moteur.js",
 "./mrc-core.js",
 "./observatoire.css",
 "./rpg-visual-types.js",
 "./assets/OFL-Cormorant.txt",
 "./assets/OFL-Inter.txt",
 "./assets/cabinet.webp",
 "./assets/cormorant.ttf",
 "./assets/degats_acide_64.png",
 "./assets/degats_contondant_64.png",
 "./assets/degats_feu_64.png",
 "./assets/degats_force_64.png",
 "./assets/degats_foudre_64.png",
 "./assets/degats_froid_64.png",
 "./assets/degats_necrotique_64.png",
 "./assets/degats_perforant_64.png",
 "./assets/degats_poison_64.png",
 "./assets/degats_psychique_64.png",
 "./assets/degats_radiant_64.png",
 "./assets/degats_tonnerre_64.png",
 "./assets/degats_tranchant_64.png",
 "./assets/embleme.webp",
 "./assets/icon-192.png",
 "./assets/icon-512.png",
 "./assets/icons/conditions/A_terre.png",
 "./assets/icons/conditions/Agrippe.png",
 "./assets/icons/conditions/Assourdi.png",
 "./assets/icons/conditions/Aveugle.png",
 "./assets/icons/conditions/Charme.png",
 "./assets/icons/conditions/Effraye.png",
 "./assets/icons/conditions/Empoisonne.png",
 "./assets/icons/conditions/Entrave.png",
 "./assets/icons/conditions/Epuise.png",
 "./assets/icons/conditions/Etourdi.png",
 "./assets/icons/conditions/Incapacite.png",
 "./assets/icons/conditions/Inconscient.png",
 "./assets/icons/conditions/Invisible.png",
 "./assets/icons/conditions/Paralyse.png",
 "./assets/icons/conditions/Petrifie.png",
 "./assets/inter.ttf",
 "./assets/portrait.webp",
];
self.addEventListener('install',event=>{
 const requests=SHELL.map(path=>new Request(path,{cache:'reload'}));
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(requests)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(
  keys.filter(k=>k.startsWith(cachePrefix)&&k!==CACHE).map(k=>caches.delete(k))
 )).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request, url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==location.origin)return;
 if(request.mode==='navigate'&&url.pathname!==scope.pathname&&url.pathname!==indexURL.pathname)return;
 const path=request.mode==='navigate'?indexURL.href:url.href;
 if(!SHELL.some(entry=>new URL(entry,self.registration.scope).href===path))return;
 event.respondWith(caches.open(CACHE).then(cache=>cache.match(path)).then(cached=>cached??fetch(request)));
});

