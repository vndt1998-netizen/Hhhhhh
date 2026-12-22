"use strict";
{
const $=id=>document.getElementById(id);
const save={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const text=(id,v)=>{const e=$(id);if(e.textContent!==v)e.textContent=v};
const day=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const STILL=matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---------- hình mẫu: vẽ 1 lần, trình duyệt tự cho chuyển động ---------- */
function figure(k){
  const {A,B,band,prop,db}=POSE[k],a=n=>A[n]||A[n[0]],b=n=>B[n]||B[n[0]];
  const T=/^wu_|stepjack|climber/.test(k)?1.8:/^st_/.test(k)?5:4;
  const mv=(at,x,y)=>String(x)===String(y)?"":STILL?`<set attributeName="${at}" to="${y}"/>`:`<animate attributeName="${at}" values="${x};${y};${x}" dur="${T}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.5;1" keySplines=".4 0 .6 1;.4 0 .6 1"/>`;
  const poly=(c,ns)=>{const x=ns.map(n=>a(n).join()).join(" "),y=ns.map(n=>b(n).join()).join(" ");return `<polyline class="${c}" points="${x}">${mv("points",x,y)}</polyline>`};
  const at=(n,i,o=0)=>Array.isArray(n)?[n[i]+o,n[i]+o]:[a(n)[i]+o,b(n)[i]+o];
  const dot=(tag,attrs,rest)=>`<${tag} ${rest} ${attrs.map(([n,v])=>`${n}="${v[0]}"`).join(" ")}>${attrs.map(([n,v])=>mv(n,v[0],v[1])).join("")}</${tag}>`;
  let s=prop?`<rect class="pr" x="${prop[0]}" y="${prop[1]}" width="${prop[2]}" height="${prop[3]}" rx="3"/>`:"";
  s+='<line class="fl" x1="0" y1="92" x2="120" y2="92"/>'+poly("f",["s","e2","w2"])+poly("f",["p","k2","a2"])+poly("l",A.b?["s","b","p"]:["s","p"])+poly("l",["p","k","a"])+poly("l",["s","e","w"]);
  if(db)for(const n of ["w","w2"])s+=dot("rect",[["x",at(n,0,-4)],["y",at(n,1,-2.5)]],'class="b" width="8" height="5" rx="2"');
  s+=dot("circle",[["cx",at("h",0)],["cy",at("h",1)]],'class="h" r="6"');
  if(band)s+=band.length===1?dot("ellipse",[["cx",at(band[0],0)],["cy",at(band[0],1)]],'class="b" rx="3" ry="5"'):dot("line",[["x1",at(band[0],0)],["y1",at(band[0],1)],["x2",at(band[1],0)],["y2",at(band[1],1)]],'class="b"');
  return `<svg class="fig" viewBox="0 -12 120 108" role="img" aria-label="Hình mẫu ${EX[k].n}">${s}</svg>`}
const short=e=>EX[e].n.replace(/ \(.*\)/,"");
const items=a=>a.map(x=>`<li>${x}</li>`).join("");
const steps3=e=>`<h4>Cách tập</h4><ol>${items(e.how)}</ol><h4>Tư thế đúng</h4><ul>${items(e.cues)}</ul><h4>Lỗi hay gặp</h4><ul>${items(e.err)}</ul>`;
const frame=(id,extra="")=>`<iframe src="https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0${extra}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="Video hướng dẫn"></iframe>`;
const link=id=>`<a class="yt" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">Mở video trên YouTube</a>`;

/* ---------- cài đặt, lịch, giáo án ---------- */
const old=save.get("tt-set",{}),S={w:0,r:0,pr:20,wc:1,cam:1,bpm:120,v:2};
if(old.v===2)Object.assign(S,old);else{for(const k of ["pr","wc","cam"])if(old[k]!==undefined)S[k]=+old[k];S.bpm=+save.get("tt-bpm",120)}
const plan=id=>PLANS.find(p=>p.id===id);
const WEEK={...WEEK_DEFAULT};{const w=save.get("tt-week",{});for(const d in w)if(d in WEEK&&(w[d]==="rest"||plan(w[d])))WEEK[d]=w[d]}
const DAYS=["Chủ nhật","Thứ Hai","Thứ Ba","Thứ Tư","Thứ Năm","Thứ Sáu","Thứ Bảy"];
let today=new Date(),cur=null;
const planned=()=>WEEK[today.getDay()]==="rest"?"vd-gian":WEEK[today.getDay()];
function pickToday(){today=new Date();const p=save.get("tt-pick",null);cur=p&&p.d===day(today)&&plan(p.p)?p.p:planned()}

const wantsWarm=p=>S.wc&&p.f!=="stretch";
function side(s,o,e){if(EX[e].side){s.push({...o,e,sd:"Bên trái"},{k:"rest",d:5,e,lab:"Đổi bên",sw:1},{...o,e,sd:"Bên phải"})}else s.push({...o,e})}
function chain(list,ph){const s=[];list.forEach((e,j)=>{side(s,{k:"work",ph,d:e==="st_kid"||e==="wu_march"?45:40},e);if(j<list.length-1)s.push({k:"rest",d:5,e:list[j+1],lab:"Chuyển bài"})});return s}
function build(p){const w=S.w||p.wk,r=S.r||p.rs,s=[],ex=p.ex,wc=wantsWarm(p);
  if(wc)s.push({k:"prep",d:S.pr,e:WARM[p.f][0],lab:"Chuẩn bị khởi động"},...chain(WARM[p.f],"warm"),{k:"rest",d:15,e:ex[0],lab:"Chuẩn bị vào bài"});
  else s.push({k:"prep",d:S.pr,e:ex[0],lab:"Chuẩn bị"});
  for(let i=1;i<=p.r;i++)ex.forEach((e,j)=>{side(s,{k:"work",d:w,rd:i,ph:p.f==="stretch"?"cool":undefined},e);const last=j===ex.length-1;
    if(!last||i<p.r)s.push({k:"rest",d:last?p.rb:r,e:ex[(j+1)%ex.length],lab:last?"Nghỉ giữa vòng":"Nghỉ"})});
  if(wc)s.push({k:"rest",d:15,e:COOL[p.f][0],lab:"Chuẩn bị giãn cơ"},...chain(COOL[p.f],"cool"));
  return s}
const sum=s=>Math.max(1,Math.round(s.reduce((t,x)=>t+x.d,0)/60)),mins=p=>p.vid?p.min:sum(build(p));

function drawHome(){
  const p=plan(cur),off=WEEK[today.getDay()]==="rest"&&cur===planned(),own=cur!==planned();
  $("today").innerHTML=`<p class="dow">${DAYS[today.getDay()]}, hôm nay</p><h2>${off?"Ngày nghỉ":p.n}</h2><p>${off?"Muốn thì giãn cơ nhẹ":p.d}, khoảng ${mins(p)} phút${own?". Bạn đã đổi bài hôm nay":""}</p>`;
  text("start",off?"Giãn cơ nhẹ":"Bắt đầu");
  const names=l=>l.map(e=>short(e).toLowerCase()).join(", ");
  const group=(t,l,ph)=>`<li class="wc"><b>${t}</b><span>${sum(chain(l,ph))} phút</span><p>${names(l)}</p></li>`;
  $("preview").innerHTML=p.vid?'<li class="wc"><b>Tập theo video</b><span></span><p>Video có sẵn khởi động và giãn cơ. Tập xong bấm Hoàn thành.</p></li>':
    (wantsWarm(p)?group("Khởi động",WARM[p.f]):"")+p.ex.map(e=>`<li>${EX[e].n}<span>${p.f==="stretch"?"40 giây":EX[e].rep}${p.r>1?" x "+p.r:""}</span></li>`).join("")+(wantsWarm(p)?group("Giãn cơ",COOL[p.f]):"");
  $("plans").innerHTML=PLANS.map(x=>`<button class="plan" data-p="${x.id}" aria-pressed="${x.id===cur}"><h3>${x.n}</h3><small>${x.d}</small><span class="num">${mins(x)} phút</span></button>`).join("");
  const opts=PLANS.map(x=>`<option value="${x.id}">${x.n}</option>`).join("")+'<option value="rest">Nghỉ</option>';
  $("week").innerHTML=[1,2,3,4,5,6,0].map(d=>`<label${d===today.getDay()?' class="now"':""}>${DAYS[d]}<select data-d="${d}">${opts}</select></label>`).join("");
  $("week").querySelectorAll("select").forEach(s=>s.value=WEEK[s.dataset.d]);
  drawResume();drawCount()}
function drawCount(){const m=new Date();m.setHours(0,0,0,0);m.setDate(m.getDate()-(m.getDay()+6)%7);text("wk",String(save.get("tt-hist",[]).filter(x=>x.t>=m.getTime()).length))}
function log(p){const h=save.get("tt-hist",[]);h.push({t:Date.now(),p:p.id,m:mins(p)});save.set("tt-hist",h.slice(-400));drawCount()}
$("week").addEventListener("change",e=>{const d=+e.target.dataset.d,was=planned();WEEK[d]=e.target.value;save.set("tt-week",WEEK);if(d===today.getDay()&&cur===was){cur=planned();save.set("tt-pick",null)}drawHome()});
$("plans").addEventListener("click",e=>{const b=e.target.closest(".plan");if(!b)return;cur=b.dataset.p;save.set("tt-pick",{d:day(today),p:cur});$("swap").open=false;drawHome();scrollTo(0,0)});
$("set").querySelectorAll("select").forEach(s=>{s.value=String(S[s.dataset.s]);s.addEventListener("change",()=>{S[s.dataset.s]=+s.value;save.set("tt-set",S);drawHome()})});

/* ---------- thư viện ---------- */
const AREAS=["Tất cả","Mông","Đùi","Tay","Bụng","Toàn thân","Khởi động","Giãn cơ"];let area=AREAS[0];
function drawLib(){$("areas").innerHTML=AREAS.map(a=>`<button aria-pressed="${a===area}">${a}</button>`).join("");
  $("lib").innerHTML=Object.keys(EX).filter(k=>area===AREAS[0]||EX[k].a.includes(area)).map(k=>{const e=EX[k];return `<details data-k="${k}"><summary><div><h3>${e.n}</h3><p>${[e.a.join(", "),e.band?"dây":"",e.eq?"tạ 1kg":"",e.rep].filter(Boolean).join(" - ")}</p></div></summary></details>`}).join("")}
$("areas").addEventListener("click",e=>{const b=e.target.closest("button");if(b){area=b.textContent;drawLib()}});
$("lib").addEventListener("toggle",e=>{const d=e.target;d.querySelector(".info")?.remove();if(!d.open)return;
  $("lib").querySelectorAll("details[open]").forEach(o=>{if(o!==d)o.open=false});const k=d.dataset.k;
  d.insertAdjacentHTML("beforeend",`<div class="info">${figure(k)}<button class="vid" data-v="${VID[k]}"><img src="https://i.ytimg.com/vi/${VID[k]}/mqdefault.jpg" alt="" loading="lazy"><span>Xem video mẫu</span></button>${link(VID[k])}${steps3(EX[k])}</div>`);
  d.querySelector("img").onerror=e=>e.target.remove();const y=d.getBoundingClientRect().top;if(y<70||y>innerHeight*.5)d.scrollIntoView({block:"start"})},true);
$("lib").addEventListener("click",e=>{const v=e.target.closest(".vid[data-v]");if(v){const n=document.createElement("div");n.className="vid";n.innerHTML=frame(v.dataset.v,"&autoplay=1&mute=1");v.replaceWith(n)}});
function route(){const v=location.hash==="#thu-vien"?"thu-vien":"tap";for(const id of ["tap","thu-vien"])$(id).hidden=id!==v;
  document.querySelectorAll("nav a").forEach(a=>a.getAttribute("href")==="#"+v?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));if(v==="thu-vien"&&!$("lib").firstChild)drawLib()}
addEventListener("hashchange",()=>{route();scrollTo(0,0)});

/* ---------- buổi tập ---------- */
let P=null,steps=[],sig="",i=0,left=0,end=0,run=false,auto=false,free=false,timer=0,sec=-1,lock=null,guide=false;
let track=null,ready=null,okAt=0,said="",saidAt=0,showing="";
const st=()=>steps[i],open=()=>P!==null&&steps.length>0,main=s=>!!s&&s.k==="work"&&!s.ph,gate=()=>st()&&st().k!=="work"&&main(steps[i+1]);
const code=s=>{let h=7;for(const c of s.map(x=>x.k[0]+x.e+x.d).join())h=h*31+c.charCodeAt(0)|0;return h};
async function awake(){try{if(!lock||lock.released)lock=await navigator.wakeLock.request("screen")}catch(e){}}
function asleep(){try{lock&&lock.release()}catch(e){}lock=null}

function begin(p,from){
  Sound.st.mode=save.get("tt-vmode",save.get("tt-voice",true)===false?"off":"voice");Sound.open();
  if(p.vid)return openVideo(p);
  P=p;steps=build(p);sig=code(steps);auto=free=guide=false;
  for(const id of ["guide","done"])$(id).hidden=true;$("player").hidden=false;document.body.classList.add("lock");
  Sound.st.on=true;Sound.update({playing:true,bpm:S.bpm,paused:false,auto:false});drawSound();awake();
  clearInterval(timer);timer=setInterval(tick,200);
  if(from){go(from.i,from.l);setRun(false)}else{run=true;go(0)}
  if(S.cam)camOpen()}
function go(n,ms){
  i=Math.max(0,n);if(i>=steps.length)return finish();
  if(auto)run=true;const s=st();auto=free=false;okAt=0;said="";left=ms||s.d*1000;s.t=s.t||s.d;s.x=0;end=Date.now()+left;sec=-1;
  track=s.k==="work"?new Coach.Tracker(s.e):null;ready=gate()?new Coach.Ready(steps[i+1].e):null;
  Cam.bad=false;Cam.slow=!(main(s)||ready);Cam.active=run;text("reps","");msg("");if(Cam.ready)pill(track?"Đang theo dõi":ready?"Vào tư thế nhé":"Đang nghỉ");
  drawStep();if(run)Sound.beep(s.k==="work"?880:520,.3);tick();keep()}
function setRun(v,a=false){if(!open())return;
  if(!v&&run)left=Math.max(0,end-Date.now());if(v&&!run)end=Date.now()+left;
  run=v;auto=!v&&a;Cam.active=!guide&&(v||auto);if(!Cam.active)Cam.wipe();
  Sound.update({paused:!v,auto});text("pause",v?"Tạm dừng":"Tiếp tục");drawPhase();if(v)awake();keep()}
function tick(){
  if(!open())return;const s=st();if(run)left=Math.max(0,end-Date.now());
  const n=Math.ceil(left/1000);
  if(n!==sec){sec=n;text("time",String(n));$("left").style.transform=`scaleX(${Math.min(1,left/(s.t*1000))})`;if(run&&n<=3&&n>0)Sound.beep(660,.12);if(run&&n%5===0)keep()}
  if(!run||left>0)return;
  if(ready&&Cam.fresh&&!ready.g.ok&&s.x<6){s.x++;left=10000;end=Date.now()+left;s.t=10;sec=-1;Sound.say(["add","h_"+ready.t]);drawPhase();return}
  go(i+1)}
function drawStep(){
  const s=st(),e=EX[s.e],rest=s.k!=="work";
  text("name",(rest&&!s.sw?"Tiếp: ":"")+e.n);
  if(showing!==s.e){showing=s.e;$("pic").innerHTML=figure(s.e)+"<span>Hướng dẫn</span>";$("cues").innerHTML=items(e.cues)}
  const next=steps.slice(i+1).find(x=>x.k==="work"&&(x.e!==s.e||!rest));
  text("goal",rest?(s.sw?"Đổi sang bên phải":e.cues[0]):[s.sd,s.ph==="warm"?"làm nhẹ, liên tục":s.ph==="cool"?"giữ yên, thở sâu":e.rep].filter(Boolean).join(", ")+(next?". Sau đó: "+(next.e===s.e?"đổi bên":short(next.e)):". Động tác cuối"));
  const w=steps.filter(x=>x.k==="work").length,dn=steps.slice(0,i).filter(x=>x.k==="work").length;s.pos=Math.min(dn+1,w)+"/"+w;
  $("all").style.transform=`scaleX(${dn/w})`;$("plus").hidden=!rest;Sound.update({work:!rest&&s.ph!=="cool"});drawPhase()}
function drawPhase(){const s=st();if(!s)return;const base=s.k!=="work"?s.lab:s.ph==="warm"?"Khởi động":s.ph==="cool"?"Giãn cơ":"Vòng "+s.rd+"/"+P.r;
  text("phase",(auto?"Đang chờ bạn":!run?"Tạm dừng":s.x?"Thêm 10 giây":base)+" - "+s.pos)}
function keep(){if(!open()||i>=steps.length)return;const w=steps.filter(x=>x.k==="work");save.set("tt-resume",{p:P.id,i,l:Math.round(run?Math.max(0,end-Date.now()):left),sig,t:Date.now(),n:w.length,dn:steps.slice(0,i).filter(x=>x.k==="work").length})}
function drawResume(){const r=save.get("tt-resume",null),p=r&&r.sig!==undefined&&Date.now()-r.t<864e5&&plan(r.p),b=$("resume");
  b.hidden=!p||p.vid||code(build(p))!==r.sig;if(!b.hidden)text("resume","Tập tiếp: "+p.n+", "+Math.min(r.dn+1,r.n)+"/"+r.n)}
function leave(){clearInterval(timer);Sound.update({playing:false});Cam.close();asleep();P=null;steps=[];track=ready=null;showing="";$("ginfo").innerHTML="";$("pic").innerHTML=""}
function quit(){keep();leave();home()}
function home(){$("player").hidden=true;document.body.classList.remove("lock");pickToday();drawHome();scrollTo(0,0)}
function finish(){const p=P;save.set("tt-resume",null);log(p);Sound.beep(988,.5);text("dtext",p.n+", khoảng "+mins(p)+" phút. Nhớ uống nước nhé.");leave();$("done").hidden=false}

/* ---------- camera chấm tư thế ---------- */
function pill(t,c=""){text("pill",t);const n="pill "+c;if($("pill").className!==n)$("pill").className=n}
function msg(t,bad=false){text("msg",t);$("msg").classList.toggle("bad",bad)}
function remind(k){const now=performance.now();if(now-saidAt<(k===said?9000:3500)||Sound.talking)return;if(Sound.say(k)){said=k;saidAt=now}}
async function camOpen(){if(!open())return;$("player").classList.add("cam");place();text("cam","Tắt camera");$("mini").hidden=false;await Cam.open()}
function place(){const c=$("player").classList;$(c.contains("cam")&&!c.contains("mini")?"mid":"panel").append($("tools"))}
function camClose(){Cam.close();camOff();msg("");if(auto)setRun(true)}
function camOff(){$("player").classList.remove("cam","mini");place();text("cam","Bật camera");text("mini","Thu nhỏ");$("mini").hidden=true;text("reps","")}
let note=0;
Cam.onState=(s,why)=>{
  if(s==="opening")pill("Đang mở camera");
  else if(s==="loading")pill("Đang tải nhận diện"+(Cam.progress?" "+Cam.progress+"%":""));
  else if(s==="ready")pill("Đã sẵn sàng");
  else if(s==="noai"){pill("Camera chỉ để soi");msg("Chưa tải được phần nhận diện, bạn vẫn tập bình thường.");clearTimeout(note);note=setTimeout(()=>msg(""),6000)}
  else if(s==="error"){camOff();msg(why);clearTimeout(note);note=setTimeout(()=>msg(""),12000);if(auto)setRun(true)}
  else if(s==="off")camOff()};
Cam.onPose=(a,W,H,now)=>{
  const s=st();if(!s||(!run&&!auto))return;const p=a?Coach.pose(a,W,H):null;
  if(ready){const r=ready.feed(p,now);Cam.bad=false;
    if(r.ok){pill("Đã vào tư thế","ok");msg("");if(s.x&&left>3000&&run){left=3000;end=Date.now()+left;sec=-1;Sound.say("ok",true)}}
    else{pill("Chưa vào tư thế");msg(r.none?SAY.lost[0]:SAY["h_"+ready.t][0])}return}
  if(!track){pill("Đang nghỉ");return}
  const o=track.feed(p,now),strict=main(s)&&!free;
  if(o.rep&&main(s))Sound.beep(740,.08,.16);
  if(track.R.m)text("reps",track.n?track.n+" lần":"");else if(track.R.hold)text("reps",Math.floor(track.hold/1000)+" giây");
  const key=o.issue||o.hint;Cam.bad=!!o.issue;
  if(o.issue){pill("Cần chỉnh","bad");msg(SAY[o.issue][0],true)}
  else if(o.gone){pill("Không thấy bạn");msg(SAY.lost[0])}
  else if(o.hint){pill("Làm tới thêm","ok");msg(SAY[o.hint][0])}
  else if(o.miss){pill("Chưa thấy rõ");msg("Chưa thấy rõ "+o.miss)}
  else if(p){pill(track.R.m||track.R.checks.length?"Tư thế tốt":"Đang theo dõi","ok");msg("")}
  if(strict&&run&&(o.issue||o.gone)){setRun(false,true);Sound.say(o.issue||"lost");said=o.issue||"lost";saidAt=now;okAt=0}
  else if(auto){if(p&&!o.issue&&!o.gone){okAt=okAt||now;if(now-okAt>900){setRun(true);Sound.say("ok",true)}}else{okAt=0;if(o.issue||o.gone)remind(o.issue||"lost")}}
  else if(key&&main(s))remind(key)};

/* ---------- nút bấm ---------- */
const on=(id,f)=>$(id).addEventListener("click",f);
on("start",()=>begin(plan(cur)));
on("resume",()=>{const r=save.get("tt-resume",null);if(r&&plan(r.p))begin(plan(r.p),r)});
on("quit",quit);on("dhome",home);
on("pause",()=>{Sound.open();if(auto){free=true;msg("")}setRun(!run)});
on("skip",()=>{Sound.open();if(!run)setRun(true);go(i+1)});
on("back",()=>{Sound.open();if(!run)setRun(true);go(st().d*1000-left>3000&&!st().x?i:i-1)});
on("plus",()=>{const s=st();s.t=(s.t||s.d)+15;left=(run?Math.max(0,end-Date.now()):left)+15000;end=Date.now()+left;sec=-1;tick()});
on("cam",()=>{Sound.open();if($("player").classList.contains("cam"))camClose();else camOpen()});
on("mini",()=>{text("mini",$("player").classList.toggle("mini")?"Phóng to":"Thu nhỏ");place()});
new ResizeObserver(()=>$("player").style.setProperty("--ph",$("panel").offsetHeight+"px")).observe($("panel"));
let before=false;
function openGuide(){if(guide||!open())return;const k=st().e;before=run||auto;guide=true;setRun(false);text("gname",EX[k].n);
  $("ginfo").innerHTML=figure(k)+`<div class="vid">${frame(VID[k],"&autoplay=1&mute=1")}</div>${link(VID[k])}${steps3(EX[k])}`;$("guide").hidden=false;$("guide").scrollTop=0}
on("how",openGuide);on("pic",openGuide);
on("gclose",()=>{guide=false;$("guide").hidden=true;$("ginfo").innerHTML="";if(before)setRun(true)});
function drawSound(){text("mus","Nhạc "+(Sound.st.on&&Sound.st.bpm?"bật":"tắt"));text("vox","Nhắc "+{voice:"giọng nói",beep:"tiếng bíp",off:"tắt"}[Sound.st.mode])}
on("mus",()=>{Sound.open();if(!Sound.st.bpm){S.bpm=120;save.set("tt-set",S);$("set").querySelector('[data-s="bpm"]').value="120";Sound.update({bpm:120,on:true})}else Sound.update({on:!Sound.st.on});drawSound()});
on("vox",()=>{Sound.open();const m={voice:"beep",beep:"off",off:"voice"}[Sound.st.mode];Sound.hush();Sound.st.mode=m;save.set("tt-vmode",m);drawSound();if(m!=="off")Sound.say("on",true)});

/* ---------- tập theo video ---------- */
let V=null;
function openVideo(p){V=p;text("vname",p.n);$("vbox").innerHTML=`<div class="vid">${frame(p.vid,"&autoplay=1")}</div>${link(p.vid)}`;$("vp").hidden=false;document.body.classList.add("lock");awake()}
function closeVideo(){V=null;$("vbox").innerHTML="";$("vp").hidden=true;asleep();home()}
on("vquit",closeVideo);on("vdone",()=>{log(V);closeVideo()});

/* ---------- rời app rồi quay lại ---------- */
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){if(open()){if(run||auto)setRun(false);keep()}return}
  Sound.wake();if(open()||V)awake();else if(day(new Date())!==day(today)){pickToday();drawHome()}});
addEventListener("pagehide",keep);

Cam.setup($("vid"),$("cv"));camOff();pickToday();drawHome();route();
if("serviceWorker" in navigator&&window.self===window.top&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
window.__app={get s(){return{i,left,run,auto,step:st(),n:steps.length}},go,Cam,Sound,steps:()=>steps};
}
