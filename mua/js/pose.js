/* Dáng người: quy về 13 khớp, so khớp người tập với bài mẫu, sinh góp ý, vẽ hình nộm.
   Quy ước "khung gương": x tăng sang phải màn hình, người tập nhìn mình như soi gương,
   nên bên trái của người tập luôn nằm bên trái màn hình. Đơn vị: chiều cao khung hình. */
(function (root) {
"use strict";
const MP = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], N = 13;
/* 0 mũi, 1-2 vai, 3-4 khuỷu, 5-6 cổ tay, 7-8 hông, 9-10 gối, 11-12 cổ chân (lẻ là trái, chẵn là phải) */
const SW = [0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11];
const SEG = [["armL", 1, 3, 1], ["armL", 3, 5, 1], ["armR", 2, 4, 1], ["armR", 4, 6, 1], ["legL", 7, 9, 1], ["legL", 9, 11, .8], ["legR", 8, 10, 1], ["legR", 10, 12, .8]];
const VN = { L: "trái", R: "phải" };

function fromMP(L, aspect) { const p = new Float32Array(N * 3); MP.forEach((m, i) => { const q = L[m]; p[i * 3] = q.x * aspect; p[i * 3 + 1] = q.y; p[i * 3 + 2] = q.visibility ?? 1; }); return p; }
const X = (p, i) => p[i * 3], Y = (p, i) => p[i * 3 + 1], V = (p, i) => p[i * 3 + 2];
const mid = (p, a, b) => [(X(p, a) + X(p, b)) / 2, (Y(p, a) + Y(p, b)) / 2];
function mirror(p) { const o = new Float32Array(p); for (let i = 0; i < N; i++) o[i * 3] = -p[i * 3]; return o; }
function relabel(p) { const o = new Float32Array(p.length); for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = p[SW[i] * 3 + k]; return o; }
function size(p) { const s = mid(p, 1, 2), h = mid(p, 7, 8), t = Math.hypot(s[0] - h[0], s[1] - h[1]), w = Math.abs(X(p, 1) - X(p, 2)); return Math.max(t, w * 1.05, .02); }
const ang = (p, a, b) => Math.atan2(Y(p, b) - Y(p, a), X(p, b) - X(p, a));
const dAng = (a, b) => { let d = Math.abs(a - b) % (2 * Math.PI); return (d > Math.PI ? 2 * Math.PI - d : d) * 180 / Math.PI; };
const len = (p, a, b) => Math.hypot(X(p, a) - X(p, b), Y(p, a) - Y(p, b));
function joint(p, a, b, c) { return dAng(ang(p, b, a), ang(p, b, c)); }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const NOM = { armL: .62, armR: .62, legL: .8, legR: .8 };

/* Chuỗi khung hình của bài mẫu, đã nội suy và đổi về khung gương */
class Track {
  constructor(T, F, flip) {
    this.T = T; this.F = F; this.flip = !!flip;
    let c = 0, n = 0;
    for (let i = 0; i < T.length; i++) { const o = i * N * 3; if (F[o + 5] > .5) { n++; if (F[o + 3] > F[o + 6]) c++; } }
    this.facing = c >= n / 2;
  }
  /* nhìn đúng như trên màn hình */
  raw(t) {
    const T = this.T, n = T.length; if (!n) return null;
    let a = 0, b = n - 1; if (t <= T[0]) b = 0; else if (t >= T[n - 1]) a = b; else { while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= t) a = m; else b = m; } }
    if (Math.min(Math.abs(T[a] - t), Math.abs(T[b] - t)) > .6) return null;
    const f = b === a || T[b] === T[a] ? 0 : clamp((t - T[a]) / (T[b] - T[a]), 0, 1), o = new Float32Array(N * 3), A = (b < a ? b : a) * N * 3, B = b * N * 3;
    for (let i = 0; i < N * 3; i++) o[i] = this.F[A + i] * (1 - f) + this.F[B + i] * f;
    return this.flip ? mirror(o) : o;
  }
  /* khớp số 1, 3, 5... là phía bên trái của NGƯỜI TẬP */
  target(t) { const r = this.raw(t); if (!r) return null; return (this.facing !== this.flip) ? relabel(r) : r; }
}
/* Làm mượt chuỗi khớp của bài mẫu */
function smooth(T, F, s = .055) {
  const n = T.length, o = new Float32Array(F.length);
  for (let i = 0; i < n; i++) {
    let w = 0; for (let j = i; j >= 0 && T[i] - T[j] < s * 3; j--) w += acc(j); for (let j = i + 1; j < n && T[j] - T[i] < s * 3; j++) w += acc(j);
    for (let k = 0; k < N * 3; k++) o[i * N * 3 + k] /= w;
    function acc(j) { const g = Math.exp(-.5 * ((T[i] - T[j]) / s) ** 2); for (let k = 0; k < N * 3; k++) o[i * N * 3 + k] += F[j * N * 3 + k] * g; return g; }
  }
  return o;
}

/* Điểm khớp dáng 0..1, kèm điểm từng tay chân. move: phần nào của bài mẫu đang chuyển động thì tính nặng hơn */
function match(u, t, move) {
  const su = size(u), st = size(t), g = {}; let S = 0, W = 0, D = 0;
  const add = (k, d, w) => { const v = 1 - clamp((d - 14) / 56, 0, 1); (g[k] = g[k] || [0, 0]); g[k][0] += v * w; g[k][1] += w; S += v * w; W += w; D += Math.min(d, 90) * w; };
  for (const [k, a, b, w0] of SEG) {
    if (V(u, b) < .35 || V(t, b) < .35 || V(u, a) < .35) continue;
    const w = w0 * clamp(len(t, a, b) / st / (NOM[k] * .75), .1, 1) * (.3 + .7 * (move ? clamp(move[k], 0, 1) : 1));
    add(k, dAng(ang(u, a, b), ang(t, a, b)), w);
  }
  const us = mid(u, 1, 2), uh = mid(u, 7, 8), ts = mid(t, 1, 2), th = mid(t, 7, 8);
  add("body", 1.6 * dAng(Math.atan2(us[1] - uh[1], us[0] - uh[0]), Math.atan2(ts[1] - th[1], ts[0] - th[0])), .5 * (.4 + .6 * (move ? clamp(move.body, 0, 1) : 1)));
  const parts = {}; for (const k in g) parts[k] = g[k][1] ? g[k][0] / g[k][1] : 1;
  /* một tay hay một chân sai hẳn thì không thể coi là gần đúng: phần kém nhất kéo điểm xuống */
  let worst = 1; for (const k in parts) if (!move || move[k] > .35) worst = Math.min(worst, parts[k]);
  return { s: W ? .65 * S / W + .35 * worst : 0, d: W ? D / W : 90, parts, su, st };
}
/* Mức chuyển động từng phần trong một khoảng, để biết câu này chú trọng tay hay chân */
function moveOf(poses) {
  const m = { armL: 0, armR: 0, legL: 0, legR: 0, body: 0 };
  for (let i = 1; i < poses.length; i++) { const a = poses[i - 1], b = poses[i]; if (!a || !b) continue;
    for (const [k, p, q] of SEG) m[k] = Math.max(m[k], dAng(ang(a, p, q), ang(b, p, q)) / 45);
    const f = z => { const s = mid(z, 1, 2), h = mid(z, 7, 8); return Math.atan2(s[1] - h[1], s[0] - h[0]); }; m.body = Math.max(m.body, dAng(f(a), f(b)) / 14); }
  return m;
}

/* Góp ý: so vị trí cổ tay, cổ chân, độ gập khớp, độ nghiêng thân */
function fixes(u, t, move) {
  const su = size(u), st = size(t), o = [], mv = k => .35 + .65 * (move ? clamp(move[k], 0, 1) : 1), push = (k, v, w) => v > 0 && o.push({ k, v: v * w });
  for (const [s, i, sg] of [["L", 1, -1], ["R", 2, 1]]) {
    const el = i + 2, wr = i + 4, hp = i + 6, kn = i + 8, an = i + 10, oa = s === "L" ? 12 : 11;
    if (V(u, wr) > .4 && V(t, wr) > .4) {
      const dy = (Y(u, wr) - Y(u, i)) / su - (Y(t, wr) - Y(t, i)) / st, dx = sg * ((X(u, wr) - X(u, i)) / su - (X(t, wr) - X(t, i)) / st), eu = joint(u, i, el, wr), et = joint(t, i, el, wr), w = mv("arm" + s);
      if (Math.abs(dy) > .32 && Math.abs(dy) >= Math.abs(dx) * .8) push("arm" + s + (dy > 0 ? "up" : "down"), Math.abs(dy), w);
      else if (Math.abs(dx) > .36) push("arm" + s + (dx < 0 ? "out" : "in"), Math.abs(dx) * .9, w);
      else if (et - eu > 38) push("arm" + s + "straight", (et - eu) / 90, w);
      else if (eu - et > 38) push("arm" + s + "bend", (eu - et) / 90, w);
    }
    if (V(u, an) > .4 && V(t, an) > .4) {
      const lu = (Y(u, oa) - Y(u, an)) / su, lt = (Y(t, oa) - Y(t, an)) / st, dx = sg * ((X(u, an) - X(u, hp)) / su - (X(t, an) - X(t, hp)) / st), ku = joint(u, hp, kn, an), kt = joint(t, hp, kn, an), w = mv("leg" + s);
      if (lt > .22 && lt - lu > .2) push("leg" + s + "up", (lt - lu) * 1.2, w);
      else if (Math.abs(dx) > .3) push("leg" + s + (dx < 0 ? "out" : "in"), Math.abs(dx) * .9, w);
      else if (ku - kt > 24) push("leg" + s + "bend", (ku - kt) / 60, w);
      else if (kt - ku > 26) push("leg" + s + "straight", (kt - ku) / 60, w);
    }
  }
  const ln = p => { const s = mid(p, 1, 2), h = mid(p, 7, 8); return Math.atan2(s[0] - h[0], h[1] - s[1]) * 180 / Math.PI; }, a = ln(u), b = ln(t);
  if (Math.abs(b) > 9 && Math.abs(b - a) > 9) push(b < a ? "leanL" : "leanR", Math.abs(b - a) / 24, mv("body")); else if (Math.abs(b) <= 7 && Math.abs(a) > 13) push("upright", Math.abs(a) / 26, mv("body"));
  return o;
}
/* Gộp góp ý của nhiều nhịp, ghép hai tay hoặc hai chân nếu cùng lỗi */
function digest(list) {
  const m = {};
  for (const { c, fx } of list) {
    const ks = Object.fromEntries(fx.map(f => [f.k, f.v]));
    for (const [a, b, z] of [["armLup", "armRup", "armsup"], ["armLdown", "armRdown", "armsdown"], ["armLstraight", "armRstraight", "armsstraight"], ["legLbend", "legRbend", "legsbend"]])
      if (ks[a] && ks[b]) { ks[z] = Math.max(ks[a], ks[b]) * 1.15; delete ks[a]; delete ks[b]; }
    for (const k in ks) { const q = m[k] = m[k] || { k, v: 0, at: [] }; q.v += Math.min(1.4, ks[k]); if (!q.at.includes(c)) q.at.push(c); }
  }
  return Object.values(m).sort((a, b) => b.v - a.v);
}

/* Mô tả dáng bằng lời, theo phía của người tập */
function describe(p) {
  if (!p) return "Không thấy người trong khung này";
  const s = size(p), arm = (i, sg) => {
    const y = (Y(p, i + 4) - Y(p, i)) / s, x = sg * (X(p, i + 4) - X(p, i)) / s, nose = (Y(p, 0) - Y(p, i)) / s, ex = sg * (X(p, i + 2) - X(p, i)) / s, e = joint(p, i, i + 2, i + 4);
    if (y < nose - .12) return x < -.05 ? "vòng qua đầu" : "giơ cao";
    if (Math.abs(y) <= .32 && x > .62) return "dang ngang vai";
    if (y < -.12) return x > .3 ? "chếch lên ngang mặt" : "gập, bàn tay ngang mặt";
    if (y <= .55 && x < .22) return "trước ngực";
    if (y > .55 && ex > .25 && e < 135 && x < .35) return "chống hông";
    if (x > .42) return "mở chếch xuống";
    return "thả xuống";
  };
  const L = arm(1, -1), R = arm(2, 1), o = [L === R ? "hai tay " + L : "tay trái " + L + ", tay phải " + R];
  const kl = joint(p, 7, 9, 11), kr = joint(p, 8, 10, 12), up = (Y(p, 12) - Y(p, 11)) / s, wide = Math.abs(X(p, 11) - X(p, 12)) / s;
  if (up > .22) o.push("nhấc chân trái"); else if (up < -.22) o.push("nhấc chân phải");
  else { if (kl < 152 && kr < 152) o.push("khuỵu gối"); else if (kl < 145) o.push("chùng gối trái"); else if (kr < 145) o.push("chùng gối phải"); o.push(wide > 1.25 ? "chân mở rộng" : wide > .62 ? "chân mở vừa" : "chân khép"); }
  const a = mid(p, 1, 2), h = mid(p, 7, 8), l = Math.atan2(a[0] - h[0], h[1] - a[1]) * 180 / Math.PI;
  if (Math.abs(l) > 9) o.push("nghiêng người sang " + (l < 0 ? "trái" : "phải"));
  const r = o.join(", "); return r[0].toUpperCase() + r.slice(1);
}

/* Các nét vẽ hình nộm: [loại, tọa độ, bề dày, phần cơ thể] */
function shapes(p) {
  const s = size(p), P = i => [X(p, i), Y(p, i)], sh = mid(p, 1, 2), hp = mid(p, 7, 8), n = P(0), out = [];
  const up = [(sh[0] - hp[0]) / s, (sh[1] - hp[1]) / s], hd = [n[0] * .5 + (sh[0] + up[0] * .42 * s) * .5, n[1] * .5 + (sh[1] + up[1] * .42 * s) * .5];
  const limb = (k, a, b, c, w) => out.push(["line", [P(a), P(b), P(c)], w * s, k]);
  limb("legL", 7, 9, 11, .2); limb("legR", 8, 10, 12, .2);
  for (const [a, k, sg] of [[11, "legL", -1], [12, "legR", 1]]) { const q = P(a); out.push(["line", [q, [q[0] + sg * .13 * s, q[1] + .07 * s]], .13 * s, k]); }
  out.push(["poly", [P(1), P(2), P(8), P(7)], .2 * s, "body"]);
  out.push(["line", [sh, hd], .14 * s, "body"]);
  limb("armL", 1, 3, 5, .15); limb("armR", 2, 4, 6, .15);
  out.push(["dot", hd, .2 * s, "body"]); out.push(["dot", [hd[0] + up[0] * .24 * s, hd[1] + up[1] * .24 * s], .1 * s, "body"]);
  return out;
}
function paint(ctx, p, map, col) {
  ctx.lineCap = ctx.lineJoin = "round"; const k = map.k;
  for (const [t, q, w, part] of shapes(p)) {
    const c = typeof col === "string" ? col : col[part] || col.body; ctx.strokeStyle = ctx.fillStyle = c;
    if (t === "dot") { const a = map(q); ctx.beginPath(); ctx.arc(a[0], a[1], w * k, 0, 7); ctx.fill(); continue; }
    ctx.lineWidth = w * k; ctx.beginPath(); q.forEach((z, i) => { const a = map(z); i ? ctx.lineTo(a[0], a[1]) : ctx.moveTo(a[0], a[1]); });
    if (t === "poly") { ctx.closePath(); ctx.fill(); } ctx.stroke();
  }
}
function svg(p, cls) {
  if (!p) return `<svg viewBox="0 0 100 130" aria-hidden="true"><line x1="38" y1="65" x2="62" y2="65" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".35"/></svg>`;
  const s = size(p), k = 30 / s, h = mid(p, 7, 8), low = Math.max(Y(p, 11), Y(p, 12)), cx = h[0] * .6 + (X(p, 11) + X(p, 12)) * .2, f = q => (50 + (q[0] - cx) * k).toFixed(1) + " " + (121 + (q[1] - low) * k).toFixed(1);
  return `<svg viewBox="0 0 100 130" aria-hidden="true">` + shapes(p).map(([t, q, w, c]) => t === "dot" ? `<circle cx="${f(q).split(" ")[0]}" cy="${f(q).split(" ")[1]}" r="${(w * k).toFixed(1)}" class="${c}"/>` : `<path d="M${q.map(f).join("L")}${t === "poly" ? "Z" : ""}" stroke-width="${(w * k).toFixed(1)}" class="${c}${t === "poly" ? " pl" : ""}"/>`).join("") + `</svg>`;
}
root.Pose = { N, SEG, SW, VN, fromMP, mirror, relabel, size, mid, match, moveOf, fixes, digest, describe, shapes, paint, svg, smooth, Track, joint, X, Y, V, clamp };
})(typeof window === "undefined" ? globalThis : window);
