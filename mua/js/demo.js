/* Bài thử có sẵn: 4 đoạn 8 nhịp, dáng dựng bằng góc khớp, nhạc demo.mp3 tự soạn. */
(function (root) {
"use strict";
const T = .25, FL = .93, R = Math.PI / 180;
/* a: góc tay [cánh trái, cẳng trái, cánh phải, cẳng phải], 0 là thả xuống, 90 ngang, 180 giơ thẳng
   x: dời hông, q: độ khuỵu gối, f: chân mở ra [trái, phải], u: nhấc chân [trái, phải], l: nghiêng thân */
const K = (a, o = {}) => ({ a, x: 0, q: 0, f: [.06, .06], u: [0, 0], l: 0, ...o });
const DOWN = [14, 8, 14, 8], SIDE = [88, 92, 88, 92], UP = [160, 172, 160, 172], ROUND = [150, 205, 150, 205], HIP = [48, -42, 48, -42], CHEST = [48, -110, 48, -110];
const P = [
  [K(SIDE, { x: -.3, f: [.62, .5], q: .35 }), K(DOWN, { x: -.3 }), K(SIDE, { x: .1, f: [.5, .62], q: .35 }), K(DOWN), K(UP, { f: [.3, .3] }), K(CHEST, { q: .8, f: [.3, .3] }), K(UP, { f: [.3, .3] }), K(HIP, { f: [.3, .3] })],
  [K([165, 175, 86, 90], { f: [.3, .3] }), K([86, 90, 165, 175], { f: [.3, .3] }), K([165, 175, 86, 90], { f: [.3, .3], q: .4 }), K([86, 90, 165, 175], { f: [.3, .3], q: .4 }), K([40, 30, 165, 200], { l: -16, f: [.4, .4] }), K(SIDE, { f: [.4, .4] }), K([165, 200, 40, 30], { l: 16, f: [.4, .4] }), K(DOWN, { f: [.2, .2] })],
  [K(SIDE, { u: [.55, 0], f: [.2, .06] }), K(CHEST, { q: .5, f: [.25, .25] }), K(SIDE, { u: [0, .55], f: [.06, .2] }), K(CHEST, { q: .5, f: [.25, .25] }), K([80, 172, 80, 172], { f: [.65, .65], q: .75 }), K([80, 8, 80, 8], { f: [.65, .65], q: .75 }), K([80, 172, 80, 172], { f: [.65, .65], q: .75 }), K(DOWN, { f: [.2, .2] })],
  [K([120, 128, 60, 52], { x: -.2, l: -10, f: [.5, .3], q: .3 }), K([60, 52, 120, 128], { x: .2, l: 10, f: [.3, .5], q: .3 }), K([120, 128, 60, 52], { x: -.2, l: -10, f: [.5, .3], q: .3 }), K([60, 52, 120, 128], { x: .2, l: 10, f: [.3, .5], q: .3 }), K(HIP, { f: [.35, .35], q: .6 }), K(SIDE, { f: [.35, .35] }), K(ROUND, { f: [.12, .12] }), K(ROUND, { f: [.12, .12], q: .45 })]
];
function pose(k) {
  const p = new Float32Array(39), hw = .19 * T, sw = .36 * T, th = .84 * T, hy = FL - 2 * th * (1 - .2 * k.q) + (Math.max(...k.f) > .45 ? .045 * T : 0), hx = .5 + k.x * T, set = (i, x, y) => { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = 1; };
  const sx = hx + Math.sin(k.l * R) * T, sy = hy - Math.cos(k.l * R) * T, tl = Math.sin(k.l * R), tc = Math.cos(k.l * R);
  set(0, sx + tl * .42 * T, sy - tc * .42 * T);
  for (const [s, o, g] of [[1, 0, -1], [2, 2, 1]]) {
    const ax = sx + g * sw * tc, ay = sy + g * sw * tl, u = k.a[o] * R, f = k.a[o + 1] * R, ex = ax + g * Math.sin(u) * .56 * T, ey = ay + Math.cos(u) * .56 * T;
    set(s, ax, ay); set(s + 2, ex, ey); set(s + 4, ex + g * Math.sin(f) * .56 * T, ey + Math.cos(f) * .56 * T);
    const i = s - 1, px = hx + g * hw, fx = hx + g * (hw + k.f[i] * T), fy = FL - k.u[i] * T, dx = fx - px, dy = fy - hy, d = Math.min(Math.hypot(dx, dy), 2 * th * .999), h = Math.sqrt(Math.max(0, th * th - d * d / 4));
    set(s + 6, px, hy); set(s + 8, px + dx / 2 + g * h * dy / d, hy + dy / 2 - g * h * dx / d); set(s + 10, fx, fy);
  }
  return p;
}
function demo(bpm = 96, first = .35) {
  const b = 60 / bpm, keys = [K(DOWN)]; for (let i = 0; i < 7; i++) keys.push(K(DOWN, { q: i % 2 ? .12 : 0 })); keys.push(...P.flat()); keys.push(K(ROUND, { f: [.12, .12] }));
  const Q = keys.map(pose), dur = first + 40 * b + 1.5, n = Math.floor(dur * 20), Ts = new Float32Array(n), F = new Float32Array(n * 39);
  for (let i = 0; i < n; i++) {
    const t = i / 20, z = (t - first) / b, j = Math.max(0, Math.min(Q.length - 1, Math.floor(z))), m = Math.min(Q.length - 1, j + 1); let f = Math.max(0, Math.min(1, (z - j - .28) / .7)); f = f * f * (3 - 2 * f);
    const o = new Float32Array(39); for (let k = 0; k < 39; k++) o[k] = Q[j][k] * (1 - f) + Q[m][k] * f; Ts[i] = t; F.set(root.Pose.relabel(o), i * 39);
  }
  return { T: Ts, F, asp: 1, beat: { bpm, beats: Array.from({ length: 42 }, (_, i) => first + i * b).filter(t => t < dur), one: 0, steady: true, dur } };
}
root.Demo = { demo, pose, P };
})(typeof window === "undefined" ? globalThis : window);
