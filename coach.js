"use strict";
/* Chấm tư thế từ 33 điểm trên cơ thể. Chỉ tính toán, không đụng tới giao diện.
   Mảng đầu vào: 33 x (x, y, độ rõ) trên ảnh, rồi 33 x (x, y, z) trong không gian. */
const Coach=(()=>{
const SIDE=[{sh:11,el:13,wr:15,hip:23,kn:25,an:27},{sh:12,el:14,wr:16,hip:24,kn:26,an:28}];
const PART={sh:"vai",el:"khuỷu tay",wr:"cổ tay",hip:"hông",kn:"đầu gối",an:"cổ chân"};
const deg=180/Math.PI;
function pose(a,W,H){
  const P=i=>[a[i*3]*W,a[i*3+1]*H],V=i=>a[i*3+2],Q=i=>[a[99+i*3],a[100+i*3],a[101+i*3]];
  const D=(i,j)=>{const p=P(i),q=P(j);return Math.hypot(p[0]-q[0],p[1]-q[1])};
  const seen=s=>V(s.sh)+V(s.hip)+V(s.kn)+V(s.an)+V(s.el);
  const S=seen(SIDE[0])>=seen(SIDE[1])?SIDE[0]:SIDE[1];
  const torso=Math.max(D(S.sh,S.hip),1),front=D(11,12)>torso*.5;
  // nhìn nghiêng thì góc trên ảnh là chính xác, nhìn thẳng thì dùng tọa độ không gian
  const ang=(i,j,k)=>{const f=front?Q:P,A=f(i),B=f(j),C=f(k);let dot=0,m=0,n=0;
    for(let t=0;t<A.length;t++){const u=A[t]-B[t],v=C[t]-B[t];dot+=u*v;m+=u*u;n+=v*v}
    return Math.acos(Math.max(-1,Math.min(1,dot/(Math.sqrt(m*n)||1))))*deg};
  const each=f=>SIDE.map(f);
  // hông cao hơn cổ chân bao nhiêu so với thân: đứng 1.1 tới 1.9, quỳ khoảng 0.7, ngồi hoặc nằm gần 0. Không thấy chân thì là null
  const tall=()=>{const h=(P(S.hip)[1]),v=each(s=>V(s.an)>.4?(P(s.an)[1]-h)/torso:V(s.kn)>.4?(P(s.kn)[1]-h)/torso*1.9:null).filter(x=>x!==null);return v.length?Math.max(...v):null};
  const s3=Q(S.sh),h3=Q(S.hip),up3=h3[1]-s3[1],t3=Math.hypot(s3[0]-h3[0],up3,s3[2]-h3[2])||1;
  // có ít nhất một chân đang chống thẳng đứng
  const legUp=each(s=>{if(V(s.kn)<.4||V(s.an)<.4)return false;const h=P(s.hip),k=P(s.kn),n=P(s.an),t=torso*.3;return k[1]-h[1]>t&&n[1]-k[1]>t&&n[1]-h[1]>Math.abs(n[0]-h[0])*1.3&&ang(s.hip,s.kn,s.an)>142}).some(x=>x);
  const feet=each(s=>V(s.an)>.4).some(x=>x);
  const tall3=Math.max(...each(s=>(Q(s.an)[1]-h3[1])/t3)),lean3=Math.atan2(Math.hypot(s3[0]-h3[0],s3[2]-h3[2]),up3)*deg;
  return {P,V,D,S,ang,torso,front,size:torso/H,tall:tall(),tall3,lean3,legUp,feet,
    knee:()=>ang(S.hip,S.kn,S.an),knees:()=>Math.min(...each(s=>ang(s.hip,s.kn,s.an))),
    hip:()=>ang(S.sh,S.hip,S.kn),hipMax:()=>Math.max(...each(s=>V(s.kn)>.4?ang(s.sh,s.hip,s.kn):0)),
    elbow:()=>front?(ang(11,13,15)+ang(12,14,16))/2:ang(S.sh,S.el,S.wr),
    lean:()=>{const s=P(S.sh),h=P(S.hip);return Math.atan2(Math.abs(s[0]-h[0]),h[1]-s[1])*deg},
    line:()=>{const s=P(S.sh),h=P(S.hip),n=P(S.an);if(ang(S.sh,S.hip,S.an)>=162)return 0;
      const y=s[1]+(n[1]-s[1])*((h[0]-s[0])/((n[0]-s[0])||1));return h[1]>y?1:-1},
    wrists:()=>((P(15)[1]-P(11)[1])+(P(16)[1]-P(12)[1]))/2/torso,
    miss:need=>need.filter(n=>V(S[n])<.45)};
}
const valgus=p=>p.front&&p.knees()<140&&p.D(25,26)<p.D(27,28)*.75;
const sq={need:["hip","kn","an"],m:p=>p.knee(),down:108,up:152,low:"deep",checks:[["lean",p=>!p.front&&p.knee()<135&&p.lean()>55],["knee",valgus]]};
const arm=(low,checks=[])=>({need:["sh","el","wr"],m:p=>180-p.elbow(),down:32,up:78,low,checks});
/* m: số đo của động tác. Xuống dưới "down" rồi lên lại trên "up" là 1 lần.
   low: câu nhắc khi làm chưa tới. checks: lỗi làm app tự dừng. hold: bài giữ yên. */
const RULES={
squat:sq,sumo:sq,
rlunge:{need:["hip","kn","an"],m:p=>p.knees(),down:110,up:150,low:"lower",checks:[["upright",p=>!p.front&&p.lean()>35]]},
rdl:{need:["sh","hip","kn"],m:p=>p.hip(),down:122,up:158,low:"hinge",checks:[["softknee",p=>!p.front&&p.hip()<145&&p.knee()<125]]},
bridge:{need:["sh","hip","kn"],m:p=>180-p.hip(),down:24,up:40,low:"hipup",checks:[]},
kickback:{need:["sh","hip"],m:p=>180-p.hipMax(),down:38,up:62,low:"kick",checks:[]},
clamshell:{need:["hip","kn"],m:p=>1-p.D(25,26)/Math.max(p.D(p.S.hip,p.S.kn),1),down:.52,up:.72,checks:[]},
legraise:{need:["hip","an"],m:p=>60-p.ang(27,p.S.hip,28),down:32,up:46,low:"legup",checks:[]},
lateralwalk:{need:["hip","kn","an"],checks:[["half",p=>p.knees()>170]]},
wallsit:{need:["hip","kn","an"],hold:1,checks:[["slide",p=>p.knee()>118],["rise",p=>p.knee()<68]]},
plank:{need:["sh","hip","an"],hold:1,checks:[["sag",p=>!p.front&&p.line()===1],["pike",p=>!p.front&&p.line()===-1]]},
climber:{need:["sh","hip"],checks:[]},
ohext:arm("straight",[["elbow",p=>{const s=p.P(p.S.sh),e=p.P(p.S.el);return e[1]<s[1]&&Math.atan2(Math.abs(e[0]-s[0]),s[1]-e[1])*deg>48}]]),
db_ohx:arm("straight"),
tkick:arm("back"),
db_lat:{need:["sh","wr"],m:p=>p.wrists(),down:.28,up:.7,low:"armup",checks:[["toohigh",p=>p.wrists()<-.4]]},
pullapart:{need:["sh","wr"],m:p=>-p.D(15,16)/Math.max(p.D(11,12),p.torso*.4),down:-2.3,up:-1.6,low:"wide",checks:[["armup",p=>p.wrists()>.45]]},
stepjack:{need:["sh","wr"],m:p=>p.wrists(),down:-.2,up:.5,checks:[]}
};
/* vị trí phải có của từng bài: nằm hoặc chống tay, xuống sàn, chỉ cần thấy thân trên, tựa tường, còn lại là đứng thấy cả chân */
const KIND={flat:"bridge kickback clamshell legraise hydrant plank deadbug climber wu_catcow st_f4",floor:"st_ham st_pig st_but st_hip st_kid st_cobra",
  upper:"db_ohx db_lat ohext pullapart wu_shroll wu_arm wu_hug wu_twist st_tri st_cross st_chest st_side vacuum",wall:"wallsit"};
const kind=k=>Object.keys(KIND).find(t=>KIND[t].split(" ").includes(k))||"stand";
/* đồng hồ rò: đúng thì đầy dần, sai thì cạn dần, nên không bị giật vì một khung hình lỗi */
class Gauge{constructor(on,off=on*.2){this.v=0;this.on=on;this.off=off;this.ok=false}
  feed(yes,dt){this.v=Math.max(0,Math.min(this.on*1.3,this.v+(yes?dt:-dt*1.6)));
    if(!this.ok&&this.v>=this.on)this.ok=true;else if(this.ok&&this.v<=this.off)this.ok=false;return this.ok}}
class Tracker{
  constructor(k){this.k=k;this.R=RULES[k]||{need:["sh","hip"],checks:[]};this.g=this.R.checks.map(()=>new Gauge(750));this.t=kind(k);this.floor=this.t==="flat"||this.t==="floor";this.reset();this.n=0;this.down=false;this.min=Infinity;this.hold=0;this.last=0;this.hint=null;this.val=null}
  reset(){this.lost=0;this.low=this.floor;this.away=new Gauge(1500,300);this.g.forEach(g=>g.feed(false,1e4));this.hint=null}
  feed(p,now){
    const dt=this.last?Math.min(now-this.last,400):0;this.last=now;const R=this.R;
    // nằm sàn hay bị khuất nên chờ lâu hơn, còn thấy đứng dậy rồi mất hình thì dừng nhanh
    if(p){this.lost=Math.max(0,this.lost-dt*4);this.low=this.floor&&!standing(p)}else this.lost=Math.min(14000,this.lost+dt);
    const out={issue:null,hint:null,miss:null,gone:this.lost>(this.low?12000:2500),away:this.away.feed(!!p&&misplaced(p,this.t),dt),rep:false};
    if(!p){this.g.forEach(g=>g.feed(false,dt));return out}
    const miss=p.miss(R.need);if(miss.length){out.miss=miss.map(n=>PART[n]).join(", ");this.g.forEach(g=>g.feed(false,dt));return out}
    R.checks.forEach(([key,f],i)=>{if(this.g[i].feed(f(p),dt)&&!out.issue)out.issue=key});
    if(R.m){const raw=R.m(p),v=this.val=this.val===null?raw:this.val*.45+raw*.55;
      if(v<R.down)this.down=true;if(v<R.up)this.min=Math.min(this.min,v);
      if(v>R.up){if(this.down){this.n++;out.rep=true;this.hint=null}
        else if(R.low&&this.min<R.up-(R.up-R.down)*.25)this.hint={key:R.low,t:now};
        this.down=false;this.min=Infinity}}
    else if(R.hold&&!out.issue)this.hold+=dt;
    if(this.hint&&now-this.hint.t<2500)out.hint=this.hint.key;
    return out}
}
const standing=p=>p.legUp&&p.tall>.95&&p.tall3>.9;
const NEED={flat:["sh","hip"],floor:["sh","hip"],upper:["sh","hip"],wall:["sh","hip","kn"],stand:["sh","hip","kn"]};
/* đã vào đúng vị trí để bắt đầu chưa */
function posed(p,t){const l=p.lean();
  if(t==="flat")return (l>52||p.lean3>60)&&!standing(p);
  if(t==="floor")return p.tall!==null&&!standing(p)&&(l>52||(p.feet?p.tall<.95||p.tall3<.7:p.tall<.5));
  if(t==="wall")return l<32&&p.knee()<125;
  if(t==="upper")return l<75&&p.size<.42&&(p.tall===null||p.tall>.5);
  return l<80&&p.tall!==null&&p.tall>.95&&p.tall3>.8}
/* đang tập mà rời hẳn vị trí: đứng dậy giữa bài nằm, ngồi xuống giữa bài đứng, đi lại gần điện thoại */
function misplaced(p,t){const l=p.lean(),h=p.tall;
  if(t==="flat"||t==="floor")return l<45&&(standing(p)||h===null&&p.size>.3);
  if(h===null)return p.size>(t==="upper"?.5:.38);
  return h<.35&&p.tall3<.5||l>70&&h<.75&&p.tall3<.8}
class Ready{constructor(k){this.t=kind(k);this.g=new Gauge(600,100);this.last=0}
  feed(p,now){const dt=this.last?Math.min(now-this.last,400):0;this.last=now;const miss=p?p.miss(NEED[this.t]):[];
    this.g.feed(!!p&&!miss.length&&posed(p,this.t),dt);return {ok:this.g.ok,miss:miss.map(n=>PART[n]).join(", "),none:!p}}}
return {pose,Tracker,Ready,kind,RULES,Gauge};
})();
if(typeof module!=="undefined")module.exports=Coach;
