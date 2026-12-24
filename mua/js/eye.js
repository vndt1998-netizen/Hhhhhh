"use strict";
/* Cầu nối tới bộ nhận dáng: gửi từng khung hình nhỏ, chờ xong mới gửi khung tiếp nên không bị dồn. */
const Eye = (() => {
  const MAX = 320, small = document.createElement("canvas"), sx = small.getContext("2d", { alpha: false }), base = document.baseURI;
  let w = null, ready = false, inPage = false, tries = 0, p = null, ok, no, cb = () => {}, id = 0, job = null;
  const E = { ms: 40, mode: "", get ready() { return ready; }, get where() { return inPage ? "trang" : "riêng"; }, load, look, test: null };
  function local() {
    const o = { onmessage: null, dead: false, q: [], run: null, terminate() { this.dead = true; if (this.run) this.run({ stop: 1 }); }, postMessage(d) { this.run ? this.run(d) : this.q.push(d); } };
    const go = () => { if (o.dead) return; o.run = PoseEngine(m => setTimeout(() => { if (!o.dead) o.onmessage({ data: m }); }), true, base); o.q.splice(0).forEach(o.run); };
    if (typeof PoseEngine === "function") setTimeout(go); else { const s = document.createElement("script"); s.src = new URL("js/pose-worker.js?v=8", base).href; s.onload = go; s.onerror = () => o.onmessage({ data: { fail: "không tải được phần nhận dáng" } }); document.head.append(s); }
    return o;
  }
  function start(d) {
    ready = false; let me; try { me = w = inPage ? local() : new Worker(new URL("js/pose-worker.js?v=8", base).href); } catch (e) { return fail(e && e.message); }
    me.onerror = e => { if (e.preventDefault) e.preventDefault(); if (me === w && !ready) fail(e.message); };
    let hen = 0; const cho = () => { clearTimeout(hen); hen = setTimeout(() => { if (me === w && !ready) fail("tải quá lâu"); }, 45000); }; cho();
    me.onmessage = e => { if (me !== w) return; const m = e.data; if (m.progress) { cho(); cb(m.progress); } else if (m.ready) { ready = true; E.mode = m.ready; E.ms = m.ms; ok(); } else if (m.fail) fail(m.fail); else if (job && m.id === job.id) { const j = job; job = null; clearTimeout(j.T); E.ms = E.ms * .8 + m.ms * .2; j.r(m.pose); } };
    me.postMessage({ init: d });
  }
  function fail(why) {
    if (w) w.terminate(); w = null; const was = ready; ready = false; if (job) { clearTimeout(job.T); job.r(null); job = null; } if (was) { p = null; load().catch(() => {}); return; }
    if (tries < 2) { tries++; inPage = true; setTimeout(() => start(tries > 1 ? "CPU" : "GPU"), 150); } else { p = null; tries = 0; no(new Error(why || "không chạy được phần nhận dáng")); }
  }
  function load(f) { if (f) cb = f; if (E.test || ready) return Promise.resolve(); if (!p) { p = new Promise((a, b) => { ok = a; no = b; }); start("GPU"); } return p; }
  /* trả về 13 khớp (x đã nhân tỉ lệ khung hình), hoặc null nếu không thấy người */
  async function look(el) {
    const W = el.videoWidth, H = el.videoHeight; if (!W || job) return null; const fix = q => { if (!q) return null; const a = W / H; for (let i = 0; i < 39; i += 3) q[i] *= a; return q; };
    if (E.test) return fix(E.test(el)); if (!ready) { load().catch(() => {}); return null; }
    const k = Math.min(1, MAX / Math.max(W, H)), sw = Math.round(W * k), sh = Math.round(H * k); if (small.width !== sw || small.height !== sh) { small.width = sw; small.height = sh; }
    const j = job = { id: ++id, r: null, T: 0 }, out = new Promise(r => { j.r = r; }); j.T = setTimeout(() => { if (job === j) fail("quá lâu không trả lời"); }, 8000);
    try { sx.drawImage(el, 0, 0, sw, sh); const b = await createImageBitmap(small); if (job !== j || !w) { b.close(); return null; } w.postMessage({ frame: b, id: j.id }, [b]); } catch (e) { clearTimeout(j.T); if (job === j) job = null; return null; }
    return fix(await out);
  }
  return E;
})();
