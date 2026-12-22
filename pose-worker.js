"use strict";
/* Luồng riêng để nhận diện tư thế. Màn hình, đồng hồ và nhạc không phải chờ phần này. */
const V="vendor/mediapipe-0.10.14/",SIZE={wasm:9423986,model:5777746};
let lib=null,files=null,lm=null,mode="",bad=0,ts=0;
const got={wasm:0,model:0};
async function load(name,url){const r=await fetch(url);if(!r.ok)throw new Error(url+" "+r.status);
  if(!r.body||!r.body.getReader)return new Uint8Array(await r.arrayBuffer());
  const rd=r.body.getReader(),parts=[];let n=0,shown=0;
  for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);n+=value.length;got[name]=n;
    const pc=Math.min(99,Math.round((got.wasm+got.model)/(SIZE.wasm+SIZE.model)*100));if(pc>=shown+2){shown=pc;postMessage({progress:pc})}}
  const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out}
async function make(delegate){if(lm){try{lm.close()}catch(e){}lm=null}
  lm=await lib.PoseLandmarker.createFromOptions(files.set,{baseOptions:{modelAssetBuffer:files.model.slice(),delegate},runningMode:"VIDEO",numPoses:1,canvas:typeof OffscreenCanvas!=="undefined"?new OffscreenCanvas(1,1):undefined});
  mode=delegate;const c=new OffscreenCanvas(240,320);c.getContext("2d").fillRect(0,0,240,320);lm.detectForVideo(c.transferToImageBitmap(),ts=performance.now())}
async function init(want){
  const [m,wasm,model]=await Promise.all([import("./"+V+"vision_bundle.mjs"),load("wasm",V+"vision_wasm_internal.wasm"),load("model",V+"pose_landmarker_lite.task")]);
  lib=m;files={model,set:{wasmLoaderPath:new URL(V+"vision_wasm_internal.js",location.href).href,wasmBinaryPath:URL.createObjectURL(new Blob([wasm],{type:"application/wasm"}))}};
  if(want==="CPU")await make("CPU");else try{await make("GPU")}catch(e){await make("CPU")}
  postMessage({ready:mode})}
function pack(r){const a=r.landmarks&&r.landmarks[0],w=r.worldLandmarks&&r.worldLandmarks[0];if(!a||!w)return null;
  const o=new Float32Array(198);for(let i=0;i<33;i++){o[i*3]=a[i].x;o[i*3+1]=a[i].y;o[i*3+2]=a[i].visibility??1;o[99+i*3]=w[i].x;o[100+i*3]=w[i].y;o[101+i*3]=w[i].z}return o}
onmessage=async e=>{const d=e.data;
  if(d.init)return init(d.init).catch(x=>postMessage({fail:String(x&&x.message||x)}));
  if(!d.frame)return;
  const t0=performance.now();let out=null,err=null;
  try{ts=Math.max(ts+1,t0);out=pack(lm.detectForVideo(d.frame,ts));bad=0}catch(x){err=String(x&&x.message||x);bad++}
  d.frame.close();postMessage({pose:out,err,ms:performance.now()-t0},out?[out.buffer]:[]);
  if(bad>=4&&mode==="GPU"){bad=0;try{await make("CPU");postMessage({ready:"CPU"})}catch(x){postMessage({fail:String(x)})}}};
