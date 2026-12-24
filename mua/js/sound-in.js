"use strict";
/* Lấy tiếng trong tệp video. Ưu tiên chỉ đọc phần tiếng AAC trong MP4 hoặc MOV: nhẹ bộ nhớ, và chạy được
   cả khi trình duyệt không chịu giải mã nguyên tệp video. Không được thì mới giải mã nguyên tệp. */
const SoundIn = (() => {
  const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, str = (d, o) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
  async function decode(buf) { let e; for (const r of [22050, 44100, 48000]) try { const c = new O(1, r, r), b = await new Promise((ok, no) => { const p = c.decodeAudioData(buf.slice(0), ok, no); if (p && p.then) p.then(ok, no); }); if (b && b.length) return b; } catch (x) { e = x; } throw e || new Error("không giải mã được tiếng"); }
  function kids(d, a, z) { const o = []; while (a + 8 <= z) { let n = d.getUint32(a), h = 8; const t = str(d, a + 4); if (n === 1) { n = Number(d.getBigUint64(a + 8)); h = 16; } else if (n === 0) n = z - a; if (n < h) break; o.push({ t, a: a + h, z: Math.min(z, a + n) }); a += n; } return o; }
  const find = (d, b, ...p) => { for (const t of p) { b = b && kids(d, b.a, b.z).find(k => k.t === t); } return b; };
  async function moov(f) { let o = 0; while (o + 8 < f.size) { const d = new DataView(await f.slice(o, o + 16).arrayBuffer()); let n = d.getUint32(0); const t = str(d, 4); if (n === 1) n = Number(d.getBigUint64(8)); else if (n === 0) n = f.size - o; if (t === "moov") return new DataView(await f.slice(o, o + n).arrayBuffer()); if (n < 8 || (!o && !/^[a-z]{4}$/.test(t))) return null; o += n; } return null; }
  async function aac(f) {
    const d = await moov(f); if (!d) return null; const root = { a: 8, z: d.byteLength }, mv = find(d, root, "mvhd"), mts = d.getUint32(mv.a + (d.getUint8(mv.a) ? 20 : 12));
    for (const tk of kids(d, root.a, root.z).filter(b => b.t === "trak")) {
      const md = find(d, tk, "mdia"), hd = find(d, md, "hdlr"); if (!hd || str(d, hd.a + 8) !== "soun") continue; const st = find(d, md, "minf", "stbl"), sd = find(d, st, "stsd"); if (!sd || str(d, sd.a + 12) !== "mp4a") continue;
      let p = -1; for (let i = sd.a; i < sd.z - 8; i++) if (str(d, i) === "esds") { p = i + 8; break; } if (p < 0) continue; let asc = null;
      const lenAt = q => { let n = 0, c; do { c = d.getUint8(q++); n = n << 7 | c & 127; } while (c & 128); return [n, q]; };
      for (let i = p; i < sd.z - 3; i++) if (d.getUint8(i) === 5) { const [n, q] = lenAt(i + 1); if (n >= 2 && n < 64 && q + n <= sd.z) { asc = d.getUint8(q) << 8 | d.getUint8(q + 1); break; } } if (asc === null) continue;
      let ot = asc >> 11, fi = asc >> 7 & 15, ch = asc >> 3 & 15; if (fi > 12) continue; if (ot === 5 || ot === 29 || ot > 4) ot = 2; if (!ch) ch = 2;
      const mh = find(d, md, "mdhd"), ts = d.getUint32(mh.a + (d.getUint8(mh.a) ? 20 : 12)); let off = 0; const el = find(d, tk, "edts", "elst"); /* phần lệch đầu tệp */
      if (el) { const v1 = d.getUint8(el.a), n = d.getUint32(el.a + 4); let q = el.a + 8; for (let i = 0; i < n; i++) { const du = v1 ? Number(d.getBigUint64(q)) : d.getUint32(q), mt = v1 ? Number(d.getBigInt64(q + 8)) : d.getInt32(q + 4); q += v1 ? 20 : 12; if (mt < 0) off -= du / mts; else { off += mt / ts; break; } } }
      const sz = find(d, st, "stsz"), fixed = d.getUint32(sz.a + 4), N = d.getUint32(sz.a + 8), size = i => fixed || d.getUint32(sz.a + 12 + i * 4), c4 = find(d, st, "stco"), c8 = find(d, st, "co64"), co = c4 || c8, C = d.getUint32(co.a + 4), cAt = i => c4 ? d.getUint32(co.a + 8 + i * 4) : Number(d.getBigUint64(co.a + 8 + i * 8)), sc = find(d, st, "stsc"), M = d.getUint32(sc.a + 4), row = i => [d.getUint32(sc.a + 8 + i * 12), d.getUint32(sc.a + 12 + i * 12)];
      const ck = []; let s = 0, r = 0; for (let c = 0; c < C && s < N; c++) { while (r + 1 < M && row(r + 1)[0] <= c + 1) r++; const n = Math.min(row(r)[1], N - s), z = []; let b = 0; for (let i = 0; i < n; i++) { const q = size(s + i); z.push(q); b += q; } ck.push([cAt(c), b, z]); s += n; }
      const out = new Uint8Array(ck.reduce((n, k) => n + k[1] + 7 * k[2].length, 0)); let w = 0;
      for (let i = 0; i < ck.length; i += 24) for (const [k, buf] of await Promise.all(ck.slice(i, i + 24).map(async k => [k, new Uint8Array(await f.slice(k[0], k[0] + k[1]).arrayBuffer())]))) { let o = 0; for (const n of k[2]) { const L = n + 7; out.set([0xff, 0xf1, (ot - 1) << 6 | fi << 2 | ch >> 2, (ch & 3) << 6 | L >> 11, L >> 3 & 255, (L & 7) << 5 | 31, 0xfc], w); out.set(buf.subarray(o, o + n), w + 7); o += n; w += L; } }
      return { buf: out.buffer, off };
    } return null;
  }
  /* trả về { x, sr, off }: thời điểm trong video = thời điểm trong x trừ off */
  async function read(f) {
    let b = null, off = 0; try { const a = await aac(f); if (a) { b = await decode(a.buf); off = a.off; } } catch (e) { b = null; }
    if (!b) { if (f.size > 160e6) throw new Error("tệp quá lớn"); b = await decode(await f.arrayBuffer()); off = 0; }
    const x = new Float32Array(b.length), n = b.numberOfChannels; for (let c = 0; c < n; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) x[i] += d[i] / n; } return { x, sr: b.sampleRate, off };
  }
  return { read, aac };
})();
