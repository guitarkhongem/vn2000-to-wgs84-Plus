/*
 * Công cụ trắc địa (mục 📐 Trắc địa):
 *   ⛏ Khối lượng đào / đắp từ DEM trong một vùng, so với mặt chuẩn (cao độ cố định, mặt phẳng bình phương nhỏ nhất
 *     qua mép vùng, cao độ thấp nhất / trung bình trên mép) — phương pháp lưới ô vuông (lăng trụ) trên ô DEM.
 *   ⇄ Khối lượng giữa 2 DEM (trước / sau): hạ thấp (đào) và bồi thêm (đắp) — khai thác mỏ, san lấp.
 *   📐 Bài toán trắc địa: thuận, nghịch, giao hội góc, giao hội cạnh, giao hội nghịch (Tienstra), đo cao lượng giác,
 *     diện tích theo toạ độ (Gauss), đổi đơn vị góc — mỗi kết quả kèm công thức và số thay vào (KaTeX).
 * Toạ độ VN-2000: X = Bắc, Y = Đông. Đổi hệ chỉ bằng VN.wgs84ToVn2000 / VN.vn2000ToWgs84 (thuật toán của ứng dụng).
 * Công thức: phương pháp lưới ô vuông / lăng trụ, bài toán thuận – nghịch, giao hội, đo cao lượng giác, diện tích Gauss —
 *   theo Ghilani C.D., Wolf P.R., Elementary Surveying: An Introduction to Geomatics (Pearson); công thức Tienstra —
 *   Porta J.M., Thomas F. (2009), Concise Proof of Tienstra's Formula, J. Surv. Eng. 135(4), 170–172.
 * Hiển thị công thức: KaTeX 0.16.47 (MIT) nạp từ jsDelivr khi mở mục này.
 * app.js gọi VN.tracDiaInit(map, {store, toast, escapeHtml, getLon0, getKq}).
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  const RAD = Math.PI / 180, R_TD = 6371000;

  // ======================================================================= hàm thuần (có test)
  // góc: "125°30'15.5\"", "125 30 15,5", "125-30-15", "125.5042", "125°30'" → độ thập phân (NaN nếu sai)
  function docGoc(s) {
    s = String(s == null ? "" : s).trim().replace(/,/g, ".");
    if (!s) return NaN;
    const am = /^-/.test(s);
    const so = s.replace(/^-/, "").split(/[°º˚d:\s'′"″\-]+/).filter(Boolean).map(Number);
    if (!so.length || so.length > 3 || so.some((v) => !isFinite(v))) return NaN;
    if (so.length > 1 && (so[1] >= 60 || (so[2] !== undefined && so[2] >= 60))) return NaN;
    const d = so[0] + (so[1] || 0) / 60 + (so[2] || 0) / 3600;
    return am ? -d : d;
  }
  const soChu = (v, k = 3) => (isFinite(v) ? v.toLocaleString("vi-VN", { minimumFractionDigits: k, maximumFractionDigits: k }) : "—");
  // độ thập phân → "125°30′15,5″"
  function gocDMS(d, k = 1) {
    if (!isFinite(d)) return "—";
    const am = d < 0; d = Math.abs(d);
    let g = Math.floor(d), p = Math.floor((d - g) * 60), gi = (d - g - p / 60) * 3600;
    gi = Math.round(gi * 10 ** k) / 10 ** k;
    if (gi >= 60) { gi -= 60; p++; }
    if (p >= 60) { p -= 60; g++; }
    return `${am ? "-" : ""}${g}°${String(p).padStart(2, "0")}′${gi.toLocaleString("vi-VN", { minimumFractionDigits: k, maximumFractionDigits: k, minimumIntegerDigits: 2 })}″`;
  }
  const chuanGoc = (a) => ((a % 360) + 360) % 360;
  // phương vị toạ độ (X bắc, Y đông), độ 0–360
  const phuongVi = (dX, dY) => chuanGoc(Math.atan2(dY, dX) / RAD);
  function baiToanThuan(XA, YA, a, S) {
    const dX = S * Math.cos(a * RAD), dY = S * Math.sin(a * RAD);
    return { X: XA + dX, Y: YA + dY, dX, dY };
  }
  function baiToanNghich(XA, YA, XB, YB) {
    const dX = XB - XA, dY = YB - YA;
    return { S: Math.hypot(dX, dY), a: phuongVi(dX, dY), dX, dY, r: Math.atan(Math.abs(dY) / Math.abs(dX || 1e-300)) / RAD };
  }
  // giao hội góc: β_A tại A (giữa AB và AP), β_B tại B (giữa BA và BP); P nằm bên "trai" / "phai" hướng A→B
  function giaoHoiGoc(A, B, bA, bB, ben) {
    const n = baiToanNghich(A[0], A[1], B[0], B[1]), s = ben === "phai" ? 1 : -1;
    const tong = bA + bB;
    if (!(tong > 0 && tong < 180)) return { loi: "Tổng hai góc phải nhỏ hơn 180°" };
    const aAP = chuanGoc(n.a + s * bA), aBP = chuanGoc(n.a + 180 - s * bB);
    const SAP = (n.S * Math.sin(bB * RAD)) / Math.sin(tong * RAD), SBP = (n.S * Math.sin(bA * RAD)) / Math.sin(tong * RAD);
    const P = baiToanThuan(A[0], A[1], aAP, SAP), Q = baiToanThuan(B[0], B[1], aBP, SBP);
    return { X: P.X, Y: P.Y, aAB: n.a, SAB: n.S, aAP, aBP, SAP, SBP, lech: Math.hypot(P.X - Q.X, P.Y - Q.Y), gocP: 180 - tong };
  }
  // giao hội cạnh: S_A = AP, S_B = BP
  function giaoHoiCanh(A, B, SA, SB, ben) {
    const n = baiToanNghich(A[0], A[1], B[0], B[1]);
    const c = (n.S * n.S + SA * SA - SB * SB) / (2 * n.S * SA);
    if (!(c >= -1 && c <= 1)) return { loi: "Ba cạnh không tạo thành tam giác (S_A + S_B phải lớn hơn AB, |S_A − S_B| nhỏ hơn AB)" };
    const bA = Math.acos(c) / RAD, s = ben === "phai" ? 1 : -1, aAP = chuanGoc(n.a + s * bA);
    const P = baiToanThuan(A[0], A[1], aAP, SA);
    return { X: P.X, Y: P.Y, aAB: n.a, SAB: n.S, bA, cosBA: c, aAP };
  }
  // giao hội nghịch (Tienstra): đứng máy tại P đo góc APB, BPC (theo chiều kim đồng hồ, từ hướng tới A tới hướng tới B…)
  function giaoHoiNghich(A, B, C, gAPB, gBPC) {
    const cot = (x) => 1 / Math.tan(x * RAD);
    const trong = (P, Q, S) => { const g = chuanGoc(phuongVi(S[0] - P[0], S[1] - P[1]) - phuongVi(Q[0] - P[0], Q[1] - P[1])); return g > 180 ? 360 - g : g; };
    const gA = trong(A, B, C), gB = trong(B, C, A), gC = trong(C, A, B);
    // tam giác ABC đi ngược chiều kim đồng hồ (trong hệ X bắc, Y đông) → đổi chiều góc đo
    const cr = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    let gam = gAPB, alp = gBPC;
    if (cr < 0) { gam = 360 - gam; alp = 360 - alp; }
    const bet = 360 - gam - alp;
    const K1 = 1 / (cot(gA) - cot(alp)), K2 = 1 / (cot(gB) - cot(bet)), K3 = 1 / (cot(gC) - cot(gam)), K = K1 + K2 + K3;
    const X = (K1 * A[0] + K2 * B[0] + K3 * C[0]) / K, Y = (K1 * A[1] + K2 * B[1] + K3 * C[1]) / K;
    // gần "vòng tròn nguy hiểm" (P gần đường tròn ngoại tiếp ABC) → kết quả không tin được
    const d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
    const a2 = A[0] ** 2 + A[1] ** 2, b2 = B[0] ** 2 + B[1] ** 2, c2 = C[0] ** 2 + C[1] ** 2;
    const ox = (a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / d, oy = (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / d;
    const rt = Math.hypot(A[0] - ox, A[1] - oy), canhBao = Math.abs(Math.hypot(X - ox, Y - oy) - rt) < 0.05 * rt;
    return { X, Y, gA, gB, gC, alp, bet, gam, K1, K2, K3, canhBao, nguoc: cr < 0 };
  }
  // đo cao lượng giác: S ngang (loai "ngang") hoặc nghiêng, V góc đứng (độ), i chiều cao máy, l chiều cao gương/mia, k hệ số khúc xạ
  function doCaoLuongGiac(S, V, i, l, loai, k = 0.14) {
    const Sn = loai === "nghieng" ? S * Math.cos(V * RAD) : S;
    const h0 = loai === "nghieng" ? S * Math.sin(V * RAD) : S * Math.tan(V * RAD);
    const f = ((1 - k) * Sn * Sn) / (2 * R_TD);
    return { Sn, h0, f, dh: h0 + i - l + f };
  }
  // diện tích Gauss: pts [[X, Y]…] → S (m²), tổng 2S
  function dienTichGauss(pts) {
    const n = pts.length; let t = 0;
    for (let i = 0; i < n; i++) t += pts[i][0] * (pts[(i + 1) % n][1] - pts[(i - 1 + n) % n][1]);
    return { S: Math.abs(t) / 2, hai: t };
  }
  // mặt phẳng bình phương nhỏ nhất z = a0 + a1 (x − x̄) + a2 (y − ȳ)
  function matPhang(ds) {
    const n = ds.length;
    if (n < 3) return null;
    let xc = 0, yc = 0, zc = 0;
    for (const [x, y, z] of ds) { xc += x; yc += y; zc += z; }
    xc /= n; yc /= n; zc /= n;
    let sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
    for (const [x0, y0, z0] of ds) { const x = x0 - xc, y = y0 - yc, z = z0 - zc; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; }
    const det = sxx * syy - sxy * sxy;
    if (!(Math.abs(det) > 1e-12 * (sxx * syy || 1))) return { a0: zc, a1: 0, a2: 0, xc, yc, n, s0: NaN };
    const a1 = (sxz * syy - syz * sxy) / det, a2 = (syz * sxx - sxz * sxy) / det;
    let ss = 0; for (const [x, y, z] of ds) { const r = z - (zc + a1 * (x - xc) + a2 * (y - yc)); ss += r * r; }
    return { a0: zc, a1, a2, xc, yc, n, s0: Math.sqrt(ss / Math.max(1, n - 3)) };
  }
  // các điểm cắt của đường y = hằng với đa giác (vòng [[x, y]…]) — sắp tăng dần
  function quetHang(poly, y) {
    const xs = [], n = poly.length;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [x1, y1] = poly[j], [x2, y2] = poly[i];
      if ((y1 <= y) !== (y2 <= y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    }
    return xs.sort((a, b) => a - b);
  }
  // nội suy song tuyến trên lưới w {w, h, v} tại (lx, ly) theo toạ độ tâm ô (ô i có tâm tại i); bỏ qua ô trống (NaN)
  function songTuyen(g, lx, ly) {
    if (lx < -0.5 || ly < -0.5 || lx > g.w - 0.5 || ly > g.h - 0.5) return NaN;
    const ix = Math.max(0, Math.min(g.w - 1, Math.floor(lx))), iy = Math.max(0, Math.min(g.h - 1, Math.floor(ly)));
    const ix2 = Math.min(g.w - 1, ix + 1), iy2 = Math.min(g.h - 1, iy + 1), ax = Math.max(0, Math.min(1, lx - ix)), ay = Math.max(0, Math.min(1, ly - iy));
    const a = g.v[iy * g.w + ix], b = g.v[iy * g.w + ix2], c = g.v[iy2 * g.w + ix], d = g.v[iy2 * g.w + ix2];
    let s = 0, t = 0;
    if (a === a) { const k = (1 - ax) * (1 - ay); s += a * k; t += k; }
    if (b === b) { const k = ax * (1 - ay); s += b * k; t += k; }
    if (c === c) { const k = (1 - ax) * ay; s += c * k; t += k; }
    if (d === d) { const k = ax * ay; s += d * k; t += k; }
    return t > 1e-6 ? s / t : NaN;
  }
  // lý trình: "125,5" · "0+020" · "Km1+250,5" → mét
  function docLyTrinh(s) {
    s = String(s == null ? "" : s).trim();
    const m = /^(?:km)?\s*(\d+)\s*\+\s*(\d+(?:[.,]\d+)?)$/i.exec(s);
    if (m) return Number(m[1]) * 1000 + Number(m[2].replace(",", "."));
    return Number(s.replace(/\s/g, "").replace(",", "."));
  }
  // khối lượng theo mặt cắt — Thông tư 34/2018/TT-BCT, Điều 12 khoản 1 điểm c:
  //   S nhỏ / S lớn ≤ 2/3 → V = h/3 (S1 + S2 + √(S1 S2));  > 2/3 → V = h/2 (S1 + S2);  khối ven rìa (chóp, nêm) V = h'/3 S
  function khoiLuongMatCat(ds, ven) {
    const mc = ds.filter((p) => isFinite(p.l) && isFinite(p.S) && p.S >= 0).sort((a, b) => a.l - b.l);
    const doan = [];
    let V = 0;
    for (let i = 0; i + 1 < mc.length; i++) {
      const a = mc[i], b = mc[i + 1], h = b.l - a.l, lon = Math.max(a.S, b.S), nho = Math.min(a.S, b.S);
      const ti = lon > 0 ? nho / lon : 1, chop = ti <= 2 / 3;
      const v = chop ? (h / 3) * (a.S + b.S + Math.sqrt(a.S * b.S)) : (h / 2) * (a.S + b.S);
      doan.push({ t1: a.t, t2: b.t, l1: a.l, l2: b.l, h, S1: a.S, S2: b.S, ti, ct: chop ? "chop" : "tb", V: v });
      V += v;
    }
    const vr = [];
    if (ven && mc.length) {
      if (ven.dau > 0) { const v = (ven.dau / 3) * mc[0].S; vr.push({ o: "đầu", h: ven.dau, S: mc[0].S, V: v }); V += v; }
      if (ven.cuoi > 0) { const v = (ven.cuoi / 3) * mc[mc.length - 1].S; vr.push({ o: "cuối", h: ven.cuoi, S: mc[mc.length - 1].S, V: v }); V += v; }
    }
    return { mc, doan, ven: vr, V };
  }
  // sai số khối lượng do sai số trung phương độ cao σ_h của DEM (mỗi ô diện tích a, N ô):
  //   sai số hệ thống (cả vùng lệch cùng chiều) m_V = σ_h · N · a;  ngẫu nhiên độc lập từng ô m_V = σ_h · a · √N
  const saiSoKhoi = (sh, a, N) => ({ heThong: sh * a * N, ngauNhien: sh * a * Math.sqrt(N) });

  // cộng dồn khối lượng của một ô DEM (mảng t.v cỡ t.w × …; ox, oy = gốc ô theo điểm ảnh của mức) trong đa giác poly
  // (cùng hệ điểm ảnh); ref = {p0, pc, pr} (mặt phẳng theo điểm ảnh) hoặc {mang: Float32Array cùng cỡ ô}; z cột "trước"
  function khoiTao() { return { n: 0, trong: 0, co: 0, dao: 0, dap: 0, nDao: 0, nDap: 0, sumZ: 0, zMin: Infinity, zMax: -Infinity, dMin: Infinity, dMax: -Infinity }; }
  function quetO(t, ox, oy, poly, ref, acc, xem) {
    const W = t.wHieu || t.w, H = t.hHieu || t.h;
    for (let j = 0; j < H; j++) {
      const yc = oy + j + 0.5, xs = quetHang(poly, yc);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k] - ox - 0.5)), i1 = Math.min(W - 1, Math.ceil(xs[k + 1] - ox - 0.5) - 1);
        for (let i = i0; i <= i1; i++) {
          acc.n++;
          const z = t.v[j * t.w + i];
          const zr = ref.mang ? ref.mang[j * t.w + i] : ref.p0 + ref.pc * (ox + i + 0.5) + ref.pr * yc;
          if (z !== z || zr !== zr) { acc.trong++; continue; }
          const d = z - zr;
          acc.co++; acc.sumZ += z;
          if (z < acc.zMin) acc.zMin = z; if (z > acc.zMax) acc.zMax = z;
          if (d < acc.dMin) acc.dMin = d; if (d > acc.dMax) acc.dMax = d;
          if (d > 0) { acc.dao += d; acc.nDao++; } else if (d < 0) { acc.dap -= d; acc.nDap++; }
          if (xem) xem(ox + i, oy + j, d);
        }
      }
    }
    return acc;
  }

  // ======================================================================= KaTeX
  const KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.47/dist/";
  let katexP = null;
  function napKatex() {
    if (root.katex) return Promise.resolve(root.katex);
    if (katexP) return katexP;
    katexP = new Promise((ok, loi) => {
      const css = document.createElement("link"); css.rel = "stylesheet"; css.href = KATEX + "katex.min.css"; document.head.appendChild(css);
      const s = document.createElement("script"); s.src = KATEX + "katex.min.js"; s.async = true;
      s.onload = () => (root.katex ? ok(root.katex) : loi(new Error("KaTeX")));
      s.onerror = () => { katexP = null; loi(new Error("Không tải được KaTeX")); };
      document.head.appendChild(s);
    });
    return katexP;
  }
  async function veCongThuc(goc) {
    const ds = [...goc.querySelectorAll(".ct[data-tex]")];
    if (!ds.length) return;
    let k = null;
    try { k = await napKatex(); } catch (_) { k = null; }
    for (const el of ds) {
      const tex = el.dataset.tex;
      if (k) { try { k.render(tex, el, { displayMode: true, throwOnError: false, strict: "ignore" }); continue; } catch (_) { /* rơi xuống chữ thường */ } }
      el.textContent = tex; el.classList.add("ct-tho");
    }
  }
  // số trong TeX: dấu phẩy thập phân {,}, nhóm nghìn \,
  function tx(v, k = 3) {
    if (!isFinite(v)) return "\\text{—}";
    const s = Math.abs(v).toFixed(k).split("."), nguyen = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\\,");
    return (v < 0 ? "-" : "") + nguyen + (s[1] ? "{,}" + s[1] : "");
  }
  const txGoc = (d) => gocDMS(d).replace(/,(\d)/, "{,}$1").replace("°", "^\\circ ").replace("′", "'\\,").replace("″", "''");

  // ======================================================================= trạng thái chung
  const S = { map: null, h: null, kq: null, xem: null };
  const $ = (id) => document.getElementById(id);
  const e = (s) => (S.h && S.h.escapeHtml ? S.h.escapeHtml(String(s)) : String(s));
  const soVao = (s) => {
    s = String(s == null ? "" : s).trim();
    if (!s) return NaN;
    if (VN.mocDocSo) { const v = VN.mocDocSo(s); if (isFinite(v)) return v; }
    return Number(s.replace(/\s/g, "").replace(",", "."));
  };
  const nhuong = () => new Promise((r) => setTimeout(r, 0));

  // ---------- hệ toạ độ của DEM ----------
  function heDem(d) {
    const g = d.vn.aff, crs = d.vn.crs, lon0 = d.vn.lon0;
    const det = g[1] * g[5] - g[2] * g[4];
    const nghich = (X, Y) => { const dx = X - g[0], dy = Y - g[3]; return [(g[5] * dx - g[2] * dy) / det, (-g[4] * dx + g[1] * dy) / det]; };
    const xuoi = (c, r) => [g[0] + g[1] * c + g[2] * r, g[3] + g[4] * c + g[5] * r];
    // VN-2000 (X bắc, Y đông) ↔ điểm ảnh mức gốc
    const vnPx = crs === "vn2000-dao" ? (Xb, Yd) => nghich(Xb, Yd) : (Xb, Yd) => nghich(Yd, Xb);
    const pxVn = crs === "vn2000-dao" ? (c, r) => xuoi(c, r) : (c, r) => { const [E, N] = xuoi(c, r); return [N, E]; };
    return { lon0, crs, vnPx, pxVn, det, a0: Math.abs(det), g };
  }
  // đổi điểm sang VN-2000 theo KTT của DEM
  const wgsVn = (lat, lon, lon0) => { const [x, y] = VN.wgs84ToVn2000(lat, lon, 0, lon0); return [x, y]; };

  // ---------- danh sách DEM, vùng ----------
  const dsDem = () => (VN.dh3dDs ? VN.dh3dDs() : []).filter((d) => d.vn && d.duyet && d.vn.crs !== "wgs84");
  function dsVung() {
    const out = [];
    for (const h of (VN.hinhVeDs ? VN.hinhVeDs() : [])) if (h.loai === "vung" && h.pts && h.pts.length >= 3) out.push({ ma: "hv:" + h.id, ten: `⬠ ${h.ten} (${h.pts.length} đỉnh)`, wgs: h.pts });
    const kq = S.h.getKq ? S.h.getKq() : null;
    if (kq && kq.rows && kq.rows.length >= 3) {
      const rs = kq.rows.slice().sort((a, b) => VN.comparePointNames(a.name, b.name));
      out.push({ ma: "kq", ten: `📋 Ranh thửa ở Kết quả (${rs.length} điểm, nối theo tên)`, vn: rs.map((r) => [r.x, r.y]), lon0: kq.lon0 });
    }
    return out;
  }
  // vùng → VN-2000 theo KTT lon0 (của DEM)
  function vungVn(v, lon0) {
    if (v.vn) return v.lon0 === lon0 ? v.vn.map((p) => p.slice()) : v.vn.map(([x, y]) => { const [la, lo] = VN.vn2000ToWgs84(x, y, 0, v.lon0); return wgsVn(la, lo, lon0); });
    return v.wgs.map(([lo, la]) => wgsVn(la, lo, lon0));
  }

  // ---------- chọn mức tính ----------
  function cacMuc(d, dienTich) {
    const he = heDem(d);
    return d.muc.map((m, li) => {
      const a = he.a0 * m.fx * m.fy, o = Math.sqrt(a);
      return { li, a, o, n: dienTich / a };
    });
  }
  const mucTuDong = (ms, gioiHan = 6e6) => { for (const m of ms) if (m.n <= gioiHan) return m.li; return ms[ms.length - 1].li; };
  const soO = (n) => (n >= 1e6 ? (n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " triệu ô" : Math.round(n).toLocaleString("vi-VN") + " ô");
  const cm = (o) => (o < 1 ? (o * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " cm" : o.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + " m");

  // ---------- đọc độ cao dọc mép vùng (mức li) để dựng mặt chuẩn ----------
  async function mauMep(d, polyPx, li, toiDa = 1500) {
    let chuVi = 0; const n = polyPx.length;
    for (let i = 0; i < n; i++) { const p = polyPx[i], q = polyPx[(i + 1) % n]; chuVi += Math.hypot(q[0] - p[0], q[1] - p[1]); }
    const buoc = Math.max(1, chuVi / toiDa), pts = [];
    for (let i = 0; i < n; i++) {
      const p = polyPx[i], q = polyPx[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.round(L / buoc));
      for (let k = 0; k < m; k++) pts.push([p[0] + ((q[0] - p[0]) * k) / m, p[1] + ((q[1] - p[1]) * k) / m]);
    }
    // gom theo ô 256 của mức → đọc mỗi khối một lần
    const kq = [], nhom = new Map();
    for (const p of pts) { const k = `${Math.floor(p[0] / 256)},${Math.floor(p[1] / 256)}`; if (!nhom.has(k)) nhom.set(k, []); nhom.get(k).push(p); }
    for (const [, ds] of nhom) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of ds) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const ox = Math.floor(x0 - 1), oy = Math.floor(y0 - 1), w = await d.docVung(li, ox, oy, Math.ceil(x1 + 2), Math.ceil(y1 + 2));
      if (!w) continue;
      const ox2 = Math.max(0, ox), oy2 = Math.max(0, oy);
      for (const [x, y] of ds) {
        const v = songTuyen(w, x - 0.5 - ox2, y - 0.5 - oy2);
        if (v === v) kq.push([x, y, v]);
      }
    }
    return kq;
  }

  // ---------- lớp xem chênh cao trên bản đồ ----------
  function taoXem(x0, y0, x1, y1) {
    const W = x1 - x0, H = y1 - y0, s = Math.max(1, Math.ceil(Math.max(W, H) / 1024));
    const w = Math.ceil(W / s), h = Math.ceil(H / s), v = new Float32Array(w * h); v.fill(NaN);
    return { x0, y0, x1, y1, s, w, h, v, dat: (c, r, d) => { v[(((r - y0) / s) | 0) * w + (((c - x0) / s) | 0)] = d; } };
  }
  function veXem(xem, he, mf, ten) {
    const m = S.map, a = [];
    for (const d of xem.v) if (d === d) a.push(Math.abs(d));
    a.sort((p, q) => p - q);
    const thang = a.length ? Math.max(0.05, a[Math.floor(0.98 * (a.length - 1))]) : 1;
    const cv = document.createElement("canvas"); cv.width = xem.w; cv.height = xem.h;
    const cx = cv.getContext("2d"), img = cx.createImageData(xem.w, xem.h);
    for (let i = 0; i < xem.v.length; i++) {
      const d = xem.v[i]; if (d !== d) continue;
      const t = Math.min(1, Math.abs(d) / thang), o = i * 4;
      if (d >= 0) { img.data[o] = 200 + 55 * t; img.data[o + 1] = 230 * (1 - t); img.data[o + 2] = 210 * (1 - t); }
      else { img.data[o] = 210 * (1 - t); img.data[o + 1] = 120 + 110 * (1 - t); img.data[o + 2] = 210 + 45 * t; }
      img.data[o + 3] = 70 + 160 * t;
    }
    cx.putImageData(img, 0, 0);
    // 4 góc (mức li → mức gốc → VN-2000 → WGS84)
    const goc = [[xem.x0, xem.y0], [xem.x0 + xem.w * xem.s, xem.y0], [xem.x0 + xem.w * xem.s, xem.y0 + xem.h * xem.s], [xem.x0, xem.y0 + xem.h * xem.s]]
      .map(([c, r]) => { const [X, Y] = he.pxVn(c * mf.fx, r * mf.fy); const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, he.lon0); return [lo, la]; });
    boXem();
    m.addSource("tdg-xem", { type: "image", url: cv.toDataURL("image/png"), coordinates: goc });
    const ids = m.getStyle().layers.map((l) => l.id);
    m.addLayer({ id: "tdg-xem", type: "raster", source: "tdg-xem", paint: { "raster-opacity": 0.85, "raster-fade-duration": 0 } }, ids.includes("nen-ranh-tinh") ? "nen-ranh-tinh" : undefined);
    S.xem = { thang, ten };
    return thang;
  }
  function boXem() {
    const m = S.map;
    if (m.getLayer("tdg-xem")) m.removeLayer("tdg-xem");
    if (m.getSource("tdg-xem")) m.removeSource("tdg-xem");
  }
  function veVung(vnPts, lon0) {
    const m = S.map, ring = vnPts.map(([x, y]) => { const [la, lo] = VN.vn2000ToWgs84(x, y, 0, lon0); return [lo, la]; });
    ring.push(ring[0]);
    const gj = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ring } };
    if (m.getSource("tdg-vung")) m.getSource("tdg-vung").setData(gj);
    else {
      m.addSource("tdg-vung", { type: "geojson", data: gj });
      m.addLayer({ id: "tdg-vung", type: "line", source: "tdg-vung", paint: { "line-color": "#ffd400", "line-width": 2.5, "line-dasharray": [2, 1.5] } });
    }
  }

  // ======================================================================= tính khối lượng
  // a) một DEM so với mặt chuẩn; b) hai DEM (truoc, sau)
  async function tinhKhoiLuong(o) {
    const d = o.dem, he = heDem(d), li = o.li, mf = d.muc[li];
    const vn = o.vungVn;                                         // [[X, Y]…] VN-2000 theo KTT của DEM
    const polyPx = vn.map(([X, Y]) => { const [c, r] = he.vnPx(X, Y); return [c / mf.fx, r / mf.fy]; });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of polyPx) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(mf.w, Math.ceil(x1)); y1 = Math.min(mf.h, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) throw new Error("Vùng tính nằm ngoài DEM");
    const a = he.a0 * mf.fx * mf.fy;
    const kq = { a, o: Math.sqrt(a), li, gauss: dienTichGauss(vn), vn, he, mf };
    // mặt chuẩn
    let ref;
    if (o.dem2) {
      ref = null;
    } else {
      const c = o.chuan;
      if (c.kieu === "co") ref = { p0: c.z0, pc: 0, pr: 0 };
      else {
        o.tienDo && o.tienDo(0, "đang đọc độ cao dọc mép vùng…");
        const mep = await mauMep(d, polyPx, li);
        if (mep.length < 3) throw new Error("Mép vùng không có số liệu DEM (vùng nằm ngoài / ở chỗ trống của DEM)");
        kq.mep = mep.length;
        if (c.kieu === "min") { const z = Math.min(...mep.map((p) => p[2])); ref = { p0: z, pc: 0, pr: 0 }; kq.z0 = z; }
        else if (c.kieu === "tb") { const z = mep.reduce((s, p) => s + p[2], 0) / mep.length; ref = { p0: z, pc: 0, pr: 0 }; kq.z0 = z; }
        else {
          // mặt phẳng: khớp theo toạ độ VN-2000 (m) để in phương trình, rồi đổi sang toạ độ điểm ảnh của mức li
          const ds = mep.map(([c2, r2, z]) => { const [X, Y] = he.pxVn(c2 * mf.fx, r2 * mf.fy); return [Y, X, z]; });   // x = Đông (Y), y = Bắc (X)
          const mp = matPhang(ds);
          kq.mp = mp;
          const g = he.g, dao = he.crs === "vn2000-dao";
          // E(c, r), N(c, r) tuyến tính theo điểm ảnh mức li
          const eC = (dao ? g[4] : g[1]) * mf.fx, eR = (dao ? g[5] : g[2]) * mf.fy, nC = (dao ? g[1] : g[4]) * mf.fx, nR = (dao ? g[2] : g[5]) * mf.fy;
          const e0 = dao ? g[3] : g[0], n0 = dao ? g[0] : g[3];
          ref = { p0: mp.a0 + mp.a1 * (e0 - mp.xc) + mp.a2 * (n0 - mp.yc), pc: mp.a1 * eC + mp.a2 * nC, pr: mp.a1 * eR + mp.a2 * nR };
        }
      }
      kq.chuan = c.kieu; if (c.kieu === "co") kq.z0 = c.z0;
    }
    const acc = khoiTao(), xem = taoXem(x0, y0, x1, y1);
    let he2 = null, li2 = 0, mf2 = null, cungHe = false;
    if (o.dem2) {
      he2 = heDem(o.dem2);
      // mức của DEM sau gần nhất với cỡ ô đang tính
      li2 = 0;
      for (let k = 0; k < o.dem2.muc.length; k++) if (Math.sqrt(he2.a0 * o.dem2.muc[k].fx * o.dem2.muc[k].fy) <= kq.o * 1.01) li2 = k;
      mf2 = o.dem2.muc[li2];
      cungHe = he2.lon0 === he.lon0;
      kq.li2 = li2; kq.o2 = Math.sqrt(he2.a0 * mf2.fx * mf2.fy);
    }
    // điểm ảnh mức li của DEM trước → điểm ảnh mức li2 của DEM sau
    const sangB = (c, r) => {
      const [X, Y] = he.pxVn(c * mf.fx, r * mf.fy);
      let X2 = X, Y2 = Y;
      if (!cungHe) { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, he.lon0); [X2, Y2] = wgsVn(la, lo, he2.lon0); }
      const [c2, r2] = he2.vnPx(X2, Y2);
      return [c2 / mf2.fx, r2 / mf2.fy];
    };
    await d.duyet(li, x0, y0, x1, y1, async (t, ox, oy, k, tong) => {
      let r = ref;
      if (o.dem2) {
        // lấy độ cao DEM sau tại tâm từng ô của khối (lưới 3×3 điểm khống chế, nội suy song tuyến)
        const W = t.wHieu, H = t.hHieu, G = 2, gx = [], gy = [];
        for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) { const [c2, r2] = sangB(ox + (i / G) * W, oy + (j / G) * H); gx.push(c2); gy.push(r2); }
        const bx0 = Math.floor(Math.min(...gx)) - 2, by0 = Math.floor(Math.min(...gy)) - 2, bx1 = Math.ceil(Math.max(...gx)) + 2, by1 = Math.ceil(Math.max(...gy)) + 2;
        const mang = new Float32Array(t.w * t.h); mang.fill(NaN);
        const cs = await o.dem2.docVung(li2, bx0, by0, bx1, by1);
        if (cs) {
          const ox2 = Math.max(0, bx0), oy2 = Math.max(0, by0);
          for (let j = 0; j < H; j++) {
            const v = ((j + 0.5) / H) * G, jj = Math.min(G - 1, Math.floor(v)), fv = v - jj;
            for (let i = 0; i < W; i++) {
              const u = ((i + 0.5) / W) * G, ii = Math.min(G - 1, Math.floor(u)), fu = u - ii, q = jj * (G + 1) + ii, q2 = q + G + 1;
              const cx2 = (gx[q] * (1 - fu) + gx[q + 1] * fu) * (1 - fv) + (gx[q2] * (1 - fu) + gx[q2 + 1] * fu) * fv;
              const cy2 = (gy[q] * (1 - fu) + gy[q + 1] * fu) * (1 - fv) + (gy[q2] * (1 - fu) + gy[q2 + 1] * fu) * fv;
              mang[j * t.w + i] = songTuyen(cs, cx2 - 0.5 - ox2, cy2 - 0.5 - oy2);
            }
          }
        }
        r = { mang };
      }
      quetO(t, ox, oy, polyPx, r, acc, xem.dat);
      if (o.tienDo) o.tienDo((k + 1) / tong, `đang tính… ${k + 1}/${tong} khối DEM`);
      if (k % 3 === 2) await nhuong();
      if (o.signal && o.signal.huy) return false;
    });
    if (o.signal && o.signal.huy) throw new Error("Đã huỷ");
    Object.assign(kq, acc, { Vdao: acc.dao * a, Vdap: acc.dap * a, xem, ref });
    return kq;
  }

  // ======================================================================= giao diện: khối lượng
  function luaChonDem(sel, giu) {
    const ds = dsDem(), cu = giu || sel.value;
    sel.innerHTML = ds.length ? ds.map((d) => `<option value="${e(d.id)}">${e(d.ten)} (${cm(d.dem.gsd)}, KTT ${d.vn.lon0}°)</option>`).join("")
      : `<option value="">— chưa có DEM: mở file DEM ở mục 📂 Lớp file —</option>`;
    if (ds.some((d) => d.id === cu)) sel.value = cu;
  }
  function luaChonVung(sel, themToan) {
    const ds = dsVung(), cu = sel.value;
    sel.innerHTML = (themToan ? `<option value="toan">Toàn bộ phần chung của 2 DEM</option>` : "") +
      (ds.length ? ds.map((v) => `<option value="${e(v.ma)}">${e(v.ten)}</option>`).join("") : themToan ? "" : `<option value="">— chưa có vùng: bấm ✏️ Vẽ vùng —</option>`);
    if ([...sel.options].some((op) => op.value === cu)) sel.value = cu;
  }
  function capNhatMuc(selDem, selVung, selMuc, laHai) {
    const d = dsDem().find((x) => x.id === selDem.value);
    if (!d) { selMuc.innerHTML = ""; return; }
    let dt = 0;
    const v = dsVung().find((x) => x.ma === selVung.value);
    if (v) dt = dienTichGauss(vungVn(v, d.vn.lon0)).S;
    else { const he = heDem(d); dt = he.a0 * d.muc[0].w * d.muc[0].h; }
    const ms = cacMuc(d, dt), tu = mucTuDong(ms), cu = selMuc.value;
    selMuc.innerHTML = `<option value="tu">Tự chọn (${cm(ms[tu].o)} · ${soO(ms[tu].n)})</option>` +
      ms.map((m) => `<option value="${m.li}">${cm(m.o)} · ${soO(m.n)}${m.n > 2e7 ? " — rất chậm" : m.n > 6e6 ? " — chậm" : ""}</option>`).join("");
    if ([...selMuc.options].some((op) => op.value === cu)) selMuc.value = cu;
    selMuc.dataset.tu = String(tu);
    if (laHai) return;
  }
  const mucChon = (sel) => (sel.value === "tu" || sel.value === "" ? Number(sel.dataset.tu || 0) : Number(sel.value));

  function tienDo(el) {
    return (p, chu) => { el.hidden = false; el.querySelector("span").style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + "%"; el.querySelector("b").textContent = chu || ""; };
  }

  async function chayKhoiLuong(hai) {
    const kqEl = $("tdg-kq"), td = tienDo($("tdg-tien"));
    const selDem = $(hai ? "tdg-truoc" : "tdg-dem"), selVung = $(hai ? "tdg-vung2" : "tdg-vung"), selMuc = $(hai ? "tdg-muc2" : "tdg-muc");
    const d = dsDem().find((x) => x.id === selDem.value);
    if (!d) { S.h.toast("Chưa có DEM — mở file DEM (.tif) ở mục 📂 Lớp file"); return; }
    let d2 = null;
    if (hai) {
      d2 = dsDem().find((x) => x.id === $("tdg-sau").value);
      if (!d2 || d2.id === d.id) { S.h.toast("Chọn 2 DEM khác nhau: DEM trước và DEM sau"); return; }
    }
    let vn, v = null;
    if (hai && selVung.value === "toan") {
      // phần chung 2 DEM: khung DEM trước ∩ khung DEM sau (theo VN-2000 của DEM trước)
      const he = heDem(d), m0 = d.muc[0];
      const goc = [[0, 0], [m0.w, 0], [m0.w, m0.h], [0, m0.h]].map(([c, r]) => he.pxVn(c, r));
      vn = goc;
      v = { ten: "Phần chung của 2 DEM" };
    } else {
      v = dsVung().find((x) => x.ma === selVung.value);
      if (!v) { S.h.toast("Chọn vùng tính (bấm ✏️ Vẽ vùng để vẽ trên bản đồ)"); return; }
      vn = vungVn(v, d.vn.lon0);
    }
    const li = mucChon(selMuc);
    let chuan = null;
    if (!hai) {
      const kieu = $("tdg-chuan").value;
      chuan = { kieu, z0: soVao($("tdg-z0").value) };
      if (kieu === "co" && !isFinite(chuan.z0)) { S.h.toast("Nhập cao độ mặt chuẩn (m)"); return; }
      S.h.store.set("tdgChuan", kieu);
      if (kieu === "co") S.h.store.set("tdgZ0", $("tdg-z0").value);
    }
    const qd = docQuyDoi();
    const nut = $(hai ? "tdg-tinh2" : "tdg-tinh");
    nut.disabled = true; kqEl.innerHTML = "";
    const t0 = performance.now();
    try {
      const r = await tinhKhoiLuong({ dem: d, dem2: d2, vungVn: vn, li, chuan, tienDo: td });
      r.giay = (performance.now() - t0) / 1000;
      r.dem = d; r.dem2 = d2; r.vung = v; r.qd = qd;
      veVung(vn, d.vn.lon0);
      r.thang = veXem(r.xem, r.he, r.mf, v.ten);
      S.kq = r;
      hienKhoiLuong(r, hai);
      cuonToiKq();
    } catch (err) {
      kqEl.innerHTML = `<p class="tdg-loi">⚠ ${e(err.message || err)}</p>`;
    } finally { nut.disabled = false; $("tdg-tien").hidden = true; }
  }

  // σ_h (Bảng 3, Điều 9 khoản 1 điểm đ — VBHN 104/2026/VBHN-TT-BNNMT hợp nhất TT 07/2021/TT-BTNMT), thể trọng, hệ số nở rời (TT 34/2018/TT-BCT)
  function docQuyDoi() {
    const c = $("tdg-sh").value, sh = c === "tu" ? soVao($("tdg-sh-tu").value) : c === "" ? NaN : Number(c);
    const D = soVao($("tdg-d").value), K = soVao($("tdg-knr").value);
    S.h.store.set("tdgSh", c); S.h.store.set("tdgShTu", $("tdg-sh-tu").value); S.h.store.set("tdgD", $("tdg-d").value); S.h.store.set("tdgKnr", $("tdg-knr").value);
    return { sh: sh > 0 ? sh : NaN, D: D > 0 ? D : NaN, K: K > 0 ? K : NaN };
  }
  function bang(dong) {
    return `<table class="tdg-bang"><tbody>${dong.map(([a, b, c]) => `<tr${c ? ` class="${c}"` : ""}><th>${a}</th><td>${b}</td></tr>`).join("")}</tbody></table>`;
  }
  const m3 = (v) => `<b>${soChu(v, 1)}</b> m³`;
  function hienKhoiLuong(r, hai) {
    const el = $("tdg-kq"), dt = r.co * r.a, thieu = r.n ? r.trong / r.n : 0;
    const zTB = r.co ? r.sumZ / r.co : NaN;
    let chuanChu = "", ct = [];
    const ten1 = hai ? "trước" : "DEM", vd = hai ? "Hạ thấp (đào, mất đi)" : "Đào (trên mặt chuẩn)", vp = hai ? "Bồi thêm (đắp)" : "Đắp (dưới mặt chuẩn)";
    if (!hai) {
      if (r.chuan === "phang") {
        const mp = r.mp;
        chuanChu = `Mặt phẳng qua mép vùng (bình phương nhỏ nhất, ${r.mep} điểm, sai số trung phương ${soChu(mp.s0, 3)} m)`;
        ct.push(`z_0(x,y) = a_0 + a_1\\,(x-\\bar x) + a_2\\,(y-\\bar y),\\qquad \\min \\sum_{k=1}^{${mp.n}} \\bigl(z_k - z_0(x_k,y_k)\\bigr)^2`);
        ct.push(`z_0 = ${tx(mp.a0, 3)} ${mp.a1 >= 0 ? "+" : "-"} ${tx(Math.abs(mp.a1), 6)}\\,(x - ${tx(mp.xc, 3)}) ${mp.a2 >= 0 ? "+" : "-"} ${tx(Math.abs(mp.a2), 6)}\\,(y - ${tx(mp.yc, 3)})\\quad(x = Y_{\\text{đông}},\\ y = X_{\\text{bắc}})`);
      } else {
        chuanChu = r.chuan === "co" ? `Cao độ cố định z₀ = ${soChu(r.z0, 3)} m` : r.chuan === "min" ? `Cao độ thấp nhất trên mép vùng z₀ = ${soChu(r.z0, 3)} m (${r.mep} điểm)` : `Cao độ trung bình mép vùng z₀ = ${soChu(r.z0, 3)} m (${r.mep} điểm)`;
      }
    }
    ct.unshift(`\\Delta z_i = ${hai ? "z_i^{\\text{trước}} - z_i^{\\text{sau}}" : "z_i - z_0(x_i, y_i)"},\\qquad a = \\Delta x\\cdot\\Delta y = ${tx(r.o, 4)}\\times${tx(r.o, 4)} = ${tx(r.a, 5)}\\ \\text{m}^2`);
    ct.push(`V_{\\text{đào}} = a\\sum_{\\Delta z_i>0}\\Delta z_i = ${tx(r.a, 5)}\\times ${tx(r.dao, 2)} = ${tx(r.Vdao, 1)}\\ \\text{m}^3`);
    ct.push(`V_{\\text{đắp}} = a\\sum_{\\Delta z_i<0}\\lvert\\Delta z_i\\rvert = ${tx(r.a, 5)}\\times ${tx(r.dap, 2)} = ${tx(r.Vdap, 1)}\\ \\text{m}^3`);
    ct.push(`S_{\\text{vùng}} = \\tfrac12\\Bigl\\lvert\\sum_{i=1}^{${r.vn.length}} X_i\\,(Y_{i+1}-Y_{i-1})\\Bigr\\rvert = ${tx(r.gauss.S, 2)}\\ \\text{m}^2,\\qquad N\\cdot a = ${tx(r.co, 0)}\\times${tx(r.a, 5)} = ${tx(dt, 2)}\\ \\text{m}^2`);
    const dong = [
      ["Vùng tính", e(r.vung.ten)],
      [hai ? "DEM trước → DEM sau" : "DEM", hai ? `${e(r.dem.ten)} → ${e(r.dem2.ten)}` : e(r.dem.ten)],
      ["Hệ toạ độ", `VN-2000, KTT ${r.dem.vn.lon0}° (toạ độ phẳng)`],
      ["Cỡ ô tính", `${cm(r.o)} × ${cm(r.o)} = ${soChu(r.a, 5)} m²${hai ? ` · DEM sau đọc ở ô ${cm(r.o2)}` : ""}`],
      ["Số ô trong vùng", `${r.n.toLocaleString("vi-VN")} ô, có số liệu ${r.co.toLocaleString("vi-VN")}${thieu > 0.001 ? ` — <span class="tdg-canh">thiếu ${soChu(thieu * 100, 1)} %</span>` : ""}`],
      ["Diện tích vùng (Gauss)", `${soChu(r.gauss.S, 2)} m² · phủ số liệu ${soChu(dt, 2)} m²`],
    ];
    if (!hai) dong.push(["Mặt chuẩn", e(chuanChu)]);
    dong.push([`Cao độ ${ten1} trong vùng`, `thấp nhất ${soChu(r.zMin, 2)} · cao nhất ${soChu(r.zMax, 2)} · trung bình ${soChu(zTB, 2)} m`],
      ["Chênh cao Δz", `${soChu(r.dMin, 2)} … ${soChu(r.dMax, 2)} m`],
      [vd, m3(r.Vdao), "tdg-dao"], [vp, m3(r.Vdap), "tdg-dap"],
      ["Chênh lệch (đào − đắp)", m3(r.Vdao - r.Vdap)]);
    // sai số diện tích phủ: (N·a − S)/S — như phần mềm VolMining (Trần Trung Anh, ĐH Mỏ - Địa chất, 2024)
    const dS = r.gauss.S > 0 ? ((r.n * r.a - r.gauss.S) / r.gauss.S) * 100 : NaN;
    dong.push(["Sai lệch diện tích lưới ô so với vùng (N·a − S)/S", `${soChu(dS, 3)} %`]);
    const q = r.qd || {};
    if (isFinite(q.sh) && r.co) {
      const sh = hai ? q.sh * Math.SQRT2 : q.sh, ss = saiSoKhoi(sh, r.a, r.co);
      dong.push([`Sai số khối lượng do sai số độ cao DEM (σ_h = ${soChu(q.sh, 3)} m${hai ? ", 2 DEM: σ_Δh = σ_h·√2" : ""})`,
        `hệ thống ±${soChu(ss.heThong, 0)} m³ · ngẫu nhiên ±${soChu(ss.ngauNhien, 1)} m³`]);
      ct.push(`m_V^{\\text{hệ thống}} = \\sigma_{\\Delta h}\\,N a = ${tx(sh, 3)}\\times${tx(r.co, 0)}\\times${tx(r.a, 5)} = ${tx(ss.heThong, 0)}\\ \\text{m}^3,\\qquad m_V^{\\text{ngẫu nhiên}} = \\sigma_{\\Delta h}\\,a\\sqrt N = ${tx(ss.ngauNhien, 1)}\\ \\text{m}^3`);
    }
    if (isFinite(q.K)) { dong.push([`Thể tích ${hai ? "phần hạ thấp" : "đào"} ở trạng thái nở rời (K_nr = ${soChu(q.K, 2)})`, m3(r.Vdao * q.K)]); ct.push(`V_{\\text{nở rời}} = K_{nr}\\,V_{\\text{đào}} = ${tx(q.K, 2)}\\times${tx(r.Vdao, 1)} = ${tx(r.Vdao * q.K, 1)}\\ \\text{m}^3`); }
    if (isFinite(q.D)) { dong.push([`Khối lượng ${hai ? "phần hạ thấp" : "đào"} (thể trọng nguyên khối ${soChu(q.D, 2)} t/m³)`, `<b>${soChu(r.Vdao * q.D, 1)}</b> tấn`]); ct.push(`Q = D_{nk}\\,V_{\\text{đào}} = ${tx(q.D, 2)}\\times${tx(r.Vdao, 1)} = ${tx(r.Vdao * q.D, 1)}\\ \\text{tấn}`); }
    dong.push(["Thời gian tính", `${soChu(r.giay, 1)} giây`]);
    el.innerHTML = `<h3>${hai ? "⇄ Khối lượng giữa 2 DEM" : "⛏ Khối lượng đào / đắp"}</h3>` + bang(dong) +
      `<div class="tdg-chu-thich"><span>Bản đồ chênh cao:</span><i class="tdg-thang"></i><span>${hai ? "đắp" : "đắp"} −${soChu(r.thang, 2)} m … +${soChu(r.thang, 2)} m ${hai ? "đào" : "đào"}</span></div>
      <div class="tdg-nut"><button type="button" class="btn small" data-tdg-act="an">👁 Ẩn / hiện bản đồ chênh cao</button>
        <button type="button" class="btn small" data-tdg-act="zoom">⤢ Phóng tới vùng</button>
        <button type="button" class="btn small" data-tdg-act="chep">📋 Sao chép kết quả</button>
        <button type="button" class="btn small" data-tdg-act="csv">⬇ CSV</button></div>
      <details class="tdg-ct-hop" open><summary>Công thức (phương pháp lưới ô vuông)</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}
      <p class="muted small">Mỗi ô DEM có tâm nằm trong vùng là một lăng trụ đáy a, cao Δz (V<sub>i</sub> = (Z<sub>ht</sub> − Z<sub>tc</sub>)·a, V = ΣV<sub>i</sub>).
      Diện tích, thể tích tính trên mặt phẳng VN-2000 (sai khác với mặt đất thật cỡ hệ số tỉ lệ k² của phép chiếu, < 0,05 % trong múi 3°).
      Độ chính xác phụ thuộc chủ yếu vào DEM (mặt nước, cây cối, nhà cửa làm sai độ cao; DEM phải là mặt đất đã lọc địa vật) và cách chọn mặt chuẩn —
      đổi quy tắc tích phân (hình thang, Simpson) gần như không đổi kết quả. Sai số hệ thống là giới hạn trên khi cả vùng lệch cùng chiều;
      ngẫu nhiên là khi sai số từng ô độc lập — thực tế nằm giữa hai số này.<br>Nguồn: phương pháp lưới ô vuông (lăng trụ) — Ghilani &amp; Wolf,
      <i>Elementary Surveying</i> (Pearson); Trần Trung Anh (2024), <i>Xây dựng thuật toán tính khối lượng khai thác mỏ từ đám mây điểm của LiDAR UAV</i>,
      ĐH Mỏ - Địa chất (V<sub>i</sub> = (Z<sub>ht</sub> − Z<sub>tc</sub>)·Grid², sai lệch diện tích phủ); Yılmaz N. (2018), FIG Congress, paper 9335
      (quy tắc hình thang / Simpson / Simpson 3/8 cho cùng sai số tương đối); σ<sub>h</sub> theo Bảng 3, Điều 9 Thông tư 07/2021/TT-BTNMT
      (VBHN 104/2026/VBHN-TT-BNNMT); thể trọng, hệ số nở rời — Điều 3 Thông tư 34/2018/TT-BCT${hai ? "; so trừ hai DEM đầu – cuối (FLSM) — Wen Y., Yao X. và cs. (2026), <i>Remote Sensing</i> 18(4):654" : ""}.</p></details>`;
    veCongThuc(el);
    el.onclick = (ev) => {
      const b = ev.target.closest("[data-tdg-act]"); if (!b) return;
      const act = b.dataset.tdgAct;
      if (act === "an") { if (S.map.getLayer("tdg-xem")) S.map.setLayoutProperty("tdg-xem", "visibility", S.map.getLayoutProperty("tdg-xem", "visibility") === "none" ? "visible" : "none"); }
      else if (act === "zoom") {
        const ring = r.vn.map(([x, y]) => { const [la, lo] = VN.vn2000ToWgs84(x, y, 0, r.dem.vn.lon0); return [lo, la]; });
        const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
        S.map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, maxZoom: 20 });
        cuonToiBanDo();
      } else if (act === "chep" || act === "csv") {
        const dd = dong.map(([a, b]) => [a, String(b).replace(/<[^>]+>/g, "")]);
        if (act === "chep") {
          const t = dd.map(([a, b]) => `${a}: ${b}`).join("\n");
          (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => S.h.toast("Đã chép kết quả"), () => S.h.toast("Không chép được"));
        } else {
          const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
          const csv = "\ufeff" + [["Mục", "Giá trị"], ...dd].map((x) => x.map(q).join(",")).join("\r\n");
          const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
          a.download = (hai ? "khoi_luong_2_DEM" : "khoi_luong_dao_dap") + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
      }
    };
  }

  // ======================================================================= giao diện: bài toán
  const BT = {
    thuan: { ten: "Bài toán thuận — toạ độ điểm B từ A, phương vị, khoảng cách", truong: [["A", "diem", "Điểm A"], ["a", "goc", "Phương vị α_AB"], ["S", "so", "Khoảng cách ngang S (m)"]] },
    nghich: { ten: "Bài toán nghịch — khoảng cách, phương vị giữa 2 điểm", truong: [["A", "diem", "Điểm A"], ["B", "diem", "Điểm B"]] },
    goc: { ten: "Giao hội góc (thuận) — đo góc β_A, β_B tại 2 điểm đã biết", truong: [["A", "diem", "Điểm A"], ["B", "diem", "Điểm B"], ["bA", "goc", "Góc β_A (giữa AB và AP)"], ["bB", "goc", "Góc β_B (giữa BA và BP)"], ["ben", "ben", "P nằm"]] },
    canh: { ten: "Giao hội cạnh — đo khoảng cách từ 2 điểm đã biết", truong: [["A", "diem", "Điểm A"], ["B", "diem", "Điểm B"], ["SA", "so", "Khoảng cách S_A = AP (m)"], ["SB", "so", "Khoảng cách S_B = BP (m)"], ["ben", "ben", "P nằm"]] },
    nghich3: { ten: "Giao hội nghịch (Tienstra) — đứng máy tại P, đo góc tới 3 điểm đã biết", truong: [["A", "diem", "Điểm A"], ["B", "diem", "Điểm B"], ["C", "diem", "Điểm C"], ["g1", "goc", "Góc APB (từ hướng A quay thuận chiều kim đồng hồ tới B)"], ["g2", "goc", "Góc BPC (từ hướng B tới C)"]] },
    caoluong: { ten: "Đo cao lượng giác — chênh cao từ góc đứng và khoảng cách", truong: [["loai", "chon", "Khoảng cách đo", [["ngang", "Khoảng cách ngang"], ["nghieng", "Khoảng cách nghiêng"]]], ["S", "so", "Khoảng cách S (m)"], ["V", "goc", "Góc đứng V (+ ngẩng, − cúi)"], ["i", "so", "Chiều cao máy i (m)"], ["l", "so", "Chiều cao gương / mia l (m)"], ["HA", "so", "Độ cao điểm đặt máy H_A (m, không bắt buộc)"], ["k", "so", "Hệ số khúc xạ k (mặc định 0,14)"]] },
    dientich: { ten: "Diện tích theo toạ độ (Gauss) — các điểm ở bảng Kết quả", truong: [] },
    matcat: { ten: "Khối lượng theo mặt cắt (Thông tư 34/2018/TT-BCT)", truong: [["ds", "vung", "Mỗi dòng một mặt cắt: lý trình (m hoặc Km0+020) và diện tích mặt cắt (m²); thêm tên ở đầu dòng nếu muốn"],
      ["tl", "chon", "Tỷ lệ bản đồ thực hiện", [["1000", "1/1000 — mặt cắt cách nhau tối đa 20 m"], ["500", "1/500 — tối đa 10 m"]]], ["dau", "so", "Khối ven rìa ở đầu: chiều dài nằm ngang trung bình h′ (m, không bắt buộc)"], ["cuoi", "so", "Khối ven rìa ở cuối: h′ (m, không bắt buộc)"]] },
    doigoc: { ten: "Đổi đơn vị góc", truong: [["g", "goc", "Góc (độ thập phân hoặc độ phút giây)"]] },
  };
  function dsDiemKq() {
    const kq = S.h.getKq ? S.h.getKq() : null;
    return kq && kq.rows ? kq.rows.slice().sort((a, b) => VN.comparePointNames(a.name, b.name)) : [];
  }
  function veFormBT() {
    const loai = $("tdg-loai").value, cfg = BT[loai], f = $("tdg-form"), rows = dsDiemKq(), nho = S.h.store.get("tdgBT_" + loai, "{}");
    let cu = {}; try { cu = JSON.parse(nho) || {}; } catch (_) { cu = {}; }
    const opt = rows.length ? `<option value="">— lấy từ Kết quả —</option>` + rows.map((r, i) => `<option value="${i}">${e(r.name)}</option>`).join("") : "";
    f.innerHTML = cfg.truong.map(([k, kieu, nhan, ds]) => {
      if (kieu === "diem") return `<fieldset class="tdg-diem" data-k="${k}"><legend>${e(nhan)}</legend>
        ${opt ? `<select data-chon="${k}" aria-label="Chọn điểm ${k} từ bảng Kết quả">${opt}</select>` : ""}
        <label>X (Bắc) <input data-k="${k}X" inputmode="decimal" value="${e(cu[k + "X"] || "")}"></label>
        <label>Y (Đông) <input data-k="${k}Y" inputmode="decimal" value="${e(cu[k + "Y"] || "")}"></label></fieldset>`;
      if (kieu === "ben") return `<label class="tdg-o">${e(nhan)} <select data-k="${k}"><option value="trai" ${cu[k] !== "phai" ? "selected" : ""}>bên trái hướng A → B</option><option value="phai" ${cu[k] === "phai" ? "selected" : ""}>bên phải hướng A → B</option></select></label>`;
      if (kieu === "vung") return `<label class="tdg-o tdg-o-dai">${e(nhan)} <textarea data-k="${k}" rows="6" spellcheck="false" placeholder="MC1  0      125,4\nMC2  20     140,2\nMC3  0+040  96,8">${e(cu[k] || "")}</textarea></label>`;
      if (kieu === "chon") return `<label class="tdg-o">${e(nhan)} <select data-k="${k}">${ds.map(([v, t]) => `<option value="${v}" ${cu[k] === v ? "selected" : ""}>${e(t)}</option>`).join("")}</select></label>`;
      return `<label class="tdg-o">${e(nhan)} <input data-k="${k}" inputmode="decimal" value="${e(cu[k] || (k === "k" ? "0,14" : ""))}" placeholder="${kieu === "goc" ? "vd 125°30'15\" hoặc 125 30 15" : ""}"></label>`;
    }).join("") + (loai === "dientich" ? `<p class="muted small">Lấy các điểm ở bảng Kết quả, nối theo thứ tự tên điểm (như ranh thửa). Hiện có ${rows.length} điểm.</p>` : "");
    f.oninput = () => { const v = {}; f.querySelectorAll("[data-k]").forEach((x) => { if (x.tagName !== "FIELDSET") v[x.dataset.k] = x.value; }); S.h.store.set("tdgBT_" + loai, JSON.stringify(v)); };
    f.onchange = (ev) => {
      const s = ev.target.closest("[data-chon]"); if (!s || s.value === "") { f.oninput(); return; }
      const r = rows[Number(s.value)], k = s.dataset.chon;
      f.querySelector(`[data-k="${k}X"]`).value = String(r.x).replace(".", ",");
      f.querySelector(`[data-k="${k}Y"]`).value = String(r.y).replace(".", ",");
      f.oninput();
    };
    $("tdg-kq").innerHTML = "";
  }
  function giaiBT() {
    const loai = $("tdg-loai").value, f = $("tdg-form"), el = $("tdg-kq");
    const lay = (k) => { const x = f.querySelector(`[data-k="${k}"]`); return x ? x.value : ""; };
    const diem = (k) => [soVao(lay(k + "X")), soVao(lay(k + "Y"))];
    const loi = (s) => { el.innerHTML = `<p class="tdg-loi">⚠ ${e(s)}</p>`; };
    const xy = (p) => `(${tx(p[0], 3)};\\ ${tx(p[1], 3)})`;
    let dong = [], ct = [], nguon = "Ghilani C.D., Wolf P.R., <i>Elementary Surveying: An Introduction to Geomatics</i>, Pearson.", ve = [];
    const kt = (...ps) => ps.every((p) => p.every((v) => isFinite(v)));
    if (loai === "thuan") {
      const A = diem("A"), a = docGoc(lay("a")), Sd = soVao(lay("S"));
      if (!kt(A) || !isFinite(a) || !isFinite(Sd)) return loi("Nhập đủ toạ độ A, phương vị và khoảng cách");
      const r = baiToanThuan(A[0], A[1], a, Sd);
      dong = [["ΔX", soChu(r.dX)], ["ΔY", soChu(r.dY)], ["X_B (Bắc)", `<b>${soChu(r.X)}</b>`], ["Y_B (Đông)", `<b>${soChu(r.Y)}</b>`]];
      ct = [`\\Delta X = S\\cos\\alpha_{AB} = ${tx(Sd, 3)}\\cos ${txGoc(a)} = ${tx(r.dX)}`, `\\Delta Y = S\\sin\\alpha_{AB} = ${tx(Sd, 3)}\\sin ${txGoc(a)} = ${tx(r.dY)}`,
        `X_B = X_A + \\Delta X = ${tx(A[0])} + (${tx(r.dX)}) = ${tx(r.X)}`, `Y_B = Y_A + \\Delta Y = ${tx(A[1])} + (${tx(r.dY)}) = ${tx(r.Y)}`];
      ve = [["A", A], ["B", [r.X, r.Y]]];
    } else if (loai === "nghich") {
      const A = diem("A"), B = diem("B");
      if (!kt(A, B)) return loi("Nhập đủ toạ độ A, B");
      const r = baiToanNghich(A[0], A[1], B[0], B[1]);
      dong = [["ΔX", soChu(r.dX)], ["ΔY", soChu(r.dY)], ["Khoảng cách S_AB", `<b>${soChu(r.S)}</b> m`], ["Phương vị α_AB", `<b>${gocDMS(r.a)}</b> (${soChu(r.a, 6)}°)`], ["Phương vị ngược α_BA", gocDMS(chuanGoc(r.a + 180))]];
      const phan = r.dX >= 0 ? (r.dY >= 0 ? "I: \\alpha = R" : "IV: \\alpha = 360^\\circ - R") : (r.dY >= 0 ? "II: \\alpha = 180^\\circ - R" : "III: \\alpha = 180^\\circ + R");
      ct = [`S_{AB} = \\sqrt{\\Delta X^2 + \\Delta Y^2} = \\sqrt{(${tx(r.dX)})^2 + (${tx(r.dY)})^2} = ${tx(r.S)}`,
        `R = \\operatorname{arctg}\\left|\\frac{\\Delta Y}{\\Delta X}\\right| = ${txGoc(r.r)}`, `\\text{Góc phần tư } ${phan} \\;\\Rightarrow\\; \\alpha_{AB} = ${txGoc(r.a)}`];
      ve = [["A", A], ["B", B]];
    } else if (loai === "goc") {
      const A = diem("A"), B = diem("B"), bA = docGoc(lay("bA")), bB = docGoc(lay("bB")), ben = lay("ben");
      if (!kt(A, B) || !isFinite(bA) || !isFinite(bB)) return loi("Nhập đủ toạ độ A, B và hai góc");
      const r = giaoHoiGoc(A, B, bA, bB, ben);
      if (r.loi) return loi(r.loi);
      const dau = ben === "phai" ? "+" : "-";
      dong = [["S_AB, α_AB", `${soChu(r.SAB)} m · ${gocDMS(r.aAB)}`], ["Góc tại P (γ = 180° − β_A − β_B)", gocDMS(r.gocP)], ["S_AP, S_BP", `${soChu(r.SAP)} · ${soChu(r.SBP)} m`],
        ["X_P (Bắc)", `<b>${soChu(r.X)}</b>`], ["Y_P (Đông)", `<b>${soChu(r.Y)}</b>`], ["Kiểm tra (tính từ B)", `lệch ${soChu(r.lech, 4)} m`]];
      if (r.gocP < 30 || r.gocP > 150) dong.push(["⚠ Đồ hình", `<span class="tdg-canh">Góc tại P = ${gocDMS(r.gocP)} — nên trong khoảng 30°–150° để giao hội chính xác</span>`]);
      ct = [`\\alpha_{AP} = \\alpha_{AB} ${dau} \\beta_A = ${txGoc(r.aAB)} ${dau} ${txGoc(bA)} = ${txGoc(r.aAP)}`,
        `S_{AP} = S_{AB}\\,\\frac{\\sin\\beta_B}{\\sin(\\beta_A+\\beta_B)} = ${tx(r.SAB)}\\cdot\\frac{\\sin ${txGoc(bB)}}{\\sin ${txGoc(bA + bB)}} = ${tx(r.SAP)}`,
        `X_P = X_A + S_{AP}\\cos\\alpha_{AP} = ${tx(r.X)},\\qquad Y_P = Y_A + S_{AP}\\sin\\alpha_{AP} = ${tx(r.Y)}`];
      ve = [["A", A], ["B", B], ["P", [r.X, r.Y]]];
    } else if (loai === "canh") {
      const A = diem("A"), B = diem("B"), SA = soVao(lay("SA")), SB = soVao(lay("SB")), ben = lay("ben");
      if (!kt(A, B) || !isFinite(SA) || !isFinite(SB)) return loi("Nhập đủ toạ độ A, B và hai khoảng cách");
      const r = giaoHoiCanh(A, B, SA, SB, ben);
      if (r.loi) return loi(r.loi);
      const dau = ben === "phai" ? "+" : "-";
      dong = [["S_AB, α_AB", `${soChu(r.SAB)} m · ${gocDMS(r.aAB)}`], ["Góc β_A", gocDMS(r.bA)], ["X_P (Bắc)", `<b>${soChu(r.X)}</b>`], ["Y_P (Đông)", `<b>${soChu(r.Y)}</b>`]];
      ct = [`\\cos\\beta_A = \\frac{S_{AB}^2 + S_A^2 - S_B^2}{2\\,S_{AB}\\,S_A} = \\frac{${tx(r.SAB)}^2 + ${tx(SA)}^2 - ${tx(SB)}^2}{2\\cdot${tx(r.SAB)}\\cdot${tx(SA)}} = ${tx(r.cosBA, 6)}\\;\\Rightarrow\\;\\beta_A = ${txGoc(r.bA)}`,
        `\\alpha_{AP} = \\alpha_{AB} ${dau} \\beta_A = ${txGoc(r.aAP)}`, `X_P = X_A + S_A\\cos\\alpha_{AP} = ${tx(r.X)},\\qquad Y_P = Y_A + S_A\\sin\\alpha_{AP} = ${tx(r.Y)}`];
      ve = [["A", A], ["B", B], ["P", [r.X, r.Y]]];
    } else if (loai === "nghich3") {
      const A = diem("A"), B = diem("B"), C = diem("C"), g1 = docGoc(lay("g1")), g2 = docGoc(lay("g2"));
      if (!kt(A, B, C) || !isFinite(g1) || !isFinite(g2)) return loi("Nhập đủ toạ độ A, B, C và hai góc");
      const r = giaoHoiNghich(A, B, C, g1, g2);
      if (!isFinite(r.X)) return loi("Không giải được — ba điểm thẳng hàng hoặc P nằm trên đường tròn qua A, B, C");
      dong = [["Góc tam giác A, B, C", `${gocDMS(r.gA)} · ${gocDMS(r.gB)} · ${gocDMS(r.gC)}`], ["Góc tại P: α (BPC), β (CPA), γ (APB)", `${gocDMS(r.alp)} · ${gocDMS(r.bet)} · ${gocDMS(r.gam)}`],
        ["K₁, K₂, K₃", `${soChu(r.K1, 5)} · ${soChu(r.K2, 5)} · ${soChu(r.K3, 5)}`], ["X_P (Bắc)", `<b>${soChu(r.X)}</b>`], ["Y_P (Đông)", `<b>${soChu(r.Y)}</b>`]];
      if (r.canhBao) dong.push(["⚠ Đồ hình", `<span class="tdg-canh">P gần đường tròn qua A, B, C (vòng tròn nguy hiểm) — kết quả kém tin cậy, nên chọn điểm khống chế khác</span>`]);
      ct = [`K_1 = \\frac{1}{\\cot A - \\cot\\alpha},\\quad K_2 = \\frac{1}{\\cot B - \\cot\\beta},\\quad K_3 = \\frac{1}{\\cot C - \\cot\\gamma}`,
        `X_P = \\frac{K_1X_A + K_2X_B + K_3X_C}{K_1+K_2+K_3} = ${tx(r.X)},\\qquad Y_P = \\frac{K_1Y_A + K_2Y_B + K_3Y_C}{K_1+K_2+K_3} = ${tx(r.Y)}`];
      nguon = "Tienstra; Porta J.M., Thomas F. (2009), <i>Concise Proof of Tienstra's Formula</i>, Journal of Surveying Engineering 135(4), 170–172." + (r.nguoc ? " Tam giác ABC đi ngược chiều kim đồng hồ: góc đo được đổi chiều trước khi tính." : "");
      ve = [["A", A], ["B", B], ["C", C], ["P", [r.X, r.Y]]];
    } else if (loai === "caoluong") {
      const Sd = soVao(lay("S")), V = docGoc(lay("V")), i = soVao(lay("i")) || 0, l = soVao(lay("l")) || 0, HA = soVao(lay("HA")), k = isFinite(soVao(lay("k"))) ? soVao(lay("k")) : 0.14, kieu = lay("loai");
      if (!isFinite(Sd) || !isFinite(V)) return loi("Nhập khoảng cách và góc đứng");
      const r = doCaoLuongGiac(Sd, V, i, l, kieu, k);
      dong = [["Khoảng cách ngang", `${soChu(r.Sn)} m`], [kieu === "nghieng" ? "S·sin V" : "S·tg V", soChu(r.h0)], ["Hiệu chỉnh độ cong + khúc xạ f", `${soChu(r.f, 4)} m`], ["Chênh cao h", `<b>${soChu(r.dh)}</b> m`]];
      if (isFinite(HA)) dong.push(["Độ cao điểm ngắm H_B = H_A + h", `<b>${soChu(HA + r.dh)}</b> m`]);
      ct = [kieu === "nghieng" ? `h = S\\sin V + i - l + f = ${tx(Sd)}\\sin ${txGoc(V)} + ${tx(i)} - ${tx(l)} + ${tx(r.f, 4)} = ${tx(r.dh)}` : `h = S\\,\\operatorname{tg} V + i - l + f = ${tx(Sd)}\\,\\operatorname{tg} ${txGoc(V)} + ${tx(i)} - ${tx(l)} + ${tx(r.f, 4)} = ${tx(r.dh)}`,
        `f = \\frac{(1-k)\\,S_{\\text{ngang}}^2}{2R} = \\frac{(1-${tx(k, 2)})\\cdot ${tx(r.Sn)}^2}{2\\cdot 6\\,371\\,000} = ${tx(r.f, 4)}\\ \\text{m}`];
      nguon += " R = 6 371 km (bán kính Trái Đất trung bình); k ≈ 0,13–0,14 (hệ số khúc xạ thường dùng).";
    } else if (loai === "dientich") {
      const rs = dsDiemKq();
      if (rs.length < 3) return loi("Cần ít nhất 3 điểm ở bảng Kết quả (chuyển đổi toạ độ trước)");
      const pts = rs.map((r) => [r.x, r.y]), g = dienTichGauss(pts);
      let cv = 0; for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; cv += Math.hypot(q[0] - p[0], q[1] - p[1]); }
      dong = [["Số đỉnh", rs.length], ["2S = Σ Xᵢ(Yᵢ₊₁ − Yᵢ₋₁)", soChu(g.hai, 3)], ["Diện tích S", `<b>${soChu(g.S, 2)}</b> m² (${soChu(g.S / 10000, 4)} ha)`], ["Chu vi", `${soChu(cv, 2)} m`]];
      const vi = pts.slice(0, 6).map((p, k) => `${tx(p[0], 3)}\\,(${tx(pts[(k + 1) % pts.length][1], 3)} - ${tx(pts[(k - 1 + pts.length) % pts.length][1], 3)})`).join(" + ");
      ct = [`2S = \\sum_{i=1}^{n} X_i\\,(Y_{i+1} - Y_{i-1}),\\qquad S = \\tfrac12\\lvert 2S\\rvert`, `2S = ${vi}${pts.length > 6 ? " + \\dots" : ""} = ${tx(g.hai, 3)}`];
      ve = rs.map((r) => [r.name, [r.x, r.y]]);
    } else if (loai === "matcat") {
      const ds = [], loiDong = [];
      String(lay("ds")).split(/\r?\n/).forEach((d, i) => {
        const p = d.trim().split(/[\s;\t]+/).filter(Boolean);
        if (!p.length) return;
        const S2 = soVao(p[p.length - 1]), l = p.length >= 2 ? docLyTrinh(p[p.length - 2]) : NaN;
        if (!isFinite(S2) || !isFinite(l)) { loiDong.push(i + 1); return; }
        ds.push({ t: p.length >= 3 ? p.slice(0, -2).join(" ") : "", l, S: S2 });
      });
      if (loiDong.length) return loi(`Không đọc được dòng ${loiDong.join(", ")} — mỗi dòng: [tên] lý trình diện tích`);
      if (ds.length < 2) return loi("Cần ít nhất 2 mặt cắt");
      const r = khoiLuongMatCat(ds, { dau: soVao(lay("dau")), cuoi: soVao(lay("cuoi")) }), toiDa = lay("tl") === "500" ? 10 : 20;
      const ten = (x, l) => (x ? e(x) + " " : "") + soChu(l, 2).replace(/,00$/, "");
      const qua = r.doan.filter((d) => d.h > toiDa + 1e-9);
      dong = r.doan.map((d) => [`${ten(d.t1, d.l1)} → ${ten(d.t2, d.l2)} (h = ${soChu(d.h, 2)} m)`,
        `${soChu(d.S1, 2)} / ${soChu(d.S2, 2)} m² · tỷ số ${soChu(d.ti, 3)} · ${d.ct === "chop" ? "công thức chóp cụt" : "trung bình hai mặt cắt"} → <b>${soChu(d.V, 2)}</b> m³`, d.h > toiDa + 1e-9 ? "tdg-canh-dong" : ""]);
      for (const v of r.ven) dong.push([`Khối ven rìa ${v.o} (h′ = ${soChu(v.h, 2)} m)`, `S = ${soChu(v.S, 2)} m² → <b>${soChu(v.V, 2)}</b> m³`]);
      dong.push(["Tổng khối lượng", `<b>${soChu(r.V, 2)}</b> m³`, "tdg-dao"]);
      if (qua.length) dong.push(["⚠ Khoảng cách mặt cắt", `<span class="tdg-canh">${qua.length} khoảng dài hơn ${toiDa} m — Điều 12 khoản 1 quy định tối đa ${toiDa} m với bản đồ 1/${lay("tl")}</span>`]);
      ct = [`\\frac{S_{\\text{nhỏ}}}{S_{\\text{lớn}}} \\le \\tfrac23:\\quad V = \\frac{h}{3}\\left(S_1 + S_2 + \\sqrt{S_1 S_2}\\right)`, `\\frac{S_{\\text{nhỏ}}}{S_{\\text{lớn}}} > \\tfrac23:\\quad V = \\frac{h}{2}\\,(S_1 + S_2)`, `\\text{Khối ven rìa (chóp, nêm): } V = \\frac{h'}{3}\\,S`];
      const d0 = r.doan[0];
      ct.push(d0.ct === "chop" ? `V_1 = \\frac{${tx(d0.h, 2)}}{3}\\left(${tx(d0.S1, 2)} + ${tx(d0.S2, 2)} + \\sqrt{${tx(d0.S1, 2)}\\cdot${tx(d0.S2, 2)}}\\right) = ${tx(d0.V, 2)}\\ \\text{m}^3`
        : `V_1 = \\frac{${tx(d0.h, 2)}}{2}\\,(${tx(d0.S1, 2)} + ${tx(d0.S2, 2)}) = ${tx(d0.V, 2)}\\ \\text{m}^3`);
      ct.push(`V = \\sum V_i = ${tx(r.V, 2)}\\ \\text{m}^3`);
      nguon = "Thông tư 34/2018/TT-BCT ngày 11/10/2018 của Bộ Công Thương, Điều 12 khoản 1 (phương pháp mặt cắt thẳng đứng song song). Diện tích mặt cắt tính từ bản vẽ mặt cắt (CAD) hoặc mục Diện tích theo toạ độ.";
    } else if (loai === "doigoc") {
      const g = docGoc(lay("g"));
      if (!isFinite(g)) return loi("Nhập góc, vd 125°30'15\" hoặc 125.5042");
      dong = [["Độ phút giây", `<b>${gocDMS(g, 2)}</b>`], ["Độ thập phân", soChu(g, 8) + "°"], ["Radian", soChu(g * RAD, 9)], ["Grad (gon)", soChu((g * 400) / 360, 6)]];
      ct = [`${txGoc(g)} = ${tx(g, 8)}^\\circ = ${tx(g, 8)}\\cdot\\frac{\\pi}{180} = ${tx(g * RAD, 9)}\\ \\text{rad}`];
    }
    el.innerHTML = `<h3>${e(BT[loai].ten)}</h3>` + bang(dong) +
      (ve.length && ve.length <= 60 ? `<div class="tdg-nut"><button type="button" class="btn small" data-bt-act="ve">📍 Hiện trên bản đồ</button>${ve.some((p) => p[0] === "P" || p[0] === "B") && loai !== "nghich" && loai !== "dientich" ? `<button type="button" class="btn small" data-bt-act="nhap">➕ Đưa điểm mới vào ô nhập toạ độ</button>` : ""}</div>` : "") +
      `<details class="tdg-ct-hop" open><summary>Công thức và số thay vào</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}<p class="muted small">Toạ độ phẳng VN-2000: X hướng Bắc, Y hướng Đông; phương vị tính từ hướng Bắc theo chiều kim đồng hồ. Nguồn công thức: ${nguon}</p></details>`;
    veCongThuc(el);
    cuonToiKq();
    el.onclick = (ev) => {
      const b = ev.target.closest("[data-bt-act]"); if (!b) return;
      const lon0 = S.h.getLon0 ? S.h.getLon0() : 106.25;
      if (b.dataset.btAct === "ve") { veDiemBT(ve, lon0, loai === "dientich"); cuonToiBanDo(); }
      else {
        const moi = ve.filter((p) => p[0] === "P" || (loai === "thuan" && p[0] === "B"));
        const ta = document.getElementById("coords"); if (!ta) return;
        const chu = moi.map(([t, [x, y]]) => `${t} ${x.toFixed(3)} ${y.toFixed(3)}`).join("\n");
        ta.value = (ta.value.trim() ? ta.value.trim() + "\n" : "") + chu;
        S.h.toast(`Đã thêm vào ô nhập toạ độ (chiều VN-2000 → WGS84, KTT ${lon0}°) — bấm Chuyển đổi`);
        if (VN.moMuc) VN.moMuc("nhap");
      }
    };
  }
  function veDiemBT(ve, lon0, vung) {
    const m = S.map, f = ve.map(([t, [x, y]]) => { const [la, lo] = VN.vn2000ToWgs84(x, y, 0, lon0); return { type: "Feature", properties: { t }, geometry: { type: "Point", coordinates: [lo, la] } }; });
    const line = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: f.map((x) => x.geometry.coordinates).concat(vung ? [f[0].geometry.coordinates] : []) } };
    const gj = { type: "FeatureCollection", features: f.concat(line) };
    if (m.getSource("tdg-bt")) m.getSource("tdg-bt").setData(gj);
    else {
      m.addSource("tdg-bt", { type: "geojson", data: gj });
      m.addLayer({ id: "tdg-bt-duong", type: "line", source: "tdg-bt", filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": "#7b1fa2", "line-width": 2, "line-dasharray": [2, 1] } });
      m.addLayer({ id: "tdg-bt-diem", type: "circle", source: "tdg-bt", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 6, "circle-color": "#7b1fa2", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
    }
    for (const mk of S.nhan || []) mk.remove();
    S.nhan = f.map((x) => { const el = document.createElement("div"); el.className = "tdg-nhan"; el.textContent = x.properties.t; return new root.maplibregl.Marker({ element: el, anchor: "left", offset: [8, 0] }).setLngLat(x.geometry.coordinates).addTo(m); });
    const xs = f.map((x) => x.geometry.coordinates[0]), ys = f.map((x) => x.geometry.coordinates[1]);
    m.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 60, maxZoom: 19 });
  }

  // điện thoại: kết quả nằm dưới form → cuộn tới cho thấy ngay
  function cuonToiKq() {
    if (!(root.matchMedia && root.matchMedia("(max-width: 820px)").matches)) return;
    const k = $("tdg-kq"); if (k && k.firstElementChild) k.firstElementChild.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // điện thoại: bản đồ nằm trên bảng điều khiển → cuộn lên cho thấy bản đồ (vẽ vùng, xem kết quả)
  function cuonToiBanDo() {
    if (!(root.matchMedia && root.matchMedia("(max-width: 820px)").matches)) return;
    const w = S.map.getContainer().closest(".map-wrap") || S.map.getContainer();
    const r = w.getBoundingClientRect();
    if (r.top < -40 || r.top > root.innerHeight - 120) w.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ======================================================================= khởi tạo
  function chonTab(t) {
    S.tab = t; S.h.store.set("tdgTab", t);
    document.querySelectorAll("#tdg-card [data-tdg]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tdg === t)));
    for (const k of ["kl", "hai", "bt"]) $("tdg-" + k).hidden = k !== t;
    $("tdg-qd").hidden = t === "bt";
    $("tdg-kq").innerHTML = "";
    lamMoiDs();
    if (t === "bt") veFormBT();
  }
  function lamMoiDs() {
    if (!$("tdg-card")) return;
    luaChonDem($("tdg-dem")); luaChonDem($("tdg-truoc")); luaChonDem($("tdg-sau"));
    const ds = dsDem();
    if (ds.length > 1 && $("tdg-sau").value === $("tdg-truoc").value) $("tdg-sau").value = ds[ds.length - 1].id;
    luaChonVung($("tdg-vung")); luaChonVung($("tdg-vung2"), true);
    capNhatMuc($("tdg-dem"), $("tdg-vung"), $("tdg-muc"));
    capNhatMuc($("tdg-truoc"), $("tdg-vung2"), $("tdg-muc2"), true);
    $("tdg-z0-o").hidden = $("tdg-chuan").value !== "co";
    const co = ds.length > 0;
    $("tdg-chua-dem").hidden = co;
  }
  function init(map, helpers) {
    S.map = map; S.h = helpers || {};
    if (!$("tdg-card")) return;
    $("tdg-card").addEventListener("click", (ev) => { const b = ev.target.closest("[data-tdg]"); if (b) chonTab(b.dataset.tdg); });
    $("tdg-chuan").value = S.h.store.get("tdgChuan", "phang");
    $("tdg-z0").value = S.h.store.get("tdgZ0", "");
    $("tdg-chuan").addEventListener("change", () => { $("tdg-z0-o").hidden = $("tdg-chuan").value !== "co"; });
    for (const id of ["tdg-dem", "tdg-vung"]) $(id).addEventListener("change", () => capNhatMuc($("tdg-dem"), $("tdg-vung"), $("tdg-muc")));
    for (const id of ["tdg-truoc", "tdg-sau", "tdg-vung2"]) $(id).addEventListener("change", () => capNhatMuc($("tdg-truoc"), $("tdg-vung2"), $("tdg-muc2"), true));
    $("tdg-tinh").addEventListener("click", () => chayKhoiLuong(false));
    $("tdg-tinh2").addEventListener("click", () => chayKhoiLuong(true));
    for (const [id, sel] of [["tdg-ve", "tdg-vung"], ["tdg-ve2", "tdg-vung2"]]) $(id).addEventListener("click", () => {
      if (!VN.hinhVeBatDau) return;
      S.choVung = { sel, truoc: new Set((VN.hinhVeDs ? VN.hinhVeDs() : []).map((h) => h.id)) };
      VN.hinhVeBatDau("vung");
      cuonToiBanDo();
      S.h.toast("Chạm / bấm lên bản đồ để vẽ vùng tính, bấm ✓ Xong khi xong");
    });
    $("tdg-loai").addEventListener("change", () => { S.h.store.set("tdgLoai", $("tdg-loai").value); veFormBT(); });
    $("tdg-loai").value = S.h.store.get("tdgLoai", "nghich");
    $("tdg-giai").addEventListener("click", giaiBT);
    $("tdg-sh").value = S.h.store.get("tdgSh", "0.25");
    $("tdg-sh-tu").value = S.h.store.get("tdgShTu", "");
    $("tdg-d").value = S.h.store.get("tdgD", "");
    $("tdg-knr").value = S.h.store.get("tdgKnr", "");
    const shTu = () => { $("tdg-sh-tu").hidden = $("tdg-sh").value !== "tu"; };
    $("tdg-sh").addEventListener("change", shTu); shTu();
    // vẽ xong vùng mới (bấm ⬠ Vẽ vùng ở đây) → chọn sẵn vùng đó
    document.addEventListener("vn-hinhve", () => {
      lamMoiDs();
      const c = S.choVung; if (!c) return;
      const moi = (VN.hinhVeDs ? VN.hinhVeDs() : []).filter((h) => h.loai === "vung" && !c.truoc.has(h.id)).pop();
      if (!moi) return;
      S.choVung = null;
      const sel = $(c.sel); sel.value = "hv:" + moi.id;
      if (c.sel === "tdg-vung") capNhatMuc($("tdg-dem"), sel, $("tdg-muc")); else capNhatMuc($("tdg-truoc"), sel, $("tdg-muc2"), true);
    });
    // mục được mở / DEM thêm bớt → làm mới danh sách; công thức nạp KaTeX khi cần
    new MutationObserver(() => { if (!$("tdg-card").classList.contains("nhom-an")) lamMoiDs(); }).observe($("tdg-card"), { attributes: true, attributeFilter: ["class"] });
    const ds = $("lf-ds"); if (ds) new MutationObserver(lamMoiDs).observe(ds, { childList: true });
    chonTab(S.h.store.get("tdgTab", "kl"));
  }

  Object.assign(VN, { tracDiaInit: init,
    tdgDocGoc: docGoc, tdgGocDMS: gocDMS, tdgPhuongVi: phuongVi, tdgThuan: baiToanThuan, tdgNghich: baiToanNghich, tdgGiaoHoiGoc: giaoHoiGoc,
    tdgGiaoHoiCanh: giaoHoiCanh, tdgGiaoHoiNghich: giaoHoiNghich, tdgDoCao: doCaoLuongGiac, tdgGauss: dienTichGauss, tdgMatPhang: matPhang,
    tdgQuetHang: quetHang, tdgQuetO: quetO, tdgDocLyTrinh: docLyTrinh, tdgSongTuyen: songTuyen, tdgMatCat: khoiLuongMatCat, tdgSaiSoKhoi: saiSoKhoi, tdgKhoiTao: khoiTao, tdgTx: tx, tdgTinhKhoiLuong: tinhKhoiLuong, tdgHeDem: heDem });
})(typeof window !== "undefined" ? window : globalThis);
