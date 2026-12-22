"use strict";
/* Nhạc nền, tiếng bíp và giọng nhắc.
   Nhạc được dựng sẵn thành 1 đoạn lặp, giọng nhắc là file thu sẵn, nên lúc tập máy chỉ việc phát lại. */
const Sound=(()=>{
let ac=null,main,pad,drum,fx,voice=null,loading=null,src=[],made=0,busy=false,now=null,queue=[];
const st={on:true,bpm:120,work:false,paused:false,auto:false,playing:false,mode:"voice"};
const AC=()=>window.AudioContext||window.webkitAudioContext,OAC=()=>window.OfflineAudioContext||window.webkitOfflineAudioContext;
function wake(){if(ac&&ac.state!=="running"&&ac.state!=="closed")ac.resume().catch(()=>{})}
/* gọi trong lúc người dùng bấm nút, vì iPhone chỉ cho phát tiếng sau khi bấm */
function open(){
  try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch(e){}
  if(!ac){try{ac=new(AC())();
    const g=(v,to)=>{const n=ac.createGain();n.gain.value=v;n.connect(to);return n};
    main=g(0,ac.destination);pad=g(1,main);drum=g(1,main);fx=g(1,ac.destination)}catch(e){ac=null;return}}
  wake();loadVoice()}
function loadVoice(){if(voice||loading)return;
  loading=fetch("voice.mp3?v=1").then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>{let c=ac;try{c=new(OAC())(1,1,24000)}catch(e){}
    return new Promise((ok,no)=>{const p=c.decodeAudioData(b,ok,no);if(p&&p.then)p.then(ok,no)})}).then(b=>{voice=b}).catch(()=>{}).finally(()=>{loading=null})}
/* dựng 4 ô nhịp thành 2 lớp: nền và trống */
function render(bpm,layer){
  const beat=60/bpm,six=beat/4,len=beat*16,sr=ac.sampleRate,c=new(OAC())(1,Math.round(len*sr),sr);
  const env=(n,t,v,d)=>{const g=c.createGain();g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);n.connect(g);g.connect(c.destination)};
  const tone=(t,f,type,v,d,cut)=>{const o=c.createOscillator();o.type=type;o.frequency.value=f;let n=o;if(cut){n=c.createBiquadFilter();n.type="lowpass";n.frequency.value=cut;o.connect(n)}env(n,t,v,d);o.start(t);o.stop(t+d)};
  const nb=c.createBuffer(1,sr*.2,sr),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
  const hiss=(t,f,type,v,d)=>{const s=c.createBufferSource(),b=c.createBiquadFilter();s.buffer=nb;b.type=type;b.frequency.value=f;s.connect(b);env(b,t,v,d);s.start(t);s.stop(t+d)};
  const CH=[[55,220,261.6,329.6],[43.65,174.6,220,261.6],[65.41,261.6,329.6,392],[49,196,246.9,293.7]];
  for(let i=0;i<64;i++){const t=i*six,s=i%16,h=CH[i>>4];
    if(layer==="pad"){if(s===0)h.slice(1).forEach(f=>tone(t,f,"triangle",.05,six*15));if(s===0||s===8)tone(t,h[0],"sawtooth",.24,six*6,500);if(s%4===2)hiss(t,8000,"highpass",.13,.05)}
    else{if(s%4===0){const o=c.createOscillator();o.frequency.setValueAtTime(140,t);o.frequency.exponentialRampToValueAtTime(42,t+.14);env(o,t,.9,.3);o.start(t);o.stop(t+.31)}
      if(s===4||s===12)hiss(t,1500,"bandpass",.5,.14);if(s%2===0)tone(t,h[1+(s/2)%3]*2,"square",.025,six*.9,2400)}}
  return new Promise((ok,no)=>{c.oncomplete=e=>ok(e.renderedBuffer);const p=c.startRendering();if(p&&p.catch)p.catch(no)})}
async function music(){
  if(!ac||!st.bpm||src.length||busy)return;const id=++made,bpm=st.bpm;busy=true;
  try{const [a,b]=await Promise.all([render(bpm,"pad"),render(bpm,"drum")]);if(id!==made||!st.playing)return;
    const t=ac.currentTime+.05;src=[[a,pad],[b,drum]].map(([buf,to])=>{const s=ac.createBufferSource();s.buffer=buf;s.loop=true;s.connect(to);s.start(t);return s});mix()}catch(e){}finally{busy=false;if(st.playing&&st.on&&!src.length&&id!==made)music()}}
/* một chỗ duy nhất quyết định nhạc to hay nhỏ */
function mix(){if(!ac)return;const t=ac.currentTime,set=(g,v)=>{try{g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(v,t,.09)}catch(e){}};
  const loud=!st.on||!st.bpm||!st.playing||(st.paused&&!st.auto)?0:.55;
  set(main,loud*(now?.3:1));set(drum,st.work&&!st.paused?1:0);set(pad,st.work&&!st.paused?1:.6)}
function update(o){Object.assign(st,o);if(o.playing===false){made++;src.forEach(s=>{try{s.stop()}catch(e){}});src=[];hush()}wake();mix();if(st.playing&&st.on)music()}
function beep(f,d=.15,v=.25,at=0){if(!ac)return;try{const t=ac.currentTime+at,o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(fx);o.start(t);o.stop(t+d)}catch(e){}}
function hush(){queue=[];if(now){const s=now;now=null;s.onended=null;try{s.stop()}catch(e){}}}
function next(){const k=queue.shift();if(!k||!voice){now=null;mix();return}
  const [,at,len]=SAY[k],s=ac.createBufferSource();s.buffer=voice;s.connect(fx);s.onended=()=>{if(now===s)next()};now=s;s.start(0,at,len);mix()}
/* good: câu khen. Trả về true nếu có phát ra tiếng */
function say(keys,good){if(!ac||st.mode==="off")return false;wake();
  if(st.mode==="beep"||!voice){if(good)beep(880,.14);else{beep(300,.15);beep(300,.15,.25,.24)}return true}
  hush();queue=[].concat(keys);next();return true}
return {open,update,beep,say,hush,wake,st,get talking(){return !!now},get ready(){return !!voice},get ctx(){return ac},get loops(){return src.length}};
})();
