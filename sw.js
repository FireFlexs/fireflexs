const version='9c4a2af4f3f4fa';
const assets=[
  "catalog.js",
  "computer-networks/data/manifest.js",
  "computer-networks/data/set1.js",
  "computer-networks/data/set2.js",
  "computer-networks/data/set3.js",
  "computer-networks/index.html",
  "course-1.html",
  "course-2.html",
  "databases/data/manifest.js",
  "databases/data/set1.js",
  "databases/data/set2.js",
  "databases/data/set3.js",
  "databases/index.html",
  "discrete-structures/data/manifest.js",
  "discrete-structures/data/set1.js",
  "discrete-structures/data/set2.js",
  "discrete-structures/data/set3.js",
  "discrete-structures/index.html",
  "dsa/classic.html",
  "dsa/data/manifest.js",
  "dsa/index.html",
  "electronics/data/manifest.js",
  "electronics/data/schemes-389.js",
  "electronics/data/schemes-401.js",
  "electronics/data/schemes-413.js",
  "electronics/data/schemes-425.js",
  "electronics/data/schemes-437.js",
  "electronics/data/schemes-449.js",
  "electronics/data/schemes-461.js",
  "electronics/data/set1-1.js",
  "electronics/data/set1-98.js",
  "electronics/data/set2-195.js",
  "electronics/data/set2-292.js",
  "electronics/figures.css",
  "electronics/figures.js",
  "electronics/index.html",
  "errors.html",
  "flex.css",
  "flex.js",
  "icons/apple.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "index.html",
  "linear-algebra/algebra.css",
  "linear-algebra/data/manifest.js",
  "linear-algebra/data/set1.js",
  "linear-algebra/data/set2.js",
  "linear-algebra/data/set3.js",
  "linear-algebra/index.html",
  "linear-algebra/mathjax/tex-svg.js",
  "manifest.webmanifest",
  "phy-1/classic.html",
  "phy-1/data/manifest.js",
  "phy-1/index.html",
  "phy-2/classic.html",
  "phy-2/data/manifest.js",
  "phy-2/index.html",
  "progress.html",
  "pwa.js",
  "quiz/app.js",
  "quiz/banks.js",
  "quiz/legacy.js",
  "quiz/study.js",
  "quiz/style.css",
  "quiz_phl_1/data/manifest.js",
  "quiz_phl_1/data/set1_chunk1.js",
  "quiz_phl_1/data/set1_chunk2.js",
  "quiz_phl_1/data/set1_chunk3.js",
  "quiz_phl_1/data/set1_chunk4.js",
  "quiz_phl_1/data/set2_chunk1.js",
  "quiz_phl_1/data/set2_chunk2.js",
  "quiz_phl_1/data/set2_chunk3.js",
  "quiz_phl_1/data/set2_chunk4.js",
  "quiz_phl_1/index.html",
  "quiz_phl_2/classic.html",
  "quiz_phl_2/data/manifest.js",
  "quiz_phl_2/index.html",
  "rel/data/manifest.js",
  "rel/data/rel_chunk1.js",
  "rel/data/rel_chunk2.js",
  "rel/data/rel_chunk3.js",
  "rel/data/rel_chunk4.js",
  "rel/index.html",
  "spark.svg"
];
const scopeURL=new URL(self.registration.scope);
const prefix='fireflexs:'+scopeURL.pathname+':';
const cacheName=prefix+version;
const paths=new Set(assets);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName);
    const queue=assets.slice();
    // Do not activate an incomplete release or cache a sign-in page.
    async function download(){
      while(queue.length){
        const path=queue.shift();
        const url=new URL(path,scopeURL);
        const response=await fetch(url,{cache:'reload',credentials:'same-origin'});
        const type=response.headers.get('content-type')||'';
        if(!response.ok||!response.url.startsWith(scopeURL.href)||
          (!path.endsWith('.html')&&type.includes('text/html')))throw Error('Asset unavailable: '+path);
        if(path.endsWith('/index.html')||path==='index.html'){
          if(!(await response.clone().text()).includes('flex.js'))throw Error('Unavailable page');
        }
        // A static host may redirect /index.html to /. Cache the final content.
        await cache.put(url,response.redirected?new Response(await response.blob(),{headers:{'Content-Type':type}}):response);
      }
    }
    await Promise.all(Array.from({length:6},download));
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||!request.url.startsWith(scopeURL.href))return;
  let path=new URL(request.url).pathname.slice(scopeURL.pathname.length);
  if(!path||path.endsWith('/'))path+='index.html';
  if(!paths.has(path)&&paths.has(path+'.html'))path+='.html';
  if(!paths.has(path))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(new URL(path,scopeURL))||fetch(request);
  })());
});
