/*
 * Xuất DGN MicroStation V8 dựa trên FILE SEED của người dùng (docs/js/xuatdgn.js).
 *
 * Định dạng V8 không công bố. Cách làm: giữ nguyên toàn bộ file seed (bảng level, font, kiểu chữ, đơn vị, gốc toạ độ,
 * cài đặt…), chỉ ghi thêm phần tử đồ hoạ vào các luồng "Dgn-Md/#000000/Dgn^G/$1…$n" của model mặc định rồi đóng gói lại
 * vỏ OLE Compound File. Cấu trúc phần tử do ứng dụng tự giải mã, đối chiếu với file MicroStation (DC56.dgn + DC56.dxf):
 *   byte 0 u32 0 · 4 kiểu · 6 cờ u16 · 8 số word sau byte 4 · 12 word hết hình học · 16 level ID · 20 ID phần tử (u64)
 *   28 thời điểm sửa (double, ms) · 36 nhóm đồ hoạ · 40 0x80000000 · 44 lớp/thuộc tính · 48 kiểu nét (int32)
 *   52 lực nét · 56 màu · 60 phạm vi int64: x, y, z thấp nhất rồi dx, dy, dz · 108 hình học (double, UOR)
 *   Line(3): 2 điểm · LineString(4)/Shape(6): u32 số đỉnh @108, đỉnh từ @116
 *   Text(17): font u32 @108 · căn lề @112 · số byte chuỗi u16 @114 · 116/124 hệ số rộng/cao (= cỡ × 1000/6)
 *             132 bề rộng chuỗi · 140 cỡ chữ · 148 góc (rad) · 156/164 gốc (dưới trái) · 174 chuỗi FF FE + UTF-16LE
 * ID phần tử mới lấy từ "ID kế tiếp" của file (Dgn~H, byte 296 sau giải nén) rồi ghi lại số mới.
 * Hàm thuần — chạy được trong Node để kiểm thử (truyền hàm nén deflate).
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  const END = 0xfffffffe, FREE = 0xffffffff, FATSECT = 0xfffffffd, DIFSECT = 0xfffffffc, NOSTREAM = 0xffffffff;

  // ===================================================================== vỏ OLE Compound File: đọc đủ để ghi lại
  function cfbDoc(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const u32 = (o) => dv.getUint32(o, true);
    if (u32(0) !== 0xe011cfd0) throw new Error("File seed không phải DGN V8 (thiếu vỏ OLE)");
    const ss = 1 << dv.getUint16(0x1e, true), mss = 1 << dv.getUint16(0x20, true);
    const off = (s) => (s + 1) * ss;
    const difat = [];
    for (let i = 0; i < 109; i++) difat.push(u32(0x4c + 4 * i));
    let s = u32(0x44);
    for (let k = u32(0x48); k > 0 && s < 0xfffffffa; k--) {
      for (let i = 0; i < ss / 4 - 1; i++) difat.push(u32(off(s) + 4 * i));
      s = u32(off(s) + ss - 4);
    }
    const fat = [];
    for (const f of difat.slice(0, u32(0x2c))) if (f < 0xfffffffa) for (let i = 0; i < ss / 4; i++) fat.push(u32(off(f) + 4 * i));
    const chain = (start, size) => {
      const out = new Uint8Array(size == null ? 0 : size), parts = [];
      let n = 0;
      for (let c = start; c < 0xfffffffa && n < 4e6; c = fat[c], n++) parts.push(u8.subarray(off(c), off(c) + ss));
      if (size == null) { const o2 = new Uint8Array(parts.length * ss); parts.forEach((p, i) => o2.set(p, i * ss)); return o2; }
      let p = 0;
      for (const q of parts) { const m = Math.min(q.length, size - p); if (m <= 0) break; out.set(q.subarray(0, m), p); p += m; }
      return out;
    };
    const dirs = chain(u32(0x30));
    const ent = [];
    for (let i = 0; i + 128 <= dirs.length; i += 128) {
      const raw = dirs.slice(i, i + 128), d = new DataView(raw.buffer);
      const nl = d.getUint16(0x40, true);
      ent.push({ raw, name: new TextDecoder("utf-16le").decode(raw.subarray(0, Math.max(0, nl - 2))), type: raw[0x42],
        left: d.getUint32(0x44, true), right: d.getUint32(0x48, true), child: d.getUint32(0x4c, true),
        start: d.getUint32(0x74, true), size: d.getUint32(0x78, true) });
    }
    const cutoff = u32(0x38), rootE = ent[0];
    const mini = rootE && rootE.size ? chain(rootE.start, rootE.size) : new Uint8Array(0);
    const mfat = [];
    if (u32(0x3c) < 0xfffffffa) { const m = chain(u32(0x3c)); const md = new DataView(m.buffer); for (let i = 0; i + 4 <= m.length; i += 4) mfat.push(md.getUint32(i, true)); }
    const read = (e) => {
      if (e.type !== 2 || !e.size) return new Uint8Array(0);
      if (e.size < cutoff) {
        const out = new Uint8Array(e.size); let p = 0;
        for (let c = e.start; c < 0xfffffffa && p < e.size; c = mfat[c]) { const n = Math.min(mss, e.size - p); out.set(mini.subarray(c * mss, c * mss + n), p); p += n; }
        return out;
      }
      return chain(e.start, e.size);
    };
    // đường dẫn đầy đủ của từng mục ("/Dgn-Md/#000000/Dgn^G/$1")
    const path = new Array(ent.length).fill(null);
    const walk = (i, base, seen) => {
      if (i === NOSTREAM || i >= ent.length || seen.has(i)) return; seen.add(i);
      const e = ent[i]; walk(e.left, base, seen);
      path[i] = base + "/" + e.name;
      if (e.type === 1 || e.type === 5) walk(e.child, path[i], seen);
      walk(e.right, base, seen);
    };
    if (rootE) { path[0] = ""; walk(rootE.child, "", new Set()); }
    return { header: u8.slice(0, 512), ss, mss, cutoff, ent, path, data: ent.map(read) };
  }

  // Ghi lại vỏ OLE (bản 3, sector 512 byte): giữ nguyên thư mục (tên, cây, CLSID, giờ), chỉ đổi dữ liệu luồng
  function cfbGhi(cf, data) {
    const SS = 512, MSS = 64, CUT = cf.cutoff || 4096, NPS = SS / 4;
    const ent = cf.ent.map((e) => ({ ...e, raw: e.raw.slice() }));
    const minis = [], bigs = [];
    ent.forEach((e, i) => { if (i && e.type === 2 && data[i] && data[i].length) (data[i].length < CUT ? minis : bigs).push(i); });
    // luồng nhỏ → mini stream
    const mfat = [], miniParts = [];
    let msec = 0;
    for (const i of minis) {
      const n = Math.ceil(data[i].length / MSS);
      ent[i].start = msec; ent[i].size = data[i].length;
      for (let k = 0; k < n; k++) mfat.push(k === n - 1 ? END : msec + k + 1);
      const pad = new Uint8Array(n * MSS); pad.set(data[i]); miniParts.push(pad);
      msec += n;
    }
    const miniLen = msec * MSS;
    // xếp sector: luồng lớn, mini stream, mini FAT, thư mục; rồi FAT, DIFAT
    const ranges = [];                                   // [sector đầu, số sector, dữ liệu]
    let next = 0;
    const cap = (u8) => { const n = Math.ceil(u8.length / SS); const r = [next, n, u8]; next += n; ranges.push(r); return r; };
    for (const i of bigs) { const r = cap(data[i]); ent[i].start = r[0]; ent[i].size = data[i].length; }
    let miniR = null;
    if (miniLen) { const m = new Uint8Array(miniLen); let p = 0; for (const q of miniParts) { m.set(q, p); p += q.length; } miniR = cap(m); }
    let mfatR = null;
    if (mfat.length) { const b = new Uint8Array(Math.ceil(mfat.length / NPS) * SS).fill(0xff); const d = new DataView(b.buffer); mfat.forEach((v, k) => d.setUint32(4 * k, v, true)); mfatR = cap(b); }
    // thư mục
    ent.forEach((e, i) => {
      const d = new DataView(e.raw.buffer);
      if (e.type === 2) { const empty = !(data[i] && data[i].length); d.setUint32(0x74, empty ? END : e.start, true); d.setUint32(0x78, empty ? 0 : e.size, true); }
      else if (i === 0) { d.setUint32(0x74, miniR ? miniR[0] : END, true); d.setUint32(0x78, miniLen, true); }
      else if (e.type === 1) { d.setUint32(0x74, 0, true); d.setUint32(0x78, 0, true); }
      d.setUint32(0x7c, 0, true);
    });
    const nDir = Math.ceil(ent.length / 4) * 4, dirB = new Uint8Array(nDir * 128);
    ent.forEach((e, i) => dirB.set(e.raw, i * 128));
    for (let i = ent.length; i < nDir; i++) { const d = new DataView(dirB.buffer, i * 128, 128); d.setUint32(0x44, NOSTREAM, true); d.setUint32(0x48, NOSTREAM, true); d.setUint32(0x4c, NOSTREAM, true); }
    const dirR = cap(dirB);
    // FAT + DIFAT (lặp tới khi đủ chỗ)
    let F = 1, X = 0;
    for (;;) { X = F > 109 ? Math.ceil((F - 109) / (NPS - 1)) : 0; if (F * NPS >= next + F + X) break; F++; }
    const fatStart = next, difStart = next + F, total = next + F + X;
    const fat = new Uint32Array(F * NPS).fill(FREE);
    for (const [s0, n] of ranges) for (let k = 0; k < n; k++) fat[s0 + k] = k === n - 1 ? END : s0 + k + 1;
    for (let k = 0; k < F; k++) fat[fatStart + k] = FATSECT;
    for (let k = 0; k < X; k++) fat[difStart + k] = DIFSECT;
    const out = new Uint8Array((total + 1) * SS);
    const hd = new DataView(out.buffer);
    out.set(cf.header.subarray(0, 512));
    hd.setUint16(0x1a, 3, true); hd.setUint16(0x1e, 9, true); hd.setUint16(0x20, 6, true);
    hd.setUint32(0x28, 0, true); hd.setUint32(0x2c, F, true); hd.setUint32(0x30, dirR[0], true); hd.setUint32(0x34, 0, true);
    hd.setUint32(0x38, CUT, true); hd.setUint32(0x3c, mfatR ? mfatR[0] : END, true); hd.setUint32(0x40, mfatR ? mfatR[1] : 0, true);
    hd.setUint32(0x44, X ? difStart : END, true); hd.setUint32(0x48, X, true);
    for (let k = 0; k < 109; k++) hd.setUint32(0x4c + 4 * k, k < F ? fatStart + k : FREE, true);
    for (const [s0, , u8] of ranges) out.set(u8, (s0 + 1) * SS);
    for (let k = 0; k < F; k++) for (let j = 0; j < NPS; j++) hd.setUint32((fatStart + k + 1) * SS + 4 * j, fat[k * NPS + j], true);
    for (let k = 0; k < X; k++) {
      const base = (difStart + k + 1) * SS;
      for (let j = 0; j < NPS - 1; j++) { const idx = 109 + k * (NPS - 1) + j; hd.setUint32(base + 4 * j, idx < F ? fatStart + idx : FREE, true); }
      hd.setUint32(base + SS - 4, k === X - 1 ? END : difStart + k + 1, true);
    }
    return out;
  }

  // ===================================================================== phần tử DGN V8
  const ZLOW = -2147483648, DZ = 32768;
  function phanTu(type, flags, len, o) {
    const b = new ArrayBuffer(len), d = new DataView(b), u8 = new Uint8Array(b);
    u8[4] = type; d.setUint16(6, flags, true);
    d.setUint32(8, (len - 4) / 2, true); d.setUint32(12, (len - 4) / 2, true);
    d.setUint32(16, o.level >>> 0, true);
    d.setBigUint64(20, BigInt(o.id), true);
    d.setFloat64(28, o.luc, true);
    d.setUint32(36, 0, true); d.setUint32(40, 0x80000000, true); d.setUint32(44, 0x0600, true);
    d.setInt32(48, o.style | 0, true); d.setUint32(52, o.weight >>> 0, true); d.setUint32(56, o.color >>> 0, true);
    return { b, d, u8 };
  }
  function datPhamVi(d, x0, y0, x1, y1) {
    const lx = Math.floor(x0), ly = Math.floor(y0);
    d.setBigInt64(60, BigInt(lx), true); d.setBigInt64(68, BigInt(ly), true); d.setBigInt64(76, BigInt(ZLOW), true);
    d.setBigInt64(84, BigInt(Math.max(0, Math.ceil(x1) - lx)), true); d.setBigInt64(92, BigInt(Math.max(0, Math.ceil(y1) - ly)), true);
    d.setBigInt64(100, BigInt(DZ), true);
  }
  const bb = (pts) => { let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const [x, y] of pts) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return [a, b, c, e]; };
  function ptLine(p, q, o) {
    const { b, d } = phanTu(3, 0x10c0, 140, o);
    d.setFloat64(108, p[0], true); d.setFloat64(116, p[1], true); d.setFloat64(124, q[0], true); d.setFloat64(132, q[1], true);
    const r = bb([p, q]); datPhamVi(d, r[0], r[1], r[2], r[3]);
    return b;
  }
  function ptChuoi(pts, dong, o) {                       // LineString (4) hoặc Shape (6, khép kín)
    const n = pts.length, len = 116 + 16 * n;
    const { b, d } = phanTu(dong ? 6 : 4, 0x10c0, len, o);
    d.setUint32(108, n, true);
    pts.forEach((p, k) => { d.setFloat64(116 + 16 * k, p[0], true); d.setFloat64(124 + 16 * k, p[1], true); });
    const r = bb(pts); datPhamVi(d, r[0], r[1], r[2], r[3]);
    return b;
  }
  // điểm đặt chữ: "bottom-left", "center", "top-right"… → mã căn lề DGN (LT 0, LC 1, LB 2, CT 6, CC 7, CB 8, RT 12, RC 13, RB 14)
  function canLe(anchor) {
    const a = String(anchor || "bottom-left");
    const h = /left/.test(a) ? 0 : /right/.test(a) ? 2 : 1, v = /top/.test(a) ? 0 : /bottom/.test(a) ? 2 : 1;
    return { ma: h * 6 + v, h, v };
  }
  function ptChu(text, p, h, rotRad, anchor, o) {         // chữ Unicode; gốc @156 là điểm căn lề (như MicroStation ghi)
    const s = String(text);
    const nb = 2 + 2 * s.length, len = 174 + nb + (nb % 2);
    const { b, d, u8 } = phanTu(17, 0x10c0, len, o);
    const w = h * 0.6 * Math.max(1, s.length), cl = canLe(anchor);
    d.setUint32(108, o.font >>> 0, true); u8[112] = cl.ma; u8[113] = 0; d.setUint16(114, nb, true);
    d.setFloat64(116, (h * 1000) / 6, true); d.setFloat64(124, (h * 1000) / 6, true);
    d.setFloat64(132, w, true); d.setFloat64(140, h, true); d.setFloat64(148, rotRad || 0, true);
    d.setFloat64(156, p[0], true); d.setFloat64(164, p[1], true); d.setUint16(172, 0, true);
    u8[174] = 0xff; u8[175] = 0xfe;
    for (let k = 0; k < s.length; k++) d.setUint16(176 + 2 * k, s.charCodeAt(k), true);
    const c = Math.cos(rotRad || 0), sn = Math.sin(rotRad || 0), dx = -w * cl.h / 2, dy = -h * (2 - cl.v) / 2;
    const goc = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => [p[0] + (x + dx) * c - (y + dy) * sn, p[1] + (x + dx) * sn + (y + dy) * c]);
    const r = bb(goc); datPhamVi(d, r[0], r[1], r[2], r[3]);
    return b;
  }

  // Bảng màu của seed (phần tử kiểu 5 trong Dgn^Nm, 256 × RGB) → tìm màu gần nhất (bỏ màu 0 = nền và 255)
  async function bangMau(cf, inf) {
    for (let i = 0; i < cf.ent.length; i++) {
      if (!/^\/Dgn\^Nm\/\$\d+$/.test(cf.path[i] || "")) continue;
      const st = cf.data[i]; if (st.length <= 18 || st[16] !== 0x78) continue;
      const raw = new Uint8Array(await inf(st.subarray(16))), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      for (let o = 0; o + 20 <= raw.length;) {
        const sw = dv.getUint32(o + 8, true), len = 4 + 2 * sw; if (!sw || o + len > raw.length) break;
        // phần tử không đồ hoạ: đầu 40 byte, 1 byte cờ màn hình, rồi 256 × (R, G, B) từ byte 41
        if (raw[o + 4] === 5 && len >= 41 + 768) { const t = []; for (let k = 0; k < 256; k++) t.push([raw[o + 41 + 3 * k], raw[o + 42 + 3 * k], raw[o + 43 + 3 * k]]); return t; }
        o += len;
      }
    }
    return null;
  }
  // Bảng level của seed: phần tử kiểu 95, nhóm 1 (u32 @16) trong Dgn^Nm — ID level ở byte 96, tên UTF-16 phía sau
  async function dsLevel(cf, inf) {
    const out = [];
    for (let i = 0; i < cf.ent.length; i++) {
      if (!/^\/Dgn\^Nm\/\$\d+$/.test(cf.path[i] || "")) continue;
      const st = cf.data[i]; if (st.length <= 18 || st[16] !== 0x78) continue;
      const raw = new Uint8Array(await inf(st.subarray(16))), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      for (let o = 0; o + 20 <= raw.length;) {
        const sw = dv.getUint32(o + 8, true), len = 4 + 2 * sw; if (!sw || o + len > raw.length) break;
        if (raw[o + 4] === 95 && dv.getUint32(o + 16, true) === 1 && len >= 100) {
          // tên level nằm trong phần liên kết (sau byte "hết hình học"): u16 0x10xx, u16 0x56D2, u32 1, u32 số byte, chuỗi 8 bit
          let ten = "";
          for (let k = o + 4 + 2 * dv.getUint32(o + 12, true); k + 12 <= o + len; k += 2) {
            if (dv.getUint16(k + 2, true) !== 0x56d2) continue;
            const n = dv.getUint32(k + 8, true);
            if (n > 0 && n < 256 && k + 12 + n <= o + len) ten = new TextDecoder("latin1").decode(raw.subarray(k + 12, k + 12 + n)).replace(/\0.*$/s, "");
            break;
          }
          out.push({ id: dv.getUint32(o + 96, true), ten: ten.trim() });
        }
        o += len;
      }
    }
    return out;
  }
  function mauGanNhat(hex, bang) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    if (!m || !bang) return 3;
    const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16);
    let best = 1, bd = Infinity;
    for (let k = 1; k < 255; k++) { const [R, G, B] = bang[k]; const dd = (R - r) ** 2 + (G - g) ** 2 + (B - b) ** 2; if (dd < bd) { bd = dd; best = k; } }
    return best;
  }

  /*
   * seedBuf: ArrayBuffer file seed .dgn (V8). lop: [{ ten, mau: "#rrggbb", level, ents: [{ t: "line"|"text"|"point",
   *   pts: [[x Đông (m), y Bắc (m)], …], closed, text, h (m), rot (độ), layer }] }] — toạ độ VN-2000 (mét).
   * nen: { deflate(u8) → zlib (78 xx…), inflate(u8) } (đồng bộ hoặc Promise). → { u8, thongKe }
   */
  async function ghiDgnV8(seedBuf, lop, nen) {
    const seed = new Uint8Array(seedBuf), cf = cfbDoc(seed);
    const idx = (p) => cf.path.indexOf(p);
    const inf = async (u8) => nen.inflate(u8);
    const def = async (u8) => nen.deflate(u8);
    const md = "#000000";
    const iMh = idx(`/Dgn-Md/${md}/Dgn~Mh`), iH = idx("/Dgn~H");
    if (iMh < 0 || iH < 0) throw new Error("File seed thiếu model mặc định (Default) — hãy dùng file .dgn V8 tạo từ MicroStation");
    const mh = await inf(cf.data[iMh]), mv = new DataView(mh.buffer, mh.byteOffset, mh.byteLength);
    const uor = mv.getFloat64(4196, true), gx = mv.getFloat64(4212, true), gy = mv.getFloat64(4220, true);
    if (!(uor > 0 && uor < 1e9)) throw new Error("Không đọc được đơn vị (UOR) của file seed");
    const Hc = cf.data[iH], Hr = new Uint8Array(await inf(Hc.subarray(20))), Hv = new DataView(Hr.buffer, Hr.byteOffset, Hr.byteLength);
    let id = Hv.getUint32(296, true) + Hv.getUint32(300, true) * 4294967296;
    if (!(id > 0)) throw new Error("Không đọc được ID kế tiếp của file seed");
    // luồng đồ hoạ của model: dùng lại các luồng có sẵn (seed rỗng: chỉ có 16 byte đầu)
    const gIdx = cf.path.map((p, i) => [(new RegExp(`^/Dgn-Md/${md.replace("#", "\\#")}/Dgn\\^G/\\$(\\d+)$`).exec(p || "") || [])[1], i])
      .filter(([k]) => k).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    if (!gIdx.length) throw new Error("File seed không có luồng đồ hoạ của model mặc định");
    const coSan = gIdx.filter((i) => cf.data[i].length > 16).length;
    const bang = await bangMau(cf, inf);
    const luc = Date.now();
    const U = (p) => [p[0] * uor + gx, p[1] * uor + gy];
    const els = [], tk = { duong: 0, vung: 0, chu: 0, diem: 0, bo: 0 };
    for (const L of lop) {
      const o0 = { level: L.level || 64, color: mauGanNhat(L.mau, bang), weight: 0, style: 0, luc, font: L.font || 1024 };
      const mauCache = new Map();
      for (const e of L.ents) {
        let o = o0;
        if (e.level || e.mau) {                          // level gốc / màu riêng của từng đối tượng (bản vẽ DGN, KML)
          let c = o0.color;
          if (e.mau) { if (!mauCache.has(e.mau)) mauCache.set(e.mau, mauGanNhat(e.mau, bang)); c = mauCache.get(e.mau); }
          o = { ...o0, level: e.level || o0.level, color: c };
        }
        const pts = (e.pts || []).filter((p) => isFinite(p[0]) && isFinite(p[1])).map(U);
        if (!pts.length) { tk.bo++; continue; }
        if (e.t === "text") {
          if (!String(e.text || "").trim()) { tk.bo++; continue; }
          els.push(ptChu(String(e.text).slice(0, 255), pts[0], Math.max(0.05, e.h || 1) * uor, ((e.rot || 0) * Math.PI) / 180, e.anchor, { ...o, id: id++ })); tk.chu++;
        } else if (e.t === "point" || pts.length === 1) {
          els.push(ptLine(pts[0], pts[0], { ...o, id: id++ })); tk.diem++;
        } else {
          let ps = pts;
          if (e.closed && ps.length >= 3) {
            const a = ps[0], z = ps[ps.length - 1];
            if (a[0] !== z[0] || a[1] !== z[1]) ps = ps.concat([a]);
          }
          if (ps.length === 2) { els.push(ptLine(ps[0], ps[1], { ...o, id: id++ })); tk.duong++; continue; }
          const dong = e.closed && ps.length >= 4 && ps.length <= 5000;
          if (dong) { els.push(ptChuoi(ps, true, { ...o, id: id++ })); tk.vung++; continue; }
          for (let k = 0; k < ps.length - 1; k += 4999) { const seg = ps.slice(k, k + 5000); if (seg.length >= 2) els.push(seg.length === 2 ? ptLine(seg[0], seg[1], { ...o, id: id++ }) : ptChuoi(seg, false, { ...o, id: id++ })); }
          tk.duong++;
        }
      }
    }
    // chia phần tử vào các luồng: cỡ mỗi luồng tăng dần sao cho đủ số luồng có sẵn
    const tong = els.reduce((s, b) => s + b.byteLength, 0);
    let co = 64 * 1024;
    while (Math.ceil(tong / co) + 2 > gIdx.length - coSan) co *= 2;
    const nhom = [];
    let cur = [], sz = 0;
    for (const b of els) { if (sz + b.byteLength > co && cur.length) { nhom.push(cur); cur = []; sz = 0; } cur.push(b); sz += b.byteLength; }
    if (cur.length) nhom.push(cur);
    const data = cf.data.slice();
    const trong = gIdx.filter((i) => cf.data[i].length <= 16);
    if (nhom.length > trong.length) throw new Error("File seed không đủ luồng trống để ghi");
    for (let k = 0; k < nhom.length; k++) {
      const n = nhom[k], raw = new Uint8Array(n.reduce((s, b) => s + b.byteLength, 0));
      let p = 0; for (const b of n) { raw.set(new Uint8Array(b), p); p += b.byteLength; }
      const z = new Uint8Array(await def(raw));
      const st = new Uint8Array(16 + z.length), sd = new DataView(st.buffer);
      sd.setUint32(0, n.length, true); sd.setUint32(4, 2, true); st.set(z, 16);
      data[trong[k]] = st;
    }
    // ID kế tiếp
    Hv.setUint32(296, id % 4294967296, true); Hv.setUint32(300, Math.floor(id / 4294967296), true);
    const hz = new Uint8Array(await def(Hr)), hn = new Uint8Array(20 + hz.length);
    hn.set(Hc.subarray(0, 20)); hn.set(hz, 20); data[iH] = hn;
    return { u8: cfbGhi(cf, data), thongKe: { ...tk, phanTu: els.length, luong: nhom.length, uor, goc: [gx, gy], idDau: id - els.length, idSau: id } };
  }

  // Lớp đang mở → dữ liệu ghi DGN (toạ độ VN-2000, mét: [Đông, Bắc]).
  // Bản vẽ CAD cùng kinh tuyến trục: lấy thẳng toạ độ gốc trong file (không qua WGS84); KML/WGS84 hoặc khác KTT:
  // đổi từ WGS84 bằng thuật toán của ứng dụng (VN.wgs84ToVn2000).
  function lopRaDgn(f, ktt, levelGoc, toVn) {
    const ents = [];
    if (f.cad && f.cad.opt && f.cad.opt.crs !== "wgs84" && Math.abs(f.cad.opt.lon0 - ktt) < 1e-9) {
      const dao = f.cad.opt.crs === "vn2000-dao";
      for (const e of f.cad.ents) ents.push({ t: e.t, pts: dao ? e.pts.map((p) => [p[1], p[0]]) : e.pts, closed: e.closed, text: e.text, h: e.h, rot: e.rot, anchor: e.anchor, level: levelGoc(e.layer) });
      return { ents, nguon: "toạ độ gốc" };
    }
    const vn = (c) => { const r = toVn(c[1], c[0], 0, ktt); return [r[1], r[0]]; };
    for (const ft of f.feats || []) {
      const g = ft.geometry, p = ft.properties || {}, lv = levelGoc(p.layer), mau = p.stroke || p.marker || null;
      if (!g) continue;
      if (g.type === "Point") {
        if (p.kind === "text") ents.push({ t: "text", text: p.text, h: p.h || 1, rot: p.rot || 0, anchor: p.anchor, pts: [vn(g.coordinates)], level: lv });
        else {
          ents.push({ t: "point", pts: [vn(g.coordinates)], level: lv, mau });
          if (p.kind === "label" && p.name) ents.push({ t: "text", text: p.name, h: 1.5, anchor: "left", pts: [vn(g.coordinates)], level: lv, mau });
        }
      } else if (g.type === "LineString") ents.push({ t: "line", pts: g.coordinates.map(vn), level: lv, mau });
      else if (g.type === "MultiLineString") for (const l of g.coordinates) ents.push({ t: "line", pts: l.map(vn), level: lv, mau });
      else if (g.type === "Polygon") for (const r of g.coordinates) ents.push({ t: "line", closed: true, pts: r.slice(0, -1).map(vn), level: lv, mau });
      else if (g.type === "MultiPolygon") for (const pg of g.coordinates) for (const r of pg) ents.push({ t: "line", closed: true, pts: r.slice(0, -1).map(vn), level: lv, mau });
    }
    return { ents, nguon: f.cad ? "đổi qua WGS84" : "WGS84 → VN-2000" };
  }

  Object.assign(VN, { cfbDoc, cfbGhi, ghiDgnV8, dgnMauGanNhat: mauGanNhat, dgnBangMau: bangMau, dgnDsLevel: dsLevel, dgnCanLe: canLe, dgnLopRaDgn: lopRaDgn });

  if (typeof document === "undefined") return;

  // ===================================================================== giao diện: nút "Xuất DGN" trong khung "Lớp từ file"
  const T = { he: null, seed: null, dang: false };
  const $ = (id) => document.getElementById(id);
  const nenTrinhDuyet = {
    deflate: async (u8) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()),
    // một số luồng của MicroStation có byte thừa sau khối zlib → trình duyệt báo lỗi ở cuối: giữ phần đã giải nén
    inflate: async (u8) => {
      const rd = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate")).getReader(), parts = [];
      let n = 0;
      try { for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; } }
      catch (err) { if (!n) throw err; }
      const out = new Uint8Array(n); let p = 0; for (const q of parts) { out.set(q, p); p += q.length; }
      return out;
    },
  };
  function moDb() {
    return new Promise((res, rej) => { const r = indexedDB.open("vn_xuatdgn", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  }
  async function dbLam(che, fn) {
    const db = await moDb();
    try { return await new Promise((res, rej) => { const t = db.transaction("kv", che), q = fn(t.objectStore("kv")); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); }
    finally { db.close(); }
  }
  // đọc + kiểm tra seed: phải là DGN V8 có model mặc định; lấy đơn vị, gốc toạ độ, danh sách level
  async function docSeed(ten, buf, luc) {
    const cf = cfbDoc(new Uint8Array(buf));
    const iMh = cf.path.indexOf("/Dgn-Md/#000000/Dgn~Mh");
    if (iMh < 0 || cf.path.indexOf("/Dgn~H") < 0) throw new Error("File seed thiếu model mặc định — hãy chọn file .dgn V8 tạo từ MicroStation");
    const mh = await nenTrinhDuyet.inflate(cf.data[iMh]), mv = new DataView(mh.buffer, mh.byteOffset, mh.byteLength);
    const levels = (await dsLevel(cf, nenTrinhDuyet.inflate)).filter((l) => l.id > 0).sort((a, b) => a.id - b.id);
    const coDoHoa = cf.path.some((p, i) => /\/Dgn-Md\/#000000\/Dgn\^G\/\$\d+$/.test(p || "") && cf.data[i].length > 16);
    return { ten, buf, luc: luc || Date.now(), uor: mv.getFloat64(4196, true), goc: [mv.getFloat64(4212, true), mv.getFloat64(4220, true)], levels, coDoHoa };
  }
  const lopVe = () => (VN.lopFileDs ? VN.lopFileDs() : []).filter((f) => f.kind !== "anh");
  function veDlg() {
    const e = T.he.escapeHtml, sd = T.seed;
    $("dgn-seed-tt").innerHTML = sd ? `Seed: <b>${e(sd.ten)}</b> · ${sd.uor} UOR/m · gốc ${sd.goc.map((v) => v / sd.uor).join(", ")} · ${sd.levels.length} level` +
      (sd.coDoHoa ? ` · <span class="gd-canh">seed đã có đối tượng vẽ — sẽ được giữ lại</span>` : "") +
      `<br><small class="muted">lưu trên máy này lúc ${e(new Date(sd.luc).toLocaleString("vi-VN"))}</small>` : `<span class="gd-canh">Chưa có file seed — bấm “Chọn file seed .dgn…”</span>`;
    const ds = lopVe(), lv = sd ? sd.levels : [];
    const opt = (chon) => lv.map((l) => `<option value="${l.id}" ${l.id === chon ? "selected" : ""}>${l.id}${l.ten && l.ten !== "Level " + l.id ? " · " + e(l.ten) : ""}</option>`).join("");
    $("dgn-lop").innerHTML = `<legend class="small">Lớp xuất (không gồm ảnh trực giao) · level trong seed</legend>` + (ds.length ? ds.map((f, k) => {
      const macDinh = lv.length ? (lv.find((l) => l.id === k + 1) || lv[0]).id : 0;
      return `<label class="dgn-hang"><input type="checkbox" data-dgn-lop="${e(f.id)}" checked><span class="lf-sw" style="background:${f.mau}"></span>` +
        `<span class="dgn-ten">${e(f.name)}<small class="muted"> · ${e(f.loai)}</small></span>` +
        (lv.length ? `<select data-dgn-lv="${e(f.id)}" title="Level trong seed cho lớp này">${opt(macDinh)}</select>` : "") + `</label>`;
    }).join("") : `<p class="muted small">Chưa mở lớp nào (KML, DWG, DXF, DGN).</p>`);
    $("dgn-xuat").disabled = !sd || !ds.length || T.dang;
  }
  async function moDlg() {
    const dlg = $("dgn-dlg");
    if (!T.seed) { try { const r = await dbLam("readonly", (s) => s.get("seed")); if (r && r.buf) T.seed = await docSeed(r.ten, r.buf, r.luc); } catch (_) { /* chưa có seed */ } }
    const cad = lopVe().find((f) => f.cad && f.cad.opt && f.cad.opt.crs !== "wgs84");
    let ktt = 105.5; try { ktt = T.he.getLon0(); } catch (_) { /* mặc định */ }
    $("dgn-ktt").value = cad ? cad.cad.opt.lon0 : ktt;
    $("dgn-tt").textContent = "";
    veDlg();
    if (!dlg.open) dlg.showModal();
  }
  async function chonSeed(file) {
    try {
      const buf = await file.arrayBuffer();
      T.seed = await docSeed(file.name, buf);
      try { await dbLam("readwrite", (s) => s.put({ ten: file.name, buf, luc: T.seed.luc }, "seed")); } catch (_) { /* dùng trong phiên */ }
      veDlg();
      T.he.toast(`Đã lưu file seed ${file.name} trên máy này — lần sau không cần chọn lại`);
    } catch (err) { $("dgn-tt").textContent = "⚠ " + ((err && err.message) || err); }
  }
  async function xuat() {
    if (T.dang || !T.seed) return;
    const ktt = Number($("dgn-ktt").value);
    if (!(ktt >= 100 && ktt <= 120)) { $("dgn-tt").textContent = "⚠ Kinh tuyến trục không hợp lệ"; return; }
    const chon = [...document.querySelectorAll("[data-dgn-lop]")].filter((x) => x.checked).map((x) => x.dataset.dgnLop);
    const ds = lopVe().filter((f) => chon.includes(f.id));
    if (!ds.length) { $("dgn-tt").textContent = "⚠ Chọn ít nhất một lớp"; return; }
    const coLv = new Set(T.seed.levels.map((l) => l.id)), giu = $("dgn-giu-level").checked;
    const levelGoc = (ten) => { if (!giu || ten == null) return 0; const m = /^(?:level\s*)?(\d+)$/i.exec(String(ten).trim()); return m && coLv.has(+m[1]) ? +m[1] : 0; };
    T.dang = true; veDlg();
    const tt = $("dgn-tt");
    try {
      tt.textContent = "Đang chuẩn bị dữ liệu…"; await new Promise((r) => setTimeout(r, 30));
      const lop = [], nguon = [];
      for (const f of ds) {
        const sel = document.querySelector(`[data-dgn-lv="${CSS.escape(f.id)}"]`);
        const r = lopRaDgn(f, ktt, levelGoc, VN.wgs84ToVn2000);
        lop.push({ ten: f.name, mau: f.mau, level: sel ? Number(sel.value) : 1, ents: r.ents });
        nguon.push(`${f.name}: ${r.nguon}`);
      }
      tt.textContent = "Đang ghi file DGN…"; await new Promise((r) => setTimeout(r, 30));
      const kq = await ghiDgnV8(T.seed.buf, lop, nenTrinhDuyet);
      const ngay = new Date(), p2 = (n) => String(n).padStart(2, "0");
      const ten = ds.length === 1 ? ds[0].name.replace(/\.[^.]+$/, "") + "_V8.dgn" : `XuatDGN_${ds.length}lop_${ngay.getFullYear()}${p2(ngay.getMonth() + 1)}${p2(ngay.getDate())}_${p2(ngay.getHours())}${p2(ngay.getMinutes())}.dgn`;
      VN.download(ten, kq.u8, "application/octet-stream");
      const k = kq.thongKe;
      tt.textContent = `Đã xuất ${ten}: ${k.phanTu.toLocaleString("vi-VN")} phần tử (${k.duong.toLocaleString("vi-VN")} đường, ${k.vung.toLocaleString("vi-VN")} vùng, ` +
        `${k.chu.toLocaleString("vi-VN")} chữ, ${k.diem.toLocaleString("vi-VN")} điểm) · VN-2000 KTT ${ktt}° · seed ${T.seed.ten}. ${nguon.join("; ")}.`;
    } catch (err) { tt.textContent = "⚠ Không xuất được: " + ((err && err.message) || err); }
    T.dang = false; veDlg();
  }
  function init(helpers) {
    T.he = helpers;
    if (!$("lf-dgn") || !$("dgn-dlg")) return;
    $("lf-dgn").addEventListener("click", moDlg);
    $("dgn-seed-chon").addEventListener("click", () => $("dgn-seed-input").click());
    $("dgn-seed-input").addEventListener("change", (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (f) chonSeed(f); });
    $("dgn-xuat").addEventListener("click", xuat);
    $("dgn-huy").addEventListener("click", () => $("dgn-dlg").close());
  }
  Object.assign(VN, { xuatDgnInit: init });
})(typeof window !== "undefined" ? window : globalThis);
