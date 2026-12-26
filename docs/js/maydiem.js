/* Xem đám mây điểm 3D cỡ lớn (LAS, LAZ, COPC) ngay trên trình duyệt — như khung Model của Agisoft Metashape.
 * Không nạp cả file: đọc từng khúc bằng Blob.slice trong Web Worker (file này cũng là script worker).
 *  · .las            : chia file thành khối bản ghi liền nhau (Metashape ghi các điểm kề nhau liền nhau trong file);
 *  · .laz            : khối = các khúc nén (chunk) của LASzip, vị trí khúc đọc từ bảng khúc ở cuối file (docBangKhuc);
 *  · .copc.laz       : cây bát phân có sẵn trong file (đặc tả COPC 1.0, https://copc.io) → chỉ đọc nút đang nhìn.
 * LAS / LAZ: lượt quét đầu lấy mẫu thưa rải đều mọi khối (hiện dần), sau đó phóng gần chỗ nào đọc đủ điểm khối chỗ đó.
 * Vẽ WebGL2, toạ độ điểm giữ NGUYÊN số nguyên trong file (Int32 → GPU, trừ gốc bằng số nguyên) nên bấm điểm đọc lại
 * đúng X, Y, H của file; chỉ khi ghi WGS84 mới đổi bằng VN.vn2000ToWgs84. Làm nổi khối: Eye-Dome Lighting
 * (Boucheny, 2009). Hai nơi xem dùng chung khối điểm và bộ chọn điểm: khung riêng #md3 (đối tượng V) và NGAY TRÊN bản đồ
 * vệ tinh 3D (đối tượng B, lớp custom "md-may" của MapLibre) — cùng ảnh trực giao, bản vẽ CAD, ranh thửa, Vẽ hình. Giải nén LAZ: laz-perf 0.0.7 (Hobu, Apache-2.0) từ jsDelivr. Nền: Esri World Imagery.
 */
(function (root) {
  "use strict";
  const LAZP = "https://cdn.jsdelivr.net/npm/laz-perf@0.0.7/lib/web/";
  const LA_WORKER = typeof window === "undefined" && typeof importScripts === "function";

  // ============================================================ hàm dùng chung (trang, worker, test)
  // Bộ giải mã số học của LASzip (M. Isenburg) — chỉ phần cần để đọc bảng khúc (chunk table)
  function moSoHoc(n) {                                     // mô hình n ký hiệu, tần suất thích nghi
    const m = { n, dist: new Uint32Array(n), cnt: new Uint32Array(n).fill(1), tong: 0, ky: n, con: 0 };
    capNhat(m); m.con = m.ky = (n + 6) >> 1; return m;
  }
  function capNhat(m) {
    if ((m.tong += m.ky) > 32768) { m.tong = 0; for (let i = 0; i < m.n; i++) m.tong += (m.cnt[i] = (m.cnt[i] + 1) >> 1); }
    let s = 0; const sc = Math.floor(0x80000000 / m.tong);
    for (let i = 0; i < m.n; i++) { m.dist[i] = Math.floor((sc * s) / 65536); s += m.cnt[i]; }
    m.ky = (5 * m.ky) >> 2; const max = (m.n + 6) << 3; if (m.ky > max) m.ky = max; m.con = m.ky;
  }
  function giaiSoHoc(b, p) {
    let v = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0, len = 0xffffffff; p += 4;
    const nap = () => { do { v = ((v << 8) | (b[p++] || 0)) >>> 0; len = (len << 8) >>> 0; } while (len < 0x1000000); };
    return {
      kyHieu(m) {
        const l15 = len >>> 15; let x = 0, y = len, i = 0, j = m.n;
        while (j - i > 1) { const k = (i + j) >> 1, z = l15 * m.dist[k]; if (z > v) { j = k; y = z; } else { i = k; x = z; } }
        v -= x; len = y - x; if (len < 0x1000000) nap();
        m.cnt[i]++; if (--m.con === 0) capNhat(m);
        return i;
      },
      bit(m) {                                              // mô hình 1 bit
        const x = m.p0 * (len >>> 13), s = v >= x ? 1 : 0;
        if (!s) { len = x; m.n0++; } else { v -= x; len -= x; }
        if (len < 0x1000000) nap();
        if (--m.con === 0) {
          if ((m.t += m.ky) > 8192) { m.t = (m.t + 1) >> 1; m.n0 = (m.n0 + 1) >> 1; if (m.n0 === m.t) m.t++; }
          m.p0 = Math.floor((Math.floor(0x80000000 / m.t) * m.n0) / 262144); m.ky = Math.min((5 * m.ky) >> 2, 64); m.con = m.ky;
        }
        return s;
      },
      bits(n) {
        if (n > 19) { const lo = this.bits(16); return this.bits(n - 16) * 65536 + lo; }
        len = len >>> n; const s = Math.floor(v / len); v -= len * s; if (len < 0x1000000) nap(); return s;
      },
    };
  }
  // b: byte từ đầu bảng khúc (u32 phiên bản, u32 số khúc, rồi mã số học); bienDoi: khúc có số điểm riêng (chunk_size = 0xFFFFFFFF)
  function docBangKhuc(b, bienDoi) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), n = dv.getUint32(4, true);
    if (dv.getUint32(0, true) !== 0) throw new Error("Bảng khúc LAZ không đúng phiên bản");
    const g = giaiSoHoc(b, 8), kM = [moSoHoc(33), moSoHoc(33)], c0 = { p0: 4096, n0: 1, t: 2, ky: 4, con: 4 }, cM = [];
    const so = (truoc, ng) => {
      const k = g.kyHieu(kM[ng]); let c;
      if (k === 0) c = g.bit(c0);
      else if (k >= 32) c = -2147483648;
      else {
        if (!cM[k]) cM[k] = moSoHoc(1 << Math.min(k, 8));
        c = g.kyHieu(cM[k]);
        if (k > 8) c = c * 2 ** (k - 8) + g.bits(k - 8);
        if (c >= 2 ** (k - 1)) c += 1; else c -= 2 ** k - 1;
      }
      return (truoc + c) | 0;
    };
    const ds = []; let d = 0, z = 0;
    for (let i = 0; i < n; i++) { if (bienDoi) d = so(d, 0); z = so(z, 1); ds.push({ n: bienDoi ? d >>> 0 : 0, byte: z >>> 0 }); }
    return ds;
  }
  const TM3 = { 9205: 103, 9206: 104, 9207: 104.5, 9208: 104.75, 9209: 105.5, 9210: 105.75, 9211: 106, 9212: 106.25, 9213: 106.5, 9214: 107, 9215: 107.25, 9216: 107.5, 9217: 108.25, 9218: 108.5 };
  // hệ toạ độ ghi trong file: kinh tuyến trục VN-2000 múi 3° (số) | tên hệ khác (chuỗi) | null = không ghi
  function heTuVlr(vlr) {
    const k = vlr.find((v) => v.id === 34735), d = vlr.find((v) => v.id === 34736), a = vlr.find((v) => v.id === 34737), w = vlr.find((v) => v.id === 2112);
    const chu = (v) => new TextDecoder("latin1").decode(v.b).replace(/\0+$/, "");
    let ten = w ? chu(w) : a ? chu(a) : "";
    if (k) {
      const dv = new DataView(k.b.buffer, k.b.byteOffset, k.b.byteLength), n = dv.getUint16(6, true);
      const dd = d && new DataView(d.b.buffer, d.b.byteOffset, d.b.byteLength); let k0 = null, lon = null, fe = null;
      for (let i = 1; i <= n && i * 8 + 8 <= dv.byteLength; i++) {
        const id = dv.getUint16(i * 8, true), loc = dv.getUint16(i * 8 + 2, true), v = dv.getUint16(i * 8 + 6, true);
        if (id === 3072 && TM3[v]) return TM3[v];
        const so = () => (loc === 34736 && dd && v * 8 + 8 <= dd.byteLength ? dd.getFloat64(v * 8, true) : null);
        if (id === 3080 || id === 3084) lon = so(); else if (id === 3092) k0 = so(); else if (id === 3082) fe = so();
      }
      if (lon != null && Math.abs((k0 || 0) - 0.9999) < 1e-6 && (fe == null || fe === 500000)) return lon;
    }
    if (w) {
      const m = /central_meridian"?\s*,\s*([\d.]+)/i.exec(ten) || /Longitude of (?:natural|false) origin"\s*,\s*([\d.]+)/i.exec(ten);
      const kk = /scale_factor"?\s*,\s*([\d.]+)/i.exec(ten) || /Scale factor at natural origin"\s*,\s*([\d.]+)/i.exec(ten);
      if (m && kk && Math.abs(+kk[1] - 0.9999) < 1e-6) return +m[1];
      const t = /"([^"]+)"/.exec(ten); ten = t ? t[1] : "";
    }
    const c = /VN-?2000[^|]*?TM-?3\D+(10\d)[-°. ](\d\d)/i.exec(ten);
    if (c) return +c[1] + +c[2] / 60;
    return ten.replace(/\|/g, " ").trim() || null;
  }
  const xaoTron = (n) => { const o = new Uint32Array(n); for (let i = 0; i < n; i++) { const j = Math.floor(Math.random() * (i + 1)); o[i] = o[j]; o[j] = i; } return o; };
  // các bản ghi điểm LAS (đã giải nén) → 16 byte / điểm: Int32 x, y, z NGUYÊN như file + R, G, B, lớp; xáo trộn để lấy bao nhiêu điểm đầu cũng rải đều
  function dongGoi(u8, n, d, lay) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), L = d.len, m = Math.min(n, lay || n), I = new Int32Array(m * 4), B = new Uint8Array(I.buffer);
    const bb = [2147483647, 2147483647, 2147483647, -2147483648, -2147483648, -2147483648], tb = [0, 0, 0], t2 = [0, 0, 0];
    const tt = xaoTron(m), buoc = n / m, dich = d.mau16 ? 1 : 0;
    for (let i = 0; i < m; i++) {
      const p = Math.min(n - 1, Math.floor((i + (m < n ? Math.random() : 0)) * buoc)) * L, k = tt[i] * 4;
      for (let c = 0; c < 3; c++) {
        const v = dv.getInt32(p + 4 * c, true); I[k + c] = v;
        if (v < bb[c]) bb[c] = v; if (v > bb[c + 3]) bb[c + 3] = v;
      }
      const q = k * 4 + 12;
      if (d.rgb) { B[q] = u8[p + d.rgb + dich]; B[q + 1] = u8[p + d.rgb + 2 + dich]; B[q + 2] = u8[p + d.rgb + 4 + dich]; } else B[q] = B[q + 1] = B[q + 2] = 200;
      B[q + 3] = u8[p + d.lop] & d.mask;
    }
    if (!m) return { I, bb: [0, 0, 0, 0, 0, 0], A: 0 };
    for (let i = 0; i < m; i++) for (let c = 0; c < 3; c++) { const v = I[4 * i + c] - bb[c]; tb[c] += v; t2[c] += v * v; }
    // cỡ thật của mảng điểm: phân bố đều có cỡ = σ·√12 (vài điểm lạc ra xa không làm khối "to" lên)
    const e = [0, 1, 2].map((c) => Math.min(bb[c + 3] - bb[c], 3.6 * Math.sqrt(Math.max(0, t2[c] / m - (tb[c] / m) ** 2))) * d.s[c]);
    return { I, bb, A: Math.max(e[0] * e[1], e[0] * e[2], e[1] * e[2], 1e-4) };
  }

  // ============================================================ worker
  if (LA_WORKER) {
    let F = null, D = null, lp = null;
    const napLP = () => lp || (lp = (importScripts(LAZP + "laz-perf.js"), root.createLazPerf({ locateFile: (f) => LAZP + f })));
    const doc = async (o, n) => { const b = new Uint8Array(await F.slice(o, o + n).arrayBuffer()); if (b.length < n) throw new Error("File bị cắt ngắn"); return b; };
    async function giaiKhuc(b, n) {
      const P = await napLP(), L = D.len, bp = P._malloc(b.length), dp = P._malloc(n * L), dc = new P.ChunkDecoder();
      try {
        P.HEAPU8.set(b, bp); dc.open(D.fmt, L, bp);
        for (let i = 0; i < n; i++) dc.getPoint(dp + i * L);
        return P.HEAPU8.slice(dp, dp + n * L);
      } finally { dc.delete(); P._free(bp); P._free(dp); }
    }
    async function docKhoi(k) {                             // k: {o, byte, n, con?: [[byte, n]…] các khúc LAZ}
      const b = await doc(k.o, k.byte);
      if (!D.nen) return b;
      if (!k.con) return giaiKhuc(b, k.n);
      const ra = new Uint8Array(k.n * D.len); let p = 0, q = 0;
      for (const [by, n] of k.con) { ra.set(await giaiKhuc(b.subarray(p, p + by), n), q); p += by; q += n * D.len; }
      return ra;
    }
    root.onmessage = async (ev) => {
      const m = ev.data;
      if (m.t === "mo") { F = m.file; D = m.d; return; }
      try {
        const u8 = await docKhoi(m.k);
        if (m.t === "mau") {                                 // phần mềm ghi màu 0–255 hay 0–65535?
          const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let lon = false;
          for (let i = 0; i < m.k.n && !lon; i++) for (let c = 0; c < 3; c++) if (dv.getUint16(i * D.len + D.rgb + 2 * c, true) > 255) lon = true;
          root.postMessage({ q: m.q, r: lon }); return;
        }
        const r = dongGoi(u8, m.k.n, D, m.lay);
        root.postMessage({ q: m.q, r }, [r.I.buffer]);
      } catch (e) { root.postMessage({ q: m.q, loi: String((e && e.message) || e) }); }
    };
    return;
  }

  // ============================================================ mở file (trang chính)
  const VN = (root.VN = root.VN || {}), $ = (i) => document.getElementById(i);
  const SRC = typeof document !== "undefined" && document.currentScript ? document.currentScript.src : "";
  const S = { may: [], h: null, map: null };
  const diDong = () => matchMedia("(pointer: coarse)").matches || innerWidth <= 820;

  async function docDau(file) {
    const doc = async (o, n) => new Uint8Array(await file.slice(o, o + n).arrayBuffer());
    let b = await doc(0, 400); const d0 = VN.tdgDocLasDau(new DataView(b.buffer), true), dv = new DataView(b.buffer);
    const hs = dv.getUint16(94, true), nv = dv.getUint32(100, true), vlr = [];
    b = await doc(0, Math.min(d0.off, 8e6));
    const dd = new DataView(b.buffer), chu = (o, n) => new TextDecoder("latin1").decode(b.subarray(o, o + n)).replace(/\0.*$/s, "");
    for (let i = 0, p = hs; i < nv && p + 54 <= b.length; i++) { const l = dd.getUint16(p + 20, true); vlr.push({ ai: chu(p + 2, 16), id: dd.getUint16(p + 18, true), b: b.slice(p + 54, p + 54 + l) }); p += 54 + l; }
    // LAS 1.4: hệ toạ độ có khi nằm ở EVLR cuối file
    if (d0.vMin >= 4 && hs >= 375) {
      let p = Number(dd.getBigUint64(235, true)); const ne = Math.min(dd.getUint32(243, true), 20);
      for (let i = 0; i < ne && p; i++) { const h = await doc(p, 60); if (h.length < 60) break; const hv = new DataView(h.buffer), l = Number(hv.getBigUint64(20, true)), id = hv.getUint16(18, true); if ((id === 2112 || (id >= 34735 && id <= 34737)) && l < 1e6) vlr.push({ ai: "", id, b: await doc(p + 60, l) }); p += 60 + l; }
    }
    const min = [dd.getFloat64(187, true), dd.getFloat64(203, true), dd.getFloat64(219, true)], max = [dd.getFloat64(179, true), dd.getFloat64(195, true), dd.getFloat64(211, true)];
    const d = { off: d0.off, fmt: d0.fmt, len: d0.len, n: d0.n, nen: d0.nen, s: [d0.sx, d0.sy, d0.sz], o: [d0.ox, d0.oy, d0.oz], rgb: d0.rgb, lop: d0.lop, mask: d0.mask, min, max, he: heTuVlr(vlr) };
    if (!(d.n > 0)) throw new Error("File không có điểm");
    const c = vlr.find((v) => v.ai === "copc" && v.id === 1);
    if (c) {
      const v = new DataView(c.b.buffer, c.b.byteOffset, c.b.byteLength);
      d.copc = { tam: [0, 8, 16].map((o) => v.getFloat64(o, true)), nua: v.getFloat64(24, true), cach: v.getFloat64(32, true), o: Number(v.getBigUint64(40, true)), byte: Number(v.getBigUint64(48, true)) };
    } else if (d.nen) {
      const z = vlr.find((v) => v.id === 22204); if (!z) throw new Error("File LAZ thiếu mô tả nén (LASzip VLR)");
      const cs = new DataView(z.b.buffer, z.b.byteOffset).getUint32(12, true), bienDoi = cs === 0xffffffff;
      let vt = Number(new DataView((await doc(d.off, 8)).buffer).getBigInt64(0, true));
      if (vt <= 0) vt = Number(new DataView((await doc(file.size - 8, 8)).buffer).getBigInt64(0, true));
      if (!(vt > d.off && vt < file.size)) throw new Error("File LAZ thiếu bảng khúc (có thể bị cắt ngắn khi chép)");
      const ds = docBangKhuc(await doc(vt, Math.min(file.size - vt, 64e6)), bienDoi); let con = d.n;
      if (!bienDoi) for (const k of ds) { k.n = Math.min(cs, con); con -= k.n; }
      d.khuc = ds.filter((k) => k.n > 0); d.oKhuc = d.off + 8;
      if (d.khuc.reduce((s, k) => s + k.n, 0) !== d.n) throw new Error("Bảng khúc của file LAZ không khớp số điểm");
    }
    if (d.nen && ![0, 1, 2, 3, 6, 7, 8].includes(d.fmt)) throw new Error(`LAZ định dạng điểm ${d.fmt} chưa hỗ trợ`);
    return d;
  }
  // chia file thành các khối ≥ 65 536 điểm, tối đa khoảng 2 500 khối
  function chiaKhoi(d) {
    const co = Math.max(65536, Math.ceil(d.n / 2500)), ds = [];
    if (!d.nen) for (let i = 0; i < d.n; i += co) { const n = Math.min(co, d.n - i); ds.push({ o: d.off + i * d.len, byte: n * d.len, n }); }
    else {
      let o = d.oKhuc, k = null;
      for (const c of d.khuc) { if (!k || k.n + c.n > Math.max(co, c.n)) ds.push((k = { o, byte: 0, n: 0, con: [] })); k.byte += c.byte; k.n += c.n; k.con.push([c.byte, c.n]); o += c.byte; }
    }
    return ds;
  }
  function Nhom(file, d) {                                   // nhóm worker, việc giao cho worker rảnh nhất
    const so = Math.max(1, Math.min(diDong() ? 2 : 6, (navigator.hardwareConcurrency || 4) - 1)), cho = new Map(), w = []; let q = 0, dem = 0;
    for (let i = 0; i < so; i++) {
      const x = new Worker(SRC); x.viec = 0; x.postMessage({ t: "mo", file, d });
      x.onmessage = (ev) => { const m = ev.data, c = cho.get(m.q); cho.delete(m.q); x.viec--; dem--; if (c) (m.loi ? c.loi(new Error(m.loi)) : c.ok(m.r)); };
      x.onerror = () => { for (const [k, c] of cho) if (c.w === x) { cho.delete(k); dem--; c.loi(new Error("Bộ đọc điểm bị lỗi")); } };
      w.push(x);
    }
    return {
      so, dangLam: () => dem,
      lam(m) { const x = w.reduce((a, b) => (b.viec < a.viec ? b : a)); x.viec++; dem++; return new Promise((ok, loi) => { cho.set(++q, { ok, loi, w: x }); x.postMessage({ ...m, q }); }); },
      caiLai(dMoi) { for (const x of w) x.postMessage({ t: "mo", file, d: dMoi }); },
      dong() { w.forEach((x) => x.terminate()); for (const c of cho.values()) c.loi(new Error("đã đóng")); cho.clear(); },
    };
  }
  const laVn = (d) => d.min[0] > 330000 && d.max[0] < 670000 && d.min[1] > 500000 && d.max[1] < 2650000;
  async function moFile(file) {
    if (!VN.tdgDocLasDau) throw new Error("Chưa nạp công cụ trắc địa");
    const d = await docDau(file);
    if (d.max[0] <= 180 && d.max[1] <= 90) throw new Error("Đám mây điểm đang ở toạ độ độ (WGS84) — xuất lại từ Metashape với hệ VN-2000 (mục Coordinate System)");
    const vn = laVn(d) && (d.he == null || typeof d.he === "number" || /vn-?2000/i.test(d.he));
    const lon0 = vn ? (typeof d.he === "number" ? d.he : S.h.getLon0()) : null;
    const M = { id: "md" + (S.dem = (S.dem || 0) + 1), file, ten: file.name, d, lon0, tuFile: typeof d.he === "number", khoi: [], quet: 0, nhom: Nhom(file, d) };
    try {
      if (d.copc) {
        M.cay = new Map(); await docTrang(M, d.copc.o, d.copc.byte);
        const g = M.cay.get("0-0-0-0"); if (!g) throw new Error("COPC thiếu nút gốc");
        if (d.rgb && g.n > 0) d.mau16 = await M.nhom.lam({ t: "mau", k: { o: g.o, byte: g.byte, n: g.n } });
      } else {
        const ds = chiaKhoi(d);
        if (d.rgb) { const k = ds[0], n1 = d.nen ? k.con[0][1] : Math.min(k.n, 65536); d.mau16 = await M.nhom.lam({ t: "mau", k: { o: k.o, byte: d.nen ? k.con[0][0] : n1 * d.len, n: n1 } }); }
        M.khoi = ds.map((k) => ({ ...k, nS: 0, nF: 0 }));
      }
    } catch (e) { M.nhom.dong(); throw e; }
    M.nhom.caiLai(d);
    M.zLo = d.min[2]; M.zHi = d.max[2];
    M.bb = M.lon0 == null ? null : khungWgs(M);
    S.may.push(M); veNutMay();
    return M;
  }
  async function docTrang(M, o, byte) {                      // một trang cây COPC: mỗi mục 32 byte
    const b = new DataView(await M.file.slice(o, o + byte).arrayBuffer()), c = M.d.copc;
    for (let p = 0; p + 32 <= b.byteLength; p += 32) {
      const L = b.getInt32(p, true), x = b.getInt32(p + 4, true), y = b.getInt32(p + 8, true), z = b.getInt32(p + 12, true), n = b.getInt32(p + 28, true); if (L < 0) continue;
      const w = (2 * c.nua) / 2 ** L, g = c.tam.map((t) => t - c.nua), k = [g[0] + x * w, g[1] + y * w, g[2] + z * w];
      const bw = [0, 1, 2].map((i) => Math.max(k[i], M.d.min[i])).concat([0, 1, 2].map((i) => Math.min(k[i] + w, M.d.max[i])));
      const nut = { L, x, y, z, n, o: Number(b.getBigUint64(p + 16, true)), byte: b.getInt32(p + 24, true), w: bw, nF: 0, cach: c.cach / 2 ** L };
      if (bw[0] <= bw[3] && bw[1] <= bw[4] && bw[2] <= bw[5]) M.cay.set(`${L}-${x}-${y}-${z}`, nut);
    }
  }
  function khungWgs(M) {
    const d = M.d, g = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const w = VN.vn2000ToWgs84(j ? d.max[1] : d.min[1], i ? d.max[0] : d.min[0], 0, M.lon0); return [w[1], w[0]]; });
    M.goc = g; const x = g.map((p) => p[0]), y = g.map((p) => p[1]);
    return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
  }

  // ============================================================ khung nhìn 3D
  const V = { gl: null, tam: [0, 0, 0], kc: 100, yaw: 0, pitch: 0.7, ban: false, mau: "rgb", co: 0, edl: 0.6, nen: true, khung: true, hv: true, tenVe: "", nganSach: 0, che: "xem", diem: [], o: [] };
  const B = { gl: null };                                     // nơi xem thứ hai: bản đồ
  const LOP = { 0: ["Chưa phân loại", [190, 190, 190]], 1: ["Chưa gán", [170, 170, 170]], 2: ["Mặt đất", [166, 110, 60]], 3: ["Cây thấp", [140, 200, 90]], 4: ["Cây vừa", [70, 170, 60]], 5: ["Cây cao", [20, 120, 40]],
    6: ["Nhà", [225, 70, 50]], 7: ["Điểm nhiễu", [255, 0, 255]], 9: ["Nước", [50, 120, 230]], 10: ["Đường sắt", [120, 90, 150]], 11: ["Đường", [90, 90, 100]], 14: ["Dây điện", [250, 210, 40]], 15: ["Cột điện", [250, 150, 40]], 17: ["Cầu", [150, 120, 100]], 18: ["Nhiễu cao", [255, 0, 255]], 19: ["Xe", [0, 190, 200]] };
  const VS = `#version 300 es
  precision highp float; precision highp int;
  layout(location=0) in ivec3 a; layout(location=1) in uvec4 c;
  uniform ivec3 uQ; uniform vec3 uS, uT; uniform mat4 uM; uniform float uCo, uF, uCach, uZ, uLo, uHi; uniform int uMau; uniform vec3 uLop[20], uX, uY;
  out vec3 vC; flat out ivec3 vA;
  vec3 thang(float t){ t=clamp(t,0.,1.); return clamp(vec3(1.5-abs(4.*t-3.),1.5-abs(4.*t-2.),1.5-abs(4.*t-1.)),0.,1.)*.9+.05; }
  void main(){
    vec3 p=vec3(a-uQ)*uS; vec3 b=vec3(p.x*p.x,p.x*p.y,p.y*p.y); p.xy+=vec2(dot(uX,b),dot(uY,b)); gl_Position=uM*vec4(p+uT,1.); vA=a;
    gl_PointSize = uCo>0. ? uCo : clamp(uCach*uF/max(gl_Position.w,1e-3),1.5,-uCo);
    vC = uMau==0 ? vec3(c.rgb)/255. : uMau==1 ? thang((p.z+uZ-uLo)/(uHi-uLo)) : uLop[min(int(c.a),19)];
  }`;
  const FS = `#version 300 es
  precision highp float; uniform float uMo; in vec3 vC; out vec4 o; void main(){ o=vec4(vC,uMo); }`;
  const FA = `#version 300 es
  precision highp float; precision highp int; flat in ivec3 vA; in vec3 vC; out ivec4 o; void main(){ o=ivec4(vA,1); }`;
  const VQ = `#version 300 es
  void main(){ gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.); }`;
  const FE = `#version 300 es
  precision highp float; uniform sampler2D uC; uniform highp sampler2D uD; uniform vec2 uN; uniform float uE,uR; out vec4 o;
  float l(ivec2 p){ float d=texelFetch(uD,p,0).r; return d>=1. ? -1. : log2(uN.x*uN.y/(uN.y-d*(uN.y-uN.x))); }
  void main(){ ivec2 p=ivec2(gl_FragCoord.xy), k=textureSize(uD,0)-1; vec4 c=texelFetch(uC,p,0); float d=l(p); bool co=texelFetch(uD,p,0).r<1.;
    if(uE>0. && co){ float s=0.;
      for(int i=0;i<8;i++){ float g=float(i)*.785398; ivec2 q=clamp(p+ivec2(round(vec2(cos(g),sin(g))*uR)),ivec2(0),k); s+= texelFetch(uD,q,0).r>=1. ? .015 : max(0.,d-l(q)); }
      c.rgb*=mix(1.,exp(-s/8.*300.*uE*.35),.85); }
    o=vec4(c.rgb,1.); }`;
  // ghép đám mây điểm lên bản đồ: làm nổi khối như FE; so độ sâu với mặt địa hình (đồi phía trước che đám mây điểm), kéo điểm về
  // phía mắt một ít để mặt địa hình thô không nuốt mất điểm nằm sát mặt đất. uA: z = uA.x + uA.y / w
  const FM = `#version 300 es
  precision highp float; uniform sampler2D uC; uniform highp sampler2D uD; uniform vec2 uA,uV; uniform float uE,uR,uB; out vec4 o;
  float w(float d){ return uA.y/(d*2.-1.-uA.x); }
  void main(){ ivec2 p=ivec2(gl_FragCoord.xy), k=textureSize(uD,0)-1; float d=texelFetch(uD,p,0).r; if(d>=1.) discard; vec4 c=texelFetch(uC,p,0); float z=w(d), l=log2(z);
    if(uE>0.){ float s=0.; for(int i=0;i<8;i++){ float g=float(i)*.785398; float q=texelFetch(uD,clamp(p+ivec2(round(vec2(cos(g),sin(g))*uR)),ivec2(0),k),0).r; s+= q>=1. ? 0. : max(0.,l-log2(w(q))); }
      c.rgb*=mix(1.,exp(-s/8.*300.*uE*.35),.85); }
    float n=uA.y/(-1.-uA.x), t=max(z*.996-uB,n*1.001); gl_FragDepth=mix(uV.x,uV.y,(uA.x+uA.y/t)*.5+.5); o=vec4(c.rgb*c.a,c.a); }`;
  const VT = `#version 300 es
  precision highp float; layout(location=0) in vec3 a; layout(location=1) in vec2 t; uniform mat4 uM; out vec2 v; void main(){ v=t; gl_Position=uM*vec4(a,1.); }`;
  const FT = `#version 300 es
  precision highp float; in vec2 v; uniform sampler2D uC; uniform vec4 uK; out vec4 o; void main(){ o = uK.a>0. ? vec4(uK.rgb,1.) : vec4(texture(uC,v).rgb*.8,1.); }`;

  // nét hình vẽ: mỗi đoạn một dải rộng uW điểm ảnh; chỗ bị đám mây điểm che thì vẽ mờ (so độ sâu với ảnh độ sâu của điểm)
  const VL = `#version 300 es
  precision highp float; layout(location=0) in vec3 a; layout(location=1) in vec3 b; uniform mat4 uM; uniform vec2 uK; uniform float uW,uG;
  void main(){ vec4 p=uM*vec4(a,1.), q=uM*vec4(b,1.); if(p.w<uG && q.w<uG){ gl_Position=vec4(2.,2.,2.,1.); return; }
    if(p.w<uG) p=mix(p,q,(uG-p.w)/(q.w-p.w)); else if(q.w<uG) q=mix(q,p,(uG-q.w)/(p.w-q.w));
    vec2 u=p.xy/p.w*uK*.5, v=q.xy/q.w*uK*.5, d=v-u; float l=length(d); d= l>1e-4 ? d/l : vec2(1.,0.); vec2 n=vec2(-d.y,d.x);
    int i=gl_VertexID; bool cuoi = i==1||i==2||i==4; float ben = (i==0||i==1||i==3) ? -1. : 1.; vec4 g = cuoi ? q : p;
    g.xy += (n*ben + d*(cuoi?1.:-1.)*.5)*uW*.5/uK*2.*g.w; gl_Position=g; }`;
  const FL = `#version 300 es
  precision highp float; uniform highp sampler2D uD; uniform vec2 uN; uniform vec4 uC; out vec4 o;
  float l(float d){ return uN.x*uN.y/(uN.y-d*(uN.y-uN.x)); }
  void main(){ float d=texelFetch(uD,ivec2(gl_FragCoord.xy),0).r, z=l(gl_FragCoord.z); bool che = d<1. && z > l(d)*1.004+.6; o=vec4(uC.rgb, uC.a*(che?.3:1.)); }`;

  function ct(g, vs, fs) {
    const p = g.createProgram();
    for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); if (!g.getShaderParameter(h, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(h)); g.attachShader(p, h); }
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = g.getUniformLocation(p, n); }
    return { p, u };
  }
  function dungGl() {
    if (V.gl) return;
    const cu = $("md3-cv"), cv = V.matGl ? cu.cloneNode() : cu; if (V.matGl) { cu.replaceWith(cv); V.matGl = false; gan(); }   // card màn hình vừa mất ngữ cảnh → khung vẽ mới
    const g = (V.gl = cv.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" }));
    if (!g) throw new Error("Trình duyệt / máy này không có WebGL2 nên không xem được 3D");
    V.pD = ct(g, VS, FS); V.pA = ct(g, VS, FA); V.pE = ct(g, VQ, FE); V.pT = ct(g, VT, FT); V.pL = ct(g, VL, FL); V.hinh = null; V.rong = g.createVertexArray();
    cv.addEventListener("webglcontextlost", () => {
      V.gl = V.f = V.fa = V.hop = V.hinh = null; V.matGl = true; V.o = []; V.M = null; if (S.chu === V) nhanChu(null); dong();
      S.h.toast("Card màn hình hết bộ nhớ — giảm Số điểm vẽ (mục Hiển thị) rồi bấm Xem 3D lại", 7000);
    });
  }
  function dungFbo(V, W, H) {                                // V: nơi xem (khung riêng / bản đồ)
    const g = V.gl; if (V.f && V.f.W === W && V.f.H === H) return;
    if (V.f) { g.deleteTexture(V.f.c); g.deleteTexture(V.f.d); g.deleteFramebuffer(V.f.b); }
    const tex = (i, f, t) => { const x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); g.texImage2D(g.TEXTURE_2D, 0, i, W, H, 0, f, t, null); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); return x; };
    const c = tex(g.RGBA8, g.RGBA, g.UNSIGNED_BYTE), d = tex(g.DEPTH_COMPONENT32F, g.DEPTH_COMPONENT, g.FLOAT), b = g.createFramebuffer();
    g.bindFramebuffer(g.FRAMEBUFFER, b); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, c, 0); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, d, 0);
    g.bindTexture(g.TEXTURE_2D, null); V.f = { W, H, c, d, b };
  }
  function napVbo(g, I) {
    const v = g.createVertexArray(), b = g.createBuffer(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, I, g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribIPointer(0, 3, g.INT, 16, 0); g.enableVertexAttribArray(1); g.vertexAttribIPointer(1, 4, g.UNSIGNED_BYTE, 16, 12); g.bindVertexArray(null);
    return { v, b, g };
  }
  const boVbo = (x) => { if (x) { x.g.deleteVertexArray(x.v); x.g.deleteBuffer(x.b); } };

  const moiKhoi = (M) => M.khoi.concat(M.cay ? [...M.cay.values()] : []);
  const thaKhoi = (M) => { for (const k of moiKhoi(M)) { boVbo(k.vS); boVbo(k.vF); k.vS = k.vF = null; k.nS = k.nF = 0; } M.diemCt = 0; };
  // mỗi lúc chỉ một nơi xem (khung riêng hoặc bản đồ) giữ điểm trên card màn hình; đổi nơi thì đưa lại từ mẫu đã đọc (k.I), không đọc lại file
  function nhanChu(v) { if (S.chu === v) return; S.may.forEach(thaKhoi); S.chu = v; }
  function dayLen(M) {                                       // mẫu thưa → card màn hình, mỗi khung hình ≤ 4 triệu điểm cho khỏi khựng; true = còn nữa
    let n = 0; for (const k of M.khoi) if (k.I && !k.vS) { if (n > 4e6) return true; k.vS = napVbo(S.chu.gl, k.I); k.nS = k.I.length / 4; n += k.nS; } return false;
  }
  const veLai = () => { if (S.chu === V) lai(); else if (S.map) S.map.triggerRepaint(); };

  const FOV = 45 * Math.PI / 180;
  function mayAnh() {                                        // máy ảnh quay quanh V.tam (E, N, H)
    const s = Math.sin(V.yaw), c = Math.cos(V.yaw), sp = Math.sin(V.pitch), cp = Math.cos(V.pitch);
    const f = [s * cp, c * cp, -sp], r = [c, -s, 0], u = [s * sp, c * sp, cp], mat = [0, 1, 2].map((i) => V.tam[i] - f[i] * V.kc);
    return { f, r, u, mat };
  }
  const cham = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function maTran(W, H, dpr = 1) {
    const m = mayAnh(), d = V.M.d; let xa = 0;
    for (let i = 0; i < 8; i++) xa = Math.max(xa, Math.hypot((i & 1 ? d.max[0] : d.min[0]) - m.mat[0], (i & 2 ? d.max[1] : d.min[1]) - m.mat[1], (i & 4 ? d.max[2] : d.min[2]) - m.mat[2]));
    xa = Math.max(xa * 1.05, V.kc * 2); const gan = Math.max(0.05, Math.min(V.kc * 0.05, xa * 0.01)), t = 1 / Math.tan(FOV / 2), as = W / H, a = (xa + gan) / (gan - xa), b = (2 * xa * gan) / (gan - xa);
    const [r, u, f] = [m.r, m.u, m.f];                       // cột chính trước; vị trí đã trừ mắt máy ảnh
    const P = new Float32Array([r[0] * t / as, u[0] * t, -f[0] * a, f[0], r[1] * t / as, u[1] * t, -f[1] * a, f[1], r[2] * t / as, u[2] * t, -f[2] * a, f[2], 0, 0, b, 0]);
    const mp = []; for (const [v, k] of [[r, as / t], [u, 1 / t]]) for (const dau of [1, -1]) mp.push([0, 1, 2].map((i) => f[i] * k + dau * v[i]));   // 4 mặt bên của tầm nhìn, đều qua mắt
    return { ...m, P, gan, xa, W, H, dpr, fx: (t * H) / 2, mp };
  }
  function chieu(c, p) {                                     // (E, N, H) → điểm ảnh CSS
    const v = [p[0] - c.mat[0], p[1] - c.mat[1], p[2] - c.mat[2]], z = cham(v, c.f); if (z < c.gan) return null;
    return [c.W / 2 + (cham(v, c.r) / z) * c.fx, c.H / 2 - (cham(v, c.u) / z) * c.fx, z];
  }
  function trongTam(c, w) {                                  // hộp w = [E0, N0, H0, E1, N1, H1] có trong tầm nhìn? → khoảng cách gần nhất, −1 = ngoài
    const ph = c.ph == null ? 1 : c.ph, z0 = c.z0 || 0;        // bản đồ: H phóng đại / ép phẳng
    const g = [(w[0] + w[3]) / 2 - c.mat[0], (w[1] + w[4]) / 2 - c.mat[1], ((w[2] + w[5]) / 2) * ph + z0 - c.mat[2]], n = [(w[3] - w[0]) / 2, (w[4] - w[1]) / 2, ((w[5] - w[2]) / 2) * ph];
    const xet = (v) => cham(v, g) + Math.abs(v[0]) * n[0] + Math.abs(v[1]) * n[1] + Math.abs(v[2]) * n[2];
    if (xet(c.f) < 0) return -1; for (const v of c.mp) if (xet(v) < 0) return -1;
    return Math.hypot(...[0, 1, 2].map((i) => Math.max(0, Math.abs(g[i]) - n[i])));
  }
  // chọn điểm cần vẽ: mỗi khối đủ dày để hai điểm cạnh nhau cách ≈ s điểm ảnh; tổng không quá ngân sách
  function chonKhoi(M, c, ngan) {
    const ds = [], can = []; let s = 1.1;
    if (M.cay) {
      for (let lan = 0; lan < 24; lan++, s *= 1.18) {
        ds.length = can.length = 0; let tong = 0;
        const di = (k) => {
          const kh = trongTam(c, k.w); if (kh < 0) return 0;
          const px = (k.cach * c.fx) / Math.max(kh, c.gan);
          if (k.n < 0) { can.push({ k, u: 1e9 }); return 0; }
          tong += k.n; let sau = 0;
          if (px > s) for (let i = 0; i < 8; i++) { const h = M.cay.get(`${k.L + 1}-${2 * k.x + (i & 1)}-${2 * k.y + ((i >> 1) & 1)}-${2 * k.z + (i >> 2)}`); if (h) sau = Math.max(sau, di(h)); }
          if (k.n > 0) { if (k.nF) ds.push({ k, v: k.vF, n: k.nF, cach: (sau || k.cach) * 1.4 }); else can.push({ k, u: px }); }
          return k.nF ? sau || k.cach : 0;
        };
        di(M.cay.get("0-0-0-0")); if (tong <= ngan) break;
      }
    } else {
      const nhin = []; for (const k of M.khoi) if (k.nS) { const kh = trongTam(c, k.w); if (kh >= 0) nhin.push([k, (k.A * c.fx * c.fx) / Math.max(kh, c.gan) ** 2]); }
      for (let lan = 0; lan < 60; lan++, s *= 1.12) { let t = 0; for (const [k, a] of nhin) t += Math.min(a / (s * s), k.nF || k.nS); if (t <= ngan) break; }
      for (const [k, a] of nhin) {
        const m = a / (s * s), n = Math.max(1, Math.min(Math.ceil(m), k.nF || k.nS));
        if (!k.nF && k.n > k.nS * 1.2 && m > k.nS * 1.3) can.push({ k, u: m / k.nS });
        ds.push({ k, v: k.nF ? k.vF : k.vS, n, cach: Math.sqrt(k.A / n) * 1.6 });
      }
    }
    can.sort((a, b) => b.u - a.u);
    return { ds, can };
  }
  function veDiem(g, M, pr, c, ds, coPx, mau) {
    const u = pr.u, d = M.d; g.useProgram(pr.p);
    g.uniform3fv(u.uS, d.s); g.uniform1f(u.uCo, coPx > 0 ? coPx : -9 * c.dpr); g.uniform1f(u.uF, c.fx * (c.tl || 1) * (c.tl2 || 1)); if (u.uMo) g.uniform1f(u.uMo, c.mo || 1);
    if (!c.maKhoi) { g.uniformMatrix4fv(u.uM, false, c.P); g.uniform3f(u.uX, 0, 0, 0); g.uniform3f(u.uY, 0, 0, 0); } else { g.uniform3fv(u.uX, c.qx); g.uniform3fv(u.uY, c.qy); g.uniform3f(u.uT, 0, 0, 0); }
    g.uniform1f(u.uLo, M.zLo); g.uniform1f(u.uHi, Math.max(M.zLo + 0.01, M.zHi)); g.uniform1i(u.uMau, mau === "rgb" ? 0 : mau === "cao" ? 1 : 2);
    if (u.uLop) { const l = new Float32Array(60); for (let i = 0; i < 20; i++) l.set((LOP[i] || LOP[0])[1].map((x) => x / 255), 3 * i); g.uniform3fv(u.uLop, l); }
    for (const x of ds) {
      const q = x.k.q, t = [0, 1, 2].map((i) => q[i] * d.s[i] + d.o[i]); g.uniform3iv(u.uQ, q); g.uniform1f(u.uZ, t[2]); g.uniform1f(u.uCach, x.cach);
      if (c.maKhoi) g.uniformMatrix4fv(u.uM, false, c.maKhoi(t)); else g.uniform3f(u.uT, t[0] - c.mat[0], t[1] - c.mat[1], t[2] - c.mat[2]);
      g.bindVertexArray(x.v.v); g.drawArrays(g.POINTS, 0, x.n);
    }
    g.bindVertexArray(null);
  }
  function veTam(c, buf, n, che, mau, tex) {                 // mảng tam giác / đường (toạ độ trừ V.goc)
    const g = V.gl, pr = V.pT; g.useProgram(pr.p); const m = c.P.slice(), t = [0, 1, 2].map((i) => V.goc[i] - c.mat[i]);
    for (let i = 0; i < 4; i++) m[12 + i] = c.P[i] * t[0] + c.P[4 + i] * t[1] + c.P[8 + i] * t[2] + c.P[12 + i];
    g.uniformMatrix4fv(pr.u.uM, false, m); g.uniform4fv(pr.u.uK, mau || [0, 0, 0, 0]); if (tex) { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tex); g.uniform1i(pr.u.uC, 0); }
    g.bindVertexArray(buf.v); g.drawArrays(che, 0, n); g.bindVertexArray(null);
  }
  function mangTam(a) { const g = V.gl, v = g.createVertexArray(), b = g.createBuffer(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, new Float32Array(a), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 20, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 2, g.FLOAT, false, 20, 12); g.bindVertexArray(null); return { v, b, g }; }

  // nền ảnh vệ tinh dưới đám mây điểm: 2 lớp ô Esri (xa: thô, gần: nét), góc ô đổi WGS84 → VN-2000 bằng thuật toán của ứng dụng
  function napNen() {
    V.o.forEach((o) => { boVbo(o.m); if (o.t && V.gl) V.gl.deleteTexture(o.t); }); V.o = []; const M = V.M; if (!M || !V.gl || M.lon0 == null) return; const d = M.d;
    const zN = M.zLo - 0.3, r = Math.max(d.max[0] - d.min[0], d.max[1] - d.min[1], 20), tam = [(d.min[0] + d.max[0]) / 2, (d.min[1] + d.max[1]) / 2];
    const Mx = (lo, z) => ((lo + 180) / 360) * 2 ** z, My = (la, z) => { const s = Math.sin(la * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; }, La = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
    for (const [he, luoi] of [[9, 5], [1.5, 6]]) {
      const w = VN.vn2000ToWgs84(tam[1], tam[0], 0, M.lon0), met = 40075016.7 * Math.cos(w[0] * Math.PI / 180), z = Math.max(3, Math.min(18, Math.floor(Math.log2((met * luoi) / (r * he))))), nua = (r * he) / 2 / met * 2 ** z, cx = Mx(w[1], z), cy = My(w[0], z);
      for (let y = Math.floor(cy - nua); y <= Math.floor(cy + nua); y++) for (let x = Math.floor(cx - nua); x <= Math.floor(cx + nua); x++) {
        const N = 4, a = [], P = (i, j) => { const v = VN.wgs84ToVn2000(La(y + j / N, z), ((x + i / N) / 2 ** z) * 360 - 180, 0, M.lon0); return [v[1] - V.goc[0], v[0] - V.goc[1], zN - V.goc[2], i / N, j / N]; };
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) a.push(...P(i, j), ...P(i + 1, j), ...P(i, j + 1), ...P(i + 1, j), ...P(i + 1, j + 1), ...P(i, j + 1));
        const o = { m: mangTam(a), n: N * N * 6, t: null }, im = new Image(); V.o.push(o); im.crossOrigin = "anonymous";
        im.onload = () => { if (!V.gl || !V.o.includes(o)) return; const g = V.gl; o.t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, o.t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE); lai(); };
        im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
      }
    }
  }
  function lai() { if (V.ban || !V.M || $("md3").hidden) return; V.ban = true; requestAnimationFrame(khung1); }
  function khung1() {
    V.ban = false; if (!V.M || !V.gl || $("md3").hidden) return; nhanChu(V); if (dayLen(V.M)) lai();
    const g = V.gl, cv = $("md3-cv"), dpr = Math.min(devicePixelRatio || 1, diDong() ? 1.5 : 2), W = Math.max(1, Math.round(cv.clientWidth * dpr)), H = Math.max(1, Math.round(cv.clientHeight * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    dungFbo(V, W, H); const c = maTran(W, H, dpr), nhanh = performance.now() - V.dong < 160, { ds, can } = chonKhoi(V.M, c, nhanh ? V.nganSach * 0.4 : V.nganSach); V.ds = ds;   // đang xoay: vẽ ít hơn cho mượt
    if (nhanh) { clearTimeout(V.hen); V.hen = setTimeout(lai, 200); }
    g.bindFramebuffer(g.FRAMEBUFFER, V.f.b); g.viewport(0, 0, W, H); g.clearColor(0.07, 0.09, 0.1, 1); g.disable(g.BLEND); g.depthMask(true); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.disable(g.DEPTH_TEST); if (V.nen) for (const o of V.o) if (o.t) veTam(c, o.m, o.n, g.TRIANGLES, null, o.t);
    g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); veDiem(g, V.M, V.pD, c, ds, V.co * dpr, V.mau);
    if (V.khung && V.hop) { g.depthMask(false); veTam(c, V.hop, 24, g.LINES, [0.95, 0.45, 0.4, 1]); g.depthMask(true); }
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.disable(g.DEPTH_TEST); const e = V.pE; g.useProgram(e.p);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, V.f.c); g.uniform1i(e.u.uC, 0); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, V.f.d); g.uniform1i(e.u.uD, 1);
    g.uniform2f(e.u.uN, c.gan, c.xa); g.uniform1f(e.u.uE, V.edl); g.uniform1f(e.u.uR, Math.max(1, Math.round(1.4 * dpr))); g.bindVertexArray(V.rong); g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(null);
    veHinh(c, dpr);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, null);   // không để ảnh đích còn gắn khi vẽ khung sau
    V.c = maTran(cv.clientWidth, cv.clientHeight); veDo(); veTt(ds, can); if (!nhanh) napThem(V.M, ds, can, V.nganSach);
  }
  // ---- mặt trên của đám mây điểm: lưới ô ghi độ cao lớn nhất (từ các điểm đã nạp) → đặt hình vẽ lên mặt, đổi góc nhìn từ bản đồ về
  function ghiLuoi(M, I) {
    const d = M.d, L = M.luoi || (M.luoi = (() => { const g = Math.max((d.max[0] - d.min[0]) / 700, (d.max[1] - d.min[1]) / 700, 0.05), W = Math.ceil((d.max[0] - d.min[0]) / g) + 1, H = Math.ceil((d.max[1] - d.min[1]) / g) + 1; return { g, W, H, z: new Float32Array(W * H).fill(NaN), t: new Float32Array(W * H).fill(NaN), co: 0, phien: 0 }; })());
    const kx = d.s[0] / L.g, ky = d.s[1] / L.g, bx = (d.o[0] - d.min[0]) / L.g, by = (d.o[1] - d.min[1]) / L.g;
    for (let i = 0; i < I.length; i += 4) { const x = (I[i] * kx + bx) | 0, y = (I[i + 1] * ky + by) | 0; if (x < 0 || y < 0 || x >= L.W || y >= L.H) continue; const k = y * L.W + x, z = I[i + 2] * d.s[2] + d.o[2]; if (!(L.z[k] >= z)) L.z[k] = z; if (!(L.t[k] <= z)) { if (L.t[k] !== L.t[k]) L.co++; L.t[k] = z; } }
    L.phien++;
  }
  function caoTai(M, e, n) {                                 // độ cao mặt trên tại (E, N); ô trống lấy ô có điểm gần nhất, ngoài đám mây điểm → null
    const L = M.luoi, d = M.d; if (!L) return null; const x = Math.floor((e - d.min[0]) / L.g), y = Math.floor((n - d.min[1]) / L.g); if (x < 0 || y < 0 || x >= L.W || y >= L.H) return null;
    for (let r = 0; r <= 12; r++) { let z = NaN; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : Math.max(1, 2 * r)) { const u = x + i, v = y + j; if (u < 0 || v < 0 || u >= L.W || v >= L.H) continue; const h = L.z[v * L.W + u]; if (h === h && !(z >= h)) z = h; } if (z === z) return z; }
    return null;
  }
  // đường (E, N) → chia nhỏ theo ô lưới, đặt lên mặt; trung vị 5 điểm để vài điểm nhiễu bay cao không làm đường nhảy vọt
  function phuMat(M, pts, kin) {
    const ra = [], ds = kin ? pts.concat([pts[0]]) : pts, g = M.luoi ? M.luoi.g : 5;
    for (let i = 0; i < ds.length; i++) { if (!i) { ra.push([ds[0][0], ds[0][1]]); continue; } const a = ds[i - 1], b = ds[i], n = Math.max(1, Math.min(600, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (g * 1.5)))); for (let k = 1; k <= n; k++) ra.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
    const z = ra.map((p) => caoTai(M, p[0], p[1])); return ra.map((p, i) => { const w = z.slice(Math.max(0, i - 2), i + 3).filter((v) => v != null).sort((a, b) => a - b); return [p[0], p[1], (w.length ? w[w.length >> 1] : M.zLo) + 0.3]; });
  }
  // lớp Vẽ hình (hinhve.js, kinh vĩ độ) → nét trên đám mây điểm; đổi WGS84 → VN-2000 theo kinh tuyến trục của file bằng thuật toán của ứng dụng
  function dungHinh() {
    const M = V.M, g = V.gl; if (V.hinh) V.hinh.ds.forEach((h) => boVbo(h.m)); V.hinh = { M, phien: M.luoi ? M.luoi.phien : 0, luc: performance.now(), ds: [] }; if (M.lon0 == null) return;
    for (const h of VN.hinhVeDs ? VN.hinhVeDs() : []) {
      if (h.an || !h.pts || h.pts.length < 2) continue;
      const kin = h.loai === "vung", en = h.pts.map((p) => { const v = VN.wgs84ToVn2000(p[1], p[0], 0, M.lon0); return [v[1], v[0]]; }), p = phuMat(M, en, kin), a = new Float32Array((p.length - 1) * 6);
      for (let i = 1; i < p.length; i++) for (let k = 0; k < 3; k++) { a[6 * (i - 1) + k] = p[i - 1][k] - V.goc[k]; a[6 * (i - 1) + 3 + k] = p[i][k] - V.goc[k]; }
      const v = g.createVertexArray(), b = g.createBuffer(); g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, a, g.STATIC_DRAW);
      for (const i of [0, 1]) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 3, g.FLOAT, false, 24, 12 * i); g.vertexAttribDivisor(i, 1); } g.bindVertexArray(null);
      const c = /^#?([0-9a-f]{6})/i.exec(h.mau || ""), so6 = c ? parseInt(c[1], 16) : 0xffd400;
      const t = kin ? en.reduce((s, q) => [s[0] + q[0] / en.length, s[1] + q[1] / en.length], [0, 0]) : p[p.length >> 1], zt = caoTai(M, t[0], t[1]);
      V.hinh.ds.push({ m: { v, b, g }, n: p.length - 1, mau: [(so6 >> 16) / 255, ((so6 >> 8) & 255) / 255, (so6 & 255) / 255, 1], day: Math.max(2, Number(h.day) || 2), ten: h.ten || "", nhan: [t[0], t[1], zt == null ? M.zLo : zt] });
    }
  }
  function veHinh(c, dpr) {
    const M = V.M, g = V.gl; if (!V.hv) return;
    const cu = V.hinh, ph = M.luoi ? M.luoi.phien : 0; if (!cu || cu.M !== M || (cu.phien !== ph && performance.now() - cu.luc > 1500)) dungHinh(); if (!V.hinh.ds.length) return;
    const p = V.pL, m = c.P.slice(), t = [0, 1, 2].map((i) => V.goc[i] - c.mat[i]); for (let i = 0; i < 4; i++) m[12 + i] = c.P[i] * t[0] + c.P[4 + i] * t[1] + c.P[8 + i] * t[2] + c.P[12 + i];
    g.useProgram(p.p); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, V.f.d); g.uniform1i(p.u.uD, 1); g.uniformMatrix4fv(p.u.uM, false, m); g.uniform2f(p.u.uK, c.W, c.H); g.uniform2f(p.u.uN, c.gan, c.xa); g.uniform1f(p.u.uG, c.gan * 1.01);
    g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    for (const h of V.hinh.ds) for (const [w, mau] of [[h.day + 2.5, [0, 0, 0, 0.55]], [h.day, h.mau]]) { g.bindVertexArray(h.m.v); g.uniform1f(p.u.uW, w * dpr); g.uniform4fv(p.u.uC, mau); g.drawArraysInstanced(g.TRIANGLES, 0, 6, h.n); }
    g.bindVertexArray(null); g.disable(g.BLEND);
  }
  // ---- đổi qua lại với bản đồ vệ tinh 3D, giữ chỗ đang nhìn, hướng, độ nghiêng, tỉ lệ
  // MapLibre: 1 điểm ảnh ở tâm = chu vi · cos φ / (512 · 2^zoom) mét; khung này: bề cao nhìn thấy ở tâm = 2 · kc · tan(FOV / 2)
  const CHU_VI = 40075016.686;
  const gocBanDo = (o) => ({ zoom: Math.log2((CHU_VI * Math.cos((o.lat * Math.PI) / 180) * o.cao) / (512 * 2 * o.kc * Math.tan(FOV / 2))), pitch: Math.max(0, Math.min(85, 90 - (o.pitch * 180) / Math.PI)), bearing: ((((o.yaw * 180) / Math.PI + 180) % 360) + 360) % 360 - 180 });
  const gocMay = (o) => ({ kc: (CHU_VI * Math.cos((o.lat * Math.PI) / 180) * o.cao) / (512 * 2 ** o.zoom * 2 * Math.tan(FOV / 2)), pitch: ((90 - o.pitch) * Math.PI) / 180, yaw: (o.bearing * Math.PI) / 180 });
  function sangBanDo() {
    const M = V.M, m = S.map, c = V.c; if (!M || M.lon0 == null || !c) return;
    const q = layDiem(c.W / 2, c.H / 2, 24), t = q || V.tam, kc = q ? Math.max(1, cham([0, 1, 2].map((i) => q[i] - c.mat[i]), c.f)) : V.kc, w = VN.vn2000ToWgs84(t[1], t[0], 0, M.lon0);
    batBd(M, true); dong(); const b = document.querySelector('.basemap button[data-base="sat"]'); if (b && b.getAttribute("aria-pressed") !== "true" && !document.querySelector('.basemap button[data-base="gsat"][aria-pressed="true"]')) b.click();
    if (VN.dh3dBat && !VN.dh3dDangBat()) VN.dh3dBat(true, false);
    m.stop(); try { m.setMaxPitch(85); } catch (_) { /* bỏ qua */ }
    m.jumpTo({ center: [w[1], w[0]], ...gocBanDo({ lat: w[0], cao: m.getContainer().clientHeight, kc, pitch: V.pitch, yaw: V.yaw }) });
    S.h.toast("Đám mây điểm đang hiện trên bản đồ vệ tinh 3D — bấm ☁ ở cột nút bên phải để về khung riêng", 4500);
  }
  function veDamMay() {
    const M = S.may.includes(V.M) ? V.M : S.may[S.may.length - 1], m = S.map; if (!M) return;
    const l = m.getCenter(), o = gocMay({ lat: l.lat, zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing(), cao: m.getContainer().clientHeight });
    try { xem(M); } catch (e) { S.h.toast(e.message, 5000); return; } if (M.lon0 == null) return;
    const v = VN.wgs84ToVn2000(l.lat, l.lng, 0, M.lon0), z = caoTai(M, v[1], v[0]); if (z == null) { S.h.toast("Bản đồ đang xem chỗ khác — hiện toàn cảnh đám mây điểm"); nhinTron(); return; }
    V.tam = [v[1], v[0], z]; V.kc = Math.max(1, o.kc); V.pitch = o.pitch; V.yaw = o.yaw; lai();
  }
  const nutMay = { onAdd() { const d = document.createElement("div"); d.className = "maplibregl-ctrl maplibregl-ctrl-group md3-ctl"; d.hidden = true; d.innerHTML = '<button type="button" class="md3-ctl-nut" title="Về khung đám mây điểm 3D, giữ chỗ và hướng đang nhìn" aria-label="Về đám mây điểm 3D">☁</button>'; d.firstChild.addEventListener("click", veDamMay); return (this.d = d); }, onRemove() { this.d.remove(); } };
  const veNutMay = () => { if (nutMay.d) nutMay.d.hidden = !S.may.length; };
  // nạp thêm chi tiết chỗ đang nhìn, bỏ khối lâu không dùng khi quá nhiều
  function napThem(M, dsVe, can, ngan) {
    const chu = S.chu; M.luot = (M.luot || 0) + 1; for (const x of dsVe) x.k.dung = M.luot;
    for (const { k } of can) {
      if (M.nhom.dangLam() >= M.nhom.so * 2) break; if (k.dangNap || k.hong) continue; k.dangNap = true;
      if (k.n < 0) { docTrang(M, k.o, k.byte).then(veLai, () => { k.hong = true; }).finally(() => { k.dangNap = false; }); continue; }
      const gl = chu.gl;
      M.nhom.lam({ t: "khoi", k: { o: k.o, byte: k.byte, n: k.n, con: k.con } }).then((r) => {
        if (!S.may.includes(M)) return; if (M.cay && !k.daGhi) { ghiLuoi(M, r.I); k.daGhi = true; } if (S.chu !== chu || chu.gl !== gl) return;
        k.vF = napVbo(gl, r.I); k.nF = k.n; k.dung = M.luot; M.diemCt = (M.diemCt || 0) + k.n; if (!k.q) k.q = [r.bb[0], r.bb[1], r.bb[2]];
        const tran = ngan * 2.5;
        if (M.diemCt > tran) { const cu = (M.cay ? [...M.cay.values()] : M.khoi).filter((x) => x.nF && x !== k && x.dung < M.luot && x.L !== 0).sort((a, b) => a.dung - b.dung); for (const x of cu) { if (M.diemCt <= tran) break; M.diemCt -= x.nF; boVbo(x.vF); x.vF = null; x.nF = 0; } }
      }, (e) => { if (S.may.includes(M)) { k.hong = true; V.loi = e.message; } }).finally(() => { k.dangNap = false; veLai(); });
    }
  }
  // lượt quét đầu: mẫu thưa mọi khối
  async function quet(M) {
    if (M.cay || M.daQuet) return; M.daQuet = true;
    const tong = Math.min(M.d.n, diDong() ? 2e6 : (navigator.deviceMemory || 8) >= 8 ? 10e6 : 5e6), ti = tong / M.d.n; let i = 0, xong = 0;
    // xen kẽ thứ tự để toàn cảnh hiện dần đều khắp
    const buoc = Math.max(1, Math.round(Math.sqrt(M.khoi.length))), tt = [], zs = []; for (let a = 0; a < buoc; a++) for (let b = a; b < M.khoi.length; b += buoc) tt.push(b);
    const chay = async () => {
      while (i < tt.length && S.may.includes(M)) {
        const k = M.khoi[tt[i++]];
        try {
          const r = await M.nhom.lam({ t: "khoi", k: { o: k.o, byte: k.byte, n: k.n, con: k.con }, lay: Math.max(64, Math.round(k.n * ti)) });
          if (!S.may.includes(M)) return;
          k.q = [r.bb[0], r.bb[1], r.bb[2]]; k.A = r.A; const d = M.d; k.w = [0, 1, 2, 3, 4, 5].map((j) => r.bb[j] * d.s[j % 3] + d.o[j % 3]);
          ghiLuoi(M, r.I); k.I = r.I; for (let j = 0; j < Math.min(40, r.I.length / 4); j++) zs.push(r.I[4 * j + 2]);
        } catch (e) { if (!S.may.includes(M)) return; k.hong = true; V.loi = e.message; }
        M.quet = ++xong / tt.length; if (performance.now() - (M.veLuc || 0) > 400) { M.veLuc = performance.now(); veLai(); ttBd(M); }   // đang đọc: vẽ lại vừa phải
      }
    };
    await Promise.all(Array.from({ length: M.nhom.so * 2 }, chay));
    if (!S.may.includes(M)) return;
    if (zs.length) { zs.sort((a, b) => a - b); const z = (p) => zs[Math.min(zs.length - 1, Math.floor(p * zs.length))] * M.d.s[2] + M.d.o[2]; M.zLo = z(0.005); M.zHi = z(0.995); }
    M.quet = 1; if (V.M === M) napNen(); veLai(); capDay(M); ttBd(M);
  }

  // ============================================================ bấm điểm, đo
  function layDiem(x, y, r = 9) {                            // điểm gần chỗ bấm nhất → [E, N, H] đúng số trong file
    const g = V.gl, c = V.c, cv = $("md3-cv"); if (!g || !c || !V.ds) return null; const k = 2 * r + 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!V.fa) { const t = g.createTexture(), rb = g.createRenderbuffer(), b = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32I, 64, 64); g.bindRenderbuffer(g.RENDERBUFFER, rb); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, 64, 64); g.bindFramebuffer(g.FRAMEBUFFER, b); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, rb); V.fa = b; }
    g.bindFramebuffer(g.FRAMEBUFFER, V.fa); g.viewport(0, 0, k, k); g.depthMask(true); g.clearBufferiv(g.COLOR, 0, [0, 0, 0, 0]); g.clearBufferfv(g.DEPTH, 0, [1]); g.enable(g.DEPTH_TEST); g.disable(g.BLEND);
    // phóng ma trận chiếu vào ô k×k quanh con trỏ
    const sx = W / k, sy = H / k, tx = (1 - (2 * (x + 0.5)) / W) * sx, ty = ((2 * (y + 0.5)) / H - 1) * sy, P = c.P.slice();
    for (let j = 0; j < 4; j++) { P[4 * j] = c.P[4 * j] * sx + c.P[4 * j + 3] * tx; P[4 * j + 1] = c.P[4 * j + 1] * sy + c.P[4 * j + 3] * ty; }
    veDiem(g, V.M, V.pA, { ...c, P }, V.ds, V.co || 3, V.mau); const o = new Int32Array(k * k * 4); g.readPixels(0, 0, k, k, g.RGBA_INTEGER, g.INT, o); g.bindFramebuffer(g.FRAMEBUFFER, null);
    let tot = null, m = 1e9; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const p = 4 * (j * k + i), q = (i - r) ** 2 + (j - r) ** 2; if (o[p + 3] && q < m) { m = q; tot = [o[p], o[p + 1], o[p + 2]]; } }
    return tot && tot.map((v, i) => v * V.M.d.s[i] + V.M.d.o[i]);
  }
  const so = (v, n = 3) => S.h.fmt(v, n);
  function tinhDo(p) {                                       // các đoạn đo: ngang, nghiêng, ΔH; ≥ 3 điểm: diện tích mặt bằng khép kín
    const r = { ng: 0, nghieng: 0, dh: 0, S: 0 }; for (let i = 1; i < p.length; i++) { const e = p[i][0] - p[i - 1][0], n = p[i][1] - p[i - 1][1], h = p[i][2] - p[i - 1][2]; r.ng += Math.hypot(e, n); r.nghieng += Math.hypot(e, n, h); }
    if (p.length > 1) r.dh = p[p.length - 1][2] - p[0][2];
    if (p.length > 2) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[0][0]) * (p[i][1] - p[0][1]) - (p[i][0] - p[0][0]) * (p[j][1] - p[0][1]); r.S = Math.abs(s) / 2; }
    return r;
  }
  const laVe = () => V.che === "vung" || V.che === "duong";
  const tenMoi = (l) => { const t = l === "vung" ? "Vùng 3D " : "Đường 3D "; let i = 1; const co = new Set((VN.hinhVeDs ? VN.hinhVeDs() : []).map((h) => h.ten)); while (co.has(t + i)) i++; return t + i; };
  function veKq() {
    const h = $("md3-kq"), p = V.diem, M = V.M; h.hidden = !p.length; if (!p.length) return;
    if (laVe()) {
      const r = tinhDo(p), kin = V.che === "vung", du = p.length >= (kin ? 3 : 2), dong = r.ng + (kin && p.length > 2 ? Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) : 0);
      h.innerHTML = `<table><tr><td>Số đỉnh</td><td><b>${p.length}</b></td></tr><tr><td>${kin ? "Chu vi" : "Chiều dài"} (mặt bằng)</td><td><b>${so(dong, 2)} m</b></td></tr>${kin && du ? `<tr><td>Diện tích (mặt bằng)</td><td><b>${so(r.S, 1)} m²</b></td></tr>` : ""}</table>
        <label class="md3-tenve">Tên <input type="text" id="md3-tenve" maxlength="80" value="${S.h.escapeHtml(V.tenVe || "")}"></label>
        <div class="md3-hang"><button type="button" data-md3="luuve" class="md3-chinh" ${du ? "" : "disabled"}>Lưu vào Vẽ hình</button><button type="button" data-md3="lui">↶ Bỏ đỉnh cuối</button><button type="button" data-md3="xoado">Huỷ</button></div>`;
      $("md3-tenve").addEventListener("input", (e) => { V.tenVe = e.target.value; });
    } else if (V.che === "do") {
      const r = tinhDo(p); h.innerHTML = (p.length < 2 ? `<p>Đã chọn điểm 1 — bấm điểm tiếp theo.</p>` : `<table><tr><td>Khoảng cách ngang</td><td><b>${so(r.ng, 2)} m</b></td></tr><tr><td>Khoảng cách nghiêng</td><td><b>${so(r.nghieng, 2)} m</b></td></tr><tr><td>Chênh cao cuối − đầu</td><td><b>${r.dh > 0 ? "+" : ""}${so(r.dh, 2)} m</b></td></tr>` +
        (p.length === 2 && r.ng > 0.005 ? `<tr><td>Độ dốc</td><td>${so((100 * r.dh) / r.ng, 1)} % (${so(Math.atan2(r.dh, r.ng) * 180 / Math.PI, 1)}°)</td></tr>` : "") + (p.length > 2 ? `<tr><td>Diện tích nếu khép kín (mặt bằng)</td><td>${so(r.S, 1)} m²</td></tr>` : "") + `</table>`) +
        `<div class="md3-hang"><button type="button" data-md3="lui">↶ Bỏ điểm cuối</button><button type="button" data-md3="xoado">Xoá phép đo</button></div>`;
    } else {
      const q = p[0], w = M.lon0 != null && VN.vn2000ToWgs84(q[1], q[0], q[2], M.lon0);
      h.innerHTML = `<table><tr><td>X (Bắc)</td><td><b>${so(q[1])}</b></td></tr><tr><td>Y (Đông)</td><td><b>${so(q[0])}</b></td></tr><tr><td>H</td><td><b>${so(q[2])} m</b></td></tr>${w ? `<tr><td>WGS84</td><td>${w[0].toFixed(7)}, ${w[1].toFixed(7)}</td></tr>` : ""}</table>` +
        `<div class="md3-hang"><button type="button" data-md3="chep">Sao chép</button>${w ? `<button type="button" data-md3="moc">Lưu thành mốc</button><button type="button" data-md3="bando">Xem trên bản đồ</button>` : ""}</div>`;
    }
  }
  function veDo() {                                          // dấu điểm, đoạn đo, mũi tên Bắc trên lớp 2D
    const cv = $("md3-2d"), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); $("md3-bac").style.transform = `rotate(${-V.yaw}rad)`;
    const p = V.diem.map((q) => chieu(V.c, q)); if (V.che === "vung" && p.length > 2 && p.every(Boolean)) { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); x.fillStyle = "rgba(255,212,0,.18)"; x.fill(); x.lineWidth = 2; x.strokeStyle = "#ffd400"; x.setLineDash([6, 5]); x.stroke(); x.setLineDash([]); }
    if (V.hv && V.hinh && V.hinh.M === V.M) { x.font = "600 13px system-ui, sans-serif"; x.textAlign = "center"; for (const h of V.hinh.ds) { const q = h.ten && chieu(V.c, h.nhan); if (!q) continue; x.lineWidth = 4; x.strokeStyle = "rgba(0,0,0,.8)"; x.strokeText(h.ten, q[0], q[1]); x.fillStyle = "#fff"; x.fillText(h.ten, q[0], q[1]); } }
    x.font = "600 13px system-ui, sans-serif"; x.textAlign = "center";
    for (let i = 1; i < p.length; i++) if (p[i] && p[i - 1]) {
      x.lineWidth = 2.5; x.strokeStyle = "#ffd400"; x.beginPath(); x.moveTo(p[i - 1][0], p[i - 1][1]); x.lineTo(p[i][0], p[i][1]); x.stroke();
      const t = so(tinhDo([V.diem[i - 1], V.diem[i]]).ng, 2) + " m", a = (p[i][0] + p[i - 1][0]) / 2, b = (p[i][1] + p[i - 1][1]) / 2 - 7; x.lineWidth = 4; x.strokeStyle = "rgba(0,0,0,.8)"; x.strokeText(t, a, b); x.fillStyle = "#fff"; x.fillText(t, a, b);
    }
    for (const q of p) if (q) { x.beginPath(); x.arc(q[0], q[1], 5, 0, 7); x.fillStyle = "#ff3b30"; x.fill(); x.lineWidth = 2; x.strokeStyle = "#fff"; x.stroke(); }
  }
  function veTt(ds, can) {
    const M = V.M, n = ds.reduce((s, x) => s + x.n, 0), xong = M.cay || M.quet >= 1, dangNap = can.some((x) => !x.k.hong) || M.nhom.dangLam() > 0;
    $("md3-tt").textContent = `${so(M.d.n, 0)} điểm · đang vẽ ${so(n, 0)}` + (xong ? (dangNap ? " · đang nạp chi tiết…" : "") : ` · đang đọc file ${Math.round(M.quet * 100)} %`) + (V.loi ? ` · ⚠ ${V.loi}` : "");
    $("md3-pt").style.width = xong ? "0" : `${M.quet * 100}%`;
  }

  // ============================================================ điều khiển
  function nhinTron(huong) {
    const M = V.M, d = M.d, b = [d.max[0] - d.min[0], d.max[1] - d.min[1], M.zHi - M.zLo]; V.tam = [(d.min[0] + d.max[0]) / 2, (d.min[1] + d.max[1]) / 2, (M.zLo + M.zHi) / 2];
    const cv = $("md3-cv"), as = Math.min(1, cv.clientWidth / Math.max(1, cv.clientHeight)); V.kc = Math.max(1, (Math.hypot(...b) / 2 / Math.tan(FOV / 2) / as) * 0.8);
    if (huong) nhinTu(huong); lai();
  }
  function nhinTu(h) { const g = { tren: [0, Math.PI / 2], bac: [Math.PI, 0.12], nam: [0, 0.12], dong: [-Math.PI / 2, 0.12], tay: [Math.PI / 2, 0.12], nghieng: [0, 0.7] }[h]; if (g) { V.yaw = g[0]; V.pitch = g[1]; lai(); } }
  function dich(dx, dy) { const m = mayAnh(), k = V.kc / V.c.fx; for (let i = 0; i < 3; i++) V.tam[i] += (-m.r[i] * dx + m.u[i] * dy) * k; }
  function phong(t, x, y) {                                  // phóng vào chỗ con trỏ: dời tâm quay về phía điểm đang trỏ
    const c = V.c, moi = !(performance.now() - V.troLuc < 500), q = moi ? layDiem(x, y, 12) : V.tro; V.tro = q; V.troLuc = performance.now();
    const cu = V.kc; V.kc = Math.max(0.3, Math.min(V.kc * t, 60000)); const tt = V.kc / cu; if (tt === 1) return;
    let g = q; if (!g) { const k = cu / c.fx, a = (x - c.W / 2) * k, b = (c.H / 2 - y) * k; g = [0, 1, 2].map((i) => V.tam[i] + c.r[i] * a + c.u[i] * b); }
    for (let i = 0; i < 3; i++) V.tam[i] = g[i] + (V.tam[i] - g[i]) * tt;
  }
  function gan() {
    const cv = $("md3-cv"), P = new Map(); let di = 0, truoc = null, chamCuoi = 0;
    const dong1 = () => { V.dong = performance.now(); lai(); }, vt = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    cv.addEventListener("pointerdown", (e) => { try { cv.setPointerCapture(e.pointerId); } catch (_) { /* con trỏ giả lập */ } P.set(e.pointerId, vt(e)); di = P.size === 1 ? 0 : 99; truoc = null; });
    cv.addEventListener("pointermove", (e) => {
      if (!P.has(e.pointerId)) return; const a = P.get(e.pointerId), b = vt(e), dx = b[0] - a[0], dy = b[1] - a[1]; P.set(e.pointerId, b); di += Math.abs(dx) + Math.abs(dy);
      if (di < 5) return;
      if (P.size === 2) { const [p, q] = [...P.values()], g = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], l = Math.hypot(p[0] - q[0], p[1] - q[1]); if (truoc) { dich(g[0] - truoc.g[0], g[1] - truoc.g[1]); if (l > 10 && truoc.l > 10) phong(truoc.l / l, g[0], g[1]); } truoc = { g, l }; }
      else if (e.buttons & 6 || e.shiftKey) dich(dx, dy);
      else { V.yaw += dx * 0.006; V.pitch = Math.max(-1.55, Math.min(Math.PI / 2, V.pitch + dy * 0.006)); }
      dong1();
    });
    const nha = (e) => {
      if (!P.has(e.pointerId)) return; P.delete(e.pointerId); truoc = null; if (P.size || e.type === "pointercancel" || di >= 5 || e.button > 0) return;
      const [x, y] = vt(e), t = performance.now();
      if (V.che === "xem") { if (t - chamCuoi < 350) { const q = layDiem(x, y, 14); if (q) bayToi(q); chamCuoi = 0; } else chamCuoi = t; return; }
      const q = layDiem(x, y, e.pointerType === "touch" ? 16 : 9); if (!q) { S.h.toast("Không có điểm nào ở chỗ bấm — phóng gần thêm rồi bấm lại"); return; }
      if (V.che === "do" || laVe()) V.diem.push(q); else V.diem = [q]; veKq(); lai();
    };
    cv.addEventListener("pointerup", nha); cv.addEventListener("pointercancel", nha);
    cv.addEventListener("wheel", (e) => { e.preventDefault(); if (!V.c) return; const [x, y] = vt(e); phong(Math.exp(Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0016), x, y); dong1(); }, { passive: false });
    new ResizeObserver(lai).observe(cv);
  }
  function bayToi(q) { const a = V.tam.slice(), k0 = V.kc, k1 = V.kc * 0.55, t0 = performance.now(); const b = () => { const t = Math.min(1, (performance.now() - t0) / 350), s = t * (2 - t); V.tam = a.map((v, i) => v + (q[i] - v) * s); V.kc = k0 + (k1 - k0) * s; V.dong = performance.now(); lai(); if (t < 1 && V.M) requestAnimationFrame(b); }; b(); }
  function datChe(c) {
    V.che = c; V.diem = []; if (laVe()) V.tenVe = tenMoi(c); $("md3").querySelectorAll("[data-che]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.che === c))); $("md3-cv").style.cursor = c === "xem" ? "grab" : "crosshair";
    $("md3-goi").textContent = c === "toado" ? "Bấm vào một điểm để đọc toạ độ" : c === "do" ? "Bấm lần lượt các điểm cần đo" : laVe() ? `Bấm từng đỉnh của ${c === "vung" ? "vùng" : "đường"}, rồi Lưu vào Vẽ hình` : diDong() ? "1 ngón: xoay · 2 ngón: dời, phóng · chạm đúp: tới chỗ đó" : "Chuột trái: xoay · chuột phải: dời · con lăn: phóng · bấm đúp: tới chỗ đó"; veKq(); lai();
  }
  function chuGiai() {
    const o = $("md3-cg"), M = V.M; if (!M) return; o.hidden = V.mau === "rgb"; if (V.mau === "cao") o.innerHTML = `<span>${so(M.zLo, 1)}</span><i class="md3-thang"></i><span>${so(M.zHi, 1)} m</span>`;
    else if (V.mau === "lop") o.innerHTML = Object.entries(LOP).filter(([k]) => k !== "18").map(([, [t, c]]) => `<span><i style="background:rgb(${c})"></i>${t}</span>`).join("");
  }
  const KHOA = "mayDiem3d";
  function luu() { S.h.store.set(KHOA, JSON.stringify({ co: V.co, edl: V.edl, nen: V.nen, khung: V.khung, hv: V.hv, ns: V.nganSach })); }
  const ktt = (l) => `${Math.floor(l + 1e-9)}°${String(Math.round((l % 1) * 60)).padStart(2, "0")}'`;
  function xem(M) {
    const o = $("md3"); o.hidden = false; document.documentElement.classList.add("md3-mo");
    try { dungGl(); } catch (e) { dong(); throw e; }
    if (V.M !== M) {
      V.M = M; V.loi = ""; V.goc = [(M.d.min[0] + M.d.max[0]) / 2, (M.d.min[1] + M.d.max[1]) / 2, M.d.min[2]].map(Math.round); boVbo(V.hop);
      const a = M.d.min.map((v, i) => v - V.goc[i]), b = M.d.max.map((v, i) => v - V.goc[i]), g = (i) => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2], 0, 0]; V.hop = mangTam([0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7].flatMap(g));
      V.mau = M.d.rgb ? "rgb" : "cao"; $("md3-mau").value = V.mau; $("md3-mau").options[0].disabled = !M.d.rgb; nhinTron("nghieng"); napNen();
    }
    $("md3-ten").textContent = M.ten; $("md3-he").textContent = M.lon0 == null ? `Hệ toạ độ: ${typeof M.d.he === "string" ? M.d.he : "không phải VN-2000"} — không có nền vệ tinh, WGS84` : `VN-2000, kinh tuyến trục ${ktt(M.lon0)}${M.tuFile ? "" : " (theo ứng dụng, file không ghi)"}`;
    o.querySelector("[data-md3=bando3d]").hidden = M.lon0 == null; if (V.hinh) V.hinh.M = null;
    datChe("xem"); chuGiai(); quet(M).then(chuGiai); lai();
  }
  function dong() { $("md3").hidden = true; document.documentElement.classList.remove("md3-mo"); if (S.map) S.map.triggerRepaint(); }
  // ============================================================ đám mây điểm NGAY TRÊN bản đồ (lớp custom "md-may" của MapLibre)
  // Lớp nằm sau mọi lớp ảnh, trước mọi lớp nét: MapLibre vẽ địa hình + ảnh → đám mây điểm → rồi phủ các lớp nét (CAD, ranh thửa,
  // quy hoạch, Vẽ hình) lên mặt địa hình lần nữa; điểm không ghi độ sâu nên các lớp nét luôn hiện đè lên đám mây điểm.
  // VN-2000 → Web Mercator: khai triển bậc hai quanh tâm file từ các điểm đổi bằng VN.vn2000ToWgs84 (sai cỡ 1 mm trong phạm vi 2,5 km quanh tâm)
  function heBanDo(M) {
    if (M.hb) return M.hb; const d = M.d, E0 = (d.min[0] + d.max[0]) / 2, N0 = (d.min[1] + d.max[1]) / 2, h = Math.max(200, Math.min(3000, Math.max(d.max[0] - d.min[0], d.max[1] - d.min[1]) / 2));
    const F = (e, n) => { const w = VN.vn2000ToWgs84(N0 + n, E0 + e, 0, M.lon0), s = Math.sin((w[0] * Math.PI) / 180); return [(w[1] + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
    const o = F(0, 0), a = F(h, 0), b = F(-h, 0), c = F(0, h), e = F(0, -h), p = F(h, h), q = F(-h, -h), u = F(h, -h), v = F(-h, h);
    const J = [0, 1].map((i) => [(a[i] - b[i]) / (2 * h), (c[i] - e[i]) / (2 * h)]);
    const Q = [0, 1].map((i) => [(a[i] + b[i] - 2 * o[i]) / (2 * h * h), (p[i] + q[i] - u[i] - v[i]) / (4 * h * h), (c[i] + e[i] - 2 * o[i]) / (2 * h * h)]);
    const D = J[0][0] * J[1][1] - J[0][1] * J[1][0], ng = (k) => [(J[1][1] * Q[0][k] - J[0][1] * Q[1][k]) / D, (J[0][0] * Q[1][k] - J[1][0] * Q[0][k]) / D], g = [0, 1, 2].map(ng);
    return (M.hb = { E0, N0, o, J, Q, qx: g.map((x) => x[0]), qy: g.map((x) => x[1]), w: (E, N) => { const x = E - E0, y = N - N0; return [0, 1].map((i) => o[i] + J[i][0] * x + J[i][1] * y + Q[i][0] * x * x + Q[i][1] * x * y + Q[i][2] * y * y); } });
  }
  // máy ảnh của bản đồ viết theo mét VN-2000: mvp (điểm ảnh thế giới, mét độ cao → khung cắt), ws = cỡ thế giới; cao độ vẽ = H · ph + z0
  function mayBanDo(M, mvp, ws, W, H, ph, z0) {
    const h = heBanDo(M), khung = (E, N, z, s) => {
      const x = E - h.E0, y = N - h.N0, w = h.w(E, N), cot = [[h.J[0][0] + 2 * h.Q[0][0] * x + h.Q[0][1] * y, h.J[1][0] + 2 * h.Q[1][0] * x + h.Q[1][1] * y, 0], [h.J[0][1] + h.Q[0][1] * x + 2 * h.Q[0][2] * y, h.J[1][1] + h.Q[1][1] * x + 2 * h.Q[1][2] * y, 0]], K = new Float64Array(16);
      for (let i = 0; i < 4; i++) { for (let c = 0; c < 2; c++) K[4 * c + i] = ws * (mvp[i] * cot[c][0] + mvp[4 + i] * cot[c][1]); K[8 + i] = mvp[8 + i] * s; K[12 + i] = mvp[i] * w[0] * ws + mvp[4 + i] * w[1] * ws + mvp[8 + i] * z + mvp[12 + i]; }
      return K;
    };
    const K = khung(h.E0, h.N0, 0, 1), hg = (i) => [K[i], K[4 + i], K[8 + i]], r = hg(0), u = hg(1), g = hg(3), tl = Math.hypot(...g), f = g.map((v) => v / tl);
    const x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = cham(r, x3(u, g)), t = [x3(u, g), x3(g, r), x3(r, u)], k = [K[12], K[13], K[15]];
    const mat = [0, 1, 2].map((i) => -(t[0][i] * k[0] + t[1][i] * k[1] + t[2][i] * k[2]) / D); mat[0] += h.E0; mat[1] += h.N0;
    const uf = cham(u, f), fx = (H / 2) * Math.hypot(...u.map((v, i) => v - uf * f[i])) / tl, A = hg(2).reduce((s, v, i) => s + v * f[i], 0) / tl;
    return { f, mat, ph, z0, tl, fx, W, H, mp: [r, u].flatMap((v) => [1, -1].map((dau) => g.map((q, i) => q + dau * v[i]))), qx: h.qx, qy: h.qy, A: [A, K[14] - A * K[15]], maKhoi: (p) => new Float32Array(khung(p[0], p[1], p[2] * ph + z0, ph)) };
  }
  const lopMay = {
    id: "md-may", type: "custom", renderingMode: "3d", onAdd() { /* dựng khi vẽ lần đầu */ },
    render(g, _m, o) {
      const may = S.may.filter((M) => M.bat && M.lon0 != null); if (!may.length || !$("md3").hidden || g.isContextLost()) return;
      try { veBanDo(g, o, may); } catch (e) { for (const M of may) M.bat = false; console.error(e); S.h.toast(`Không vẽ được đám mây điểm trên bản đồ: ${e.message}`, 6000); }
    },
  };
  function veBanDo(g, o, may) {
    if (B.gl !== g) { if (!g.texStorage2D) throw new Error("máy này không có WebGL2"); if (S.chu === B) nhanChu(null); B.gl = g; B.f = null; B.pD = ct(g, VS, FS); B.pM = ct(g, VQ, FM); B.rong = g.createVertexArray(); }
    nhanChu(B);
    const m = S.map, tr = m.transform, W = g.drawingBufferWidth, H = g.drawingBufferHeight, dpr = W / Math.max(1, m.getContainer().clientWidth), ph = VN.dh3dPhong ? VN.dh3dPhong() : 0, vung = g.getParameter(g.DEPTH_RANGE), khungCu = g.getParameter(g.FRAMEBUFFER_BINDING);
    const nhanh = m.isMoving(), nhin = m.getBounds(), thay = may.filter((M) => M.bb[0] < nhin.getEast() && M.bb[2] > nhin.getWest() && M.bb[1] < nhin.getNorth() && M.bb[3] > nhin.getSouth()), ngan = V.nganSach / Math.max(1, thay.length); let con = false, c = null;
    for (const M of may) quet(M);
    if (!thay.length) return;
    g.bindVertexArray(null); dungFbo(B, W, H); g.bindFramebuffer(g.FRAMEBUFFER, B.f.b); g.viewport(0, 0, W, H); g.depthRange(0, 1); g.disable(g.SCISSOR_TEST); g.disable(g.STENCIL_TEST); g.disable(g.CULL_FACE); g.disable(g.BLEND); g.colorMask(true, true, true, true);
    g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.depthMask(true); g.clearColor(0, 0, 0, 0); g.clearDepth(1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    for (const M of thay) {
      if (dayLen(M)) con = true;
      // bản đồ phẳng (tắt 3D): ép điểm xuống mặt bản đồ cho đúng vị trí, chừa 1/1000 độ cao để điểm trên vẫn che điểm dưới
      c = mayBanDo(M, o.modelViewProjectionMatrix, tr.worldSize, W, H, ph || 0.001, ph ? 0 : -M.zLo * 0.001); c.gan = o.nearZ / c.tl; c.dpr = dpr; c.mo = M.mo; c.tl2 = 1.25;   // điểm to hơn chút để nền vệ tinh không lọt qua khe
      const { ds, can } = chonKhoi(M, c, nhanh ? ngan * 0.4 : ngan); M.dsBd = ds; veDiem(g, M, B.pD, c, ds, V.co * dpr, M.mauBd); if (!nhanh) napThem(M, ds, can, ngan); if (M.cay) capDay(M);
      const dang = can.length > 0; if (dang !== M.dangCt || !(performance.now() - M.ttLuc < 500)) { M.dangCt = dang; ttBd(M); }
    }
    g.bindFramebuffer(g.FRAMEBUFFER, khungCu); g.viewport(0, 0, W, H); g.depthRange(vung[0], vung[1]); g.depthMask(false); g.enable(g.BLEND); g.blendEquation(g.FUNC_ADD); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    const p = B.pM; g.useProgram(p.p); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, B.f.d); g.uniform1i(p.u.uD, 1); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, B.f.c); g.uniform1i(p.u.uC, 0);
    g.uniform2f(p.u.uA, c.A[0], c.A[1]); g.uniform2f(p.u.uV, vung[0], vung[1]); g.uniform1f(p.u.uE, ph ? V.edl : 0); g.uniform1f(p.u.uR, Math.max(1, Math.round(1.4 * dpr))); g.uniform1f(p.u.uB, 3 * c.tl);
    g.bindVertexArray(B.rong); g.drawArrays(g.TRIANGLES, 0, 3); g.bindVertexArray(null);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, null); g.depthMask(true);
    if (con) m.triggerRepaint();
  }
  function xepLop() {                                        // giữ lớp đám mây điểm ngay sau lớp ảnh cuối cùng (ảnh, DEM mở sau vẫn nằm dưới)
    const m = S.map; if (!m.getLayer("md-may")) return; const ids = m.getLayersOrder().filter((x) => x !== "md-may"); let i = -1;
    ids.forEach((x, k) => { if (["raster", "background", "hillshade"].includes(m.getLayer(x).type)) i = k; }); const sau = ids[i + 1], tt = m.getLayersOrder();
    if (tt[tt.indexOf("md-may") + 1] !== sau) m.moveLayer("md-may", sau);
  }
  // mặt dưới của đám mây điểm (điểm thấp nhất từng ô, lọc trung vị 3×3, lấp lỗ ≤ 8 ô) làm địa hình 3D bên dưới nó
  function matDay(M) {
    const L = M.luoi, { W, H } = L; let a = new Float32Array(W * H).fill(NaN); const b = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (L.t[y * W + x] !== L.t[y * W + x]) continue; b.length = 0; for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) { const v = L.t[j * W + i]; if (v === v) b.push(v); } b.sort((p, q) => p - q); a[y * W + x] = b[b.length >> 1]; }
    for (let lan = 0; lan < 8; lan++) { const n = a.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = y * W + x; if (a[k] === a[k]) continue; let s = 0, d = 0; for (const q of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, y ? k - W : -1, y < H - 1 ? k + W : -1]) if (q >= 0 && a[q] === a[q]) { s += a[q]; d++; } if (d) n[k] = s / d; } a = n; }
    return a;
  }
  function dayTai(M, E, N) {
    const L = M.luoi, a = M.day; if (!a) return NaN; const x = (E - M.d.min[0]) / L.g - 0.5, y = (N - M.d.min[1]) / L.g - 0.5, i = Math.floor(x), j = Math.floor(y); let s = 0, w = 0;
    for (const [p, q, t] of [[i, j, (1 - x + i) * (1 - y + j)], [i + 1, j, (x - i) * (1 - y + j)], [i, j + 1, (1 - x + i) * (y - j)], [i + 1, j + 1, (x - i) * (y - j)]]) if (p >= 0 && q >= 0 && p < L.W && q < L.H) { const v = a[q * L.W + p]; if (v === v) { s += v * t; w += t; } }
    return w > 0.25 ? s / w : NaN;
  }
  const vnCua = (M, lon, lat) => { const v = VN.wgs84ToVn2000(lat, lon, 0, M.lon0); return [v[1], v[0]]; };
  function luoiDay(M, z, x, y) {                             // độ cao 256 × 256 của một ô địa hình (đổi 9 × 9 nút bằng thuật toán của ứng dụng, giữa nội suy)
    const nut = []; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { const k = VN.dhKhungO(z + 3, 8 * x + i, 8 * y + j); nut.push(vnCua(M, k[0], k[3])); }
    const ra = new Float32Array(65536);
    for (let r = 0; r < 256; r++) for (let c = 0; c < 256; c++) { const u = (c + 0.5) / 32, v = (r + 0.5) / 32, i = u | 0, j = v | 0, a = u - i, b = v - j, n = nut[9 * j + i], e = nut[9 * j + i + 1], s = nut[9 * j + i + 9], t = nut[9 * j + i + 10], f = (q) => (n[q] * (1 - a) + e[q] * a) * (1 - b) + (s[q] * (1 - a) + t[q] * a) * b; ra[256 * r + c] = dayTai(M, f(0), f(1)); }
    return ra;
  }
  function capDay(M) {                                       // có thêm chỗ đủ điểm → cập nhật địa hình (COPC: khi phần phủ tăng ≥ 5 %)
    if (!VN.dh3dThem || M.lon0 == null || !M.luoi || (M.cay && (M.nhom.dangLam() > 0 || M.luoi.co < (M.coDay || 0) * 1.05 + 50))) return;
    M.coDay = M.luoi.co; M.day = matDay(M); const cao = async (lo, la) => dayTai(M, ...vnCua(M, lo, la));
    if (M.dem) { VN.dh3dCapNhat(); return; }
    M.dem = { id: M.id, ten: `mặt dưới đám mây điểm ${M.ten}`, may: true, bb: M.bb, zMax: 17, dangHien: M.bat, luoi: async (z, x, y) => luoiDay(M, z, x, y), doCao: cao, doCaoTho: cao }; VN.dh3dThem(M.dem);
  }
  function batBd(M, v) { M.bat = v; const m = S.map; if (M.dem && M.dem.dangHien !== v) { M.dem.dangHien = v; VN.dh3dCapNhat(); } if (v && !m.getLayer("md-may")) m.addLayer(lopMay); xepLop(); m.triggerRepaint(); }
  function tenTt(M) {
    if (V.loi) return "⚠ " + V.loi; if (!M.cay && M.quet < 1) return `Đang đọc file ${Math.round(M.quet * 100)} % — đám mây điểm hiện dần trên bản đồ`;
    return M.dsBd ? `Đang vẽ ${so(M.dsBd.reduce((s, x) => s + x.n, 0), 0)} điểm${M.dangCt ? " · đang nạp chi tiết…" : ""}` : "";
  }
  function ttBd(M) { M.ttLuc = performance.now(); const e = $("md-tt-" + M.id), t = tenTt(M); if (e && e.textContent !== t) e.textContent = t; }
  function tren(M) {                                         // bay tới đám mây điểm trên bản đồ 3D
    const m = S.map; batBd(M, true); if (!$("md3").hidden) dong(); if (VN.dh3dBat && !VN.dh3dDangBat()) VN.dh3dBat(true, false); m.stop(); try { m.setMaxPitch(85); } catch (_) { /* bỏ qua */ }
    const c = m.cameraForBounds([[M.bb[0], M.bb[1]], [M.bb[2], M.bb[3]]], { padding: 40, maxZoom: 20 }); if (c) m.easeTo({ center: c.center, zoom: c.zoom - 0.2, pitch: 60, duration: 1200 });
  }
  function go(M) {
    S.may = S.may.filter((x) => x !== M); veNutMay(); M.nhom.dong(); thaKhoi(M); for (const k of M.khoi) k.I = null;
    if (V.M === M) { V.M = null; dong(); } if (M.dem) VN.dh3dBo(M.id); const m = S.map; if (m && m.getLayer(M.id)) { m.removeLayer(M.id); m.removeSource(M.id); } if (m && !S.may.length && m.getLayer("md-may")) m.removeLayer("md-may");
  }
  // đối tượng cho danh sách "Lớp từ file" (lopfile.js): hiện trên bản đồ, khung phạm vi, nút mở khung riêng
  async function them(file) {
    const M = await moFile(file), m = S.map; M.mo = 1; M.mauBd = M.d.rgb ? "rgb" : "cao";
    if (M.bb) { m.addSource(M.id, { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [...M.goc, M.goc[0]] } }, attribution: "Đám mây điểm: file của người dùng" }); m.addLayer({ id: M.id, type: "line", source: M.id, paint: { "line-color": "#ff7a6b", "line-width": 2, "line-dasharray": [3, 2] } }); }
    return { id: M.id, ten: M.ten, bb: M.bb, may: M, loai: `Đám mây điểm ${M.cay ? "COPC" : M.d.nen ? "LAZ" : "LAS"} · ${so(M.d.n, 0)} điểm${M.lon0 == null ? "" : " · KTT " + ktt(M.lon0)}`, xem: () => xem(M), tren: () => tren(M), go: () => go(M),
      cacMau: [["rgb", "Màu thật"], ["cao", "Theo độ cao"], ["lop", "Theo lớp phân loại"]].filter(([k]) => M.d.rgb || k !== "rgb"), mau: () => M.mauBd, datMau(v) { M.mauBd = v; m.triggerRepaint(); }, tt: () => tenTt(M),
      datDoRo(v) { M.mo = v; m.triggerRepaint(); },
      hien: (v) => { if (m.getLayer(M.id)) m.setLayoutProperty(M.id, "visibility", v ? "visible" : "none"); if (M.lon0 != null) batBd(M, v); } };
  }
  function init(map, h) {
    S.map = map; S.h = h; const o = $("md3"); if (!o) return; document.body.append(o);
    let c = {}; try { c = JSON.parse(h.store.get(KHOA, "{}")) || {}; } catch (_) { c = {}; }
    V.co = Number(c.co) || 0; V.edl = c.edl == null ? 0.6 : Number(c.edl); V.nen = c.nen !== false; V.khung = c.khung !== false; V.hv = c.hv !== false; V.nganSach = Number(c.ns) || (diDong() ? 1e6 : 5e6); V.dong = 0;
    $("md3-co").value = V.co; $("md3-edl").value = V.edl; $("md3-nen").checked = V.nen; $("md3-khung").checked = V.khung; $("md3-hv").checked = V.hv; $("md3-ns").value = V.nganSach / 1e6;
    const chu = () => { $("md3-co-so").textContent = V.co ? `${V.co} px` : "tự động"; $("md3-ns-so").textContent = `${so(V.nganSach / 1e6, 1)} triệu`; }; chu();
    $("md3-caidat").addEventListener("input", () => { V.mau = $("md3-mau").value; V.co = +$("md3-co").value; V.edl = +$("md3-edl").value; V.nen = $("md3-nen").checked; V.khung = $("md3-khung").checked; V.hv = $("md3-hv").checked; V.nganSach = $("md3-ns").value * 1e6; chu(); chuGiai(); luu(); lai(); map.triggerRepaint(); });
    o.addEventListener("click", (ev) => {
      const b = ev.target.closest("button"); if (!b) return; const a = b.dataset.md3, q = V.diem[0], M = V.M;
      if (b.dataset.che) datChe(b.dataset.che); else if (b.dataset.nhin) (b.dataset.nhin === "tron" ? nhinTron() : nhinTu(b.dataset.nhin));
      else if (a === "dong") dong(); else if (a === "cd") { const x = $("md3-caidat"); x.hidden = !x.hidden; b.setAttribute("aria-pressed", String(!x.hidden)); }
      else if (a === "lui") { V.diem.pop(); veKq(); lai(); } else if (a === "xoado") { V.diem = []; veKq(); lai(); }
      else if (a === "bando3d") sangBanDo();
      else if (a === "luuve") {
        const l = V.che, ten = (V.tenVe || "").trim() || tenMoi(l); if (M.lon0 == null) { h.toast("File không có toạ độ VN-2000 nên không lưu sang Vẽ hình được"); return; }
        VN.hinhVeThem({ loai: l, ten, pts: V.diem.map((p) => { const w = VN.vn2000ToWgs84(p[1], p[0], 0, M.lon0); return [w[1], w[0]]; }) }); datChe(l); h.toast(`Đã lưu “${ten}” vào lớp Vẽ hình`);
      }
      else if (a === "chep") { const w = M.lon0 != null && VN.vn2000ToWgs84(q[1], q[0], q[2], M.lon0); navigator.clipboard.writeText(`X = ${q[1].toFixed(3)}, Y = ${q[0].toFixed(3)}, H = ${q[2].toFixed(3)}${w ? ` (VN-2000 KTT ${ktt(M.lon0)}); WGS84: ${w[0].toFixed(7)}, ${w[1].toFixed(7)}` : ""}`).then(() => h.toast("Đã sao chép toạ độ"), () => h.toast("Trình duyệt không cho sao chép")); }
      else if (a === "moc") { dong(); VN.mocThemTuDiem({ name: "M", x: q[1], y: q[0], h: q[2] }, M.lon0, "vn2wgs"); }
      else if (a === "bando") { const w = VN.vn2000ToWgs84(q[1], q[0], q[2], M.lon0); dong(); map.flyTo({ center: [w[1], w[0]], zoom: 19, duration: 800 }); }
      else if (a === "anh") { V.dong = 0; khung1(); const x = document.createElement("canvas"), s = $("md3-cv"); x.width = s.width; x.height = s.height; const y = x.getContext("2d"); y.drawImage(s, 0, 0); y.drawImage($("md3-2d"), 0, 0, x.width, x.height); x.toBlob((bl) => { const l = document.createElement("a"); l.href = URL.createObjectURL(bl); l.download = M.ten.replace(/(\.copc)?\.\w+$/, "") + "_3D.png"; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); }); }
    });
    document.addEventListener("vn-hinhve", () => { if (V.hinh) V.hinh.M = null; if (V.M && V.gl) lai(); });
    map.addControl(nutMay, "top-right"); map.on("styledata", () => { clearTimeout(S.henXep); S.henXep = setTimeout(xepLop, 60); });
    map.getCanvas().addEventListener("webglcontextlost", () => { B.gl = null; if (S.chu === B) nhanChu(null); });
    addEventListener("keydown", (e) => { if (o.hidden || e.key !== "Escape") return; e.stopPropagation(); if (V.che !== "xem") datChe("xem"); else dong(); }, true);
    gan();
  }
  Object.assign(VN, { mayDiemInit: init, mayDiemThem: them, mdDocBangKhuc: docBangKhuc, mdHeTuVlr: heTuVlr, mdDongGoi: dongGoi, mdTinhDo: tinhDo, mdGocBanDo: gocBanDo, mdGocMay: gocMay, _md3: { S, V, layDiem, chieu, lai, caoTai, B, heBanDo, mayBanDo, matDay } });
})(typeof window !== "undefined" ? window : globalThis);
