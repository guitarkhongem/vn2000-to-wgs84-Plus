/*
 * binhdo.js — Bình đồ (bản đồ địa hình) AutoCAD → tập điểm XYZ (hàm thuần, không giao diện)
 *
 * Đọc thẳng phần ENTITIES của file DXF (DWG đổi sang DXF bằng VN.dwgToDxf của lopfile.js):
 *   - điểm ghi chú độ cao: POINT / INSERT (ký hiệu) có Z, thuộc tính số, hoặc chữ số đứng cạnh (TEXT / MTEXT);
 *   - đường đồng mức: LWPOLYLINE (độ cao mã 38), POLYLINE 2D (mã 30) / 3D (Z từng đỉnh), LINE, SPLINE.
 * Đường đồng mức có Z = 0 (nét vẽ phẳng) được gán lại độ cao: theo nhãn số nằm trên đường (hệ trục của chữ),
 * còn lại suy từ các đường và điểm đã có độ cao (nội suy lân cận tự nhiên VN.nnTao của aplas.js, làm tròn về bội số
 * khoảng cao đều) — đánh dấu để người dùng xem lại, có thể gán tay.
 * Lấy điểm trên đồng mức theo khoảng cách trên bản đồ (vd 1–2 cm × mẫu số tỷ lệ), xuất XYZ / LAS 1.2 / DXF.
 * Kiểm tra mật độ điểm ghi chú độ cao theo Thông tư 68/2015/TT-BTNMT: trong 1 dm² trên bản đồ không ít hơn 10 điểm
 * (gồm cả điểm đặc trưng và điểm độ cao rải đều); vùng bằng phẳng không vẽ được đường đồng mức không ít hơn 25 điểm.
 *
 * Toạ độ trong file theo bản vẽ: x = Đông, y = Bắc (VN-2000 hoặc hệ giả định).
 */
(function (root) {
  "use strict";
  const VN = root.VN || (root.VN = {});

  // ------------------------------------------------------------------ chữ số độ cao
  function boMaChu(s) {
    return String(s == null ? "" : s)
      .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\P/g, " ").replace(/\\[ACcFfHhQqTtWwpS][^;\\]*;/g, "").replace(/\\[LlOoKkX~]/g, "")
      .replace(/[{}]/g, "").replace(/%%[dDpPcCuUoO]/g, "").trim();
  }
  // "125.36", "125,36", "+125.4", "125.36m" → số; chữ khác → NaN
  function soCao(s) {
    let t = boMaChu(s).replace(/^\+/, "").replace(/\s*m$/i, "").trim();
    if (!/^-?\d{1,5}(?:[.,]\d{1,4})?$/.test(t)) return NaN;
    return Number(t.replace(",", "."));
  }

  // ------------------------------------------------------------------ đọc DXF (phần ENTITIES)
  function bdDocDxf(text) {
    const m = /(^|\n)[ \t]*2\r?\nENTITIES\r?\n/.exec(text);
    if (!m) throw new Error("Không thấy mục ENTITIES — file không phải DXF dạng chữ hoặc bị hỏng");
    let p = m.index + m[0].length;
    const n = text.length;
    const dong = () => {
      if (p >= n) return null;
      let q = text.indexOf("\n", p); if (q < 0) q = n;
      let s = text.slice(p, q); p = q + 1;
      if (s.charCodeAt(s.length - 1) === 13) s = s.slice(0, -1);
      return s;
    };
    const diem = [], chu = [], duong = [], dem = {};
    let e = null, cha = null;
    const lop = (l) => (dem[l] || (dem[l] = { ten: l, duong: 0, duongZ: 0, duong3d: 0, diem: 0, diemZ: 0, kh: 0, khZ: 0, khAt: 0, chu: 0, chuSo: 0, khoi: {} }));
    const themDuong = (l, xs, ys, zs, kin) => {
      const k = xs.length;
      if (k < 2) return;
      const p3 = new Float64Array(3 * k);
      let zMin = Infinity, zMax = -Infinity;
      for (let i = 0; i < k; i++) { if (Math.abs(zs[i]) < 1e-3) zs[i] = 0; p3[3 * i] = xs[i]; p3[3 * i + 1] = ys[i]; p3[3 * i + 2] = zs[i]; if (zs[i] < zMin) zMin = zs[i]; if (zs[i] > zMax) zMax = zs[i]; }
      const deu = zMax - zMin < 1e-6, d = { l, p: p3, n: k, kin: !!kin, z0: deu ? zMin : NaN, d3: !deu };
      duong.push(d);
      const L = lop(l); L.duong++; if (deu && zMin !== 0) L.duongZ++; if (!deu) L.duong3d++;
    };
    const xong = (e) => {
      const t = e.t;
      if (t === "VERTEX") {
        if (cha && cha.t === "POLYLINE" && !(e.f & 16) && !(e.f & 128)) { cha.xs.push(e.x); cha.ys.push(e.y); cha.zs.push(cha.f & 8 ? e.z || 0 : cha.el || 0); }
        return;
      }
      if (t === "SEQEND") {
        if (cha && cha.t === "POLYLINE") {
          if (!(cha.f & 16) && !(cha.f & 64)) {
            const am = cha.ez < 0 && !(cha.f & 8);
            themDuong(cha.l, am ? cha.xs.map((x) => -x) : cha.xs, cha.ys, am ? cha.zs.map((z) => -z) : cha.zs, cha.f & 1);
          }
        }
        cha = null; return;
      }
      if (t === "ATTRIB") { if (cha && cha.t === "INSERT") cha.at.push({ tag: e.tag || "", s: e.s || "" }); return; }
      cha = t === "POLYLINE" ? e : null;
      if (t === "POLYLINE") { e.xs = []; e.ys = []; e.zs = []; return; }
      if (t === "POINT" || t === "INSERT") {
        const d = { k: t === "POINT" ? "p" : "i", x: e.x || 0, y: e.y || 0, z: Math.abs(e.z) >= 1e-3 ? e.z : 0, l: e.l, b: e.b || "", at: [] };
        diem.push(d);
        const L = lop(e.l);
        if (t === "POINT") { L.diem++; if (d.z) L.diemZ++; } else { L.kh++; if (d.z) L.khZ++; L.khoi[d.b] = (L.khoi[d.b] || 0) + 1; }
        if (t === "INSERT" && e.co === 1) { cha = e; e.at = d.at; e.dlop = L; }
        return;
      }
      if (t === "TEXT" || t === "MTEXT") {
        const s = t === "MTEXT" ? (e.s3 || "") + (e.s || "") : e.s || "", v = soCao(s);
        const L = lop(e.l); L.chu++;
        if (!(v === v)) return;
        L.chuSo++;
        const h = e.h > 0 ? e.h : 1, chuoi = boMaChu(s), w = Math.max(1, chuoi.length) * 0.6 * h * (e.wf > 0 ? e.wf : 1);
        let r = t === "MTEXT" ? (e.dx !== undefined ? Math.atan2(e.dy || 0, e.dx) : e.r || 0) : ((e.r || 0) * Math.PI) / 180;
        let rx = e.x || 0, ry = e.y || 0, dx, dy;
        if (t === "TEXT") {
          const hj = e.hj || 0, vj = e.vj || 0;
          if (!hj && !vj) { dx = w / 2; dy = h / 2; }
          else if (hj === 3 || hj === 5) { rx = ((e.x || 0) + (e.ax || 0)) / 2; ry = ((e.y || 0) + (e.ay || 0)) / 2; dx = 0; dy = h / 2; }
          else { rx = e.ax !== undefined ? e.ax : rx; ry = e.ay !== undefined ? e.ay : ry; dx = hj === 0 ? w / 2 : hj === 2 ? -w / 2 : 0; dy = hj === 4 ? 0 : [h / 2, h / 2, 0, -h / 2][vj] || 0; }
        } else {
          const a = (e.att || 1) - 1, c = a % 3, hg = Math.floor(a / 3);
          dx = [w / 2, 0, -w / 2][c]; dy = [-h / 2, 0, h / 2][hg];
        }
        const cs = Math.cos(r), sn = Math.sin(r);
        chu.push({ x: rx + dx * cs - dy * sn, y: ry + dx * sn + dy * cs, ix: e.x || 0, iy: e.y || 0, z: e.z || 0, l: e.l, s: chuoi, v, h, w, r });
        return;
      }
      if (t === "LWPOLYLINE") {
        const k = e.xs ? e.xs.length : 0, am = e.ez < 0, el = am ? -(e.el || 0) : e.el || 0;
        themDuong(e.l, am ? e.xs.map((x) => -x) : e.xs || [], e.ys || [], new Array(k).fill(el), e.f & 1);
        return;
      }
      if (t === "LINE") { themDuong(e.l, [e.x || 0, e.x2 || 0], [e.y || 0, e.y2 || 0], [e.z || 0, e.z2 || 0], false); return; }
      if (t === "SPLINE") {
        if (e.fx && e.fx.length >= 2) themDuong(e.l, e.fx, e.fy, e.fz, e.f & 1);
        else if (e.cx && e.cx.length >= 2) themDuong(e.l, e.cx, e.cy, e.cz, e.f & 1);
      }
    };
    for (;;) {
      const c = dong(); if (c === null) break;
      const v = dong(); if (v === null) break;
      const k = +c;
      if (k === 0) {
        if (e) xong(e);
        if (v === "ENDSEC" || v === "EOF") { e = null; break; }
        e = { t: v, l: "0" };
        continue;
      }
      if (!e) continue;
      const t = e.t;
      if (k === 8) { e.l = v; continue; }
      if (t === "LWPOLYLINE") {
        if (k === 10) (e.xs || (e.xs = [])).push(+v);
        else if (k === 20) (e.ys || (e.ys = [])).push(+v);
        else if (k === 38) e.el = +v; else if (k === 70) e.f = +v; else if (k === 230) e.ez = +v;
      } else if (t === "VERTEX" || t === "POINT") {
        if (k === 10) e.x = +v; else if (k === 20) e.y = +v; else if (k === 30) e.z = +v; else if (k === 70) e.f = +v;
      } else if (t === "POLYLINE") {
        if (k === 30) e.el = +v; else if (k === 70) e.f = +v; else if (k === 230) e.ez = +v;
      } else if (t === "TEXT" || t === "MTEXT" || t === "ATTRIB") {
        if (k === 1) e.s = v; else if (k === 3) e.s3 = (e.s3 || "") + v; else if (k === 2) e.tag = v;
        else if (k === 10) e.x = +v; else if (k === 20) e.y = +v; else if (k === 30) e.z = +v;
        else if (k === 11) { if (t === "MTEXT") e.dx = +v; else e.ax = +v; } else if (k === 21) { if (t === "MTEXT") e.dy = +v; else e.ay = +v; }
        else if (k === 40) e.h = +v; else if (k === 41) { if (t === "TEXT") e.wf = +v; } else if (k === 50) e.r = +v;
        else if (k === 71) e.att = +v; else if (k === 72) e.hj = +v; else if (k === 73) { if (t === "TEXT") e.vj = +v; }
      } else if (t === "INSERT") {
        if (k === 2) e.b = v; else if (k === 10) e.x = +v; else if (k === 20) e.y = +v; else if (k === 30) e.z = +v; else if (k === 66) e.co = +v;
      } else if (t === "LINE") {
        if (k === 10) e.x = +v; else if (k === 20) e.y = +v; else if (k === 30) e.z = +v;
        else if (k === 11) e.x2 = +v; else if (k === 21) e.y2 = +v; else if (k === 31) e.z2 = +v;
      } else if (t === "SPLINE") {
        if (k === 10) (e.cx || (e.cx = [])).push(+v); else if (k === 20) (e.cy || (e.cy = [])).push(+v); else if (k === 30) (e.cz || (e.cz = [])).push(+v);
        else if (k === 11) (e.fx || (e.fx = [])).push(+v); else if (k === 21) (e.fy || (e.fy = [])).push(+v); else if (k === 31) (e.fz || (e.fz = [])).push(+v);
        else if (k === 70) e.f = +v;
      }
    }
    // thuộc tính số của ký hiệu
    for (const d of diem) if (d.at.length) {
      const a = d.at.find((x) => soCao(x.s) === soCao(x.s) && /cao|elev|^h$|^z$|cos|dc/i.test(x.tag)) || d.at.find((x) => soCao(x.s) === soCao(x.s));
      if (a) { d.atv = soCao(a.s); dem[d.l].khAt++; }
    }
    return { diem, chu, duong, lop: Object.values(dem).sort((a, b) => a.ten.localeCompare(b.ten, "vi", { numeric: true })) };
  }

  // ------------------------------------------------------------------ khoảng cao đều
  const KC = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100];
  function khoangCaoDeu(zs) {
    const u = [...new Set(zs.filter((z) => z === z && z !== 0).map((z) => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
    if (u.length < 2) return 0;
    const dem = new Map();
    for (let i = 1; i < u.length; i++) { const d = Math.round((u[i] - u[i - 1]) * 1000) / 1000; if (d > 0) dem.set(d, (dem.get(d) || 0) + 1); }
    let best = 0, n = 0;
    for (const [d, c] of dem) if (c > n || (c === n && d < best)) { best = d; n = c; }
    let kc = KC[0];
    for (const c of KC) if (Math.abs(Math.log(c / best)) < Math.abs(Math.log(kc / best))) kc = c;
    return kc;
  }
  const laBoi = (z, kc) => kc > 0 && Math.abs(z / kc - Math.round(z / kc)) < 1e-3;

  // ------------------------------------------------------------------ chỉ mục lưới ô
  function luoiO(cs) {
    const m = new Map(), k = (i, j) => i * 73856093 + j * 19349663;
    return {
      cs,
      them(x0, y0, x1, y1, v) {
        const i0 = Math.floor(x0 / cs), i1 = Math.floor(x1 / cs), j0 = Math.floor(y0 / cs), j1 = Math.floor(y1 / cs);
        if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4096) return;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const kk = k(i, j); let a = m.get(kk); if (!a) m.set(kk, (a = [])); a.push(v); }
      },
      lay(x0, y0, x1, y1, cb) {
        const i0 = Math.floor(x0 / cs), i1 = Math.floor(x1 / cs), j0 = Math.floor(y0 / cs), j1 = Math.floor(y1 / cs);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = m.get(k(i, j)); if (a) for (const v of a) cb(v); }
      },
    };
  }
  // khoảng cách điểm → hình chữ nhật của chữ (hệ trục chữ)
  function kcHopChu(c, x, y) {
    const cs = Math.cos(c.r), sn = Math.sin(c.r), u = (x - c.x) * cs + (y - c.y) * sn, v = -(x - c.x) * sn + (y - c.y) * cs;
    return Math.hypot(Math.max(Math.abs(u) - c.w / 2, 0), Math.max(Math.abs(v) - c.h / 2, 0));
  }
  // đoạn thẳng có đi qua dải chữ không: |v| nhỏ nhất của phần đoạn nằm trong |u| ≤ U (hệ trục chữ)
  function vDoan(c, ax, ay, bx, by, U) {
    const cs = Math.cos(c.r), sn = Math.sin(c.r);
    let u1 = (ax - c.x) * cs + (ay - c.y) * sn, v1 = -(ax - c.x) * sn + (ay - c.y) * cs;
    let u2 = (bx - c.x) * cs + (by - c.y) * sn, v2 = -(bx - c.x) * sn + (by - c.y) * cs;
    if (u1 > u2) { [u1, u2] = [u2, u1]; [v1, v2] = [v2, v1]; }
    if (u2 < -U || u1 > U) return Infinity;
    const lay = (u) => (u2 === u1 ? v1 : v1 + ((v2 - v1) * (u - u1)) / (u2 - u1));
    const a = Math.max(u1, -U), b = Math.min(u2, U), va = lay(a), vb = lay(b);
    return va * vb <= 0 ? 0 : Math.min(Math.abs(va), Math.abs(vb));
  }

  // ------------------------------------------------------------------ đoán vai trò từng lớp
  // khoá "d:<lớp>" (đường): "dm" | ""; "p:<lớp>" (điểm, ký hiệu): "diem" | ""; "c:<lớp>" (chữ số): "chu" | "nhan" | ""
  const TEN_DM = /cont|contour|binh ?d[oộ]|dong ?muc|đồng ?mức|bình ?độ|^dgm|^dm|^c[12]$|^mnr|^mjr/i;
  // lớp địa vật (giao thông, thuỷ hệ, nhà, ranh…) — đường có cao độ cũng không tự nhận là đồng mức (người dùng vẫn chọn tay được)
  const TEN_DIA_VAT = /giao ?thong|thuy ?he|thuy ?van|suoi|song|kenh|muong|tuong|ranh ?gioi|day ?dien|ta ?luy|thuc ?vat|dan ?cu|duong|road|river|stream|water|build|fence|bound|(^| )(nha|cau|cong|ranh|dien|ho|ao|bo)( |$)/;
  const tenKhongDau = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[_\-.]+/g, " ");
  const phanVi = (s, q) => s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
  const lay400 = (a) => (a.length > 400 ? a.filter((_, i) => i % Math.ceil(a.length / 400) === 0) : a);
  // chỉ mục đoạn thẳng của các đường
  function chiMucDoan(ds, cs) {
    let n = 0;
    for (const d of ds) n += d.n - 1;
    const x0 = new Float64Array(n), y0 = new Float64Array(n), x1 = new Float64Array(n), y1 = new Float64Array(n), k = new Int32Array(n), g = luoiO(cs);
    let s = 0;
    ds.forEach((d, kk) => {
      for (let j = 1; j < d.n; j++, s++) {
        x0[s] = d.p[3 * j - 3]; y0[s] = d.p[3 * j - 2]; x1[s] = d.p[3 * j]; y1[s] = d.p[3 * j + 1]; k[s] = kk;
        g.them(Math.min(x0[s], x1[s]), Math.min(y0[s], y1[s]), Math.max(x0[s], x1[s]), Math.max(y0[s], y1[s]), s);
      }
    });
    return { x0, y0, x1, y1, k, g };
  }
  // đường gần chữ nhất (chữ nằm trên đường): trả chỉ số đường hoặc -1
  function duongDuoiChu(md, c, tl = 1.2) {
    const U = c.w / 2 + c.h, R = U + 1.5 * c.h;
    let best = Infinity, bk = -1;
    md.g.lay(c.x - R, c.y - R, c.x + R, c.y + R, (s) => { const v = vDoan(c, md.x0[s], md.y0[s], md.x1[s], md.y1[s], U); if (v < best) { best = v; bk = md.k[s]; } });
    return best <= tl * c.h ? bk : -1;
  }
  function bdDoanVaiTro(dl) {
    const vt = {}, kcLop = {};
    for (const L of dl.lop) {
      if (!L.duong) continue;
      const zs = dl.duong.filter((d) => d.l === L.ten && !d.d3 && d.z0).map((d) => d.z0);
      const kc = khoangCaoDeu(zs);
      kcLop[L.ten] = kc;
      const boi = zs.length ? zs.filter((z) => laBoi(z, kc)).length / zs.length : 0, khac = new Set(zs).size;
      if (L.duong >= 3 && (TEN_DM.test(L.ten) || (!TEN_DIA_VAT.test(tenKhongDau(L.ten)) && L.duongZ >= 3 && L.duongZ >= 0.2 * L.duong && boi >= 0.9 && khac >= 3))) vt["d:" + L.ten] = "dm";
    }
    const dm = dl.duong.filter((d) => vt["d:" + d.l] === "dm");
    const hs = dl.chu.map((c) => c.h).sort((a, b) => a - b), hTB = hs.length ? hs[hs.length >> 1] : 1;
    const md = chiMucDoan(dm, Math.max(hTB * 8, 1));
    const zRef = dm.filter((d) => !d.d3 && d.z0).map((d) => d.z0);

    const chuTheoLop = {};
    for (const c of dl.chu) (chuTheoLop[c.l] || (chuTheoLop[c.l] = [])).push(c);
    // nhãn đồng mức: chữ nằm trên đường đồng mức và là bội số khoảng cao đều của lớp đường đó
    for (const [l, cs] of Object.entries(chuTheoLop)) {
      if (cs.length < 3 || !dm.length) continue;
      const mau = lay400(cs);
      let tren = 0, boi = 0, coZ = 0, dungZ = 0;
      for (const c of mau) {
        const k = duongDuoiChu(md, c);
        if (k < 0) continue;
        tren++;
        // chữ nằm trên đường đã có Z: nhãn thật phải ghi đúng Z (số hiệu cọc, tên tuyến… nằm trên đường thì không)
        if (!dm[k].d3 && dm[k].z0) { coZ++; if (Math.abs(c.v - dm[k].z0) < 1e-3) dungZ++; }
        const kc = kcLop[dm[k].l];
        if (kc > 0 ? laBoi(c.v, kc) : Math.abs(c.v - Math.round(c.v)) < 1e-6) boi++;
      }
      if (coZ >= 3 && dungZ < 0.3 * coZ) continue;
      if (tren >= 0.5 * mau.length && boi >= 0.7 * tren) { vt["c:" + l] = "nhan"; for (const c of cs) zRef.push(c.v); }
    }
    let zLo = -Infinity, zHi = Infinity;
    if (zRef.length) {
      const s = zRef.slice().sort((a, b) => a - b), a = phanVi(s, 0.01), b = phanVi(s, 0.99), kc = khoangCaoDeu(s) || 1, bien = Math.max(5 * kc, 0.5 * (b - a));
      zLo = s[0] - bien; zHi = s[s.length - 1] + bien;   // đỉnh núi / đáy trũng: điểm ghi chú vượt đồng mức cao / thấp nhất
    }
    const trongKhoang = (v) => v >= zLo && v <= zHi;
    // ký hiệu điểm: POINT / INSERT có Z, có thuộc tính số, hoặc có chữ số (không phải nhãn đồng mức) đứng sát
    const uv = dl.chu.filter((c) => vt["c:" + c.l] !== "nhan" && trongKhoang(c.v));
    const gChu = luoiO(Math.max(hTB * 6, 0.5));
    uv.forEach((c, i) => gChu.them(c.x - c.w / 2 - 1.5 * c.h, c.y - c.w / 2 - 1.5 * c.h, c.x + c.w / 2 + 1.5 * c.h, c.y + c.w / 2 + 1.5 * c.h, i));
    const canChu = (d) => {
      let ok = null, bd = Infinity;
      gChu.lay(d.x, d.y, d.x, d.y, (i) => { const c = uv[i], dd = kcHopChu(c, d.x, d.y); if (dd <= 1.5 * c.h && dd < bd) { bd = dd; ok = c; } });
      return ok;
    };
    // điểm có Z: lớp chữ nào ghi đúng Z (chữ số hiệu điểm, mô tả… nằm sát điểm nhưng không phải độ cao)
    const dungZ = {}, saiZ = {};
    const xetZ = (d) => {
      const da = new Set(), sa = new Set();
      gChu.lay(d.x, d.y, d.x, d.y, (i) => { const c = uv[i]; if (kcHopChu(c, d.x, d.y) > 1.5 * c.h) return; (Math.abs(c.v - d.z) <= 0.0051 ? da : sa).add(c.l); });
      for (const l of da) dungZ[l] = (dungZ[l] || 0) + 1;
      for (const l of sa) if (!da.has(l)) saiZ[l] = (saiZ[l] || 0) + 1;
    };
    const diemTheoLop = {};
    for (const d of dl.diem) (diemTheoLop[d.l] || (diemTheoLop[d.l] = [])).push(d);
    const chuCanh = {};
    for (const [l, ds] of Object.entries(diemTheoLop)) {
      if (ds.length < 2) continue;
      const coZ = ds.filter((d) => d.z && trongKhoang(d.z)).length, coAt = ds.filter((d) => d.atv !== undefined && trongKhoang(d.atv)).length;
      const mau = lay400(ds), canh = mau.map(canChu).filter(Boolean);
      if (coZ >= 0.5 * ds.length || coAt >= 0.5 * ds.length || (canh.length >= 3 && canh.length >= 0.5 * mau.length)) {
        vt["p:" + l] = "diem";
        for (const d of mau) if (d.z) xetZ(d);
        mau.forEach((d) => { if (d.z) return; const c = canChu(d); if (c) chuCanh[c.l] = (chuCanh[c.l] || 0) + 1; });
      }
    }
    for (const [l, cs] of Object.entries(chuTheoLop)) {
      if (vt["c:" + l]) continue;
      const n = Math.min(cs.filter((c) => trongKhoang(c.v)).length, 400), da = dungZ[l] || 0, sa = saiZ[l] || 0;
      if (da + sa >= 3 && sa > da && sa >= (chuCanh[l] || 0)) continue;   // chữ ghi khác Z của điểm (số hiệu, mô tả…) → không phải chữ độ cao
      if ((da >= 2 && da >= 0.5 * (da + sa)) || (n >= 2 && (chuCanh[l] || 0) >= Math.max(2, 0.3 * n))) vt["c:" + l] = "chu";
    }
    // khoảng cao đều chung: của lớp đồng mức có nhiều đường có Z nhất
    let kc = 0, nMax = -1;
    for (const L of dl.lop) if (vt["d:" + L.ten] === "dm" && kcLop[L.ten] > 0 && L.duongZ > nMax) { nMax = L.duongZ; kc = kcLop[L.ten]; }
    return { vt, kcLop, kc: kc || khoangCaoDeu(zRef) || 1, zLo, zHi };
  }

  // giao tia (x, y) + t·(nx, ny) với đoạn AB: t ≥ 0, hoặc Infinity
  function catTia(x, y, nx, ny, ax, ay, bx, by) {
    const ex = bx - ax, ey = by - ay, de = nx * ey - ny * ex;
    if (Math.abs(de) < 1e-12) return Infinity;
    const qx = ax - x, qy = ay - y, t = (qx * ey - qy * ex) / de, u = (qx * ny - qy * nx) / de;
    return u >= 0 && u <= 1 && t > 1e-9 ? t : Infinity;
  }
  // đường kề hai bên của từng đường (bắn tia vuông góc tại ≤ m vị trí, lấy đường được trúng nhiều nhất mỗi bên)
  function duongKe(ds, md, R, m = 8) {
    return ds.map((d, k) => {
      const ve = [new Map(), new Map()];
      const buoc = Math.max(1, Math.floor((d.n - 1) / m));
      for (let j = Math.max(1, buoc >> 1); j < d.n; j += buoc) {
        const ax = d.p[3 * j - 3], ay = d.p[3 * j - 2], bx = d.p[3 * j], by = d.p[3 * j + 1], L = Math.hypot(bx - ax, by - ay);
        if (L < 1e-9) continue;
        const x = (ax + bx) / 2, y = (ay + by) / 2, tx = (bx - ax) / L, ty = (by - ay) / L;
        [[-ty, tx], [ty, -tx]].forEach(([nx, ny], ben) => {
          let best = R, bk = -1;
          md.g.lay(Math.min(x, x + nx * R), Math.min(y, y + ny * R), Math.max(x, x + nx * R), Math.max(y, y + ny * R), (s) => {
            if (md.k[s] === k) return;
            const t = catTia(x, y, nx, ny, md.x0[s], md.y0[s], md.x1[s], md.y1[s]);
            if (t < best) { best = t; bk = md.k[s]; }
          });
          if (bk >= 0) ve[ben].set(bk, (ve[ben].get(bk) || 0) + 1);
        });
      }
      return ve.map((mp) => { let bk = -1, n = 0; for (const [kk, c] of mp) if (c > n) { n = c; bk = kk; } return n >= 2 || (n >= 1 && d.n <= 4) ? bk : -1; });
    });
  }

  // ------------------------------------------------------------------ xử lý: gán độ cao, lấy mẫu
  // opt: {vt (khoá "d:/p:/c:" + lớp), kcLop, kc, tyLe (mẫu số), buoc (m), giuDinh, chuLe, Del (Delaunator), r (m — bán kính ghép chữ thêm),
  //       tia (m — tầm tìm đường kề, mặc định 3 cm trên bản đồ), tay: {chỉ số đường trong dl.duong: z}}
  function bdXuLy(dl, opt) {
    const vt = opt.vt, tyLe = opt.tyLe || 500, rThem = opt.r != null ? opt.r : 0.0005 * tyLe;
    const canh = [];
    // ---- điểm độ cao
    const hopLy = (z) => !(opt.zLo > -Infinity && opt.zHi < Infinity) || (z >= opt.zLo && z <= opt.zHi);
    const kh = dl.diem.filter((d) => vt["p:" + d.l] === "diem"), chuD = dl.chu.filter((c) => vt["c:" + c.l] === "chu" && hopLy(c.v));
    let csKh = Math.max(rThem * 4, 1);
    for (const c of chuD) if (c.w + 3 * c.h > csKh) csKh = c.w + 3 * c.h;
    const gKh = luoiO(csKh);
    kh.forEach((d, i) => gKh.them(d.x, d.y, d.x, d.y, i));
    const cap = [];
    chuD.forEach((c, ic) => {
      const R = c.w / 2 + 1.5 * c.h + rThem;
      gKh.lay(c.x - R, c.y - R, c.x + R, c.y + R, (id) => { const d = kh[id], dd = kcHopChu(c, d.x, d.y); if (dd <= Math.max(1.5 * c.h, rThem)) cap.push([dd, id, ic]); });
    });
    cap.sort((a, b) => a[0] - b[0]);
    const khChu = new Int32Array(kh.length).fill(-1), chuDung = new Uint8Array(chuD.length);
    // pha 1: điểm có Z ghép với chữ ghi đúng Z (bản vẽ dày chữ, chữ điểm này nằm sát điểm kia); pha 2: còn lại theo khoảng cách
    for (const [, id, ic] of cap) if (khChu[id] < 0 && !chuDung[ic] && kh[id].z && Math.abs(chuD[ic].v - kh[id].z) <= 0.0051) { khChu[id] = ic; chuDung[ic] = 1; }
    for (const [, id, ic] of cap) if (khChu[id] < 0 && !chuDung[ic]) { khChu[id] = ic; chuDung[ic] = 1; }
    const diem = [];
    let nZ = 0, nAt = 0, nChu = 0, nThieu = 0, nLech = 0, nLe = 0, nZLa = 0;
    kh.forEach((d, i) => {
      const c = khChu[i] >= 0 ? chuD[khChu[i]] : null;
      if (d.z && !hopLy(d.z)) { nZLa++; if (nZLa <= 100) canh.push({ loai: "z_la", x: d.x, y: d.y, z: d.z, l: d.l, msg: `Điểm Z = ${d.z} lệch xa độ cao vùng đo — bỏ` }); return; }
      if (d.z) {
        nZ++;
        if (c && Math.abs(c.v - d.z) > 0.0051) { nLech++; if (nLech <= 200) canh.push({ loai: "chu_lech", x: d.x, y: d.y, z: d.z, v: c.v, l: d.l, msg: `Z của điểm ${d.z.toFixed(3)} khác chữ ghi chú ${c.s}` }); }
        diem.push({ x: d.x, y: d.y, z: d.z, ng: "z", l: d.l });
      } else if (d.atv !== undefined && hopLy(d.atv)) { nAt++; diem.push({ x: d.x, y: d.y, z: d.atv, ng: "at", l: d.l }); }
      else if (c) { nChu++; diem.push({ x: d.x, y: d.y, z: c.v, ng: "chu", l: d.l }); }
      else { nThieu++; if (nThieu <= 200) canh.push({ loai: "diem_thieu", x: d.x, y: d.y, l: d.l, msg: "Ký hiệu điểm không có độ cao (Z = 0, không có chữ số bên cạnh)" }); }
    });
    if (opt.chuLe) chuD.forEach((c, ic) => { if (!chuDung[ic]) { nLe++; diem.push({ x: c.ix, y: c.iy, z: c.v, ng: "le", l: c.l }); } });
    // ---- đường đồng mức
    const dmI = [];
    dl.duong.forEach((d, i) => { if (vt["d:" + d.l] === "dm") dmI.push(i); });
    const dm = dmI.map((i) => dl.duong[i]);
    const kcCua = (l) => (opt.kcLop && opt.kcLop[l] > 0 ? opt.kcLop[l] : opt.kc > 0 ? opt.kc : 1);
    const tt = dm.map((d, k) => {
      const i = dmI[k];
      if (opt.tay && opt.tay[i] != null) return { i, z: opt.tay[i], ng: "tay" };
      if (d.d3) return { i, z: NaN, ng: "3d" };
      if (d.z0) return { i, z: d.z0, ng: "z" };
      return { i, z: NaN, ng: "" };
    });
    const nhan = dl.chu.filter((c) => vt["c:" + c.l] === "nhan");
    const hs = nhan.map((c) => c.h).sort((a, b) => a - b), hTB = hs.length ? hs[hs.length >> 1] : 1;
    const R = opt.tia > 0 ? opt.tia : 0.03 * tyLe;
    const md = chiMucDoan(dm, Math.max(hTB * 8, R / 4, 1));
    // nhãn trên đường
    const phieu = dm.map(() => []);
    let nNhanKo = 0, nNhanKhacLop = 0;
    const ganNhan = nhan.map((c) => duongDuoiChu(md, c));
    // lớp nhãn ↔ lớp đường: trên các đường đã có Z, nhãn của lớp này phải đúng Z ít nhất một nửa (bản vẽ chồng nhiều bộ đồng mức)
    const hop = new Map();
    nhan.forEach((c, i) => {
      const k = ganNhan[i]; if (k < 0) return;
      const o = tt[k]; if (o.ng !== "z") return;
      const key = c.l + "\u0001" + dm[k].l, a = hop.get(key) || [0, 0];
      a[0]++; if (Math.abs(c.v - o.z) < 1e-3) a[1]++; hop.set(key, a);
    });
    const choPhep = (lc, ld) => { const a = hop.get(lc + "\u0001" + ld); return !a || a[0] < 5 || a[1] >= 0.5 * a[0]; };
    const zOk = (v) => !(opt.zLo > -Infinity && opt.zHi < Infinity) || (v >= opt.zLo && v <= opt.zHi);
    nhan.forEach((c, i) => {
      const k = ganNhan[i];
      if (k < 0 || !zOk(c.v)) { nNhanKo++; return; }
      if (!choPhep(c.l, dm[k].l)) { nNhanKhacLop++; return; }
      phieu[k].push(c);
    });
    let nNhan = 0, nNhanLech = 0, nXung = 0;
    tt.forEach((o, k) => {
      const ph = phieu[k];
      if (!ph.length) return;
      o.nhan = ph.map((c) => c.v);
      const dem = new Map(); for (const v of o.nhan) dem.set(v, (dem.get(v) || 0) + 1);
      const vMax = [...dem].sort((a, b) => b[1] - a[1])[0][0];
      const d = dm[k], x = d.p[0], y = d.p[1];
      if (o.ng === "z" || o.ng === "tay") {
        if (dem.size > 1 || Math.abs(vMax - o.z) > 1e-3) { nNhanLech++; if (nNhanLech <= 200) canh.push({ loai: "nhan_lech", x, y, z: o.z, v: vMax, l: d.l, k: o.i, msg: `Đồng mức Z = ${o.z} nhưng nhãn ghi ${[...dem.keys()].join(", ")}` }); }
      } else if (o.ng === "") {
        o.z = vMax; o.ng = "nhan"; nNhan++;
        if (dem.size > 1) { nXung++; canh.push({ loai: "nhan_xung", x, y, z: vMax, l: d.l, k: o.i, msg: `Các nhãn trên cùng một đường khác nhau: ${[...dem.keys()].join(", ")} — lấy ${vMax}` }); }
      }
    });
    // đường kề: đồng mức liền nhau chênh đúng một khoảng cao đều (hoặc bằng nhau)
    const ke = duongKe(dm, md, R);
    // nhãn trái với đường kề đã có Z sẵn (chênh hơn một khoảng cao đều) → bỏ nhãn, để gán theo đường kề
    let nNhanNghi = 0;
    tt.forEach((o, k) => {
      if (o.ng !== "nhan") return;
      for (const kk of ke[k]) {
        if (kk < 0 || tt[kk].ng !== "z" && tt[kk].ng !== "tay") continue;
        const s = Math.min(kcCua(dm[k].l), kcCua(dm[kk].l));
        if (Math.abs(o.z - tt[kk].z) > s + 1e-6) {
          nNhanNghi++; nNhan--;
          if (nNhanNghi <= 200) canh.push({ loai: "nhan_nghi", x: dm[k].p[0], y: dm[k].p[1], z: o.z, v: tt[kk].z, l: dm[k].l, k: o.i, msg: `Nhãn ${o.z} trái với đường kề Z = ${tt[kk].z} — bỏ nhãn, gán theo đường kề` });
          o.boNhan = o.z; o.z = NaN; o.ng = "";
          break;
        }
      }
    });
    // độ cao ước tính (lân cận tự nhiên) từ điểm độ cao + đường đã có độ cao — dùng để chọn hướng lên / xuống
    const dungUoc = () => {
      if (!opt.Del || !VN.nnTao) return null;
      const E = [], N = [], Z = [];
      for (const p of diem) { E.push(p.x); N.push(p.y); Z.push(p.z); }
      tt.forEach((o, k) => {
        if (!(o.z === o.z) && o.ng !== "3d") return;
        if (o.ng === "suy") return;
        const d = dm[k], b = Math.max(1, Math.ceil(d.n / 60));
        for (let j = 0; j < d.n; j += b) { E.push(d.p[3 * j]); N.push(d.p[3 * j + 1]); Z.push(o.ng === "3d" ? d.p[3 * j + 2] : o.z); }
      });
      if (E.length < 3) return null;
      try { return VN.nnTao(E, N, Z, opt.Del); } catch (_) { return null; }
    };
    const uocDuong = (f, d) => {
      if (!f) return NaN;
      const b = Math.max(1, Math.floor(d.n / 24)), u = [];
      for (let j = 0; j < d.n; j += b) { const z = f.zTai(d.p[3 * j], d.p[3 * j + 1]); if (z === z) u.push(z); }
      if (!u.length) return NaN;
      u.sort((a, c) => a - c);
      return u[u.length >> 1];
    };
    const coZ = (k) => (k >= 0 && tt[k].z === tt[k].z && tt[k].ng !== "3d" && tt[k].ng !== "suy" ? tt[k].z : NaN);
    let nKe = 0;
    if (tt.some((o) => o.ng === "")) {
      const f = dungUoc(), uoc = new Map();
      for (let vong = 0; vong < 200; vong++) {
        let doi = 0;
        tt.forEach((o, k) => {
          if (o.ng !== "") return;
          const d = dm[k], kc = kcCua(d.l), [a, b] = ke[k], za = coZ(a), zb = coZ(b);
          const buoc = (kk) => Math.min(kc, kcCua(dm[kk].l));
          let ung = [];
          if (za === za && zb === zb) {
            const s = Math.min(buoc(a), buoc(b));
            if (Math.abs(Math.abs(za - zb) - 2 * s) < 1e-6) ung = [(za + zb) / 2];
            else if (Math.abs(za - zb) < 1e-6) ung = [za - s, za + s];
          } else if (za === za) { const s = buoc(a); ung = [za - s, za + s]; } else if (zb === zb) { const s = buoc(b); ung = [zb - s, zb + s]; }
          else return;
          ung = ung.filter((z) => laBoi(z, kc));
          if (!ung.length) return;
          let z = ung[0], tin = 1;
          if (ung.length === 2) {
            if (!uoc.has(k)) uoc.set(k, uocDuong(f, d));
            const e = uoc.get(k);
            if (!(e === e)) return;
            const d0 = Math.abs(e - ung[0]), d1 = Math.abs(e - ung[1]);
            z = d0 <= d1 ? ung[0] : ung[1];
            tin = Math.min(1, Math.abs(d0 - d1) / Math.abs(ung[1] - ung[0]));
            if (tin < 0.3) return;
          }
          o.z = Math.round(z * 1000) / 1000; o.ng = "ke"; o.tin = tin; nKe++; doi++;
        });
        if (!doi) break;
      }
    }
    // còn lại: gợi ý = độ cao ước tính làm tròn về bội số khoảng cao đều (kém tin cậy ở tỷ lệ nhỏ — chỉ gán khi người dùng nhận gợi ý)
    let nSuy = 0, nGoiY = 0;
    if (tt.some((o) => o.ng === "")) {
      const f = dungUoc();
      if (f) tt.forEach((o, k) => {
        if (o.ng !== "") return;
        const d = dm[k], kc = kcCua(d.l), b = Math.max(1, Math.floor(d.n / 24)), lt = new Map();
        let n = 0;
        for (let j = 0; j < d.n; j += b) { const z = f.zTai(d.p[3 * j], d.p[3 * j + 1]); if (z === z) { const r = Math.round(z / kc) * kc; lt.set(r, (lt.get(r) || 0) + 1); n++; } }
        if (!n) return;
        const [zv, c] = [...lt].sort((a, b) => b[1] - a[1])[0];
        o.goiY = Math.round(zv * 1000) / 1000; o.tin = c / n; nGoiY++;
        if (opt.nhanGoiY) { o.z = o.goiY; o.ng = "suy"; nSuy++; }
      });
    }
    // kiểm tra
    let nThieuDm = 0, nKoBoi = 0, nLechKe = 0;
    tt.forEach((o, k) => {
      const d = dm[k], kc = kcCua(d.l), x = d.p[0], y = d.p[1];
      if (o.ng === "") { nThieuDm++; if (nThieuDm <= 300) canh.push({ loai: "dm_thieu", x, y, l: d.l, k: o.i, z: o.goiY, msg: o.goiY === o.goiY && o.goiY !== undefined ? `Đường đồng mức Z = 0 chưa gán được — gợi ý ${o.goiY} m (${Math.round(o.tin * 100)} % vị trí đồng ý), bấm để gán` : "Đường đồng mức Z = 0, không có nhãn, không có đường kề đã biết độ cao — gán tay" }); return; }
      if (o.ng === "3d") return;
      if (!laBoi(o.z, kc)) { nKoBoi++; if (nKoBoi <= 200) canh.push({ loai: "ko_boi", x, y, z: o.z, l: d.l, k: o.i, msg: `Z = ${o.z} không chia hết khoảng cao đều ${kc} m của lớp ${d.l}` }); }
      if (o.ng === "suy" && o.tin < 0.6) canh.push({ loai: "suy_yeu", x, y, z: o.z, l: d.l, k: o.i, msg: `Nội suy được ${o.z} m nhưng chưa chắc (${Math.round(o.tin * 100)} % vị trí đồng ý) — nên xem lại` });
      for (const kk of ke[k]) {
        if (kk < 0 || kk < k && ke[kk].includes(k)) continue;
        const zk = tt[kk].z;
        if (!(zk === zk) || tt[kk].ng === "3d") continue;
        const s = Math.min(kc, kcCua(dm[kk].l));
        if (Math.abs(o.z - zk) > s + 1e-6) { nLechKe++; if (nLechKe <= 200) canh.push({ loai: "lech_ke", x, y, z: o.z, v: zk, l: d.l, k: o.i, msg: `Hai đường đồng mức liền nhau chênh ${Math.round(Math.abs(o.z - zk) * 1000) / 1000} m (${o.z} và ${zk}) > khoảng cao đều ${s} m — thiếu đường hoặc sai độ cao` }); }
      }
    });
    const lm = bdLayMau(diem, tt.map((o, k) => Object.assign(o, { d: dm[k], ke: ke[k] })), opt);
    const dem = (ng) => tt.filter((o) => o.ng === ng).length;
    const tk = {
      diem: { tong: kh.length, z: nZ, at: nAt, chu: nChu, thieu: nThieu, lech: nLech, le: nLe, zLa: nZLa, dung: diem.length },
      dm: { tong: dm.length, z: dem("z"), nhan: nNhan, ke: nKe, suy: nSuy, tay: dem("tay"), d3: dem("3d"), thieu: nThieuDm, koBoi: nKoBoi, nhanLech: nNhanLech, xung: nXung, nhanKo: nNhanKo, nhanKhacLop: nNhanKhacLop, lechKe: nLechKe, goiY: nGoiY, nhanNghi: nNhanNghi },
      buoc: lm.buoc, tia: R, n: lm.X.length,
    };
    return Object.assign(lm, { diem, dm: tt, canh, tk });
  }
  // lấy điểm: điểm độ cao + điểm trên đường đồng mức đã có độ cao (bước buoc m; giữ đỉnh gốc hoặc lấy đều)
  function bdLayMau(diem, tt, opt) {
    const tyLe = opt.tyLe || 500;
    const buoc = opt.buoc > 0 ? opt.buoc : 0.01 * tyLe;
    const X = [], Y = [], Z = [], NG = [];
    for (const p of diem) { X.push(p.x); Y.push(p.y); Z.push(p.z); NG.push(p.ng === "le" ? 4 : 1); }
        tt.forEach((o, k) => {
      if (!(o.z === o.z) && o.ng !== "3d") return;
      const d = o.d, ng = o.ng === "3d" ? 3 : 2, zc = o.z;
      const zt = (j) => (o.ng === "3d" ? d.p[3 * j + 2] : zc);
      const vao = (x, y, z) => { X.push(x); Y.push(y); Z.push(z); NG.push(ng); };
      if (opt.giuDinh !== false) {
        vao(d.p[0], d.p[1], zt(0));
        for (let j = 1; j < d.n; j++) {
          const ax = d.p[3 * j - 3], ay = d.p[3 * j - 2], bx = d.p[3 * j], by = d.p[3 * j + 1], L = Math.hypot(bx - ax, by - ay);
          if (L < 1e-9) continue;
          const m = Math.ceil(L / buoc), za = zt(j - 1), zb = zt(j);
          for (let s = 1; s < m; s++) vao(ax + ((bx - ax) * s) / m, ay + ((by - ay) * s) / m, za + ((zb - za) * s) / m);
          vao(bx, by, zb);
        }
      } else {
        let du = 0;
        vao(d.p[0], d.p[1], zt(0));
        for (let j = 1; j < d.n; j++) {
          const ax = d.p[3 * j - 3], ay = d.p[3 * j - 2], bx = d.p[3 * j], by = d.p[3 * j + 1], L = Math.hypot(bx - ax, by - ay), za = zt(j - 1), zb = zt(j);
          if (L < 1e-9) continue;
          let s = buoc - du;
          while (s <= L) { const t = s / L; vao(ax + (bx - ax) * t, ay + (by - ay) * t, za + (zb - za) * t); s += buoc; }
          du = L - (s - buoc);
        }
        const j = d.n - 1; vao(d.p[3 * j], d.p[3 * j + 1], zt(j));
      }
    });
    return { X: Float64Array.from(X), Y: Float64Array.from(Y), Z: Float64Array.from(Z), NG: Uint8Array.from(NG), buoc };
  }

  // ------------------------------------------------------------------ mật độ điểm ghi chú độ cao (TT 68/2015/TT-BTNMT)
  function baoLoi(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }
  function dtCat(poly, h) {
    let out = poly;
    const bien = [
      [(p) => p[0] >= -h, (a, b) => [-h, a[1] + ((b[1] - a[1]) * (-h - a[0])) / (b[0] - a[0])]],
      [(p) => p[0] <= h, (a, b) => [h, a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0])]],
      [(p) => p[1] >= -h, (a, b) => [a[0] + ((b[0] - a[0]) * (-h - a[1])) / (b[1] - a[1]), -h]],
      [(p) => p[1] <= h, (a, b) => [a[0] + ((b[0] - a[0]) * (h - a[1])) / (b[1] - a[1]), h]],
    ];
    for (const [trong, giao] of bien) {
      const vao = out; out = [];
      for (let i = 0; i < vao.length; i++) {
        const a = vao[(i + vao.length - 1) % vao.length], b = vao[i];
        if (trong(b)) { if (!trong(a)) out.push(giao(a, b)); out.push(b); } else if (trong(a)) out.push(giao(a, b));
      }
      if (!out.length) return 0;
    }
    let s = 0; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; s += a[0] * b[1] - b[0] * a[1]; }
    return Math.abs(s) / 2;
  }
  // diem: [[x, y]] điểm ghi chú độ cao; duong: [{p: Float64Array(3n), n}] đường đồng mức đã vẽ; vung: [[x, y]] (mặc định bao lồi)
  function bdMatDo(diem, duong, tyLe, vung) {
    const L = 0.1 * tyLe, h = L / 2;                                   // 1 dm trên bản đồ
    const tatCa = diem.slice();
    for (const d of duong) for (let j = 0; j < d.n; j += Math.max(1, Math.floor(d.n / 50))) tatCa.push([d.p[3 * j], d.p[3 * j + 1]]);
    // bỏ đối tượng lạc ra xa (khung tên, mặt cắt, chú giải vẽ ở toạ độ khác): giữ trong khoảng phân vị 0,5–99,5 % nới thêm 10 %
    const loc = (a) => {
      if (a.length < 20) return a;
      const xs = a.map((q) => q[0]).sort((p, q) => p - q), ys = a.map((q) => q[1]).sort((p, q) => p - q);
      const ax = phanVi(xs, 0.005), bx = phanVi(xs, 0.995), ay = phanVi(ys, 0.005), by = phanVi(ys, 0.995), mx = 0.1 * (bx - ax), my = 0.1 * (by - ay);
      return a.filter(([x, y]) => x >= ax - mx && x <= bx + mx && y >= ay - my && y <= by + my);
    };
    const vb = vung && vung.length >= 3 ? vung : baoLoi(loc(tatCa));
    if (vb.length < 3) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of vb) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    const i0 = Math.floor(x0 / L), i1 = Math.floor(x1 / L), j0 = Math.floor(y0 / L), j1 = Math.floor(y1 / L), nx = i1 - i0 + 1, ny = j1 - j0 + 1;
    if (nx * ny > 250000) throw new Error(`Vùng quá rộng so với tỷ lệ 1:${tyLe} (${nx} × ${ny} ô 1 dm²) — chọn tỷ lệ nhỏ hơn hoặc vùng nhỏ hơn`);
    const dem = new Uint32Array(nx * ny), dm = new Uint8Array(nx * ny);
    for (const [x, y] of diem) { const i = Math.floor(x / L) - i0, j = Math.floor(y / L) - j0; if (i >= 0 && j >= 0 && i < nx && j < ny) dem[j * nx + i]++; }
    for (const d of duong) for (let k = 1; k < d.n; k++) {
      const ax = d.p[3 * k - 3], ay = d.p[3 * k - 2], bx = d.p[3 * k], by = d.p[3 * k + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (L / 4)));
      for (let s = 0; s <= m; s++) { const i = Math.floor((ax + ((bx - ax) * s) / m) / L) - i0, j = Math.floor((ay + ((by - ay) * s) / m) / L) - j0; if (i >= 0 && j >= 0 && i < nx && j < ny) dm[j * nx + i] = 1; }
    }
    const o = [];
    let dat = 0, thieu = 0, phang = 0, le = 0, tongDiem = 0, tongF = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const xc = (i0 + i) * L + h, yc = (j0 + j) * L + h, f = dtCat(vb.map(([x, y]) => [x - xc, y - yc]), h) / (L * L);
      if (f <= 1e-9) continue;
      const k = j * nx + i, coDm = !!dm[k], can = (coDm ? 10 : 25) * f, n = dem[k];
      const xet = f >= 0.25, ok = n >= can - 1e-9;
      if (!xet) le++; else if (ok) dat++; else thieu++;
      if (!coDm) phang++;
      tongDiem += n; tongF += f;
      o.push({ x0: (i0 + i) * L, y0: (j0 + j) * L, L, n, f, coDm, can, xet, ok });
    }
    return { o, L, vung: vb, dat, thieu, le, phang, tongDiem, matDoTB: tongF ? tongDiem / tongF : 0 };
  }

  // ------------------------------------------------------------------ xuất
  function bdXyz(r, dao, so = 3) {
    const out = new Array(r.X.length);
    for (let i = 0; i < r.X.length; i++) out[i] = dao ? `${r.Y[i].toFixed(so)} ${r.X[i].toFixed(so)} ${r.Z[i].toFixed(so)}` : `${r.X[i].toFixed(so)} ${r.Y[i].toFixed(so)} ${r.Z[i].toFixed(so)}`;
    return out.join("\r\n") + "\r\n";
  }
  const EPSG_TM3 = { 103: 9205, 104: 9206, 104.5: 9207, 104.75: 9208, 105.5: 9209, 105.75: 9210, 106: 9211, 106.25: 9212, 106.5: 9213, 107: 9214, 107.25: 9215, 107.5: 9216, 108.25: 9217, 108.5: 9218 };
  // LAS 1.2, định dạng điểm 0 (X = Đông, Y = Bắc), lớp 2 (mặt đất); user data + point source = nguồn (1 điểm độ cao, 2 đồng mức, 3 đường 3D, 4 chữ độ cao)
  function bdLas(r, opt = {}) {
    const n = r.X.length, vlr = [];
    const epsg = opt.lon0 != null ? EPSG_TM3[opt.lon0] : undefined;
    if (epsg) {
      const keys = [1, 1, 0, 4, 1024, 0, 1, 1, 3072, 0, 1, epsg, 3076, 0, 1, 9001, 4099, 0, 1, 9001];
      const body = new Uint8Array(keys.length * 2); const dv = new DataView(body.buffer); keys.forEach((k, i) => dv.setUint16(2 * i, k, true));
      vlr.push({ uid: "LASF_Projection", rid: 34735, mota: `VN-2000 / TM-3 EPSG:${epsg}`, body });
    }
    const dauVlr = vlr.reduce((a, v) => a + 54 + v.body.length, 0), off = 227 + dauVlr, buf = new ArrayBuffer(off + 20 * n), dv = new DataView(buf), u8 = new Uint8Array(buf);
    const chu = (o, s, len) => { for (let i = 0; i < len; i++) u8[o + i] = i < s.length ? s.charCodeAt(i) & 0x7f : 0; };
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { const x = r.X[i], y = r.Y[i], z = r.Z[i]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (!n) x0 = y0 = z0 = x1 = y1 = z1 = 0;
    const s = 0.001, ox = Math.floor(x0 / 1000) * 1000, oy = Math.floor(y0 / 1000) * 1000, oz = 0;
    chu(0, "LASF", 4); u8[24] = 1; u8[25] = 2;
    chu(26, "vn2000-to-wgs84-Plus", 32); chu(58, opt.phanMem || "Binh do -> LAS", 32);
    const nay = opt.ngay || new Date(), dau = Date.UTC(nay.getFullYear(), 0, 1);
    dv.setUint16(90, Math.floor((Date.UTC(nay.getFullYear(), nay.getMonth(), nay.getDate()) - dau) / 864e5) + 1, true); dv.setUint16(92, nay.getFullYear(), true);
    dv.setUint16(94, 227, true); dv.setUint32(96, off, true); dv.setUint32(100, vlr.length, true); u8[104] = 0; dv.setUint16(105, 20, true);
    dv.setUint32(107, n, true); dv.setUint32(111, n, true);
    dv.setFloat64(131, s, true); dv.setFloat64(139, s, true); dv.setFloat64(147, s, true);
    dv.setFloat64(155, ox, true); dv.setFloat64(163, oy, true); dv.setFloat64(171, oz, true);
    dv.setFloat64(179, x1, true); dv.setFloat64(187, x0, true); dv.setFloat64(195, y1, true); dv.setFloat64(203, y0, true); dv.setFloat64(211, z1, true); dv.setFloat64(219, z0, true);
    let p = 227;
    for (const v of vlr) { chu(p + 2, v.uid, 16); dv.setUint16(p + 18, v.rid, true); dv.setUint16(p + 20, v.body.length, true); chu(p + 22, v.mota, 32); u8.set(v.body, p + 54); p += 54 + v.body.length; }
    for (let i = 0; i < n; i++, p += 20) {
      dv.setInt32(p, Math.round((r.X[i] - ox) / s), true); dv.setInt32(p + 4, Math.round((r.Y[i] - oy) / s), true); dv.setInt32(p + 8, Math.round((r.Z[i] - oz) / s), true);
      u8[p + 14] = 0x09; u8[p + 15] = 2; const ng = r.NG ? r.NG[i] : 0; u8[p + 17] = ng; dv.setUint16(p + 18, ng, true);
    }
    return u8;
  }
  // DXF R12: đường đồng mức đã gán độ cao (POLYLINE có cao độ), đường 3D, điểm độ cao (POINT có Z), ô mật độ chưa đạt
  function bdDxf(r, md) {
    const f = (x) => (Math.abs(x) < 1e-12 ? 0 : x).toFixed(4), L = ["0\nSECTION\n2\nENTITIES\n"];
    const LOP = { z: "DM_CO_Z", nhan: "DM_THEO_NHAN", ke: "DM_THEO_DUONG_KE", suy: "DM_GOI_Y", tay: "DM_GAN_TAY", "": "DM_CHUA_CO_Z", "3d": "DUONG_3D" };
    for (const o of r.dm) {
      const d = o.d, l = LOP[o.ng] || "DM", ba = o.ng === "3d", z = o.z === o.z ? o.z : 0;
      L.push(`0\nPOLYLINE\n8\n${l}\n66\n1\n10\n0.0\n20\n0.0\n30\n${ba ? "0.0" : f(z)}\n70\n${(d.kin ? 1 : 0) | (ba ? 8 : 0)}\n`);
      for (let j = 0; j < d.n; j++) L.push(`0\nVERTEX\n8\n${l}\n10\n${f(d.p[3 * j])}\n20\n${f(d.p[3 * j + 1])}\n30\n${f(ba ? d.p[3 * j + 2] : z)}\n70\n${ba ? 32 : 0}\n`);
      L.push(`0\nSEQEND\n8\n${l}\n`);
    }
    for (const p of r.diem) L.push(`0\nPOINT\n8\n${p.ng === "le" ? "DIEM_TU_CHU" : "DIEM_DO_CAO"}\n10\n${f(p.x)}\n20\n${f(p.y)}\n30\n${f(p.z)}\n`);
    if (md) for (const o of md.o) if (o.xet && !o.ok) {
      L.push(`0\nPOLYLINE\n8\nMAT_DO_THIEU\n66\n1\n10\n0.0\n20\n0.0\n30\n0.0\n70\n1\n`);
      for (const [x, y] of [[o.x0, o.y0], [o.x0 + o.L, o.y0], [o.x0 + o.L, o.y0 + o.L], [o.x0, o.y0 + o.L]]) L.push(`0\nVERTEX\n8\nMAT_DO_THIEU\n10\n${f(x)}\n20\n${f(y)}\n30\n0.0\n`);
      L.push("0\nSEQEND\n8\nMAT_DO_THIEU\n");
      L.push(`0\nTEXT\n8\nMAT_DO_THIEU\n10\n${f(o.x0 + o.L / 2)}\n20\n${f(o.y0 + o.L / 2)}\n30\n0.0\n40\n${f(o.L / 12)}\n1\n${o.n}/${Math.ceil(o.can - 1e-9)}\n72\n1\n11\n${f(o.x0 + o.L / 2)}\n21\n${f(o.y0 + o.L / 2)}\n31\n0.0\n73\n2\n`);
    }
    L.push("0\nENDSEC\n0\nEOF\n");
    return L.join("");
  }

  Object.assign(VN, { bdLayMau, bdDocDxf, bdSoCao: soCao, bdKhoangCao: khoangCaoDeu, bdDoanVaiTro, bdXuLy, bdMatDo, bdBaoLoi: baoLoi, bdXyz, bdLas, bdDxf, bdVDoan: vDoan });
})(typeof window !== "undefined" ? window : globalThis);
