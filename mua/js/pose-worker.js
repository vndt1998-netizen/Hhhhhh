"use strict";
/* Nhận dáng người. Bình thường chạy ở luồng riêng để hình, nhạc và tiếng đếm không phải chờ.
   Máy nào không cho chạy riêng thì eye.js gọi thẳng PoseEngine trong trang. */
function PoseEngine(post, inPage, base) {
  const J = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], TOTAL = 17128041, at = p => new URL("mp/" + p, base).href;
  let lib = null, wasm = null, model = null, lm = null, mode = "", bad = 0, ts = 0; const got = [0, 0]; let shown = -1;
  async function pull(p, i) {
    const r = await fetch(at(p)); if (!r.ok) throw new Error("tải " + p + " lỗi " + r.status); if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
    const rd = r.body.getReader(), a = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; a.push(value); n += value.length; got[i] = n; const f = Math.min(.99, (got[0] + got[1]) / TOTAL); if (f > shown + .02) { shown = f; post({ progress: f }); } }
    const o = new Uint8Array(n); let k = 0; for (const c of a) { o.set(c, k); k += c.length; } return o;
  }
  const cvs = (w, h) => inPage ? Object.assign(document.createElement("canvas"), { width: w, height: h }) : new OffscreenCanvas(w, h);
  async function make(d) {
    self.Module = { wasmBinary: wasm }; const m = await lib.PoseLandmarker.createFromOptions({ wasmLoaderPath: at("vision_wasm_internal.js"), wasmBinaryPath: at("vision_wasm_internal.wasm") }, { baseOptions: { modelAssetBuffer: model.slice(), delegate: d }, runningMode: "VIDEO", numPoses: 1, canvas: cvs(1, 1) });
    let ms = 0; for (let i = 0; i < 4; i++) { const c = cvs(240, 320); c.getContext("2d").fillRect(0, 0, 240, 320); const f = inPage ? c : c.transferToImageBitmap(), t = performance.now(); m.detectForVideo(f, ts = Math.max(ts + 1, t)); if (i) ms += (performance.now() - t) / 3; if (f.close) f.close(); }
    return { m, ms, d };
  }
  const dung = k => { if (lm && lm !== k.m) try { lm.close(); } catch (e) {} lm = k.m; mode = k.d; return k.ms; };
  async function init(want) {
    let js; [lib, wasm, js] = await Promise.all([import(at("vision_bundle.mjs")), pull("vision_wasm_internal.wasm", 0), pull("pose_model.json", 1)]);
    /* mô hình pose_landmarker_lite.task của MediaPipe, ghi dạng base64 */
    const part = JSON.parse(new TextDecoder().decode(js)).map(b => Uint8Array.from(atob(b), c => c.charCodeAt(0))); js = null; model = new Uint8Array(part.reduce((n, a) => n + a.length, 0)); part.reduce((o, a) => (model.set(a, o), o + a.length), 0);
    let k; if (want === "CPU") k = await make("CPU"); else { try { k = await make("GPU"); } catch (e) { k = await make("CPU"); } }
    /* chip đồ họa quá chậm thì thử bộ xử lý chính, giữ bên nào nhanh hơn */
    if (k.d === "GPU" && k.ms > 110) try { const c = await make("CPU"), [a, b] = c.ms < k.ms ? [c, k] : [k, c]; try { b.m.close(); } catch (e) {} k = a; } catch (e) {}
    const ms = dung(k);
    post({ ready: mode, ms });
  }
  return async d => {
    if (d.stop) { if (lm) try { lm.close(); } catch (e) {} lm = null; return; }
    if (d.init) return init(d.init).catch(e => post({ fail: String(e && e.message || e).slice(0, 140) })); if (!d.frame) return;
    const t = performance.now(); let o = null;
    try { const r = lm.detectForVideo(d.frame, ts = Math.max(ts + 1, t)), q = r.landmarks && r.landmarks[0]; bad = 0; if (q) { o = new Float32Array(39); J.forEach((j, i) => { o[i * 3] = q[j].x; o[i * 3 + 1] = q[j].y; o[i * 3 + 2] = q[j].visibility ?? 1; }); } } catch (e) { bad++; }
    if (d.frame.close) d.frame.close(); post({ id: d.id, pose: o, ms: performance.now() - t }, o ? [o.buffer] : []);
    if (bad >= 4 && mode === "GPU") { bad = 0; try { dung(await make("CPU")); } catch (e) { post({ fail: String(e) }); } }
  };
}
if (typeof importScripts === "function") { const run = PoseEngine((m, t) => postMessage(m, t || []), false, new URL("../", self.location.href)); onmessage = e => run(e.data); }
