"use strict";
/* Mở camera, gửi từng khung hình nhỏ sang luồng nhận diện, vẽ khung xương.
   Mỗi lần chỉ gửi 1 khung, xong mới gửi khung tiếp, nên máy yếu thì chậm lại chứ không bị dồn. */
const Cam=(()=>{
const BONES=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]],JOINTS=[0,11,12,13,14,15,16,23,24,25,26,27,28];
const MAX=320;
let vid,cv,cx,small,sx,stream=null,gen=0,worker=null,ready=false,wait=0,sent=0,timer=0,guard=0,ms=60,mode="",progress=0,restarts=0,inPage=false,lastErr="",lastT=-1,still=0,moves=0,tries=0,reopened=0;
const cam={on:false,active:true,slow:false,bad:false,onPose(){},onState(){},
  get ready(){return ready},get mode(){return mode},get where(){return inPage?"trang":"riêng"},get ms(){return Math.round(ms)},get progress(){return progress},get fresh(){return cam.on&&ready&&performance.now()-cam.at<1500},at:0};
function setup(v,c){vid=v;cv=c;cx=c.getContext("2d");small=document.createElement("canvas");sx=small.getContext("2d",{alpha:false})}
const ask=()=>navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:"user",width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30}}});
const drop=s=>{if(s)s.getTracks().forEach(t=>t.stop())};
function why(e){const n=e&&e.name||"",u=navigator.userAgent;
  if(window.self!==window.top)return "Camera không chạy được khi mở app bên trong Claude. Mở vndt1998-netizen.github.io/Hhhhhh bằng Safari.";
  if(/FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|MicroMessenger|TikTok/i.test(u))return "Trình duyệt của app này chặn camera. Mở link bằng Safari hoặc Chrome.";
  if(n==="NotAllowedError")return /iPhone|iPad/.test(u)?"Camera đang bị chặn. Bấm biểu tượng bên trái địa chỉ web, chọn Camera, Cho phép, rồi tải lại trang.":"Camera đang bị chặn. Bấm biểu tượng ổ khóa cạnh địa chỉ web, cho phép Camera, rồi tải lại trang.";
  if(n==="NotFoundError")return "Máy này không có camera.";
  if(n==="NotReadableError"||n==="AbortError")return "App khác đang dùng camera. Tắt app đó rồi bật lại camera.";
  return "Không mở được camera ("+(n||e&&e.message||"lỗi lạ")+")."}
async function open(){
  if(cam.on)return true;const id=++gen;cam.onState("opening");
  let s;try{if(!navigator.mediaDevices)throw new Error("trình duyệt không hỗ trợ");s=await ask()}catch(e){if(id===gen)cam.onState("error",why(e));return false}
  if(id!==gen){drop(s);return false}
  stream=s;vid.srcObject=s;cam.on=true;cam.at=0;vid.play().catch(()=>{});
  clearInterval(guard);guard=setInterval(check,1000);cam.onState(ready?"ready":"loading");if(!worker)start("GPU");pump();return true}
function close(){gen++;cam.on=false;clearInterval(guard);clearTimeout(timer);drop(stream);stream=null;if(vid)vid.srcObject=null;
  if(worker){worker.terminate();worker=null}ready=false;wait=0;progress=0;restarts=inPage?1:0;lastT=-1;still=moves=tries=0;wipe();cam.onState("off")}
/* luồng nhận diện, hoặc chạy ngay trong trang nếu máy không cho chạy riêng */
function local(){const w={onmessage:null,onerror:null,dead:false,q:[],run:null,terminate(){this.dead=true;if(this.run)this.run({stop:1})},postMessage(d){this.run?this.run(d):this.q.push(d)}};
  const go=()=>{if(w.dead)return;w.run=PoseEngine(m=>setTimeout(()=>{if(!w.dead)w.onmessage({data:m})}),true);w.q.splice(0).forEach(w.run)};
  if(typeof PoseEngine==="function")setTimeout(go);else{const s=document.createElement("script");s.src="pose-worker.js";s.onload=go;s.onerror=()=>{if(!w.dead)w.onmessage({data:{fail:"không tải được file"}})};document.head.append(s)}
  return w}
function start(want){ready=false;wait=0;
  let w;try{w=worker=inPage?local():new Worker("pose-worker.js")}catch(e){return fail(e&&e.message)}
  w.onerror=e=>{e.preventDefault&&e.preventDefault();if(w===worker&&!ready)fail(e.message)};
  w.onmessage=e=>{if(w!==worker)return;const d=e.data;
    if(d.progress){progress=d.progress;cam.onState("loading")}
    else if(d.ready){ready=true;mode=d.ready;progress=100;wait=0;cam.onState("ready");pump()}
    else if(d.fail)fail(d.fail);
    else{wait=0;ms=ms*.8+d.ms*.2;cam.at=performance.now();if(cam.on&&cam.active){cam.onPose(d.pose,small.width,small.height,cam.at);draw(d.pose)}
      const gap=inPage?(cam.slow?350:160):cam.slow?220:100;plan(Math.max(15,Math.max(gap,ms*1.7)-(performance.now()-sent)))}};
  w.postMessage({init:want})}
function fail(why){if(why)lastErr=String(why).slice(0,90);if(worker){worker.terminate();worker=null}ready=false;wait=0;
  if(cam.on&&restarts<3){restarts++;if(restarts>1)inPage=true;setTimeout(()=>{if(cam.on&&!worker)start(restarts>2?"CPU":"GPU")},restarts>1?200:1000)}else if(cam.on)cam.onState("noai",lastErr)}
const plan=d=>{clearTimeout(timer);timer=setTimeout(pump,d)};
async function pump(){
  if(!cam.on)return;const now=performance.now();
  if(wait){if(now-wait>6000)fail("nhận diện không trả lời");return plan(500)}
  if(!ready||!cam.active||document.hidden||vid.readyState<2||!vid.videoWidth)return plan(250);
  const k=MAX/Math.max(vid.videoWidth,vid.videoHeight),w=Math.round(vid.videoWidth*k),h=Math.round(vid.videoHeight*k);
  if(small.width!==w||small.height!==h){small.width=w;small.height=h}
  wait=sent=now;const to=worker;
  try{sx.drawImage(vid,0,0,w,h);const b=await createImageBitmap(small);if(to!==worker||!cam.on){b.close();return}to.postMessage({frame:b},[b]);plan(500)}catch(e){wait=0;plan(300)}}
/* mỗi giây xem camera còn chạy không, đứng hình thì mở lại */
async function check(){if(!cam.on||document.hidden)return;
  const t=stream&&stream.getVideoTracks()[0],dead=!t||t.readyState==="ended";if(vid.paused)vid.play().catch(()=>{});
  if(vid.currentTime!==lastT){lastT=vid.currentTime;still=0;moves++}else still++;
  if((dead||still>=3&&moves>2)&&tries<5&&performance.now()-reopened>8000){reopened=performance.now();still=moves=0;tries++;const id=gen;drop(stream);
    try{const s=await ask();if(id!==gen){drop(s);return}stream=s;vid.srcObject=s;vid.play().catch(()=>{})}catch(e){if(id===gen){close();cam.onState("error",why(e))}}}}
function wipe(){if(cx)cx.clearRect(0,0,cv.width,cv.height)}
function draw(a){const W=small.width*2,H=small.height*2;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}cx.clearRect(0,0,W,H);if(!a)return;
  cx.lineWidth=W/90;cx.lineCap="round";cx.strokeStyle=cam.bad?"#ff5b45":"#ffb36b";cx.beginPath();
  for(const [i,j] of BONES)if(a[i*3+2]>.4&&a[j*3+2]>.4){cx.moveTo(a[i*3]*W,a[i*3+1]*H);cx.lineTo(a[j*3]*W,a[j*3+1]*H)}cx.stroke();
  cx.fillStyle="#fbeee9";cx.beginPath();for(const i of JOINTS)if(a[i*3+2]>.4){const x=a[i*3]*W,y=a[i*3+1]*H;cx.moveTo(x+W/80,y);cx.arc(x,y,W/80,0,7)}cx.fill()}
cam.setup=setup;cam.open=open;cam.close=close;cam.wipe=wipe;return cam;
})();
