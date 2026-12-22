"use strict";
/* Giữ sẵn các file nặng trên máy để lần sau mở nhanh và ít tốn mạng.
   File giao diện thì luôn hỏi bản mới trước, mất mạng mới dùng bản đã lưu. */
const APP="tt-app-1",BIG="tt-big-1",ROOT=new URL("./",location.href).pathname;
/* chỉ lo các file của app này, không đụng app khác nằm trong thư mục con */
const mine=u=>{if(u.origin!==location.origin||!u.pathname.startsWith(ROOT))return false;const p=u.pathname.slice(ROOT.length);return p.startsWith("vendor/")||(!p.includes("/")&&p!=="cu.html")};
const heavy=u=>/\/vendor\/|voice\.mp3|\.woff2$/.test(u);
addEventListener("install",e=>{skipWaiting();e.waitUntil(caches.open(APP).then(c=>c.addAll(["./","data.js","coach.js","sound.js","camera.js","app.js","pose-worker.js"])).catch(()=>{}))});
addEventListener("activate",e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("tt-")&&k!==APP&&k!==BIG).map(k=>caches.delete(k)))).then(()=>clients.claim())));
addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);if(r.method!=="GET"||!mine(u))return;
  if(heavy(u.href)){e.respondWith(caches.open(BIG).then(async c=>{const hit=await c.match(r);if(hit)return hit;const f=await fetch(r);if(f.status===200)c.put(r,f.clone());return f}));return}
  e.respondWith((async()=>{const c=await caches.open(APP),net=fetch(r,{cache:"no-cache"}).then(f=>{if(f.status===200)c.put(r,f.clone());return f});
    const slow=new Promise(ok=>setTimeout(ok,4000)).then(()=>c.match(r,{ignoreSearch:true}));
    try{return await Promise.race([net,slow])||await net}catch(x){return await c.match(r,{ignoreSearch:true})||Response.error()}})())});
