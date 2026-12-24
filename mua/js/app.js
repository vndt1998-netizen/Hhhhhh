"use strict";
{
const $ = id => document.getElementById(id), { Track, X, Y, V } = Pose;
const url = p => new URL(p, document.baseURI).href;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const S = Object.assign({ sp: 1, kieu: "doan", lap: 2, dem: "voice", gop: 1, bo: "chia", xuong: true, nhe: 0, dung: 2 }, store.get("mua-set", {}));
const save = () => store.set("mua-set", S);
const pct = v => Math.round(v * 100) + "%", wait = ms => new Promise(r => setTimeout(r, ms));
const v = $("v"), vc = $("vc"), cv = $("cv"), cc = $("cc");
let tbT; function toast(t, ms = 5200) { $("tb").textContent = t; $("tb").hidden = false; clearTimeout(tbT); tbT = setTimeout(() => $("tb").hidden = true, ms); }

/* ===== Lưu bài trên máy (IndexedDB) ===== */
const DB = {
  open: () => new Promise((ok, no) => { const r = indexedDB.open("tap-mua", 1); r.onupgradeneeded = () => r.result.createObjectStore("bai", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }),
  async run(mode, f) { const d = await this.open(); return new Promise((ok, no) => { const t = d.transaction("bai", mode), q = f(t.objectStore("bai")); t.oncomplete = () => { d.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); },
  all() { return this.run("readonly", s => s.getAll()).catch(() => []); },
  put(x) { return this.run("readwrite", s => s.put(x)); }, del(id) { return this.run("readwrite", s => s.delete(id)); }
};

/* điểm và phần chỉnh nhịp để riêng, vì ghi lại cả video sau mỗi đoạn làm máy khựng */
const SUA = store.get("mua-sua", {});
function keepLesson() { if (L.id === "demo") return store.set("mua-demo", L.best || {}); SUA[L.id] = { beat: L.beat, nudge: L.nudge || 0, flip: !!L.flip, best: L.best || {}, lechT: L.lechT || 0, thuoc: L.thuoc, daNghe: !!L.daNghe }; store.set("mua-sua", SUA); }

/* ===== Âm thanh: giọng đếm và góp ý đặt đúng giờ bằng Web Audio ===== */
const A = { ac: null, buf: null, idx: null, off: 0, out: null };
const voiceFile = Promise.all([fetch(url("voice.json?v=8")).then(r => r.json()), fetch(url("voice.mp3?v=8")).then(r => r.arrayBuffer())]).catch(() => null);
voiceFile.then(r => { if (r) A.idx = r[0].clips; });
async function audio() {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  if (!A.ac) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; A.ac = new C();
    const g = A.ac.createGain(), c = A.ac.createDynamicsCompressor(); g.gain.value = 1.5; c.threshold.value = -8; c.ratio.value = 8; g.connect(c); c.connect(A.ac.destination); A.out = g;
    voiceFile.then(async r => { if (!r) return; try { const b = await A.ac.decodeAudioData(r[1].slice(0)), d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .08) i++; A.off = i / b.sampleRate - r[0].onset; A.buf = b; } catch (e) {} });
  }
  if (A.ac.state !== "running") try { await Promise.race([A.ac.resume(), wait(400)]); } catch (e) {}
}
function clip(k, when, gain = 1, rate = 1) {
  const c = A.idx && A.idx[k]; if (!c || !A.buf || !A.ac) return 0;
  const s = A.ac.createBufferSource(), g = A.ac.createGain(); s.buffer = A.buf; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); g.connect(A.out);
  s.start(Math.max(A.ac.currentTime, when), Math.max(0, c.s + A.off), c.d + .02); return c.d / rate;
}
function tick(when, strong) { if (!A.ac) return; const o = A.ac.createOscillator(), g = A.ac.createGain(), t = Math.max(A.ac.currentTime, when); o.type = "triangle"; o.frequency.setValueAtTime(strong ? 1760 : 1180, t); g.gain.setValueAtTime(strong ? .7 : .42, t); g.gain.exponentialRampToValueAtTime(.001, t + .07); o.connect(g); g.connect(A.out); o.start(t); o.stop(t + .08); }
function sayCount(n, when, duck) { if (S.dem === "off" || !A.ac) return; const c = A.idx && A.idx[n]; if (S.dem === "voice" && !duck && A.buf && c) clip(String(n), when - c.p, 1, period() / v.playbackRate < .42 ? 1.2 : 1); else tick(when, n === 1); }
function speak(keys) { let t = A.ac ? A.ac.currentTime + .05 : 0, d = 0; if (!S.gop || !A.ac) return 0; for (const k of keys.filter(Boolean)) { const l = clip(k, t + d, 1.1); d += l ? l + .14 : 0; } return d; }
const txt = k => A.idx && A.idx[k] ? A.idx[k].t : "";

/* ===== Bài đang mở ===== */
let L = null, stopAt = null;
const beatT = i => { const b = L.beat.beats, n = b.length, p = period(); return (i < 0 ? b[0] + i * p : i >= n ? b[n - 1] + (i - n + 1) * p : b[i]) + (L.nudge || 0); };
const period = () => L && L.beat ? 60 / L.beat.bpm : .6;
const K = i => (((i - L.beat.one) % 8) + 8) % 8 + 1, PH = i => Math.floor((i - L.beat.one) / 8), B0 = k => L.beat.one + 8 * k;
function beatAt(t) { const b = L.beat.beats; let a = -1, z = b.length; t -= (L.nudge || 0); while (z - a > 1) { const m = (a + z) >> 1; if (b[m] <= t) a = m; else z = m; } return a; }
const NGUON = { nhac: "đếm theo nhạc", dongtac: "đếm theo động tác", tay: "đếm theo bạn gõ", deu: "đếm đều vì chưa nghe ra nhịp" };
/* bài nào cũng phải có nhịp: theo nhạc, không có thì theo động tác, không nữa thì đếm đều */
function ensureBeat(l) { if (l.beat && l.beat.beats && l.beat.beats.length > 3) return; const d = l.dur || (l.T.length ? l.T[l.T.length - 1] : 30); l.beat = (l.T.length > 12 && Beat.fromMotion(l.T, l.F, d)) || Beat.even(d); l.sel = null; }
function prep() {
  if (L.T0) L.T = L.lechT ? Float32Array.from(L.T0, t => t + L.lechT) : L.T0;
  ensureBeat(L);
  L.track = new Track(L.T, L.F, L.flip); const n = Math.max(1, Math.ceil((L.beat.beats.length - L.beat.one - 3) / 8)); L.ph = [];
  for (let k = 0; k < Math.max(0, n); k++) {
    const b = B0(k), po = Array.from({ length: 8 }, (_, j) => L.track.target(beatT(b + j))), half = Array.from({ length: 17 }, (_, j) => { const i = b - 1 + (j >> 1); return L.track.target(j % 2 ? (beatT(i) + beatT(i + 1)) / 2 : beatT(i)); });
    const mv = Pose.moveOf(half); L.ph.push({ po, mv, mau: po.filter(Boolean).length >= 4, idle: po.filter(Boolean).length < 4 || Math.max(...Object.values(mv)) < .3 });
  }
  if (L.kind === "que") { while (L.ph.length > 1 && !L.ph[L.ph.length - 1].mau) L.ph.pop(); L.khung = khungQue(L); }
  const live = L.ph.map((p, i) => p.idle ? -1 : i).filter(i => i >= 0);
  L.sel = new Set([...(L.sel || [])].filter(k => k < L.ph.length)); if (!L.sel.size) for (let k = live[0] || 0; k < L.ph.length; k++) L.sel.add(k);
}
/* cỡ và chỗ đứng của người trong clip, để vẽ người que vừa khung */
function khungQue(l) { const n = l.T.length, md = f => { const a = []; for (let i = 0; i < n; i += 4) a.push(f(l.F.subarray(i * 39, i * 39 + 39))); a.sort((x, y) => x - y); return q => a[Math.floor((a.length - 1) * q)]; }, h = md(p => (X(p, 7) + X(p, 8)) / 2), y = md(p => Math.max(Y(p, 11), Y(p, 12))), s = md(Pose.size); return { x: h(.5), rong: h(.95) - h(.05), san: y(.9), s: s(.5) }; }
function openLesson(l, keep) {
  v.pause(); if (L && L.url && !keep) URL.revokeObjectURL(L.url);
  L = l; if (!keep) { if (l.blob) { L.url = URL.createObjectURL(l.blob); v.src = L.url; } else demoBlob.then(b => { if (L !== l) return; v.src = b ? (L.url = URL.createObjectURL(b)) : url("demo.mp3"); v.load(); }); }
  prep(); $("stage").classList.toggle("nom", l.kind !== "video"); $("stage").classList.toggle("lat", !!l.flip);
  $("ten").textContent = l.name; $("xoa").hidden = l.id === "demo"; $("lai").hidden = l.kind !== "video"; press("theo", l.beat.src); $("hTheo").hidden = !(l.T.length > 12); $("hLech").hidden = l.kind !== "que"; $("themnhac").hidden = l.kind !== "video"; $("thuoc").textContent = l.thuoc !== undefined && l.thuoc !== null ? `Lần kiểm tra gần nhất: thuộc ${pct(l.thuoc)}` : ""; $("kiem").hidden = !(l.T.length > 12); stopAt = null; dirty = true; $("tt").textContent = `${L.ph.length} đoạn 8 nhịp, ${Math.round(l.beat.bpm)} nhịp mỗi phút` + (NGUON[l.beat.src] ? ", " + NGUON[l.beat.src] : "");
  $("lat").setAttribute("aria-pressed", !!l.flip); $("xuong").hidden = l.kind !== "video"; setSpeed(S.sp); board(); drawList();
  const f = [...L.sel].sort((a, b) => a - b)[0]; if (l.beat && f !== undefined && !keep) seek(beatT(B0(f))); shown = null; if (!keep) upgrade(l);
}
function seek(t) { t = Math.max(0, t); clk.ct = -1; clk.want = t; try { v.currentTime = t; } catch (e) {} if (v.readyState < 1) v.addEventListener("loadedmetadata", () => { if (clk.want !== null) v.currentTime = clk.want; }, { once: true }); resetSched(t); }
function setSpeed(r) { S.sp = r; save(); v.defaultPlaybackRate = v.playbackRate = r; v.preservesPitch = v.webkitPreservesPitch = true; clk.ct = -1; for (const g of ["sp", "tSp"]) press(g, r); }
const press = (id, val) => $(id).querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === String(val)));

/* ===== Đồng hồ bài hát, mịn hơn currentTime ===== */
const clk = { ct: -1, p0: 0, base: 0, want: null };
function now() {
  const c = v.currentTime, p = performance.now(); if (v.paused || v.seeking) { clk.ct = -1; return v.readyState < 1 && clk.want !== null ? clk.want : c; } clk.want = null;
  const est = clk.base + (p - clk.p0) / 1000 * v.playbackRate;
  if (clk.ct < 0 || Math.abs(est - c) > .09) { clk.ct = c; clk.base = c; clk.p0 = p; return c; }
  if (c !== clk.ct) { clk.ct = c; clk.base = est + (c - est) * .12; clk.p0 = p; return clk.base; }
  return Math.min(est, c + .12);
}
let nextI = 0;
function resetSched(t) { if (L && L.beat) nextI = beatAt(t - .04) + 1; }
function pump() { if (!L || !L.beat || v.paused || v.seeking || !A.ac) return; const t = now(), r = v.playbackRate; if (beatT(nextI) - t > 3 || t - beatT(nextI) > 1) resetSched(t); while (nextI < L.beat.beats.length && beatT(nextI) - t < .15 * r) { const d = (beatT(nextI) - t) / r; if (d > -.07 && !(PR.on && (nextI >= PR.b1 || PR.kiem && nextI >= PR.b0))) sayCount(K(nextI), A.ac.currentTime + Math.max(0, d), nextI < PR.duck); nextI++; } }

/* ===== Vẽ ===== */
let Q = 0, dirty = true; /* mức nhẹ máy: 0 đầy đủ, 1 nhẹ, 2 nhẹ nhất */
const boxes = new Map(), ro = new ResizeObserver(es => { for (const e of es) boxes.set(e.target, [e.contentRect.width, e.contentRect.height]); dirty = true; });
function fit(c) { if (!boxes.has(c)) { boxes.set(c, [c.clientWidth, c.clientHeight]); ro.observe(c); } const [w, h] = boxes.get(c), d = Math.min(PR.on ? [1.5, 1.25, 1][Q] : 2, devicePixelRatio || 1), W = Math.round(w * d), H = Math.round(h * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return [x, w, h]; }
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
let COL = {}; function colors() { const e = document.createElement("i"); document.body.append(e); const g = c => { e.style.color = c; return getComputedStyle(e).color; }; COL = { ink: g("light-dark(#360a1e,#ffe9f0)"), left: g("light-dark(#d6245f,#ff7fa8)"), san: g("light-dark(#f98bad,#4a0d27)"), nen: g("light-dark(#ffb9ce,#5c1231)") }; e.remove(); dirty = true; }
colors(); new MutationObserver(colors).observe(document.documentElement, { attributes: true }); matchMedia("(prefers-color-scheme:dark)").addEventListener("change", colors);
const BONE = [[1, 2], [1, 3], [3, 5], [2, 4], [4, 6], [1, 7], [2, 8], [7, 8], [7, 9], [9, 11], [8, 10], [10, 12]], PART = ["body", "armL", "armL", "armR", "armR", "body", "body", "body", "legL", "legL", "legR", "legR"];
function bones(x, p, map, w, col) { x.lineCap = "round"; x.lineWidth = w; BONE.forEach(([a, b], i) => { if (V(p, a) < .35 || V(p, b) < .35) return; const A = map([X(p, a), Y(p, a)]), B = map([X(p, b), Y(p, b)]); x.strokeStyle = typeof col === "function" ? col(PART[i]) : col; x.beginPath(); x.moveTo(...A); x.lineTo(...B); x.stroke(); }); x.fillStyle = "#fff"; for (let i = 0; i < 13; i++) if (V(p, i) > .35) { const q = map([X(p, i), Y(p, i)]); x.beginPath(); x.arc(q[0], q[1], w * .75, 0, 7); x.fill(); } }
function drawStage(t) {
  const [x, w, h] = fit(vc); if (!w || !L) return; const cx = (L.flip ? -1 : 1) * L.asp / 2;
  if (L.kind === "video") { if (!S.xuong) return; const p = L.track.raw(t); if (!p) return; const k = Math.min(w / v.videoWidth, h / v.videoHeight) * v.videoHeight || h; bones(x, p, q => [w / 2 + (q[0] - cx) * k, h / 2 + (q[1] - .5) * k], Math.max(3, h / 130), "#ffd23f"); return; }
  x.fillStyle = COL.san; x.fillRect(0, h * .84, w, h * .16);
  const p = L.track.target(t); if (!p) return; const g = L.khung, k = g ? Math.min(h * .225 / g.s, w * .26 / g.s, g.rong > .05 ? w * .55 / g.rong : 1e9) : Math.min(h * .9, w * 1.05), gx = g ? (L.flip ? -g.x : g.x) : cx, gy0 = g ? g.san : .93, m = q => [w / 2 + (q[0] - gx) * k, h * .94 + (q[1] - gy0) * k]; m.k = k;
  x.fillStyle = "rgba(54,10,30,.22)"; x.beginPath(); const bk = g ? g.s * 4 : 1; x.ellipse(m([(X(p, 11) + X(p, 12)) / 2, 0])[0], h * .955, k * .2 * bk, k * .022 * bk, 0, 0, 7); x.fill();
  Pose.paint(x, p, m, { body: COL.ink, armR: COL.ink, legR: COL.ink, armL: COL.left, legL: COL.left });
}
let shown = null, rowK = null;
$("row").innerHTML = $("tRow").innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(n => `<i>${n}</i>`).join("");
function count(t) {
  if (!L) return;
  const i = beatAt(t + .012); if (i === shown) return; shown = i; const n = i < 0 ? "" : K(i), k = PH(i), p = L.ph[k];
  const ro = PR.on ? $("tRow") : $("row"); [...ro.children].forEach((e, j) => e.classList.toggle("on", j + 1 === n && (!PR.on || (i >= PR.b0 && i < PR.b1))));
  if (PR.on) { const pre = i < PR.b0; if (i < PR.b1 && !v.paused && (PR.st === "run" || PR.st === "pre")) { $("dSo").textContent = n; $("dSo").classList.toggle("cb", pre); } return; }
  $("so").textContent = n || "-"; const d = p && p.po[n - 1]; $("ta").textContent = p ? `Đoạn ${k + 1}, nhịp ${n}. ` + (L.kind === "audio" ? "" : Pose.describe(d)) : "Nhạc dạo";
  if (k !== rowK) { rowK = k; for (const c of $("doan").children) { const on = +c.dataset.k === k; c.classList.toggle("on", on); if (on && !v.paused) $("doan").scrollTo({ left: c.offsetLeft - $("doan").offsetLeft - 16, behavior: "smooth" }); } }
  document.querySelectorAll(".hinh .on").forEach(e => e.classList.remove("on")); const b = document.querySelector(`.hinh [data-i="${i}"]`); if (b) b.classList.add("on");
}
/* chỉ vẽ khi có gì đổi, lúc tập tối đa 30 hình mỗi giây; video và camera tự chạy mượt ở lớp riêng */
let lastT = -1, lastD = 0, lastP = null, ticks = 0, tickAt = 0, slowN = 0;
function frame(ts) {
  requestAnimationFrame(frame); if (document.hidden) { tickAt = 0; return; } const t = now(); count(t);
  if (PR.on) gauge(ts); if (ts - lastD < (PR.on ? 31 : 15)) return; const moved = t !== lastT || dirty, cam = PR.on && CAM.on;
  if (moved) drawStage(t); if (cam && (moved || CAM.p !== lastP || PR.kiem)) drawCam(t); if (moved || cam) lastD = ts; lastT = t; lastP = CAM.p; dirty = false;
}
/* đo độ mượt thật trên máy đang dùng, chậm thì tự bớt việc */
function gauge(ts) { if (!tickAt) { tickAt = ts; ticks = 0; return; } ticks++; if (ts - tickAt < 1000) return; const f = ticks * 1000 / (ts - tickAt); tickAt = ts; ticks = 0; PR.fps = f; slowN = f < 25 ? slowN + 1 : 0; if (slowN >= 3 && Q < 2 && (PR.st === "run" || PR.st === "pre")) { Q++; slowN = 0; dirty = true; } }

/* ===== Bảng các đoạn ===== */
function board() {
  const mini = p => L.kind === "audio" ? "" : [0, 2, 4, 6].map(j => Pose.svg(p.po[j])).join("");
  $("doan").innerHTML = L.ph.map((p, k) => `<div class="the" data-k="${k}"><button class="xem" data-xem="${k}" aria-label="Xem mẫu đoạn ${k + 1}"><b>Đoạn ${k + 1}</b><span>${L.best && L.best[k] ? pct(L.best[k]) : p.idle ? "nhạc dạo" : "chưa tập"}</span><i class="hinh">${mini(p)}</i></button><button class="tapd" data-t="${k}">Tập đoạn này</button></div>`).join("");
  $("bang").innerHTML = L.ph.map((p, k) => `<div class="cau"><div class="k"><label><input type="checkbox" id="c${k}" data-k="${k}"${L.sel.has(k) ? " checked" : ""}>Đoạn ${k + 1}</label><div class="d">${p.idle ? "Ít chuyển động" : L.best && L.best[k] ? "Cao nhất " + pct(L.best[k]) : "Chưa tập"}</div><button class="t" data-t="${k}">Tập đoạn này</button></div><div class="hinh">${p.po.map((q, j) => `<button data-i="${B0(k) + j}" aria-label="Đoạn ${k + 1} nhịp ${j + 1}">${L.kind === "audio" ? "" : Pose.svg(q)}${j + 1}</button>`).join("")}</div></div>`).join("");
  pick(); shown = null; rowK = null;
}
/* xem mẫu đúng một đoạn rồi dừng */
$("doan").addEventListener("click", async e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.t) { practice(true, { kieu: "doan", q: tuDoan(+b.dataset.t) }); return; } const k = +b.dataset.xem; if (!v.paused && stopAt && k === rowK) return v.pause(); seek(beatT(B0(k)) - .05); const p = v.play(); audio(); stopAt = beatT(B0(k) + 8) - .1; try { await p; } catch (x) {} });
/* tập từng đoạn: bắt đầu từ đoạn được bấm rồi đi tiếp tới hết bài */
const tuDoan = k => L.ph.map((_, i) => i).filter(i => i >= k);
function pick() { const n = L.sel.size, a = L.ph.findIndex(p => !p.idle), all = !n || n >= L.ph.length - Math.max(0, a); $("tapcam").textContent = all ? "Bật camera, nhảy cả bài" : `Bật camera, tập ${n} đoạn đã chọn`; $("chonTxt").textContent = all ? `Cả bài có ${L.ph.length} đoạn` : `Đã chọn ${n} trên ${L.ph.length} đoạn`; }
$("bang").addEventListener("change", e => { const k = +e.target.dataset.k; e.target.checked ? L.sel.add(k) : L.sel.delete(k); pick(); });
$("bang").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.t) { practice(true, { kieu: "doan", q: tuDoan(+b.dataset.t) }); return; } v.pause(); seek(beatT(+b.dataset.i) + .02); shown = null; audio().then(() => sayCount(K(+b.dataset.i), 0)); if ($("stage").getBoundingClientRect().bottom < 120) $("stage").scrollIntoView({ block: "start", behavior: "smooth" }); });

/* ===== Điều khiển trang chính ===== */
const playTxt = () => { $("play").textContent = v.paused ? "Phát mẫu" : "Dừng"; };
v.addEventListener("play", playTxt); v.addEventListener("pause", () => { playTxt(); if (!PR.on) stopAt = null; }); v.addEventListener("ended", playTxt);
$("play").onclick = async () => { stopAt = null; if (!v.paused) return v.pause(); if (v.ended || v.currentTime > (v.duration || 1e9) - .3) seek(0); const p = v.play(); audio(); try { await p; } catch (e) { toast("Trình duyệt chưa phát được bài này. Bấm lại lần nữa giúp mình."); } resetSched(v.currentTime); };
const segs = { sp: b => setSpeed(+b), tSp: b => setSpeed(+b), lap: b => { S.lap = +b; }, dem: b => { S.dem = b; }, gop: b => { S.gop = +b; }, nhe: b => { S.nhe = +b; }, dung: b => { S.dung = +b; }, theo: b => doiNhip(b) };
function syncSegs() { press("lap", S.lap); press("dem", S.dem); press("gop", S.gop); press("nhe", S.nhe); press("dung", S.dung); $("xuong").setAttribute("aria-pressed", S.xuong); }
for (const id in segs) $(id).addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; segs[id](b.dataset.v); save(); syncSegs(); });
$("lat").onclick = () => { L.flip = !L.flip; keepLesson(); openLesson(L, true); };
$("xuong").onclick = () => { S.xuong = !S.xuong; save(); syncSegs(); };
$("tapcam").onclick = () => practice(true); $("kiem").onclick = () => { setSpeed(1); practice(true, { kiem: true, q: tuDoan(Math.max(0, L.ph.findIndex(p => !p.idle))) }); }; $("khongcam").onclick = () => practice(false);

/* ===== Chỉnh nhịp ===== */
async function doiNhip(src) {
  let b = null; if (src === "dongtac") b = Beat.fromMotion(L.T, L.F, L.dur || v.duration); else { b = L.nhac && structuredClone(L.nhac); if (!b && L.blob) { toast("Đang nghe lại nhạc"); b = await ngheNhac(L, L); } if (!b && L.kind === "demo") b = Demo.demo().beat; }
  if (!b) { press("theo", L.beat.src); return toast(src === "dongtac" ? "Động tác trong bài này không đủ rõ để đếm." : "Không nghe ra nhịp nhạc trong bài này."); }
  b.src = src; L.beat = b; L.nudge = 0; L.sel = null; L.best = {}; keepLesson(); openLesson(L, true); toast("Giờ " + NGUON[src], 2600);
}
/* nghe nhạc rồi khớp với động tác để ra đúng nhịp 1 */
async function ngheNhac(f, l) { try { const { x, sr, off } = await SoundIn.read(f.blob || f); await wait(20); const b = Beat.analyze(x, sr); if (!b) return null; if (off) b.beats = b.beats.map(t => t - off); while (b.beats.length && b.beats[0] < 0) { b.beats.shift(); b.one--; } b.one = ((b.one % 8) + 8) % 8; b.src = "nhac"; return l && l.T.length > 12 ? Beat.align(b, l.T, l.F, l.dur || b.dur) : b; } catch (e) { return null; } }
/* bài cũ đã lưu mà chưa có nhịp nhạc thì tự nghe lại, không bắt chọn lại video */
async function upgrade(l) { if (!l.blob || l.nhac || l.daNghe || (l.beat.src !== "deu" && l.beat.src !== "dongtac")) return; l.daNghe = true; await wait(400); const b = await ngheNhac(l, l); if (!b) { if (L === l) keepLesson(); return; } l.nhac = structuredClone(b); if (L === l && !PR.on && v.paused && !Object.keys(l.best || {}).length) { l.beat = b; l.sel = null; keepLesson(); openLesson(l, true); toast("Đã nghe ra nhịp nhạc của bài này", 2600); } }
function beatEdit(f, msg) { if (!L.beat) return; f(L.beat); L.beat.one = ((L.beat.one % 8) + 8) % 8; L.best = {}; keepLesson(); openLesson(L, true); toast(msg, 2600); }
$("n1").onclick = () => { const t = now(); beatEdit(b => { const i = beatAt(t); b.one = Math.max(0, t - beatT(i) > beatT(i + 1) - t ? i + 1 : i); }, "Đã đặt nhịp 1 tại đây"); };
$("nl").onclick = () => beatEdit(b => b.one--, "Đã lùi 1 nhịp"); $("nt").onclick = () => beatEdit(b => b.one++, "Đã tới 1 nhịp");
$("nx2").onclick = () => beatEdit(b => { if (b.bpm > 170) return; b.beats = b.beats.flatMap((x, i) => i + 1 < b.beats.length ? [x, (x + b.beats[i + 1]) / 2] : [x]); b.one *= 2; b.bpm *= 2; }, "Đã đếm nhanh gấp đôi");
$("nd2").onclick = () => beatEdit(b => { if (b.bpm < 60) return; const o = b.one % 2; b.beats = b.beats.filter((_, i) => i % 2 === o); b.one = (b.one - o) / 2; b.bpm /= 2; }, "Đã đếm chậm một nửa");
const nud = d => () => beatEdit(() => { L.nudge = (L.nudge || 0) + d; }, `Đếm lệch so với nhạc: ${Math.round((L.nudge || 0) * 1000 + d * 1000)} phần nghìn giây`); const lech = d => () => { L.lechT = (L.lechT || 0) + d * period(); L.best = {}; keepLesson(); openLesson(L, true); toast(`Người que vào ${d < 0 ? "sớm" : "muộn"} hơn 1 nhịp`, 2400); }; $("qs").onclick = lech(-1); $("qm").onclick = lech(1);
$("ns").onclick = nud(-.03); $("nm").onclick = nud(.03);
let taps = [], tapT; 
$("go").addEventListener("pointerdown", async () => { if (v.paused) { taps = []; audio(); try { await v.play(); } catch (e) {} $("goTxt").textContent = "Nhạc đang phát. Gõ đúng nhịp 1 rồi đều tay theo nhạc."; return; } taps.push(now() - .02); clearTimeout(tapT); $("goTxt").textContent = `Đã gõ ${taps.length} lần` + (taps.length < 8 ? "" : ", dừng gõ để áp dụng"); tapT = setTimeout(() => { const b = taps.length >= 8 && Beat.fromTaps(taps, v.duration || L.dur); taps = []; if (!b) { $("goTxt").textContent = "Chưa đủ 8 lần đều tay. Thử lại nhé."; return; } b.src = "tay"; L.beat = b; L.nudge = 0; L.sel = null; L.best = {}; keepLesson(); openLesson(L, true); $("goTxt").textContent = `Đã đặt nhịp: ${Math.round(b.bpm)} nhịp mỗi phút.`; }, 1600); });

/* ===== Phân tích bài mẫu mới ===== */
const PT = { stop: false, skip: false };
const ptSay = (h, p, f) => { if (h) $("ptH").textContent = h; if (p !== undefined) $("ptP").textContent = p; if (f !== undefined) $("ptB").style.width = Math.min(100, f * 100) + "%"; };
const TM = { clip: null, nhac: null, san: null };
function moThem(san) { TM.clip = san ? san.blob : null; TM.nhac = null; TM.san = san || null; veThem(); $("tm").hidden = false; v.pause(); }
function veThem() { $("tmC").textContent = TM.san ? TM.san.name : TM.clip ? TM.clip.name : "Chưa chọn"; $("tmN").textContent = TM.nhac ? TM.nhac.name : "Chưa chọn"; $("tmGo").disabled = !TM.clip || !!TM.san && !TM.nhac; $("tmBo").hidden = !TM.nhac; $("tmClip").disabled = !!TM.san; }
$("them").onclick = () => moThem(); $("themnhac").onclick = () => moThem(L); $("tmClip").onclick = () => $("file").click(); $("tmNhac").onclick = () => $("fnhac").click(); $("tmX").onclick = () => { $("tm").hidden = true; }; $("tmBo").onclick = () => { TM.nhac = null; veThem(); };
$("fnhac").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) { TM.nhac = f; veThem(); } };
$("tmGo").onclick = () => { $("tm").hidden = true; if (TM.san) ghepBai(TM.san, TM.nhac); else addFile(TM.clip, null, TM.nhac); }; $("ptX").onclick = () => { PT.stop = true; }; $("ptS").onclick = () => { PT.skip = true; };
$("file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) { TM.clip = f; veThem(); } };
addEventListener("dragover", e => e.preventDefault()); addEventListener("drop", e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && /^(video|audio)\//.test(f.type) && !PR.on) { if ($("tm").hidden) moThem(); if (/^audio/.test(f.type)) TM.nhac = f; else TM.clip = f; veThem(); } });
const ev = (el, ok, ms) => new Promise((y, n) => { const T = setTimeout(() => { off(); n(new Error("chờ quá lâu")); }, ms), a = () => { off(); y(); }, b = () => { off(); n(el.error || new Error("không mở được")); }, off = () => { clearTimeout(T); el.removeEventListener(ok, a); el.removeEventListener("error", b); }; el.addEventListener(ok, a); el.addEventListener("error", b); });
/* ghép dáng đã đọc từ clip với tệp nhạc riêng thành bài chỉ có nhạc và người que */
async function ghepBai(b, nhac) {
  v.pause(); audio(); $("pt").hidden = false; $("ptS").hidden = $("ptX").hidden = true; ptSay("Đang ghép nhạc", nhac.name, .3); await wait(60);
  try {
    if (b.T.length < 13) throw new Error("Clip này chưa đọc được động tác nên chưa ghép nhạc được.");
    let m; try { m = await SoundIn.read(nhac); } catch (e) { throw new Error("Không đọc được tệp nhạc này. Hãy thử tệp MP3 hoặc M4A."); }
    const T0 = b.T0 || b.T, md = m.x.length / m.sr, mb = Beat.analyze(m.x, m.sr) || Beat.even(md, b.beat.bpm); if (m.off) mb.beats = mb.beats.map(t => t - m.off); ptSay(null, "Tìm chỗ clip khớp với nhạc", .6); await wait(30);
    let off = null; try { const c = b.kind === "que" ? null : await SoundIn.read(b.blob); if (c) { await wait(20); const k = Ghep.khopTieng(c.x, c.sr, m.x, m.sr); if (k.tin > .5) off = k.off + c.off - m.off; } } catch (e) {}
    const cb = Beat.fromMotion(T0, b.F, b.dur || T0[T0.length - 1]) || b.beat, T = Ghep.doiGio(T0, cb, mb, off); let beat = mb; beat.src = "nhac"; if (off !== null) beat = Beat.align(mb, T, b.F, md);
    const l = { id: "q" + Date.now(), name: (b.name.replace(/\.[^.]+$/, "") + ", nhạc riêng").slice(0, 60), kind: "que", blob: nhac, asp: b.asp, T, T0: T, F: b.F, beat, nhac: structuredClone(beat), dur: md, best: {}, flip: !!b.flip, daNghe: true, at: Date.now() };
    lessons.unshift(l); openLesson(l); const { track, ph, url: _, sel, khung, ...d } = L; DB.put(d).catch(() => toast("Máy không đủ chỗ lưu bài này.")); scrollTo({ top: 0 });
    toast(off !== null ? "Đã khớp clip với nhạc. Bài này chỉ có nhạc và người que." : "Đã ghép: người que bắt đầu múa ở nhịp 1 của nhạc. Nếu lệch, chỉnh ở mục Chỉnh nhịp đếm.", 8000);
  } catch (e) { toast(e.message || String(e), 9000); } finally { $("pt").hidden = true; $("ptX").hidden = false; }
}
async function addFile(f, old, nhac) {
  v.pause(); audio(); PT.stop = PT.skip = false; $("pt").hidden = false; $("ptS").hidden = true; const pv = $("pv"), u = URL.createObjectURL(f); const ten = old ? old.name : f.name; ptSay("Đang mở bài mẫu", ten, .02);
  try {
    const rdy = ev(pv, "loadedmetadata", 25000); pv.src = u; pv.load(); try { await rdy; } catch (e) { throw new Error("Trình duyệt không mở được tệp này. Hãy thử lưu video thành MP4 rồi chọn lại."); }
    const vid = pv.videoWidth > 0, dur = pv.duration, pv0 = pv.videoWidth * pv.videoHeight; if (dur > 600) throw new Error("Bài dài quá 10 phút. Hãy cắt ngắn đoạn muốn tập rồi chọn lại.");
    ptSay("Đang nghe nhạc", "Tìm nhịp và nhịp 1 của mỗi câu", .06); await wait(60); let beat = await ngheNhac(f);
    if (PT.stop) return;
    const T = [], F = [];
    if (vid) { $("ptS").hidden = false; const bt = beat ? `Đã tìm được nhịp: ${Math.round(beat.bpm)} nhịp mỗi phút. ` : "Không nghe ra nhịp nhạc, app sẽ đếm theo động tác. "; try { await posePass(pv, dur, T, F, bt); } catch (e) { if (!PT.skip && !PT.stop) toast("Không nhận được dáng người trong bài này (" + (e.message || e) + "). Bài vẫn dùng được để đếm nhịp."); } }
    if (PT.stop) return;
    const Ts = Float32Array.from(T), Fr = Pose.smooth(Ts, Float32Array.from(F)), l = { id: old ? old.id : "b" + Date.now(), name: old ? old.name : f.name.replace(/\.[^.]+$/, "").slice(0, 60) || "Bài mới", kind: vid ? "video" : "audio", blob: f, asp: vid ? pv.videoWidth / pv.videoHeight : 1, T: Ts, F: Fr, beat, dur, best: {}, flip: false, at: Date.now() };
    if (beat) { if (Ts.length > 12) Beat.align(beat, Ts, Fr, dur); l.nhac = structuredClone(beat); const m = beat.khop !== undefined && beat.khop < 1.25 && Beat.fromMotion(Ts, Fr, dur); if (m && m.steady) l.beat = m; } l.daNghe = true; if (nhac) { $("pt").hidden = true; ensureBeat(l); return ghepBai(l, nhac); }
    if (old) { delete SUA[old.id]; store.set("mua-sua", SUA); lessons = lessons.filter(x => x.id !== old.id); } lessons.unshift(l); openLesson(l); const { track, ph, url: _, sel, ...d } = L; DB.put(d).catch(() => toast("Máy không đủ chỗ lưu bài này. Bạn vẫn tập được, nhưng lần sau phải chọn lại video."));
    if (L.beat.src === "dongtac") toast("App đang đếm theo động tác trong video.", 5000); else if (L.beat.src === "deu") toast("Không nghe ra nhịp và động tác chưa rõ, app tạm đếm đều 100 nhịp mỗi phút.", 8000); else if (vid && pv0 > 2.5e6) toast("Video này rất nét nên nặng máy. Nếu thấy giật, hãy dùng bản 720p.", 8000); else if (vid && T.length < dur * 2) toast("Máy thấy người mẫu khá ít. Nên dùng video thấy trọn người, quay cố định.", 8000);
    scrollTo({ top: 0 });
  } catch (e) { toast(e.message || String(e), 9000); }
  finally { if (!nhac || PT.stop) $("pt").hidden = true; pv.pause(); pv.removeAttribute("src"); pv.load(); URL.revokeObjectURL(u); }
}
async function posePass(pv, dur, T, F, note) {
  ptSay("Đang chuẩn bị nhìn động tác", note + "Lần đầu cần tải khoảng 17 MB.", .1); await Eye.load(p => ptSay(null, undefined, .1 + p * .1)); if (PT.stop || PT.skip) return;
  pv.muted = true; pv.playbackRate = 1; pv.currentTime = 0; await pv.play(); pv.pause(); pv.currentTime = 0; try { if (pv.seeking) await ev(pv, "seeked", 3000); } catch (e) {}
const q = performance.now(); for (let i = 0; i < 3; i++) await Eye.look(pv); const cost = (performance.now() - q) / 3, big = pv.videoWidth * pv.videoHeight > 2.5e6;
  pv.playbackRate = cost < 30 && !big ? 2 : cost < 42 && !big ? 1.5 : cost < 75 ? 1 : cost < 150 ? .5 : .25; ptSay("Đang xem động tác", note + "Giữ màn hình mở cho tới khi xong.", .2); await pv.play();
  let last = -1, seen = performance.now();
  while (!PT.stop && !PT.skip && !pv.ended) {
    const t = pv.currentTime;
    if (t !== last && pv.readyState >= 2) {
      last = t; seen = performance.now(); const p = await Eye.look(pv); if (PT.stop) break; const [x, w, h] = fit($("pc"));
      if (p) { T.push(t); for (const q of p) F.push(q); const a = pv.videoWidth / pv.videoHeight, k = Math.min(w / a, h); bones(x, p, q => [w / 2 + (q[0] - a / 2) * k, h / 2 + (q[1] - .5) * k], 5, "#ffd23f"); }
      ptSay(null, undefined, .2 + .8 * t / dur);
      if (t >= dur - .04) break;
    } else if (pv.paused && !document.hidden) { try { await pv.play(); } catch (e) {} if (performance.now() - seen > 12000) throw new Error("video bị dừng"); }
    await new Promise(r => { let d = 0; const g = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(g); setTimeout(g, 60); });
  }
  pv.pause();
}

$("lai").onclick = () => { if (L.blob) addFile(L.blob, L); };

/* ===== Danh sách bài ===== */
let lessons = [];
const demoBlob = fetch(url("demo.mp3")).then(r => r.blob()).catch(() => null);
const demoL = () => { const d = Demo.demo(); return { id: "demo", name: "Bài thử làm quen", kind: "demo", T: d.T, F: d.F, asp: 1, beat: Object.assign(d.beat, { src: "nhac" }), dur: d.beat.dur, best: store.get("mua-demo", {}), flip: false }; };
const loadList = () => DB.all().then(a => { lessons = (a || []).sort((x, y) => y.at - x.at).map(l => Object.assign(l, SUA[l.id])); drawList(); });
function drawList() {
  const it = (id, n, b) => `<button data-o="${id}" aria-current="${!!L && L.id === id}"><b>${esc(n)}</b><span>${b ? Math.round(b.bpm) + " nhịp mỗi phút" : "video"}</span></button>`;
  $("ds").innerHTML = lessons.map(l => it(l.id, l.name, l.beat)).join("") + it("demo", "Bài thử làm quen", { bpm: 96 });
  const c = $("ds").querySelector("[aria-current=true]"); if (c) $("ds").scrollLeft = c.offsetLeft - $("ds").offsetLeft - 16;
}
$("ds").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || L.id === b.dataset.o) return; const l = b.dataset.o === "demo" ? demoL() : lessons.find(z => z.id === b.dataset.o); if (l) openLesson(l); });
let xoaT; $("xoa").onclick = async () => { const b = $("xoa"), id = L.id; clearTimeout(xoaT); if (b.dataset.ok !== id) { b.dataset.ok = id; b.textContent = "Bấm lần nữa để xóa"; xoaT = setTimeout(() => { b.dataset.ok = ""; b.textContent = "Xóa bài này"; }, 3500); return; } b.dataset.ok = ""; b.textContent = "Xóa bài này"; await DB.del(id); delete SUA[id]; store.set("mua-sua", SUA); lessons = lessons.filter(l => l.id !== id); openLesson(demoL()); };

/* ===== Camera ===== */
const CAM = { on: false, stream: null, p: null, at: 0, parts: {}, asp: 1, cost: 40 };
async function camOn() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error("Trình duyệt này không mở được camera."), { name: "NoCam" });
  const xin = c => navigator.mediaDevices.getUserMedia({ video: c, audio: false });
  try { CAM.stream = await xin({ facingMode: "user", width: { ideal: S.nhe ? 480 : 640 }, height: { ideal: S.nhe ? 360 : 480 }, frameRate: { ideal: 24, max: 30 } }); } catch (e) { if (/NotAllowed|NotFound|Security/.test(e.name)) throw e; CAM.stream = await xin(true); }
  cv.srcObject = CAM.stream; await Promise.race([cv.play().catch(() => {}), wait(3000)]);
}
function camOff() { CAM.on = false; CAM.p = null; CAM.id = (CAM.id || 0) + 1; if (CAM.stream) CAM.stream.getTracks().forEach(t => t.stop()); CAM.stream = null; cv.srcObject = null; }
const SAFARI = "https://vndt1998-netizen.github.io/Hhhhhh/mua/", TRONGAPP = /FBAN|FBAV|FB_IAB|Instagram|Zalo|Line\/|MicroMessenger|TikTok|Claude/i.test(navigator.userAgent), KHUNG = window.self !== window.top;
function camErr(e) {
  const n = e && e.name, ios = /iPhone|iPad/.test(navigator.userAgent);
  if (n === "NotFoundError") return "Máy này không có camera.";
  if (n === "NotReadableError" || n === "AbortError") return "App khác đang dùng camera. Tắt app đó rồi bấm Thử lại.";
  if (KHUNG) return "Trang đang mở bên trong Claude nên camera bị chặn. Bấm nút vàng để mở bằng trình duyệt, hoặc Thử lại nếu bạn vừa bấm Cho phép.";
  if (TRONGAPP) return "Trình duyệt bên trong app này chặn camera. Mở link bằng Safari.";
  if (n === "NotAllowedError") return ios ? (/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent) ? "Trình duyệt này đang chặn camera. Mở link bằng Safari." : "Safari đang chặn camera. Bấm biểu tượng bên trái địa chỉ web, chọn Camera, Cho phép, rồi tải lại trang.") : "Camera đang bị chặn. Bấm biểu tượng cạnh địa chỉ web, cho phép Camera, rồi tải lại trang.";
  return "Chưa mở được camera (" + (n || e && e.message || "lỗi lạ") + ").";
}
/* camera ra hình đen hoặc đứng hình thì tự mở lại, tối đa hai lần */
const soi = document.createElement("canvas"); soi.width = soi.height = 8;
async function canhCam() {
  const id = CAM.id, x = soi.getContext("2d", { willReadFrequently: true }); let den = 0, cu = -1, mo = 0;
  while (CAM.on && id === CAM.id) {
    await wait(900); if (!CAM.on || id !== CAM.id) return; if (document.hidden) { den = 0; continue; }
    let sang = 0; if (cv.videoWidth) try { x.drawImage(cv, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; for (let i = 0; i < 256; i += 4) sang = Math.max(sang, d[i], d[i + 1], d[i + 2]); } catch (e) { sang = 255; }
    const hong = !cv.videoWidth || cv.currentTime === cu || sang < 10; cu = cv.currentTime; den = hong ? den + 1 : 0; CAM.den = den; if (den < 3) continue; den = 0;
    if (mo >= 2) { toast("Camera đang ra hình đen. Kiểm tra ống kính có bị che không, tắt app khác đang dùng camera, rồi tải lại trang.", 9000); return; }
    mo++; CAM.stream && CAM.stream.getTracks().forEach(t => t.stop()); cv.srcObject = null; await wait(500); if (!CAM.on || id !== CAM.id) return; try { await camOn(); } catch (e) {} dirty = true;
  }
}
async function camLoop() {
  const id = CAM.id = (CAM.id || 0) + 1;
  while (CAM.on && id === CAM.id) {
    const t0 = performance.now(), idle = PR.paused || PR.st === "nghi" || PR.st === "cham" || document.hidden; if (cv.paused) cv.play().catch(() => {});
    if (!idle && cv.readyState >= 2 && (Eye.ready || Eye.test)) { const s = now(); let q = null; try { q = await Eye.look(cv); } catch (e) {} if (!CAM.on || id !== CAM.id) return; onUser(q, s); }
    const used = performance.now() - t0, gap = idle ? 200 : Math.max([66, 95, 130][Q], Eye.where === "trang" ? Eye.ms * 2.6 : Eye.ms * 1.3); await wait(Math.max(12, gap - used));
  }
}
function onUser(q, at) {
  const t = performance.now(); CAM.asp = cv.videoWidth / cv.videoHeight || 1; if (!q) { if (t - CAM.at > 600) { CAM.p = null; if (PR.st === "cho") { PR.giu = 0; PR.loiK = "back"; choVao("Chưa thấy bạn trong khung hình", "sua"); } } return; }
  const p = Pose.mirror(q); if (CAM.p && t - CAM.at < 250) for (let i = 0; i < p.length; i++) if (i % 3 !== 2) p[i] = p[i] * .68 + CAM.p[i] * .32;
  CAM.p = p; CAM.at = t; const vis = [1, 2, 7, 8, 9, 10, 11, 12].every(i => V(p, i) > .5 && Y(p, i) > -.02 && Y(p, i) < 1.02); CAM.full = vis; if (PR.st === "cho") return sanSang(p, t);
  if (PR.st === "run" || PR.st === "pre") { const s = at - .05 * v.playbackRate, r = v.playbackRate, k = PR.b0 !== null ? PH(Math.max(PR.b0, beatAt(s))) : 0, mv = L.ph[k] && L.ph[k].mv; PR.U.push({ t: s, p }); if (PR.U.length > 400) PR.U.splice(0, 100); let b = null; for (const g of [0, .15, .3]) { const tg = L.track.target(s - g * r), m = tg && Pose.match(p, tg, mv); if (m && (!b || m.s > b.s)) b = m; } CAM.parts = b ? b.parts : {}; lechLau(b, t, s); }
}
const ghost = document.createElement("canvas");
function drawCam(t) {
  const [x, w, h] = fit(cc); const vw = cv.videoWidth; if (!w) return;
  const que = PR.kiem && ["nap", "dem", "pre", "run", "ket"].includes(PR.st);
  if (que) { x.fillStyle = COL.nen; x.fillRect(0, 0, w, h); x.fillStyle = COL.san; x.fillRect(0, h * .86, w, h * .14); }
  if (!vw) return;
  const a = w / h, c = CAM.asp, crop = a > c ? c / a : a / c, cover = crop > .6; $("cam").classList.toggle("contain", !cover); const k = cover ? Math.max(w / c, h) : Math.min(w / c, h), m = q => [w / 2 + (q[0] + c / 2) * k, h / 2 + (q[1] - .5) * k]; m.k = k;
  const p = CAM.p; if (!p) return; const cho = PR.st === "cho", tg = cho ? PR.goc : (PR.st === "run" || PR.st === "pre") && L.track.target(t + .08 * v.playbackRate);
  if (tg && (cho || (PR.kiem ? PR.goiY : Q < 2))) { const su = Pose.size(p), st = Pose.size(tg), f = CAM.sc = CAM.sc ? CAM.sc * .92 + su / st * .08 : su / st, hu = Pose.mid(p, 7, 8), ht = Pose.mid(tg, 7, 8), fy = Math.max(Y(p, 11), Y(p, 12)), g = new Float32Array(tg), lo = Math.max(Y(tg, 11), Y(tg, 12)), full = CAM.full;
    for (let i = 0; i < 13; i++) { g[i * 3] = hu[0] + (tg[i * 3] - ht[0]) * f; g[i * 3 + 1] = full ? fy + (tg[i * 3 + 1] - lo) * f : hu[1] + (tg[i * 3 + 1] - ht[1]) * f; }
    const d = .5, gw = Math.ceil(w * d), gh = Math.ceil(h * d); if (ghost.width !== gw || ghost.height !== gh) { ghost.width = gw; ghost.height = gh; } const y = ghost.getContext("2d"); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, gw, gh); y.setTransform(d, 0, 0, d, 0, 0); Pose.paint(y, g, m, "#ffd9e5"); x.globalAlpha = .34; x.drawImage(ghost, 0, 0, w, h); x.globalAlpha = 1; }
  if (que) { const c = z => PR.st === "run" && CAM.parts[z] !== undefined && CAM.parts[z] < .5 ? "#ff5a1f" : COL.ink; return Pose.paint(x, p, m, { body: COL.ink, armL: c("armL"), armR: c("armR"), legL: c("legL"), legR: c("legR") }); }
  bones(x, p, m, Math.max(5, h / 90), z => { const s = CAM.parts[z]; return s === undefined || !tg ? "#fff" : s > .72 ? "#4fe3c1" : s > .5 ? "#ffd23f" : "#ff9a3c"; });
}

/* ===== Buổi tập ===== */
const PR = { on: false, st: "", b0: null, b1: null, duck: 0, U: [], log: {}, ev: 0 };
let lock = null;
const gy = (t, c = "") => { $("gy").textContent = t; $("gy").className = c; };
function layout() { const g = $("giua"); g.className = "giua " + (PR.kiem ? "kiem" : !PR.cam ? "mot" : S.bo === "to" ? "to" : ""); $("cam").hidden = !PR.cam; $("tBo").hidden = !PR.cam; $("tBo").textContent = PR.kiem ? "Nhắc bài: " + (PR.goiY ? "bật" : "tắt") : S.bo === "to" ? "Chia đôi" : "Camera lớn"; }
$("tBo").onclick = () => { if (PR.kiem) { PR.goiY = !PR.goiY; if (PR.goiY) PR.daNhac = true; return layout(); } S.bo = S.bo === "to" ? "chia" : "to"; save(); layout(); };
async function practice(cam, o = {}) {
  if (!L.sel.size) { L.sel = null; prep(); board(); } stopAt = null; v.pause();
  try { const p = v.play(); if (p) p.then(() => { if (PR.st !== "run" && PR.st !== "pre") v.pause(); }).catch(() => {}); } catch (e) {}
  audio(); Object.assign(PR, { on: true, st: "mo", cam, o, kieu: o.kieu || "lien", q: o.q || [...L.sel].sort((a, b) => a - b), qi: 0, rep: 1, log: {}, b0: 1e9, b1: 1e9, duck: 0, U: [], next: null, paused: false, ngat: {}, boqua: false, goc: null, kiem: !!o.kiem, goiY: false, daNhac: false, dung: 0, tong: 0, id: (PR.id || 0) + 1 }); const id = PR.id;
  $("tap").hidden = false; $("kq").hidden = true; PR.y = scrollY; Q = S.nhe ? 2 : 0; tickAt = slowN = 0; document.body.classList.add("dangtap"); $("cho").append($("stage")); dirty = true; layout(); $("dSo").textContent = ""; seek(beatT(B0(PR.q[0]))); $("tP").textContent = `Đoạn ${PR.q[0] + 1}`; $("diem").textContent = ""; $("tG").textContent = "Tạm dừng"; clearRow(); gy("");
  try { navigator.wakeLock.request("screen").then(l => { if (PR.on) lock = l; else l.release(); }).catch(() => {}); } catch (e) {}
  if (!cam) { PR.st = "san"; return runSeg(); }
  camT("Đang mở camera. Bấm Cho phép khi được hỏi."); PR.mu = false;
  try { await camOn(); } catch (e) { if (id !== PR.id || !PR.on) return; camOff(); const link = KHUNG || TRONGAPP; camT(camErr(e), [...(link ? [["Mở bằng trình duyệt", SAFARI]] : []), ["Thử lại", () => { stopPractice(); practice(true, o); }], ["Tập không camera", () => { PR.cam = false; layout(); camT(""); PR.st = "san"; runSeg(); }]]); return; }
  if (id !== PR.id || !PR.on) return camOff(); CAM.on = true; CAM.sc = 0; CAM.parts = {}; PR.st = "tai"; dirty = true; camLoop(); canhCam();
  /* camera hiện ngay, phần nhận dáng tải sau; tải không được thì vẫn soi gương và đếm nhịp */
  if (Eye.ready || Eye.test) return runSeg();
  camT("Camera đã bật. Đang tải phần nhận dáng", PR.kiem ? [] : [["Bắt đầu luôn", () => { camT(""); runSeg(); }]], true);
  Eye.load(p => { const q = $("camT").firstChild; if (PR.st === "tai" && q && !Eye.ready) q.textContent = `Camera đã bật. Đang tải phần nhận dáng, ${Math.min(99, Math.round(p * 100))}%`; }).then(() => { if (id === PR.id && PR.st === "tai") runSeg(); }).catch(() => { if (id !== PR.id) return; if (PR.kiem) return camT("Chưa tải được phần nhận dáng nên chưa chấm thuộc bài được. Kiểm tra mạng rồi thử lại.", [["Thử lại", () => { stopPractice(); practice(true, o); }], ["Về bài mẫu", stopPractice]]); PR.mu = true; toast("Máy này chưa chạy được phần nhận dáng. App vẫn đếm nhịp và cho bạn soi camera.", 7000); if (PR.st === "tai") { camT(""); runSeg(); } });
}
function camT(t, bs = [], nhe = false) { const e = $("camT"); e.hidden = !t && !bs.length; e.classList.toggle("nhe", nhe); e.classList.toggle("tran", !t); e.textContent = ""; if (t) { const p = document.createElement("p"); p.textContent = t; e.append(p); } for (const [n, f] of bs) { const a = typeof f === "string", b = document.createElement(a ? "a" : "button"); b.textContent = n; b.className = bs[0][0] === n ? "vang" : ""; if (a) { b.href = f; b.target = "_blank"; b.rel = "noopener"; } else b.onclick = f; e.append(b); } }
function clearRow() { [...$("tRow").children].forEach(e => e.className = ""); }
const later = (ms, f) => { PR.next = { at: performance.now() + ms, f }; };
async function runSeg() {
  const id = PR.id, k = PR.q[PR.qi]; let e = k + 1; if (PR.kieu === "lien") while (PR.q.includes(e)) e++;
  PR.k = k; PR.ke = e; PR.b0 = B0(k); PR.b1 = Math.min(B0(e), L.beat.beats.length + 2); PR.ev = PR.b0; PR.U = []; PR.cur = []; PR.duck = 0; PR.st = "nap"; shown = null; clearRow(); $("diem").textContent = "";
  $("tP").textContent = PR.kieu === "lien" ? `Đoạn ${k + 1} trên ${L.ph.length}` : `Đoạn ${k + 1} trên ${L.ph.length}, lần ${PR.rep}`; gy("Chuẩn bị");
  v.pause(); const g = Math.max(0, beatT(Math.max(0, PR.b0 - 1))); PR.goc = L.track.target(g); PR.sai = 0;
  if (!PR.cam || PR.mu || PR.boqua || !(Eye.ready || Eye.test)) return vao();
  /* chưa vào tư thế thì chưa chạy: hình mẫu đứng yên ở tư thế chuẩn bị */
  seek(g); PR.st = "cho"; PR.t0 = performance.now(); PR.giu = 0; PR.loiK = "tuthe"; PR.nhac = PR.t0 + 1600; CAM.hist = []; choVao("Vào tư thế như hình mẫu", "sua");
  const kh = PR.ngat[k] >= 2 && S.sp > .5, sp = S.sp > .75 ? .75 : .5; camT("", [["Bắt đầu luôn", () => { PR.boqua = true; vao(); }], ...(kh ? [[`Đoạn này khó, chậm lại còn ${pct(sp)}`, () => { setSpeed(sp); runSeg(); }]] : [])], true);
}
function choVao(t, c) { if (PR.loi !== t || $("gy").textContent !== t) { PR.loi = t; gy(t, c); } $("cam").className = "doi" + (c === "ok" ? " du" : "") + ($("cam").classList.contains("contain") ? " contain" : ""); }
/* sẵn sàng: thấy trọn người, đúng tư thế chuẩn bị của mẫu, và giữ yên gần một giây */
function sanSang(p, t) {
  const H = CAM.hist; H.push({ t, p }); while (H.length > 1 && t - H[0].t > 800) H.shift(); const nguong = Math.max(.5, .74 - .014 * (t - PR.t0) / 1000); let loi = ""; PR.loiK = "tuthe"; CAM.parts = {};
  if (!CAM.full) { loi = "Lùi ra xa cho thấy cả đầu và bàn chân"; PR.loiK = "back"; }
  else {
    if (PR.goc) { const m = Pose.match(p, PR.goc); CAM.parts = m.parts; if (m.s < nguong) { const f = Pose.digest([{ c: 0, fx: Pose.fixes(p, PR.goc) }])[0]; loi = "Vào tư thế như hình mẫu" + (f ? ": " + low(txt(f.k)) : ""); if (f) PR.loiK = f.k; } }
    const n = Math.ceil(H.length / 3); if (!loi && H.length > 3 && diChuyen(tb(H.slice(0, n)), tb(H.slice(-n))) > .6) loi = "Đúng tư thế rồi, giữ yên";
  }
  if (!loi) PR.on2 = t; else if (PR.giu && t - PR.on2 < 280) return; /* rung nhẹ thoáng qua thì bỏ qua */
  if (loi) { PR.giu = 0; return choVao(loi, loi.startsWith("Đúng") ? "ok" : "sua"); } if (!PR.giu) PR.giu = t; choVao("Tốt, giữ yên", "ok"); if (t - PR.giu > 850) vao();
}
const tb = a => { const o = new Float32Array(39); for (const h of a) for (let i = 0; i < 39; i++) o[i] += h.p[i] / a.length; return o; };
/* tay chân dời bao xa giữa hai dáng, tính theo thân người và bỏ phần cả người di chuyển */
function diChuyen(a, b) { const s = (Pose.size(a) + Pose.size(b)) / 2, h = Pose.mid(a, 7, 8), g = Pose.mid(b, 7, 8); let d = 0; for (const i of [3, 4, 5, 6, 9, 10, 11, 12]) if (V(a, i) > .35 && V(b, i) > .35) d += Math.hypot(X(a, i) - h[0] - X(b, i) + g[0], Y(a, i) - h[1] - Y(b, i) + g[1]) / s; return d; }
async function vao() {
  const id = PR.id; PR.st = "nap"; PR.boqua = false; camT(""); $("cam").classList.remove("doi", "du"); gy("Chuẩn bị"); PR.U = []; PR.sai = 0; PR.tVao = performance.now();
  const pre = PR.b0 >= 4, r = S.sp; v.pause(); seek(pre ? beatT(PR.b0 - 4) - .06 : Math.max(0, beatT(PR.b0) - .02)); try { if (v.seeking) await ev(v, "seeked", 2500); } catch (x) {}
  if (id !== PR.id || !PR.on) return; await audio(); if (id !== PR.id || !PR.on || PR.st !== "nap") return; PR.tVao = performance.now();
  if (pre) return go(); const p = period() / r, t = A.ac ? A.ac.currentTime + .1 : 0; PR.st = "dem"; [5, 6, 7, 8].forEach((n, i) => { sayCount(n, t + i * p); }); let i = 0; const step = () => { if (i < 4) { $("dSo").textContent = 5 + i; $("dSo").classList.add("cb"); i++; later(p * 1000, step); } else go(); }; later(100, step);
}
/* ===== Không theo động tác thì dừng ngay ===== */
const NGUONG = () => S.dung === 2 ? .42 : .34, canh = () => (S.dung || PR.kiem) && PR.cam && !PR.mu && (Eye.ready || Eye.test);
function dungLai(k, loi, giong) {
  if (PR.st !== "run" && PR.st !== "pre") return; v.pause(); PR.st = "nghi"; PR.sai = 0; $("dSo").textContent = ""; PR.ngat[k] = (PR.ngat[k] || 0) + 1; const i = PR.q.indexOf(k); if (i >= 0) PR.qi = i;
  gy(loi, "sua"); const d = speak([giong]); later(Math.max(1500, d * 1000 + 250), runSeg);
}
const dangO = () => PH(Math.max(PR.b0, Math.min(PR.b1 - 1, beatAt(now()))));
/* sai liên tục giữa hai nhịp thì dừng luôn, không đợi hết câu */
function lechLau(b, t, s) { if (PR.kiem || PR.st !== "run" || !canh() || !b || s < beatT(PR.b0 + 1)) { PR.sai = 0; return; } if (b.s >= NGUONG() - .06) { PR.sai = 0; return; } if (!PR.sai) PR.sai = t; const ms = Math.max(900, 1300 * period() / v.playbackRate) * (S.dung === 2 ? 1 : 1.8); if (t - PR.sai > ms) dungLai(dangO(), "Dừng lại: bạn chưa theo động tác", "dung"); }
/* sau mỗi nhịp: sai liền mấy nhịp, hoặc mẫu múa mà người tập đứng yên */
function theoKip() {
  if (PR.kiem) return; if (PR.st !== "run" || !canh()) return; const ngay = S.dung === 2, C = PR.cur.filter(c => c.mau), n = ngay ? 2 : 4, z = C.slice(-n), k = PH(PR.ev - 1), avg = m => { const a = C.slice(-m); return a.length < m ? 1 : a.reduce((x, c) => x + (c.s ?? 0), 0) / m; };
  if (z.length === n && z.every(c => c.dt > 1.5 && c.du < c.dt * .27)) return dungLai(k, "Dừng lại: bạn đang đứng yên, chưa theo động tác", "dung");
  if (z.length === n && z.every(c => (c.s ?? 0) < NGUONG()) || avg(ngay ? 4 : 8) < (ngay ? .54 : .42)) { const f = Pose.digest(C.slice(-4).map(c => ({ c: c.c, fx: c.fx })))[0]; return dungLai(k, "Dừng lại: bạn chưa theo động tác" + (f ? `. ${txt(f.k)}` : ""), "dung"); }
}
async function go() { PR.st = "pre"; v.playbackRate = S.sp; try { v.volume = S.dem === "voice" ? .7 : 1; } catch (e) {} resetSched(v.currentTime); try { await v.play(); } catch (e) { PR.st = "cham"; gy("Bấm nút vàng để bắt đầu"); $("tG").textContent = "Bắt đầu"; } }
function evalCount(i) {
  const r = v.playbackRate, b = beatT(i), tg = L.track.target(b), c = K(i), cell = $("tRow").children[c - 1]; if (c === 1 && i > PR.b0) clearRow();
  const rec = { i, c, s: null, fx: [], lag: null }; PR.cur.push(rec); if (!PR.cam || !tg) return; rec.mau = true; const tr = PR.cur[PR.cur.length - 2], tp = L.track.target(beatT(i - 1)); rec.dt = tp ? diChuyen(tp, tg) : 0;
  const mv = L.ph[PH(i)] && L.ph[PH(i)].mv, W = PR.U.filter(u => u.t > b - .5 * r && u.t < b + .62 * r); let best = null; rec.pf = [];
  for (const u of W) { const m = Pose.match(u.p, tg, mv); rec.pf.push([(u.t - b) / r, m.s]); if (u.t > b - .2 * r && u.t < b + .4 * r && (!best || m.s - m.d / 200 > best.m.s - best.m.d / 200)) best = { m, u }; }
  if (!best) return; rec.bp = best.u.p; const tu = tr && tr.bp || !tr && (PR.U.filter(u => Math.abs(u.t - beatT(i - 1) - .1 * r) < .3 * r)[0] || {}).p; rec.du = tu ? diChuyen(tu, rec.bp) : rec.dt; rec.s = best.m.s; rec.fx = best.m.s < .92 ? Pose.fixes(best.u.p, tg, mv) : []; const pv = L.track.target(beatT(i - 1)); rec.moved = pv ? 1 - Pose.match(pv, tg, mv).s : 0;
  cell.className = rec.s >= .8 ? "g3" : rec.s >= .6 ? "g2" : "g1"; if (K(beatAt(now())) === c) cell.classList.add("on");
  /* thuộc nhịp này: đúng dáng, và có tự di chuyển chứ không đứng yên trúng dáng */
  if (PR.kiem) { rec.thuoc = rec.s >= .6 && (rec.dt < .8 || rec.du > rec.dt * .3); const all = [...Object.values(PR.log).map(a => a[a.length - 1]).filter(R => R.k !== PH(i) && R.nh).flatMap(R => R.nh.map(z => z[1])), ...PR.cur.filter(q => q.mau && PH(q.i) === PH(i)).map(q => !!q.thuoc)]; PR.tong = all.length; PR.dung = all.filter(Boolean).length; cell.className = (rec.thuoc ? "g3" : "g1") + (cell.classList.contains("on") ? " on" : ""); return gy(`Đúng ${PR.dung} trên ${PR.tong} nhịp`); }
  const f = rec.s < .8 && Pose.digest([rec])[0]; if (PR.st === "run") f ? gy(`Nhịp ${c}: ${low(txt(f.k))}`, "sua") : rec.s >= .8 ? gy(`Nhịp ${c}: đúng rồi`, "ok") : 0;
}
const low = s => s ? s[0].toLowerCase() + s.slice(1) : "";
function timing(cs) {
  const g = {}; for (const c of cs) if (c.pf && c.moved > .12) for (const [d, s] of c.pf) { const k = Math.round(d / .08); (g[k] = g[k] || []).push(s); }
  const a = Object.entries(g).filter(([, z]) => z.length >= 3).map(([k, z]) => [k * .08, z.reduce((x, y) => x + y, 0) / z.length]); if (a.length < 6) return null;
  const top = a.reduce((x, y) => y[1] > x[1] ? y : x), mid = a.reduce((x, y) => Math.abs(y[0] - .08) < Math.abs(x[0] - .08) ? y : x); return top[1] - mid[1] > .07 ? top[0] : 0;
}
function closePhrase(k) {
  const ok = PR.cur.filter(c => PH(c.i) === k && c.s !== null), lag = ok.length >= 4 ? timing(ok) : null, fx = Pose.digest(ok); const s = ok.length >= 4 ? ok.reduce((a, c) => a + c.s, 0) / ok.length * (1 - Math.max(0, Math.abs((lag || 0) - .06) - .18) * .7) : null;
  const R = { k, s, fx, lag }; if (PR.kiem) R.nh = PR.cur.filter(c => PH(c.i) === k && c.mau).map(c => [c.c, !!c.thuoc]); (PR.log[k] = PR.log[k] || []).push(R); if (s !== null && !PR.kiem) { L.best = L.best || {}; if (!(L.best[k] > s)) { L.best[k] = s; keepLesson(); } $("diem").textContent = pct(s); } return R;
}
const late = R => R.lag !== null && R.lag >= .3, early = R => R.lag !== null && R.lag <= -.22;
function advise(R) {
  if (!L.ph[R.k].mau) return ["", "Đoạn này máy không thấy rõ người mẫu, bạn nhảy theo video nhé", []];
  if (R.s === null) return ["", "Chưa thấy rõ bạn trong khung hình, lùi xa thêm một chút", ["back"]];
  if (late(R)) return ["sua", `${pct(R.s)}. ${txt("late")}`, ["late"]]; if (early(R)) return ["sua", `${pct(R.s)}. ${txt("early")}`, ["early"]];
  const f = R.fx[0]; if (f && R.s < .86 && f.v > .35) return ["sua", `${pct(R.s)}. ${txt(f.k)} ở nhịp ${f.at.sort((a, b) => a - b).slice(0, 4).join(", ")}`, [f.k]];
  return ["ok", `${pct(R.s)}. ${R.s > .85 ? "Đẹp lắm" : "Đúng rồi, giữ nhịp nhé"}`, [R.s > .85 ? "good2" : "good3"]];
}
function pass() { /* chạy đều 25ms: đặt tiếng đếm, chấm từng nhịp, chuyển đoạn */
  pump(); if (!PR.on && stopAt !== null && !v.paused && now() >= stopAt) { v.pause(); stopAt = null; } if (!PR.on || PR.paused) return; if (PR.next && performance.now() >= PR.next.at) { const f = PR.next.f; PR.next = null; f(); return; }
  if (PR.st === "cho") { const t = performance.now(); if (t > PR.nhac) { PR.nhac = t + 8000; speak([PR.loiK]); } return; }
  if (PR.st === "ket") { if (v.ended || now() >= v.duration - .12) endSeg(); return; }
  if (PR.st !== "pre" && PR.st !== "run") return; const t = now(), r = v.playbackRate; if (PR.st === "pre" && t >= beatT(PR.b0) - .05) { PR.st = "run"; gy(PR.kiem ? "Bắt đầu, nhảy theo trí nhớ" : PR.cam ? "Nhảy theo hình mẫu" : "Nhảy theo hình mẫu và nhịp đếm"); }
  if (canh() && performance.now() - Math.max(CAM.at, PR.tVao) > 1300) return dungLai(PR.st === "pre" ? PR.k : dangO(), "Dừng lại: không thấy bạn trong khung hình", "back");
  while (PR.ev < PR.b1 && t >= beatT(PR.ev) + .46 * r) { evalCount(PR.ev); PR.ev++; theoKip(); if (PR.st !== "run" && PR.st !== "pre") return; const k = PH(PR.ev - 1); if (PR.kieu === "lien" && K(PR.ev - 1) === 8 && PR.ev < PR.b1) { const R = closePhrase(k); $("tP").textContent = `Đoạn ${k + 2} trên ${L.ph.length}`; if (PR.cam && !PR.mu && !PR.kiem) { const [c, m, s] = advise(R); gy(m, c); if (S.gop && c !== "ok") { PR.duck = PR.ev + 3; speak(s); } } } }
  if (PR.ev >= PR.b1 || v.ended) { while (PR.ev < PR.b1) { evalCount(PR.ev); PR.ev++; } endSeg(); }
}
const hetBai = () => PR.q[PR.q.length - 1] >= L.ph.length - 1; /* chỉ báo xong bài khi đã tới đoạn cuối của bài */
function endSeg() {
  /* đoạn cuối của bài: để nhạc chạy cho hết rồi mới dừng */
  if (PR.st !== "ket" && PR.kieu === "lien" && PR.ke >= L.ph.length && !v.ended && v.duration - now() < 15 && v.duration - now() > .15) { PR.st = "ket"; $("dSo").textContent = ""; return; }
  v.pause(); PR.st = "nghi"; $("dSo").textContent = ""; const R = closePhrase(PH(PR.b1 - 1)); const lien = PR.kieu === "lien", good = PR.cam && R.s !== null && R.s >= .8 && !late(R) && !early(R), again = !lien && !good && PR.rep < S.lap && L.ph[R.k].mau && !L.ph[R.k].idle;
  const nq = lien ? PR.q.findIndex(k => k >= PR.ke) : PR.qi + 1, end = !again && (nq < 0 || nq >= PR.q.length); let [c, m, s] = PR.kiem ? ["", "Xong bài, đang tính điểm", []] : PR.cam && !PR.mu ? advise(R) : ["", again ? `Xong lần ${PR.rep} trên ${S.lap}` : "Xong đoạn này", []];
  gy(m, c); const d = speak([...s, again ? "again" : end ? (hetBai() ? "done" : "part") : good ? "next" : null]); later(Math.max(PR.cam && !PR.mu ? 2100 : 900, d * 1000 + 350), () => { if (again) PR.rep++; else if (end) return result(); else { PR.qi = nq; PR.rep = 1; } runSeg(); });
}
function jump(d) { if (!$("kq").hidden || PR.st === "mo" || PR.st === "tai") return; let i = PR.qi; if (PR.kieu === "lien" && PR.st === "run") i = Math.max(i, PR.q.indexOf(PH(beatAt(now())))); const n = i + d; if (n >= PR.q.length) return result(); PR.qi = Math.max(0, n); PR.rep = 1; unpause(); PR.next = null; runSeg(); }
function unpause() { PR.paused = false; $("tG").textContent = "Tạm dừng"; }
function pause(on) { if (!PR.on || PR.paused === on || !["pre", "run", "nghi", "dem", "ket", "cho"].includes(PR.st)) return; if (on) { PR.paused = true; PR.left = PR.next ? PR.next.at - performance.now() : 0; v.pause(); $("tG").textContent = "Tập tiếp"; } else { unpause(); if (PR.next) PR.next.at = performance.now() + PR.left; if ((PR.st === "pre" || PR.st === "run") && PR.cam && !PR.mu) { const i = PR.q.indexOf(PR.st === "pre" ? PR.k : dangO()); if (i >= 0) PR.qi = i; audio(); runSeg(); } else if (PR.st === "cho") { PR.t0 = performance.now(); PR.giu = 0; } else if (PR.st === "pre" || PR.st === "run" || PR.st === "ket") { audio(); v.play().catch(() => {}); } } }
$("tG").onclick = () => { if (PR.st === "cham") { $("tG").textContent = "Tạm dừng"; audio(); go(); } else pause(!PR.paused); }; $("tL").onclick = () => jump(-1); $("tN").onclick = () => jump(1); $("tX").onclick = stopPractice;
function stopPractice() { PR.on = false; PR.st = ""; PR.next = null; PR.b0 = PR.b1 = null; PR.duck = 0; $("cam").classList.remove("doi", "du"); camT(""); v.pause(); try { v.volume = 1; } catch (e) {} camOff(); try { lock && lock.release(); } catch (e) {} lock = null; $("home").append($("stage")); $("tap").hidden = true; document.body.classList.remove("dangtap"); dirty = true; board(); scrollTo(0, PR.y || 0); }
/* chấm thuộc bài: tính theo số nhịp nhớ đúng */
function ketKiem() {
  v.pause(); camOff(); $("cam").classList.remove("doi", "du"); camT(""); PR.st = "kq"; const q = $("kq"), R = Object.keys(PR.log).map(Number).sort((a, b) => a - b).map(k => PR.log[k][PR.log[k].length - 1]).filter(r => r.nh && r.nh.length), n = R.reduce((a, r) => a + r.nh.length, 0), d = R.reduce((a, r) => a + r.nh.filter(z => z[1]).length, 0), p = n ? d / n : 0, quen = R.map(r => [r.k, r.nh.filter(z => !z[1]).map(z => z[0])]).filter(z => z[1].length), het = R.length && R[R.length - 1].k >= L.ph.length - 1;
  if (het && !PR.daNhac) { L.thuoc = p; keepLesson(); $("thuoc").textContent = `Lần kiểm tra gần nhất: thuộc ${pct(p)}`; }
  const h = !n ? "Chưa chấm được" : p >= .9 ? "Bạn đã thuộc bài, " + pct(p) : p >= .6 ? "Bạn gần thuộc bài, " + pct(p) : "Bạn chưa thuộc bài, " + pct(p), y = quen.length ? quen.reduce((a, b) => b[1].length > a[1].length ? b : a) : null;
  q.innerHTML = `<div class="w"><h2>${h}</h2><p style="font-size:19px">${n ? `Nhớ đúng ${d} trên ${n} nhịp${PR.daNhac ? ", có bật nhắc bài" : ""}${het ? "" : ", chưa nhảy hết bài"}.` : "Camera chưa thấy rõ bạn. Lùi xa cho thấy cả đầu và bàn chân rồi kiểm tra lại."}</p>${R.length ? `<div class="cot">${R.map(r => { const a = r.nh.filter(z => z[1]).length / r.nh.length; return `<div class="${a < .7 ? "y" : ""}">Đoạn ${r.k + 1}<b><i style="width:${pct(a)}"></i></b><span>${pct(a)}</span></div>`; }).join("")}</div>` : ""}${quen.length ? `<h3 style="font-size:24px">Chỗ bạn quên</h3><ol>${quen.map(z => `<li>Đoạn ${z[0] + 1}, nhịp ${z[1].join(", ")}</li>`).join("")}</ol>` : ""}<div class="dk" id="kqB"></div></div>`;
  const add = (t, c, f) => { const b = document.createElement("button"); b.textContent = t; b.className = c; b.onclick = f; $("kqB").append(b); }; if (y) add(`Ôn lại đoạn ${y[0] + 1}`, "vang", () => { stopPractice(); practice(true, { kieu: "doan", q: [y[0]] }); }); add("Kiểm tra lại", y ? "" : "vang", () => { stopPractice(); $("kiem").click(); }); add("Về bài mẫu", "", stopPractice); q.hidden = false; q.scrollTop = 0;
}
function result() {
  if (PR.kiem) return ketKiem();
  v.pause(); camOff(); $("cam").classList.remove("doi", "du"); camT(""); PR.st = "kq"; const ks = Object.keys(PR.log).map(Number).sort((a, b) => a - b), last = ks.map(k => PR.log[k].filter(r => r.s !== null).pop()).filter(Boolean), all = last.length ? last.reduce((s, r) => s + r.s, 0) / last.length : null, q = $("kq");
  const m = {}; for (const r of last) for (const f of r.fx) { const z = m[f.k] = m[f.k] || { k: f.k, v: 0, d: [] }; z.v += f.v; z.d.push(`đoạn ${r.k + 1} nhịp ${f.at.sort((a, b) => a - b).join(", ")}`); } const top = Object.values(m).sort((a, b) => b.v - a.v).filter(f => f.v > .5).slice(0, 4), tm = [[late, "Vào chậm hơn nhạc"], [early, "Vào sớm hơn nhạc"]].map(([f, n]) => [n, last.filter(f).map(r => r.k + 1)]).filter(z => z[1].length), ng = Object.entries(PR.ngat), weak = last.length ? last.reduce((a, b) => b.s < a.s ? b : a) : null;
  q.innerHTML = `<div class="w"><h2>${ks.length && ks[ks.length - 1] < L.ph.length - 1 ? `Xong tới đoạn ${ks[ks.length - 1] + 1} trên ${L.ph.length}` + (all === null ? "" : ", khớp " + pct(all)) : all === null ? "Xong cả bài" : all > .85 ? "Rất khớp với bài mẫu, " + pct(all) : all > .7 ? "Khá khớp với bài mẫu, " + pct(all) : "Khớp " + pct(all) + " với bài mẫu"}</h2>${last.length ? `<div class="cot">${last.map(r => `<div class="${r.s < .7 ? "y" : ""}">Đoạn ${r.k + 1}<b><i style="width:${pct(r.s)}"></i></b><span>${pct(r.s)}</span></div>`).join("")}</div>` : `<p>${PR.cam ? "Camera chưa thấy rõ bạn nên chưa chấm được. Lần sau lùi xa để thấy cả đầu và bàn chân." : "Bật camera ở lần tập sau để app chấm và góp ý động tác."}</p>`}${top.length + tm.length + ng.length ? `<h3 style="font-size:24px">Cần chỉnh</h3><ol>${ng.length ? `<li>Phải dừng giữa chừng: ${ng.map(([k, n]) => `đoạn ${+k + 1} (${n} lần)`).join(", ")}</li>` : ""}${tm.map(z => `<li>${z[0]}: đoạn ${z[1].join(", ")}</li>`).join("")}${top.map(f => `<li>${esc(txt(f.k))}: ${f.d.join("; ")}</li>`).join("")}</ol>` : ""}<div class="dk" id="kqB"></div></div>`;
  const add = (t, c, f) => { const b = document.createElement("button"); b.textContent = t; b.className = c; b.onclick = f; $("kqB").append(b); };
  const cuoi = ks.length ? ks[ks.length - 1] : -1, tiep = cuoi + 1 < L.ph.length && ks.length, o = PR.o, kd = PR.kieu; if (tiep) add(`Tập tiếp đoạn ${cuoi + 2}`, "vang", () => { const c = PR.cam; stopPractice(); practice(c, { kieu: kd, q: tuDoan(cuoi + 1) }); });
  if (weak && weak.s < .85) { const sp = S.sp > .75 ? .75 : .5; add(`Tập lại đoạn ${weak.k + 1}, tốc độ ${pct(sp)}`, tiep ? "" : "vang", () => { const c = PR.cam; stopPractice(); setSpeed(sp); practice(c, { kieu: "doan", q: [weak.k] }); }); } add("Tập lại từ đầu", tiep || weak && weak.s < .85 ? "" : "vang", () => { const c = PR.cam; stopPractice(); practice(c, o); }); add("Về bài mẫu", "", stopPractice); q.hidden = false; q.scrollTop = 0;
}
addEventListener("visibilitychange", () => { if (document.hidden) { if (PR.on) pause(true); else v.pause(); } });
addEventListener("keydown", e => { if (!PR.on) return; if (e.key === "Escape") stopPractice(); else if (e.key === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); pause(!PR.paused); } });

addEventListener("pointerdown", () => { if (!KHUNG) Eye.load().catch(() => {}); }, { once: true });
syncSegs(); openLesson(demoL()); loadList(); setInterval(pass, 25); requestAnimationFrame(frame);
window.TapMua = { dungLai, PR, CAM, S, get L() { return L; }, get Q() { return Q; }, now, A, beatT };
}
