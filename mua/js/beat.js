/* Phân tích nhịp: nhận âm thanh mono, trả về các phách và vị trí nhịp 1.
   Không phụ thuộc thư viện, chạy hoàn toàn trên máy người dùng. */
(function (root) {
"use strict";

function fftMag(re, im, n, cos, sin, rev) {
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { const a = re[i]; re[i] = re[j]; re[j] = a; } }
  im.fill(0);
  for (let s = 2; s <= n; s <<= 1) {
    const h = s >> 1, st = n / s;
    for (let i = 0; i < n; i += s) for (let k = 0, w = 0; k < h; k++, w += st) {
      const a = i + k, b = a + h, xr = re[b] * cos[w] - im[b] * sin[w], xi = re[b] * sin[w] + im[b] * cos[w];
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
}

/* Độ "nảy" của âm thanh theo thời gian: toàn dải, dải trầm, và độ đổi hòa âm */
function onset(x, sr) {
  const n = 1024, hop = Math.round(sr / 86), F = Math.max(1, Math.floor((x.length - n) / hop));
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint16Array(n), win = new Float32Array(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  const bits = Math.log2(n);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n); }
  const B = 26, edge = [];
  for (let i = 0; i <= B; i++) edge.push(Math.max(i + 1, Math.round(40 * Math.pow(9000 / 40, i / B) / sr * n)));
  const flux = new Float32Array(F), low = new Float32Array(F), chroma = new Float32Array(F * 12);
  const pc = new Int8Array(n / 2).fill(-1);
  for (let k = 1; k < n / 2; k++) { const f = k * sr / n; if (f > 110 && f < 2000) pc[k] = ((Math.round(12 * Math.log2(f / 440)) % 12) + 12) % 12; }
  const re = new Float32Array(n), im = new Float32Array(n), prev = new Float32Array(B);
  for (let t = 0; t < F; t++) {
    const o = t * hop; for (let i = 0; i < n; i++) re[i] = x[o + i] * win[i];
    fftMag(re, im, n, cos, sin, rev);
    let sum = 0, lo = 0;
    for (let b = 0; b < B; b++) {
      let e = 0; for (let k = edge[b]; k < edge[b + 1]; k++) e += re[k] * re[k] + im[k] * im[k];
      const v = Math.log(1 + 60 * Math.sqrt(e / Math.max(1, edge[b + 1] - edge[b])));
      const d = v - prev[b]; if (t && d > 0) { sum += d; if (b < 7) lo += d; } prev[b] = v;
    }
    flux[t] = sum; low[t] = lo;
    for (let k = 1; k < n / 2; k++) if (pc[k] >= 0) chroma[t * 12 + pc[k]] += Math.sqrt(re[k] * re[k] + im[k] * im[k]);
  }
  return { flux: whiten(flux), low: whiten(low), chroma, fps: sr / hop, off: n / 2 / sr, F };
}
function whiten(a) {
  const n = a.length, w = 43, o = new Float32Array(n); let s = 0, c = 0;
  const p = new Float64Array(n + 1); for (let i = 0; i < n; i++) p[i + 1] = p[i] + a[i];
  for (let i = 0; i < n; i++) { const l = Math.max(0, i - w), r = Math.min(n, i + w); o[i] = Math.max(0, a[i] - (p[r] - p[l]) / (r - l)); s += o[i] * o[i]; c++; }
  const k = 1 / (Math.sqrt(s / c) || 1); for (let i = 0; i < n; i++) o[i] *= k; return o;
}
const at = (a, x) => { const i = Math.floor(x); if (i < 0 || i + 1 >= a.length) return 0; const f = x - i; return a[i] * (1 - f) + a[i + 1] * f; };
const peak = (a, x) => Math.max(at(a, x - 1.5), at(a, x), at(a, x + 1.5));

/* Tốc độ: tự tương quan, ưu tiên khoảng người ta hay đếm nhịp múa */
function tempo(env, fps) {
  const n = env.length, L0 = Math.floor(fps * 60 / 190), L1 = Math.ceil(fps * 60 / 55), M = Math.min(n - 1, L1 * 4), ac = new Float64Array(M + 2);
  for (let l = 1; l <= M; l++) { let s = 0; for (let i = l; i < n; i++) s += env[i] * env[i - l]; ac[l] = s / (n - l); }
  const g = x => at(ac, x), c = [];
  for (let l = L0; l <= L1; l += .25) {
    const bpm = 60 * fps / l, pr = Math.exp(-.5 * Math.pow(Math.log2(bpm / 108) / .62, 2));
    let s = g(l), w = 1; for (const [m, k] of [[2, .8], [3, .4], [4, .6]]) if (l * m <= M) { s += k * g(l * m); w += k; }
    c.push([s / w * pr, l]);
  }
  c.sort((a, b) => b[0] - a[0]); return c[0][1];
}

/* Dò phách bằng quy hoạch động */
function track(env, P) {
  const n = env.length, D = new Float64Array(n), B = new Int32Array(n).fill(-1), a = Math.round(P * .55), b = Math.round(P * 1.8);
  for (let i = 0; i < n; i++) {
    let best = 0, bi = -1;
    for (let j = i - b; j <= i - a; j++) if (j >= 0) { const r = Math.log((i - j) / P), s = D[j] - 320 * r * r / 8; if (bi < 0 || s > best) { best = s; bi = j; } }
    D[i] = env[i] + (bi < 0 ? 0 : Math.max(0, best)); B[i] = best > 0 ? bi : -1;
  }
  let e = n - 1; for (let i = Math.max(0, n - Math.round(P * 1.5)); i < n; i++) if (D[i] > D[e]) e = i;
  const o = []; for (let i = e; i >= 0; i = B[i]) o.push(i); return o.reverse();
}

/* Nếu nhạc giữ tốc độ đều thì ép về lưới đều, nhịp đếm sẽ vững hơn */
function grid(env, P, beats) {
  const n = env.length; let best = [-1, P, 0];
  const score = (p, o) => { let s = 0, c = 0; for (let x = o; x < n; x += p) { s += peak(env, x); c++; } return s / c; };
  const span = Math.min(.03, 1.5 * P / n + .004);
  for (let p = P * (1 - span); p <= P * (1 + span); p += P * Math.max(.0002, .12 / n)) for (let o = 0; o < p; o += 1.5) { const s = score(p, o); if (s > best[0]) best = [s, p, o]; }
  let [, p, o] = best;
  for (let it = 0; it < 2; it++) for (const dp of [-.0002, -.0001, 0, .0001, .0002]) for (let d = -2; d <= 2; d += .5) { const q = p * (1 + dp), s = score(q, o + d); if (o + d >= 0 && s > best[0]) best = [s, q, o + d]; }
  [, p, o] = best;
  const dp = beats.reduce((s, i) => s + peak(env, i), 0) / Math.max(1, beats.length);
  let hit = 0; for (const x of beats) { const r = ((x - o) / p) % 1, d = Math.min(Math.abs(r), Math.abs(1 - Math.abs(r))) * p; if (d < 4.5) hit++; }
  return { p, o, ok: best[0] > dp * .72 || hit > beats.length * .8 };
}

function analyze(x, sr) {
  const dur = x.length / sr, O = onset(x, sr), env = new Float32Array(O.F);
  for (let i = 0; i < O.F; i++) env[i] = O.flux[i] + .6 * O.low[i];
  let e = 0; for (let i = 0; i < x.length; i += 97) e += x[i] * x[i];
  if (O.F < O.fps * 3 || e / (x.length / 97) < 1e-7) return null;
  const P = tempo(env, O.fps), bs = track(env, P), G = grid(env, P, bs), toS = i => i / O.fps + O.off;
  let beats = [];
  if (G.ok) for (let i = G.o; i < O.F + G.p; i += G.p) beats.push(toS(i)); else beats = bs.map(toS);
  beats = beats.filter(t => t <= dur);
  return { bpm: 60 / median(diffs(beats)), beats, steady: G.ok, one: firstOne(beats, O), dur };
}
const diffs = a => a.slice(1).map((v, i) => v - a[i]);
const median = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] || .6; };

/* Đoán nhịp 1: tiếng trầm và chỗ đổi hợp âm thường rơi vào đầu câu 8 */
function firstOne(beats, O) {
  const fr = beats.map(t => (t - O.off) * O.fps), C = fr.map((f, i) => {
    const v = new Float32Array(12), a = Math.max(0, Math.round(f)), b = Math.min(O.F, Math.round(fr[i + 1] ?? f + 40)); let s = 0;
    for (let t = a; t < b; t++) for (let k = 0; k < 12; k++) v[k] += O.chroma[t * 12 + k];
    for (const q of v) s += q * q; s = Math.sqrt(s) || 1; return v.map(q => q / s);
  });
  const nov = C.map((c, i) => { if (!i) return 0; let s = 0; for (let k = 0; k < 12; k++) s += c[k] * C[i - 1][k]; return 1 - s; });
  const lo = fr.map(f => Math.max(peak(O.low, f), 0)), en = fr.map((f, i) => { let s = 0, c = 0; for (let t = Math.max(0, Math.round(f)); t < Math.min(O.F, Math.round(f + 40)); t++) { s += O.flux[t]; c++; } return c ? s / c : 0; });
  const nrm = a => { const m = a.reduce((s, v) => s + v, 0) / a.length || 1; return a.map(v => Math.min(4, v / m)); }, N = nrm(nov), W = nrm(lo);
  const jump = en.map((v, i) => { const a = en.slice(Math.max(0, i - 4), i), b = en.slice(i, i + 4), m = z => z.length ? z.reduce((s, q) => s + q, 0) / z.length : 0; return a.length < 4 ? 0 : Math.max(0, m(b) - m(a)); }), Jp = nrm(jump);
  const sc = m => Array.from({ length: m }, (_, p) => { let s = 0, c = 0; for (let i = p; i < beats.length; i += m) { s += 1.2 * N[i] + .6 * W[i] + .5 * Jp[i]; c++; } return c ? s / c : 0; });
  const s4 = sc(4), s8 = sc(8), p4 = s4.indexOf(Math.max(...s4));
  if (Math.abs(s8[p4] - s8[p4 + 4]) < .12 * (s8[p4] + s8[p4 + 4])) return p4;
  return s8[p4] >= s8[p4 + 4] ? p4 : p4 + 4;
}

/* Gõ nhịp bằng tay: dựng lưới đều từ các lần gõ */
function fromTaps(taps, dur) {
  if (taps.length < 4) return null;
  const n = taps.length, mx = (n - 1) / 2, my = taps.reduce((s, t) => s + t, 0) / n;
  let a = 0, b = 0; taps.forEach((t, i) => { a += (i - mx) * (t - my); b += (i - mx) ** 2; });
  const p = a / b, o = my - p * mx; if (!(p > .2 && p < 2)) return null;
  const k = Math.floor(o / p), beats = []; for (let t = o - k * p; t <= dur; t += p) beats.push(t);
  return { bpm: 60 / p, beats, one: ((k % 8) + 8) % 8, steady: true, dur };
}
/* ===== Đếm theo động tác =====
   Khi múa, tay chân đi nhanh giữa hai nhịp và dừng hoặc đổi hướng đúng nhịp. Tìm các điểm dừng đó để đếm. */
const FPS = 86, GR = [[5, 1], [6, 1], [3, .6], [4, .6], [11, 1], [12, 1], [9, .6], [10, .6], [0, .5], [7, .8], [8, .8]];
function motionEnv(T, F, dur) {
  const n = Math.floor(dur * FPS), m = T.length; if (m < 12 || n < FPS * 2) return null; const sz = [];
  for (let i = 0; i < m; i += 3) { const o = i * 39, q = k => F[o + k]; sz.push(Math.max(Math.hypot((q(3) + q(6) - q(21) - q(24)) / 2, (q(4) + q(7) - q(22) - q(25)) / 2), Math.abs(q(3) - q(6)))); }
  const S = median(sz) || .2, env = new Float32Array(n), all = new Float32Array(n), G = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(k => Math.exp(-.5 * (k / 2.6) ** 2)), W = 4;
  for (const [j, w] of GR) {
    const x = new Float32Array(n), y = new Float32Array(n), g = new Uint8Array(n); let k = 0;
    for (let i = 0; i < n; i++) { const t = i / FPS; while (k + 1 < m - 1 && T[k + 1] <= t) k++; const a = T[k], b = T[k + 1], f = Math.max(0, Math.min(1, (t - a) / (b - a || 1))), o = k * 39 + j * 3, z = o + 39; x[i] = F[o] * (1 - f) + F[z] * f; y[i] = F[o + 1] * (1 - f) + F[z + 1] * f; g[i] = b - a < .5 && t >= T[0] && t <= T[m - 1] && Math.min(F[o + 2], F[z + 2]) > .4 ? 1 : 0; }
    const v = new Float32Array(n), u = new Float32Array(n); for (let i = W; i < n - W; i++) if (g[i - W] && g[i + W]) v[i] = Math.hypot(x[i + W] - x[i - W], y[i + W] - y[i - W]) / (2 * W / FPS) / S;
    let r = 0; for (let i = 0; i < n; i++) { r += v[i] - (i >= 9 ? v[i - 9] : 0); u[Math.max(0, i - 4)] = r / 9; all[i] += v[i] * w; }
    let top = 0; for (let i = 1; i < n - 1; i++) { top = Math.max(top, u[i]); if (u[i] <= u[i - 1] && u[i] < u[i + 1] && top - u[i] > .55) { const d = Math.min(3, top - u[i]) * w; let h = i; const lim = u[i] + .16 * (top - u[i]); while (h > 1 && u[h - 1] < lim && i - h < 60) h--; /* lúc vừa tới dáng, không phải giữa lúc giữ dáng */ G.forEach((q, z) => { const e = h + z - 5; if (e >= 0 && e < n) env[e] += d * q; }); top = u[i]; } }
  }
  let e = 0; for (const q of env) e += q * q; const k = 1 / (Math.sqrt(e / n) || 1); let hits = 0; for (let i = 0; i < n; i++) env[i] *= k; for (let i = 1; i < n - 1; i++) if (env[i] > .8 && env[i] >= env[i - 1] && env[i] > env[i + 1]) hits++;
  /* lúc bắt đầu múa: từ đây chuyển động lớn và kéo dài, bỏ qua nhún nhẹ lúc nhạc dạo */
  const sum = new Float32Array(n), w1 = Math.round(FPS * .9); let q0 = 0; for (let i = n - 1; i >= 0; i--) { q0 += all[i] - (i + w1 < n ? all[i + w1] : 0); sum[i] = q0 / w1; }
  const mid = Array.from(sum).sort((a, b) => a - b)[Math.floor(n * .6)] || 0; let st = 0; while (st < n - 1 && sum[st] < mid * .5) st++; const cut = mid * .5; while (st < n - 1 && all[st] < cut) st++;
  return { env, all, hits, start: st / FPS, fps: FPS, n, dur };
}
const near = (b, t) => { let k = 0; for (let i = 1; i < b.length; i++) if (Math.abs(b[i] - t) < Math.abs(b[k] - t)) k = i; return k; };
const lift = (M, ts) => { let a = 0, m = 0; for (const t of ts) a += peak(M.env, t * FPS); for (const q of M.env) m += q; return ts.length ? a / ts.length / (m / M.n || 1) : 0; };
/* nhịp 1 là lần dừng đầu tiên sau khi bắt đầu múa */
function firstHit(M, beats) { for (let i = 0; i < beats.length; i++) if (beats[i] > M.start + .1 && peak(M.env, beats[i] * FPS) > .8) return i; return Math.max(0, near(beats, M.start)); }
function fromMotion(T, F, dur) {
  const M = motionEnv(T, F, dur); if (!M || M.hits < 5) return null; const P = tempo(M.env, FPS), G = grid(M.env, P, track(M.env, P)); let bs = []; for (let x = G.o; x < M.n; x += G.p) bs.push(x / FPS); let steady = true;
  if (lift(M, bs) < 2) { /* động tác không đều: mỗi lần dừng rõ là một nhịp */
    steady = false; const pk = []; for (let i = 1; i < M.n - 1; i++) if (M.env[i] > .7 && M.env[i] >= M.env[i - 1] && M.env[i] > M.env[i + 1]) pk.push(i); pk.sort((a, b) => M.env[b] - M.env[a]); const keep = []; for (const i of pk) if (keep.every(k => Math.abs(k - i) > .42 * FPS)) keep.push(i); keep.sort((a, b) => a - b);
    const md = median(diffs(keep)); bs = []; keep.forEach((k, i) => { if (i) { const g = k - keep[i - 1], c = Math.max(1, Math.round(g / md)); for (let q = 1; q < c; q++) bs.push((keep[i - 1] + g * q / c) / FPS); } bs.push(k / FPS); }); for (let t = bs[0] - md / FPS; t > 0; t -= md / FPS) bs.unshift(t); for (let t = bs[bs.length - 1] + md / FPS; t < dur; t += md / FPS) bs.push(t);
  }
  bs = bs.filter(t => t <= dur); if (bs.length < 4) return null; const fh = firstHit(M, bs); return { bpm: 60 / median(diffs(bs)), beats: bs, one: fh % 8, vao: bs[fh], steady, dur, src: "dongtac" };
}
/* Đã có nhịp nhạc: dùng động tác để chọn đúng tốc độ đếm và đúng nhịp 1 */
function align(b, T, F, dur) {
  const M = motionEnv(T, F, dur); b.src = "nhac"; if (!M || M.hits < 8) return b; const mids = b.beats.slice(1).map((t, i) => (t + b.beats[i]) / 2), e = lift(M, b.beats), z = lift(M, mids);
  if (b.bpm < 88 && z > .8 * e && z > 1.5) { b.beats = b.beats.flatMap((t, i) => i < mids.length ? [t, mids[i]] : [t]); b.one *= 2; b.bpm *= 2; }
  else if (b.bpm > 138) { const q = [0, 1].map(k => b.beats.filter((_, i) => i % 2 === k)), l = q.map(x => lift(M, x)), k = l[0] >= l[1] ? 0 : 1; if (l[k] > 1.7 * l[1 - k]) { b.one = Math.max(0, (b.one - k) >> 1); b.beats = q[k]; b.bpm /= 2; } }
  const s = firstHit(M, b.beats); b.vao = b.beats[s]; const d = (((s - b.one) % 8) + 8) % 8; if (d && (d === 4 || M.start > 1.2)) b.one = s; b.one = ((b.one % 8) + 8) % 8; b.khop = lift(M, b.beats); return b;
}
/* Không có gì để dựa vào: đếm đều */
const even = (dur, bpm = 100) => ({ bpm, beats: Array.from({ length: Math.max(8, Math.floor((dur - .2) * bpm / 60)) }, (_, i) => .2 + i * 60 / bpm), one: 0, steady: true, dur, src: "deu" });
root.Beat = { onset, fromMotion, align, even, motionEnv, analyze, fromTaps, median, diffs };
})(typeof window === "undefined" ? globalThis : window);
