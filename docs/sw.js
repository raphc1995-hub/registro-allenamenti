/* Copia dei file dell'app, per usarla senza rete. Un file nuovo del sito va aggiunto a FILE.
   Non serve un numero di versione: a ogni apertura confronta i file col sito e, se sono cambiati, li sostituisce tutti insieme. */
const APP='allenamenti-app',FONT='allenamenti-font';
const FILE=['index.html','app.js','manifest.webmanifest','icone/icona-180.png','icone/icona-192.png','icone/icona-512.png','voce/minimo.mp3','voce/quindici.mp3','voce/riparti.mp3'];
const url=f=>new URL(f,self.registration.scope).href;
const CSS='https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&display=swap';

/* tutti o nessuno: mai un miscuglio di file vecchi e nuovi */
const scarica=()=>Promise.all(FILE.map(async f=>{const r=await fetch(url(f),{cache:'no-store'});if(!r.ok)throw new Error(f);return{u:url(f),r,b:new Uint8Array(await r.clone().arrayBuffer())}}));
async function metti(l){const c=await caches.open(APP);await Promise.all(l.map(x=>c.put(x.u,x.r)))}
async function font(){
  const c=await caches.open(FONT),r=await fetch(CSS);if(!r.ok)return;const t=await r.clone().text();await c.put(CSS,r);
  const lat=[...new Set([...t.matchAll(/\/\* latin \*\/[^}]*?url\((https:[^)]+)\)/g)].map(m=>m[1]))];
  await Promise.all(lat.map(async u=>{const x=await fetch(u);if(x.ok)await c.put(u,x)}));
}
self.addEventListener('install',e=>e.waitUntil((async()=>{await metti(await scarica());await font().catch(()=>{});await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));

async function diversi(l){
  const c=await caches.open(APP);
  for(const x of l){const v=await c.match(x.u);if(!v)return true;const a=new Uint8Array(await v.arrayBuffer());if(a.length!==x.b.length||a.some((n,i)=>n!==x.b[i]))return true}
  return false;
}
self.addEventListener('message',e=>{if(e.data!=='controlla')return;
  e.waitUntil((async()=>{let l;try{l=await scarica()}catch(x){return}if(await diversi(l)){await metti(l);e.source?.postMessage('nuova')}})())});

self.addEventListener('fetch',e=>{
  const q=e.request;if(q.method!=='GET')return;const u=new URL(q.url),f=u.host==='fonts.googleapis.com'||u.host==='fonts.gstatic.com';
  if(!f&&!q.url.startsWith(self.registration.scope))return;
  e.respondWith((async()=>{
    const c=await caches.open(f?FONT:APP),v=await c.match(q.mode==='navigate'?url('index.html'):q.url,{ignoreSearch:!f,ignoreVary:true});
    if(v)return v;
    const r=await fetch(q);if(f&&r.ok)c.put(q.url,r.clone());return r;
  })());
});
