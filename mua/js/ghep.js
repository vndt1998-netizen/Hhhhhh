"use strict";
/* Ghép clip múa với một tệp nhạc riêng: đổi thời gian của động tác sang thời gian của nhạc. */
(function (root) {
const FPS = 86;
/* Clip có tiếng cùng bài nhạc: so hai đoạn tiếng để biết clip nằm ở giây nào của bản nhạc.
   Trả về { off, tin }: giây trong nhạc = giây trong clip + off */
function khopTieng(cx, csr, mx, msr) {
  const a = Beat.onset(cx, csr), b = Beat.onset(mx, msr), f = a.fps, k = 6, D = 13;
  /* mỗi khung: 12 màu nốt và độ nảy, để phân biệt cả những đoạn nhạc lặp lại */
  const nen = o => { const n = Math.floor(o.F / k), e = new Float32Array(n * D); for (let i = 0; i < n; i++) { let m = 0, q = 0, s = 0; for (let j = 0; j < k; j++) { for (let c = 0; c < 12; c++) e[i * D + c] += o.chroma[(i * k + j) * 12 + c]; s += o.flux[i * k + j]; } for (let c = 0; c < 12; c++) { e[i * D + c] = Math.log(1 + e[i * D + c]); m += e[i * D + c] / 12; } for (let c = 0; c < 12; c++) { e[i * D + c] -= m; q += e[i * D + c] ** 2; } q = Math.sqrt(q) || 1; for (let c = 0; c < 12; c++) e[i * D + c] /= q; e[i * D + 12] = s / k; } let m = 0; for (let i = 0; i < n; i++) m += e[i * D + 12] / n; for (let i = 0; i < n; i++) e[i * D + 12] = (e[i * D + 12] - m) * .8; return [e, n]; };
  const [A, na] = nen(a), [B, nb] = nen(b), n = Math.min(na, Math.round(60 * f / k)), s0 = Math.floor((na - n) / 2), du = Math.round(n * .7); let best = [-9, 0];
  for (let l = du - n; l <= nb - du; l++) { const i0 = Math.max(0, -l), i1 = Math.min(n, nb - l); let s = 0; for (let i = i0 * D, z = i1 * D, x = s0 * D, y = l * D; i < z; i++) s += A[x + i] * B[y + i]; s /= i1 - i0; if (s > best[0]) best = [s, l]; }
  /* tinh chỉnh ở độ mịn cao, và lấy độ giống nhau của tiếng nảy làm độ tin */
  let r = [-9, 0]; const l0 = (best[1] - s0) * k; for (let l = l0 - 9; l <= l0 + 9; l++) { let x = 0, y = 0, xx = 0, yy = 0, xy = 0, c = 0; for (let i = Math.max(1, -l + 1), e = Math.min(a.F, b.F - l) - 1; i < e; i++) { const p = a.flux[i - 1] + a.flux[i] + a.flux[i + 1], q = b.flux[i + l - 1] + b.flux[i + l] + b.flux[i + l + 1]; x += p; y += q; xx += p * p; yy += q * q; xy += p * q; c++; } const v = (xy / c - x * y / c / c) / (Math.sqrt((xx / c - (x / c) ** 2) * (yy / c - (y / c) ** 2)) || 1); if (v > r[0]) r = [v, l]; }
  return { off: r[1] / f, tin: r[0] };
}
/* vị trí nhịp (số lẻ) của một thời điểm, và ngược lại */
function viTri(b, t) { const n = b.length, p0 = b[1] - b[0], p1 = b[n - 1] - b[n - 2]; if (t <= b[0]) return (t - b[0]) / p0; if (t >= b[n - 1]) return n - 1 + (t - b[n - 1]) / p1; let a = 0, z = n - 1; while (z - a > 1) { const m = (a + z) >> 1; if (b[m] <= t) a = m; else z = m; } return a + (t - b[a]) / (b[z] - b[a]); }
function luc(b, x) { const n = b.length, i = Math.floor(x); if (i < 0) return b[0] + x * (b[1] - b[0]); if (i >= n - 1) return b[n - 1] + (x - n + 1) * (b[n - 1] - b[n - 2]); return b[i] + (x - i) * (b[i + 1] - b[i]); }
/* T: thời gian các dáng trong clip; cb: nhịp của clip; mb: nhịp của nhạc; lech: động tác vào muộn hơn mấy nhịp */
function doiGio(T, cb, mb, off, lech = 0) {
  const p = 60 / mb.bpm; if (off !== null) return Float32Array.from(T, t => t + off + lech * p);
  let c = cb.beats, one = cb.one; const q = cb.bpm / mb.bpm; if (q > 1.5) { c = c.filter((_, i) => (i - one) % 2 === 0); one = Math.floor(one / 2); } else if (q < .67) { c = c.flatMap((t, i) => i + 1 < c.length ? [t, (t + c[i + 1]) / 2] : [t]); one *= 2; }
  /* clip bắt đầu múa ở nhịp nào thì đặt vào nhịp 1 đầu tiên của nhạc mà phía trước đủ chỗ */
  const s = cb.vao !== undefined ? viTri(c, cb.vao) : one; let m = mb.one; while (m < 4) m += 8; return Float32Array.from(T, t => luc(mb.beats, viTri(c, t) - s + m + lech));
}
root.Ghep = { khopTieng, doiGio };
})(typeof window === "undefined" ? globalThis : window);
