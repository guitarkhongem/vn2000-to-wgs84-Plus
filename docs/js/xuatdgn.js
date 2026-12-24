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
  // Vùng tô (Fill) như MicroStation: liên kết 0x0041 dài 16 byte ngay sau phần hình học — 07 10 41 00 | 08 00 00 00 |
  // màu tô u32 | 0 (chép đúng phần tử Shape có tô trong file MicroStation V8i; GDAL dgnlib đọc màu tô ở byte 8).
  // Độ dài phần tử (@8) tính cả liên kết, "hết hình học" (@12) giữ nguyên.
  function themTo(buf, mau) {
    const cu = new Uint8Array(buf), n = cu.length, out = new Uint8Array(n + 16), d = new DataView(out.buffer);
    out.set(cu); d.setUint32(8, (n + 16 - 4) / 2, true);
    out.set([0x07, 0x10, 0x41, 0x00, 0x08, 0, 0, 0], n); d.setUint32(n + 8, mau >>> 0, true); d.setUint32(n + 12, 0, true);
    return out.buffer;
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
  // Bảng level của seed: phần tử kiểu 95, nhóm 1 (u32 @16) trong Dgn^Nm — ID level @36, số hiệu @96, tên trong liên kết 0x56D2.
  // ID level (ghi trong từng phần tử, @16) ở byte 36; byte 96 là số hiệu level (code) MicroStation hiển thị.
  // Level 1–63 thường ID = số hiệu; "Default" ID 64 số hiệu 0; level tạo thêm: ID 65, 66… số hiệu 64, 65…
  // ten = true: trả thêm bảng tên (kiểu 95 nhóm 19: mỗi tên một số thứ tự @36) — trạng thái hiện/ẩn level trong view ghi theo số này.
  async function dsLevel(cf, inf, ten) {
    const out = [], bang = new Map();
    for (let i = 0; i < cf.ent.length; i++) {
      if (!/^\/Dgn\^Nm\/\$\d+$/.test(cf.path[i] || "")) continue;
      const st = cf.data[i]; if (st.length <= 18 || st[16] !== 0x78) continue;
      const raw = new Uint8Array(await inf(st.subarray(16))), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      for (let o = 0; o + 20 <= raw.length;) {
        const sw = dv.getUint32(o + 8, true), len = 4 + 2 * sw; if (!sw || o + len > raw.length) break;
        const nhom = raw[o + 4] === 95 && len >= 40 ? dv.getUint32(o + 16, true) : 0;
        if ((nhom === 1 && len >= 100) || (ten && nhom === 19)) {
          // tên nằm trong phần liên kết (sau byte "hết hình học"): u16 0x10xx, u16 0x56D2, u32 1, u32 số byte, chuỗi 8 bit
          let t = "";
          for (let k = o + 4 + 2 * dv.getUint32(o + 12, true); k + 12 <= o + len; k += 2) {
            if (dv.getUint16(k + 2, true) !== 0x56d2) continue;
            const n = dv.getUint32(k + 8, true);
            if (n > 0 && n < 256 && k + 12 + n <= o + len) t = new TextDecoder("latin1").decode(raw.subarray(k + 12, k + 12 + n)).replace(/\0.*$/s, "");
            break;
          }
          if (nhom === 1) out.push({ id: dv.getUint32(o + 36, true), so: dv.getUint32(o + 96, true), ten: t.trim() });
          else if (t) bang.set(t, dv.getUint32(o + 36, true));
        }
        o += len;
      }
    }
    return ten ? { levels: out, bangTen: bang } : out;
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
    const bang = await bangMau(cf, inf);
    const luc = Date.now();
    const U = (p) => [p[0] * uor + gx, p[1] * uor + gy];
    const els = [], tk = { duong: 0, vung: 0, chu: 0, diem: 0, bo: 0, to: 0 };
    for (const L of lop) {
      const o0 = { level: L.level || 64, color: mauGanNhat(L.mau, bang), weight: L.weight || 0, style: 0, luc, font: L.font || 1024 };
      const mauCache = new Map();
      for (const e of L.ents) {
        let o = o0;
        if (e.level || e.mau || e.mauSo != null || e.weight != null || e.style) {   // level gốc / màu / độ dày / kiểu nét riêng từng đối tượng
          let c = o0.color;
          if (e.mauSo != null) c = e.mauSo;               // số màu trong bảng màu (vd 0: trắng / đen theo nền)
          else if (e.mau) { if (!mauCache.has(e.mau)) mauCache.set(e.mau, mauGanNhat(e.mau, bang)); c = mauCache.get(e.mau); }
          o = { ...o0, level: e.level || o0.level, color: c, weight: e.weight != null ? Math.max(0, Math.min(31, e.weight | 0)) : o0.weight,
            style: e.style >= 1 && e.style <= 7 ? e.style : o0.style };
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
          if (dong) {
            let el = ptChuoi(ps, true, { ...o, id: id++ });
            if (e.to) {                                     // vùng tô: { mauSo } hoặc { mau: "#rrggbb" }
              let c = e.to.mauSo;
              if (c == null) { if (!mauCache.has(e.to.mau)) mauCache.set(e.to.mau, mauGanNhat(e.to.mau, bang)); c = mauCache.get(e.to.mau); }
              el = themTo(el, c); tk.to++;
            }
            els.push(el); tk.vung++; continue;
          }
          for (let k = 0; k < ps.length - 1; k += 4999) { const seg = ps.slice(k, k + 5000); if (seg.length >= 2) els.push(seg.length === 2 ? ptLine(seg[0], seg[1], { ...o, id: id++ }) : ptChuoi(seg, false, { ...o, id: id++ })); }
          tk.duong++;
        }
      }
    }
    // Chia phần tử vào các luồng đồ hoạ của seed. Seed trống (MicroStation tạo sẵn nhiều luồng rỗng, vd 110) → mỗi luồng
    // một khối; seed đã có hình vẽ có khi chỉ còn 1–2 luồng rỗng (vd sơ đồ thửa: 3 luồng, 2 đã có dữ liệu) → gộp thành ít
    // khối lớn hơn; không còn luồng rỗng → ghi nối vào cuối luồng sau cùng (cuối bản vẽ, không chen giữa phần tử phức).
    const tong = els.reduce((s, b) => s + b.byteLength, 0);
    const data = cf.data.slice();
    const trong = gIdx.filter((i) => cf.data[i].length <= 16);
    const cho = trong.length ? trong : [gIdx[gIdx.length - 1]];
    const chia = (co) => {
      const out = []; let cur = [], sz = 0;
      for (const b of els) { if (sz + b.byteLength > co && cur.length) { out.push(cur); cur = []; sz = 0; } cur.push(b); sz += b.byteLength; }
      if (cur.length) out.push(cur);
      return out;
    };
    let co = Math.max(256 * 1024, Math.ceil(tong / cho.length)), nhom = chia(co);
    while (nhom.length > cho.length) { co = Math.ceil(co * 1.25); nhom = chia(co); }   // dừng chắc chắn: co ≥ tong → 1 khối
    for (let k = 0; k < nhom.length; k++) {
      const n = nhom[k], dich = cho[k], goc = cf.data[dich];
      let cu = new Uint8Array(0), soCu = 0;
      if (goc.length > 16) { cu = new Uint8Array(await inf(goc.subarray(16))); soCu = new DataView(goc.buffer, goc.byteOffset, goc.byteLength).getUint32(0, true); }
      const raw = new Uint8Array(cu.length + n.reduce((s, b) => s + b.byteLength, 0));
      raw.set(cu, 0);
      let p = cu.length; for (const b of n) { raw.set(new Uint8Array(b), p); p += b.byteLength; }
      const z = new Uint8Array(await def(raw));
      const st = new Uint8Array(16 + z.length), sd = new DataView(st.buffer);
      if (goc.length >= 16) st.set(goc.subarray(0, 16)); else sd.setUint32(4, 2, true);   // giữ phần đầu 16 byte của luồng
      sd.setUint32(0, soCu + n.length, true); st.set(z, 16);
      data[dich] = st;
    }
    // Level vừa ghi mà seed đang tắt trong view (vd seed tắt POINTS, TEXT ở View 1) → bật lên, mở file là thấy ngay;
    // level khác giữ nguyên. Mỗi view: phần tử kiểu 98, ngay sau là phần tử kiểu 99 (mặt nạ level của file chính) gồm
    //  · u32 @52 = số bit, dãy bit từ byte 56, bit (ID − 1) = 1 là hiện;
    //  · liên kết 0x5710 sau phần hình học: u32 +8 = 2 (bit mỗi ô), u32 +12 = số ô, dữ liệu từ +20; ô (số thứ tự tên level
    //    trong bảng tên − 1): 01 hiện, 00 ẩn, 10 không dùng. MicroStation V8i theo ô này (đối chiếu file MicroStation lưu lại).
    const lvDung = new Set(els.map((b) => new DataView(b).getUint32(16, true))), batLv = new Set();
    const bt = await dsLevel(cf, inf, true), soTen = new Map();
    for (const l of bt.levels) { const n = bt.bangTen.get(l.ten); if (n > 0) soTen.set(l.id, n); }
    for (let i = 0; i < cf.path.length; i++) {
      if (!/^\/Dgn\^Nm\/\$\d+$/.test(cf.path[i] || "")) continue;
      const st = cf.data[i]; if (st.length <= 18 || st[16] !== 0x78) continue;
      let raw; try { raw = new Uint8Array(await inf(st.subarray(16))); } catch (_) { continue; }
      const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      let truoc = 0, doi = false;
      for (let o = 0; o + 20 <= raw.length;) {
        const sw = dv.getUint32(o + 8, true), n = 4 + 2 * sw; if (!sw || o + n > raw.length) break;
        const t = raw[o + 4];
        if (t === 99 && truoc === 98 && n >= 60) {
          const nb = dv.getUint32(o + 52, true);
          if (nb > 0 && 56 + Math.ceil(nb / 8) <= n) for (const lv of lvDung) {
            if (lv < 1 || lv > nb) continue;
            const k = o + 56 + ((lv - 1) >> 3), bit = 1 << ((lv - 1) & 7);
            if (!(raw[k] & bit)) { raw[k] |= bit; doi = true; batLv.add(lv); }
          }
          for (let k = o + 4 + 2 * dv.getUint32(o + 12, true); k + 20 <= o + n; k += 2) {
            if (dv.getUint16(k + 2, true) !== 0x5710) continue;
            const bits = dv.getUint32(k + 8, true), so = dv.getUint32(k + 12, true);
            if (bits !== 2 || k + 20 + Math.ceil(so / 4) > o + n) break;
            for (const lv of lvDung) {
              const m = soTen.get(lv); if (!(m >= 1 && m <= so)) continue;
              const b = k + 20 + ((m - 1) >> 2), sh = ((m - 1) & 3) * 2;
              if (((raw[b] >> sh) & 3) === 0) { raw[b] = (raw[b] & ~(3 << sh)) | (1 << sh); doi = true; batLv.add(lv); }
            }
            break;
          }
        }
        truoc = t; o += n;
      }
      if (doi) { const z = new Uint8Array(await def(raw)), ns = new Uint8Array(16 + z.length); ns.set(st.subarray(0, 16)); ns.set(z, 16); data[i] = ns; }
    }
    // ID kế tiếp
    Hv.setUint32(296, id % 4294967296, true); Hv.setUint32(300, Math.floor(id / 4294967296), true);
    const hz = new Uint8Array(await def(Hr)), hn = new Uint8Array(20 + hz.length);
    hn.set(Hc.subarray(0, 20)); hn.set(hz, 20); data[iH] = hn;
    return { u8: cfbGhi(cf, data), thongKe: { ...tk, phanTu: els.length, luong: nhom.length, noiVao: trong.length ? 0 : 1, uor, goc: [gx, gy], idDau: id - els.length, idSau: id, batLv: [...batLv].sort((a, b) => a - b) } };
  }

  // Kiểu nét DXF (tên LTYPE) → kiểu nét chuẩn DGN 0–7 gần nhất theo hình mẫu (DOT 1, DASHED 2, HIDDEN 5, CENTER 7…)
  function kieuNetDgn(lt) {
    const t = String(lt || "").toUpperCase();
    if (!t || t === "CONTINUOUS" || t === "BYLAYER" || t === "BYBLOCK") return 0;
    const iso = /^ACAD_ISO(\d\d)/.exec(t);
    if (iso) return { "02": 2, "03": 3, "04": 4, "05": 6, "06": 6, "07": 1, "08": 7, "09": 7, "10": 4, "11": 4, "12": 6, "13": 6, "14": 6, "15": 6 }[iso[1]] || 2;
    if (/^DOT/.test(t)) return 1;
    if (/^HIDDEN/.test(t)) return 5;
    if (/^CENTER/.test(t)) return 7;
    if (/^DASHDOT|^BORDER/.test(t)) return 4;
    if (/^PHANTOM|^DIVIDE/.test(t)) return 6;
    return 2;
  }
  // Lớp đang mở → dữ liệu ghi DGN (toạ độ VN-2000, mét: [Đông, Bắc]).
  // Bản vẽ CAD: lấy đối tượng gốc (cad.ents) — cùng kinh tuyến trục thì giữ nguyên toạ độ, khác thì đổi qua WGS84 bằng thuật toán
  // của ứng dụng (VN.vn2000ToWgs84 rồi VN.wgs84ToVn2000). KML: đổi WGS84 → VN-2000.
  // opt.kyHieu: giữ màu đang hiện (màu 7 → màu 0 của bảng màu DGN, cũng đổi theo nền), lực nét (khi đang bật Lực nét),
  // kiểu nét, vùng tô (HATCH / SOLID đặc, DGN Fill); opt.boAn: bỏ lớp / level đang ẩn trong ☰ Lớp.
  function lopRaDgn(f, ktt, levelGoc, toVn, opt = {}) {
    const ents = [];
    if (f.cad && f.cad.opt && f.cad.ents) {
      const co = f.cad.opt, cung = co.crs !== "wgs84" && Math.abs(co.lon0 - ktt) < 1e-9, dao = co.crs === "vn2000-dao";
      const chuyen = cung ? null : VN.cadChuyen(co);
      const P = cung ? (dao ? (p) => [p[1], p[0]] : (p) => p) : (p) => { const [lon, lat] = chuyen(p), r = toVn(lat, lon, 0, ktt); return [r[1], r[0]]; };
      const kh = !!opt.kyHieu && !!f.lop && !!VN.lopFileMau;
      const mauCua = (e, laTo) => {
        const m = laTo && (e.fm || e.fm7) ? { layer: e.layer, m: e.fm, m7: e.fm7 } : e;
        if (f.cd === "cad" && !(f.doi && f.doi[e.layer]) && m.m7) return { mauSo: 0 };
        return { mau: VN.lopFileMau(f, m) };
      };
      for (const e of f.cad.ents) {
        if (opt.boAn && f.an && f.an.has(e.layer)) continue;
        if (e.fill && e.rings && !e.vien && f.hm === "an" && opt.boAn) continue;   // hatch đang tắt trên bản đồ
        const base = { level: levelGoc(e.layer) };
        if (kh) {
          Object.assign(base, mauCua(e, false));
          base.weight = !f.lwOn ? 0 : e.wt != null ? e.wt : e.lw > 25 ? Math.min(31, Math.round(2 * (e.lw / 25 - 1))) : 0;
          const st = e.st || (e.dash ? kieuNetDgn(e.lt) : 0); if (st) base.style = st;
        }
        if (e.fill && e.rings && !e.vien) {               // HATCH / SOLID của DXF: vòng ngoài tô (nếu đặc), lỗ chỉ vẽ viền
          for (const pg of VN.nhomVong(e.rings)) pg.forEach((r, k) => {
            const o = Object.assign({ t: "line", closed: true, pts: r.map(P) }, base);
            if (kh && e.solid && k === 0) o.to = mauCua(e, false);
            ents.push(o);
          });
          continue;
        }
        const o = Object.assign({ t: e.t, pts: e.pts.map(P), closed: e.closed, text: e.text, h: e.h, rot: e.rot, anchor: e.anchor }, base);
        if (kh && e.fill && e.vien) o.to = mauCua(e, true);   // DGN Fill: mặt màu tô, viền màu phần tử
        ents.push(o);
      }
      return { ents, nguon: cung ? "toạ độ gốc" : "đổi qua WGS84" };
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
    return { ents, nguon: "WGS84 → VN-2000" };
  }

  // Bảng Kết quả → lớp ghi DGN. rows: [{ name, x: Bắc, y: Đông }] (m) — toạ độ VN-2000 đúng như bảng, không tính lại.
  // Như nút DXF: dấu + nửa cạnh 0,5 m (hoặc điểm đậm) và tên điểm lệch 0,6 m; thêm tuỳ chọn ranh thửa (nối theo thứ tự
  // rows — app.js truyền theo thứ tự tên điểm như trên bản đồ) và chiều dài cạnh (mặt phẳng VN-2000, xoay theo cạnh).
  function ketQuaRaDgn(rows, opt) {
    const o = { kyHieu: "cong", ten: true, co: 1.5, noi: false, canh: false, lvDiem: 1, lvChu: 2, lvRanh: 3, lvCanh: 2, ...opt };
    const c = 0.5, co = Math.max(0.05, Number(o.co) || 1.5), P = [], diem = [], chu = [], ranh = [], canh = [];
    rows.forEach((r) => {
      const p = [Number(r.y), Number(r.x)];
      if (!isFinite(p[0]) || !isFinite(p[1])) return;
      P.push(p);
      if (o.kyHieu === "diem") diem.push({ t: "point", pts: [p] });
      else diem.push({ t: "line", pts: [[p[0] - c, p[1]], [p[0] + c, p[1]]] }, { t: "line", pts: [[p[0], p[1] - c], [p[0], p[1] + c]] });
      if (o.ten && String(r.name ?? "").trim()) chu.push({ t: "text", text: String(r.name), h: co, anchor: "bottom-left", pts: [[p[0] + c * 1.2, p[1] + c * 1.2]] });
    });
    // vong: { rows, kin } — ranh nối theo view / fence / Modify element (noidiem.js); không có → nối mọi điểm theo thứ tự rows
    const V = o.vong ? o.vong.rows.map((r) => [Number(r.y), Number(r.x)]) : P, kin = V.length >= 3 && (!o.vong || o.vong.kin);
    if (o.noi && V.length >= 2) {
      ranh.push({ t: "line", closed: kin, pts: V });
      if (o.canh) {
        const n = kin ? V.length : V.length - 1;
        for (let i = 0; i < n; i++) {
          const p = V[i], q = V[(i + 1) % V.length], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy);
          if (!(d > 0)) continue;
          let goc = (Math.atan2(dy, dx) * 180) / Math.PI;                       // chữ luôn đọc xuôi (không lộn ngược)
          if (goc > 90) goc -= 180; else if (goc <= -90) goc += 180;
          canh.push({ t: "text", text: d.toFixed(2), h: co * 0.8, rot: goc, anchor: "bottom-center", pts: [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]] });
        }
      }
    }
    return [
      { ten: "Điểm", mau: "#ff0000", level: o.lvDiem, weight: o.kyHieu === "diem" ? 6 : 0, ents: diem },
      { ten: "Tên điểm", mau: "#00ff00", level: o.lvChu, ents: chu },
      { ten: "Ranh thửa", mau: "#ffff00", level: o.lvRanh, ents: ranh },
      { ten: "Chiều dài cạnh", mau: "#00ffff", level: o.lvCanh, ents: canh },
    ].filter((L) => L.ents.length);
  }

  Object.assign(VN, { cfbDoc, cfbGhi, ghiDgnV8, dgnMauGanNhat: mauGanNhat, dgnBangMau: bangMau, dgnDsLevel: dsLevel, dgnCanLe: canLe, dgnLopRaDgn: lopRaDgn, dgnKetQua: ketQuaRaDgn, dgnThemTo: themTo, dgnKieuNet: kieuNetDgn });

  if (typeof document === "undefined") return;

  // ===================================================================== giao diện: nút "Xuất DGN" trong khung "Lớp từ file"
  // che: "lop" (nút trong Lớp từ file) | "kq" (nút DGN ở khung Kết quả — T.kq = { rows, ten, lon0, noi, canh })
  const T = { he: null, seed: null, dang: false, che: "lop", kq: null };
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
    const levels = (await dsLevel(cf, nenTrinhDuyet.inflate)).filter((l) => l.id > 0).sort((a, b) => a.so - b.so || a.id - b.id);
    const coDoHoa = cf.path.some((p, i) => /\/Dgn-Md\/#000000\/Dgn\^G\/\$\d+$/.test(p || "") && cf.data[i].length > 16);
    return { ten, buf, luc: luc || Date.now(), uor: mv.getFloat64(4196, true), goc: [mv.getFloat64(4212, true), mv.getFloat64(4220, true)], levels, coDoHoa };
  }
  const lopVe = () => (VN.lopFileDs ? VN.lopFileDs() : []).filter((f) => f.kind !== "anh");
  // tuỳ chọn xuất Kết quả nhớ trên máy này (level chỉ dùng lại nếu seed có level đó)
  const KQ_KHOA = "vn_dgnKetQua";
  const kqDoc = () => { try { return JSON.parse(localStorage.getItem(KQ_KHOA) || "{}") || {}; } catch (_) { return {}; } };
  const kqGhi = (v) => { try { localStorage.setItem(KQ_KHOA, JSON.stringify(v)); } catch (_) { /* bỏ qua */ } };
  function veKq(lv, opt) {
    const e = T.he.escapeHtml, k = T.kq, nho = kqDoc(), co = new Set(lv.map((l) => l.id));
    const tim = (re, du) => (lv.find((l) => re.test(l.ten || "")) || lv.find((l) => l.so === du) || lv[0] || { id: 0 }).id;
    const lvMd = (khoa, re, du) => (co.has(nho[khoa]) ? nho[khoa] : tim(re, du));
    const sel = (id, chon) => (lv.length ? `<select id="${id}" title="Level trong seed">${opt(chon)}</select>` : "");
    const so = k.rows.length, kh = nho.kyHieu === "diem" ? "diem" : "cong";
    const coChu = Number(nho.co) > 0 ? Number(nho.co) : 1.5;
    $("dgn-kq").innerHTML = `<legend class="small">` + (k.moTa ? e(k.moTa) : `${so.toLocaleString("vi-VN")} điểm · toạ độ VN-2000 đúng như bảng Kết quả` +
      (k.lon0 != null ? ` (KTT ${e(String(k.lon0))}°)` : "")) + ` · level trong seed</legend>` +
      `<label class="dgn-hang"><span class="dgn-ten">Ký hiệu điểm <select id="dgn-kh"><option value="cong" ${kh === "cong" ? "selected" : ""}>Dấu + (như file DXF)</option>` +
        `<option value="diem" ${kh === "diem" ? "selected" : ""}>Điểm (chấm đậm)</option></select></span>${sel("dgn-lv-diem", lvMd("lvDiem", /^points?$|đi[eể]m|m[oố]c/i, 1))}</label>` +
      `<label class="dgn-hang"><input type="checkbox" id="dgn-ten" ${nho.ten === false ? "" : "checked"}><span class="dgn-ten">Tên điểm, chữ cao ` +
        `<input id="dgn-co" type="number" min="0.1" max="50" step="0.1" value="${coChu}"> m</span>${sel("dgn-lv-chu", lvMd("lvChu", /^text$|ch[uữ]|t[eê]n/i, 2))}</label>` +
      `<label class="dgn-hang"><input type="checkbox" id="dgn-noi" ${k.noi && so >= 2 ? "checked" : ""} ${so >= 2 ? "" : "disabled"}><span class="dgn-ten">Nối thành ranh thửa ` +
        `<small class="muted">(${k.vong ? `${k.vong.rows.length} đỉnh đang nối` : "theo thứ tự tên điểm"}, như trên bản đồ)</small></span>${sel("dgn-lv-ranh", lvMd("lvRanh", /ranh|th[uử]a|bound/i, 3))}</label>` +
      `<label class="dgn-hang"><input type="checkbox" id="dgn-canh" ${k.noi && k.canh && so >= 2 ? "checked" : ""} ${so >= 2 ? "" : "disabled"}><span class="dgn-ten">Ghi chiều dài cạnh ` +
        `<small class="muted">(m, tính trên mặt phẳng VN-2000)</small></span>${sel("dgn-lv-canh", lvMd("lvCanh", /^text$|ch[uữ]|c[aạ]nh/i, 2))}</label>`;
  }
  // chế độ "hinh" (mục Vẽ vùng, đường — hinhve.js): T.kq = { ds, lon0, ten }
  const HINH_KHOA = "vn_dgnHinh";
  const hinhDoc = () => { try { return JSON.parse(localStorage.getItem(HINH_KHOA) || "{}") || {}; } catch (_) { return {}; } };
  function veHinh(lv, opt) {
    const e = T.he.escapeHtml, k = T.kq, nho = hinhDoc(), co = new Set(lv.map((l) => l.id));
    const tim = (re, du) => (lv.find((l) => re.test(l.ten || "")) || lv.find((l) => l.so === du) || lv[0] || { id: 0 }).id;
    const lvMd = (khoa, re, du) => (co.has(nho[khoa]) ? nho[khoa] : tim(re, du));
    const sel = (id, chon) => (lv.length ? `<select id="${id}" title="Level trong seed">${opt(chon)}</select>` : "");
    const nV = k.ds.filter((h) => h.loai === "vung").length, nD = k.ds.length - nV;
    const coChu = Number(nho.co) > 0 ? Number(nho.co) : 2;
    $("dgn-kq").innerHTML = `<legend class="small">${k.ds.length} hình (${nV} vùng, ${nD} đường) · VN-2000 KTT ${e(String(k.lon0))}° (kinh tuyến trục đang chọn) · level trong seed</legend>` +
      (nV ? `<label class="dgn-hang"><span class="dgn-ten">Vùng → Shape khép kín</span>${sel("dgn-lv-vung", lvMd("lvVung", /v[uù]ng|ranh|th[uử]a|polygon/i, 1))}</label>` : "") +
      (nD ? `<label class="dgn-hang"><span class="dgn-ten">Đường → LineString</span>${sel("dgn-lv-duong", lvMd("lvDuong", /đ[uư][oờ]ng|duong|line|path/i, 2))}</label>` : "") +
      `<label class="dgn-hang"><input type="checkbox" id="dgn-ten" ${nho.ten === false ? "" : "checked"}><span class="dgn-ten">Tên hình, chữ cao ` +
        `<input id="dgn-co" type="number" min="0.1" max="50" step="0.1" value="${coChu}"> m <small class="muted">(giữa vùng / giữa đường)</small></span>${sel("dgn-lv-tenhinh", lvMd("lvTen", /^text$|ch[uữ]|t[eê]n/i, 3))}</label>`;
  }
  function chonHinh() {
    const v = (id) => { const x = $(id); return x ? Number(x.value) : 0; };
    const o = { ten: $("dgn-ten").checked, co: Number($("dgn-co").value) || 2, lvVung: v("dgn-lv-vung") || 1, lvDuong: v("dgn-lv-duong") || 2, lvTen: v("dgn-lv-tenhinh") || 3 };
    const cu = hinhDoc(); try { localStorage.setItem(HINH_KHOA, JSON.stringify({ ...cu, ...o, lvVung: $("dgn-lv-vung") ? o.lvVung : cu.lvVung, lvDuong: $("dgn-lv-duong") ? o.lvDuong : cu.lvDuong })); } catch (_) { /* bỏ qua */ }
    return o;
  }
  function chonKq() {
    const v = (id) => { const x = $(id); return x ? Number(x.value) : 0; };
    const o = { vong: T.kq.vong, kyHieu: $("dgn-kh").value, ten: $("dgn-ten").checked, co: Number($("dgn-co").value) || 1.5, noi: $("dgn-noi").checked,
      canh: $("dgn-noi").checked && $("dgn-canh").checked, lvDiem: v("dgn-lv-diem"), lvChu: v("dgn-lv-chu"), lvRanh: v("dgn-lv-ranh"), lvCanh: v("dgn-lv-canh") };
    kqGhi({ kyHieu: o.kyHieu, ten: o.ten, co: o.co, lvDiem: o.lvDiem, lvChu: o.lvChu, lvRanh: o.lvRanh, lvCanh: o.lvCanh });
    return o;
  }
  // giu: chỉ cập nhật trạng thái nút, không vẽ lại các lựa chọn (đang / vừa xuất xong)
  function veDlg(giu) {
    const e = T.he.escapeHtml, sd = T.seed, kq = T.che === "kq", hinh = T.che === "hinh", rieng = kq || hinh;
    const rong = () => (kq ? !T.kq.rows.length : hinh ? !T.kq.ds.length : !lopVe().length);
    if (giu === true) { $("dgn-xuat").disabled = !sd || T.dang || rong(); return; }
    $("dgn-seed-tt").innerHTML = sd ? `Seed: <b>${e(sd.ten)}</b> · ${sd.uor} UOR/m · gốc ${sd.goc.map((v) => v / sd.uor).join(", ")} · ${sd.levels.length} level` +
      (sd.coDoHoa ? ` · <span class="gd-canh">seed đã có đối tượng vẽ — sẽ được giữ lại</span>` : "") +
      `<br><small class="muted">lưu trên máy này lúc ${e(new Date(sd.luc).toLocaleString("vi-VN"))}</small>` : `<span class="gd-canh">Chưa có file seed — bấm “Chọn file seed .dgn…”</span>`;
    const lv = sd ? sd.levels : [];
    const opt = (chon) => lv.map((l) => `<option value="${l.id}" ${l.id === chon ? "selected" : ""}>${l.so}${l.ten && l.ten !== "Level " + l.so ? " · " + e(l.ten) : ""}</option>`).join("");
    const moc = kq && !!T.kq.moTa;                      // Quản lý mốc (mocdo.js) dùng chung chế độ Kết quả
    for (const [id, hien] of [["dgn-mota-lop", !rieng], ["dgn-ktt-o", !rieng], ["dgn-lop", !rieng], ["dgn-giu-o", !rieng], ["dgn-kh-o", !rieng], ["dgn-an-o", !rieng], ["dgn-mota-kq", kq && !moc], ["dgn-mota-moc", moc], ["dgn-mota-hinh", hinh], ["dgn-kq", rieng]]) if ($(id)) $(id).hidden = !hien;
    if (rieng) {
      if (kq) veKq(lv, opt); else veHinh(lv, opt);
      $("dgn-xuat").disabled = !sd || rong() || T.dang;
      return;
    }
    const ds = lopVe();
    $("dgn-lop").innerHTML = `<legend class="small">Lớp xuất (không gồm ảnh trực giao) · level trong seed</legend>` + (ds.length ? ds.map((f, k) => {
      const macDinh = lv.length ? (lv.find((l) => l.so === k + 1) || lv[0]).id : 0;
      return `<label class="dgn-hang"><input type="checkbox" data-dgn-lop="${e(f.id)}" checked><span class="lf-sw" style="background:${f.mau}"></span>` +
        `<span class="dgn-ten">${e(f.name)}<small class="muted"> · ${e(f.loai)}</small></span>` +
        (lv.length ? `<select data-dgn-lv="${e(f.id)}" title="Level trong seed cho lớp này">${opt(macDinh)}</select>` : "") + `</label>`;
    }).join("") : `<p class="muted small">Chưa mở lớp nào (KML, DWG, DXF, DGN).</p>`);
    $("dgn-xuat").disabled = !sd || !ds.length || T.dang;
  }
  async function moDlg(che, kq) {
    const dlg = $("dgn-dlg");
    if (T.dang) return;
    T.che = che === "kq" || che === "hinh" ? che : "lop"; T.kq = T.che === "lop" ? null : kq;
    if (!T.seed) { try { const r = await dbLam("readonly", (s) => s.get("seed")); if (r && r.buf) T.seed = await docSeed(r.ten, r.buf, r.luc); } catch (_) { /* chưa có seed */ } }
    if (T.che === "lop") {
      const cad = lopVe().find((f) => f.cad && f.cad.opt && f.cad.opt.crs !== "wgs84");
      let ktt = 105.5; try { ktt = T.he.getLon0(); } catch (_) { /* mặc định */ }
      $("dgn-ktt").value = cad ? cad.cad.opt.lon0 : ktt;
    }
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
  // seed tắt hiển thị level vừa ghi → ghiDgnV8 đã bật lên: báo cho người dùng biết
  const ghiChuBat = (k) => (k.batLv && k.batLv.length ? ` Đã bật hiển thị level ${k.batLv.map((id) => { const l = T.seed.levels.find((x) => x.id === id); return l ? l.ten || l.so : id; }).join(", ")} (seed đang tắt level này trong view).` : "");
  async function xuatKq() {
    const o = chonKq(), tt = $("dgn-tt"), lop = ketQuaRaDgn(T.kq.rows, o);
    if (!lop.length) { tt.textContent = "⚠ Không có gì để xuất"; return; }
    T.dang = true; veDlg(true);
    try {
      tt.textContent = "Đang ghi file DGN…"; await new Promise((r) => setTimeout(r, 30));
      const kq = await ghiDgnV8(T.seed.buf, lop, nenTrinhDuyet), so = (n) => n.toLocaleString("vi-VN");
      VN.download(T.kq.ten, kq.u8, "application/octet-stream");
      const dem = (ten) => (lop.find((L) => L.ten === ten) || { ents: [] }).ents.length;
      tt.textContent = `Đã xuất ${T.kq.ten}: ${so(T.kq.rows.length)} điểm` + (dem("Tên điểm") ? `, ${so(dem("Tên điểm"))} tên điểm` : "") +
        (dem("Ranh thửa") ? ", ranh thửa" : "") + (dem("Chiều dài cạnh") ? `, ${so(dem("Chiều dài cạnh"))} chiều dài cạnh` : "") +
        ` · ${so(kq.thongKe.phanTu)} phần tử · toạ độ VN-2000 ${T.kq.moTa ? "theo" : "như bảng"}` + (T.kq.lon0 != null ? ` (KTT ${T.kq.lon0}°)` : "") + ` · seed ${T.seed.ten}.` + ghiChuBat(kq.thongKe);
    } catch (err) { tt.textContent = "⚠ Không xuất được: " + ((err && err.message) || err); }
    T.dang = false; veDlg(true);
  }
  async function xuatHinh() {
    const o = chonHinh(), tt = $("dgn-tt"), k = T.kq, so = (n) => n.toLocaleString("vi-VN");
    const lop = VN.dgnHinhVe ? VN.dgnHinhVe(k.ds, (lat, lon) => VN.wgs84ToVn2000(lat, lon, 0, k.lon0), o) : [];
    if (!lop.length) { tt.textContent = "⚠ Không có gì để xuất"; return; }
    T.dang = true; veDlg(true);
    try {
      tt.textContent = "Đang ghi file DGN…"; await new Promise((r) => setTimeout(r, 30));
      const kq = await ghiDgnV8(T.seed.buf, lop, nenTrinhDuyet);
      VN.download(k.ten, kq.u8, "application/octet-stream");
      const dem = (ten) => (lop.find((L) => L.ten === ten) || { ents: [] }).ents.length;
      tt.textContent = `Đã xuất ${k.ten}: ${so(dem("Vùng"))} vùng, ${so(dem("Đường"))} đường` + (dem("Tên hình") ? `, ${so(dem("Tên hình"))} tên hình` : "") +
        ` · ${so(kq.thongKe.phanTu)} phần tử · VN-2000 KTT ${k.lon0}° · seed ${T.seed.ten}.` + ghiChuBat(kq.thongKe);
    } catch (err) { tt.textContent = "⚠ Không xuất được: " + ((err && err.message) || err); }
    T.dang = false; veDlg(true);
  }
  async function xuat() {
    if (T.dang || !T.seed) return;
    if (T.che === "kq") return xuatKq();
    if (T.che === "hinh") return xuatHinh();
    const ktt = Number($("dgn-ktt").value);
    if (!(ktt >= 100 && ktt <= 120)) { $("dgn-tt").textContent = "⚠ Kinh tuyến trục không hợp lệ"; return; }
    const chon = [...document.querySelectorAll("[data-dgn-lop]")].filter((x) => x.checked).map((x) => x.dataset.dgnLop);
    const ds = lopVe().filter((f) => chon.includes(f.id));
    if (!ds.length) { $("dgn-tt").textContent = "⚠ Chọn ít nhất một lớp"; return; }
    const giu = $("dgn-giu-level").checked, lvSeed = T.seed.levels;
    // lớp / level gốc của đối tượng → level seed: trùng tên (vd "TEXT"), hoặc "Level 23" / "23" → level có số hiệu 23
    const levelGoc = (ten) => {
      if (!giu || ten == null) return 0;
      const t = String(ten).trim(), tl = t.toLowerCase(), byTen = lvSeed.find((l) => (l.ten || "").toLowerCase() === tl);
      if (byTen) return byTen.id;
      const m = /^(?:level\s*)?(\d+)$/i.exec(t), bySo = m && lvSeed.find((l) => l.so === +m[1]);
      return bySo ? bySo.id : 0;
    };
    T.dang = true; veDlg(true);
    const tt = $("dgn-tt");
    try {
      tt.textContent = "Đang chuẩn bị dữ liệu…"; await new Promise((r) => setTimeout(r, 30));
      const lop = [], nguon = [];
      for (const f of ds) {
        const sel = document.querySelector(`[data-dgn-lv="${CSS.escape(f.id)}"]`);
        const r = lopRaDgn(f, ktt, levelGoc, VN.wgs84ToVn2000, { kyHieu: $("dgn-giu-kh") ? $("dgn-giu-kh").checked : true, boAn: $("dgn-bo-an") ? $("dgn-bo-an").checked : true });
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
        `${k.chu.toLocaleString("vi-VN")} chữ, ${k.diem.toLocaleString("vi-VN")} điểm${k.to ? `, ${k.to.toLocaleString("vi-VN")} vùng tô` : ""}) · VN-2000 KTT ${ktt}° · seed ${T.seed.ten}. ${nguon.join("; ")}.` + ghiChuBat(k);
    } catch (err) { tt.textContent = "⚠ Không xuất được: " + ((err && err.message) || err); }
    T.dang = false; veDlg(true);
  }
  function init(helpers) {
    T.he = helpers;
    if (!$("dgn-dlg")) return;
    if ($("lf-dgn")) $("lf-dgn").addEventListener("click", () => moDlg("lop"));
    // khung Kết quả (app.js): kq = { rows (theo thứ tự tên điểm), ten (tên file), lon0, noi, canh }
    // — Quản lý mốc (mocdo.js) cũng gọi, kèm moTa (dòng mô tả thay cho "đúng như bảng Kết quả")
    VN.xuatDgnKetQua = (kq) => moDlg("kq", kq);
    // mục Vẽ vùng, đường (hinhve.js): h = { ds (hình đang bật), lon0 (KTT đang chọn), ten (tên file) }
    VN.xuatDgnHinh = (h) => moDlg("hinh", h);
    $("dgn-seed-chon").addEventListener("click", () => $("dgn-seed-input").click());
    $("dgn-seed-input").addEventListener("change", (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (f) chonSeed(f); });
    $("dgn-xuat").addEventListener("click", xuat);
    $("dgn-huy").addEventListener("click", () => $("dgn-dlg").close());
  }
  Object.assign(VN, { xuatDgnInit: init });
})(typeof window !== "undefined" ? window : globalThis);
