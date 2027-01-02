const C='lifeos-v15',F=['./','index.html','manifest.json','icon.png','extras.js','study.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>Promise.allSettled(F.map(u=>c.add(new Request(u,{cache:'reload'})))).then(async()=>{if(!await c.match('index.html'))throw Error('page not saved')})).then(()=>skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!=C).map(n=>caches.delete(n)))).then(()=>clients.claim())));
// saved copy first, so opening never waits for the network; refresh it in the background
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!='GET'||new URL(q.url).origin!=location.origin)return;
const net=fetch(q).then(async r=>{if(r.ok)await (await caches.open(C)).put(q,r.clone());return r});e.waitUntil(net.catch(()=>{}));
e.respondWith(caches.open(C).then(async c=>await c.match(q,{ignoreSearch:true})||(q.mode=='navigate'&&await c.match('index.html'))||net))});
