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
  // cach: "tt34" (mặc định, theo tỷ số diện tích) · "lt" công thức lăng trụ V = D/6·(A₁ + 4M + A₂) cho từng bộ 3 mặt cắt cách đều
  // (mặt cắt ngang — Chuyên đề 1, Trần Trung Anh 2024) · "tb" trung bình hai mặt cắt
  function khoiLuongMatCat(ds, ven, cach = "tt34") {
    const mc = ds.filter((p) => isFinite(p.l) && isFinite(p.S) && p.S >= 0).sort((a, b) => a.l - b.l);
    const doan = [];
    let V = 0;
    for (let i = 0; i + 1 < mc.length;) {
      if (cach === "lt" && i + 2 < mc.length) {
        const a = mc[i], m = mc[i + 1], b = mc[i + 2], h1 = m.l - a.l, h2 = b.l - m.l;
        if (h1 > 0 && Math.abs(h1 - h2) <= 0.005 + 1e-6 * (h1 + h2)) {
          const D = b.l - a.l, v = (D / 6) * (a.S + 4 * m.S + b.S);
          doan.push({ t1: a.t, t2: b.t, tg: m.t, l1: a.l, l2: b.l, lg: m.l, h: D, S1: a.S, S2: b.S, M: m.S, ct: "lt", V: v });
          V += v; i += 2; continue;
        }
      }
      const a = mc[i], b = mc[i + 1], h = b.l - a.l, lon = Math.max(a.S, b.S), nho = Math.min(a.S, b.S);
      const ti = lon > 0 ? nho / lon : 1, chop = cach !== "tb" && ti <= 2 / 3;
      const v = chop ? (h / 3) * (a.S + b.S + Math.sqrt(a.S * b.S)) : (h / 2) * (a.S + b.S);
      doan.push({ t1: a.t, t2: b.t, l1: a.l, l2: b.l, h, S1: a.S, S2: b.S, ti, ct: chop ? "chop" : "tb", V: v });
      V += v; i += 1;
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
  function khoiTao(hist) {
    const a = { n: 0, trong: 0, co: 0, dao: 0, dap: 0, nDao: 0, nDap: 0, nKhong: 0, sumZ: 0, zMin: Infinity, zMax: -Infinity, dMin: Infinity, dMax: -Infinity };
    if (hist) { a.hc = new Uint32Array(2 * 200000 + 1); a.hs = new Float64Array(2 * 200000 + 1); }   // Δz theo ô 1 cm, ±2000 m
    return a;
  }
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
          if (acc.hc) {
            if (d === 0) acc.nKhong++;
            else { let b = Math.floor(d * 100) + 200000; if (b < 0) b = 0; else if (b > 400000) b = 400000; acc.hc[b]++; acc.hs[b] += d; }
          }
          if (xem) xem(ox + i, oy + j, d, z);
        }
      }
    }
    return acc;
  }

  // ======================================================================= phân cấp, đồng mức, đọc điểm đo (hàm thuần)
  // Biểu đồ tần suất Δz theo ô 1 cm (±2000 m) — để chia vùng đào / đắp theo cấp chiều cao và tính khối lượng từng cấp đúng tới ô DEM
  const HB = 100, HOFF = 200000, HN = 2 * HOFF + 1;
  const BUOC = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500];
  // bước phân cấp "đẹp" để có ≤ so cấp mỗi phía
  function buocTuDong(m, so = 6) { m = Math.abs(m); for (const b of BUOC) if (m / b <= so) return b; return 1000; }
  // các cấp đào (Δz ∈ [k·b, (k+1)·b)) và đắp (Δz ∈ [−(k+1)·b, −k·b)); cấp cuối mỗi phía để mở
  function phanCap(acc, buoc, a, so = 6) {
    const B = Math.max(1, Math.round(buoc * HB)), out = { buoc, dao: [], dap: [] };
    if (!acc.hc) return out;
    const nDao = acc.dMax > 0 ? Math.max(1, Math.min(so, Math.ceil(acc.dMax / buoc))) : 0;
    const nDap = acc.dMin < 0 ? Math.max(1, Math.min(so, Math.ceil(-acc.dMin / buoc))) : 0;
    for (let k = 0; k < nDao; k++) {
      const lo = HOFF + k * B, cuoi = k === nDao - 1, hi = cuoi ? HN : HOFF + (k + 1) * B;
      let n = 0, s = 0;
      for (let i = lo; i < hi; i++) { n += acc.hc[i]; s += acc.hs[i]; }
      out.dao.push({ k, tu: k * buoc, den: cuoi && acc.dMax > (k + 1) * buoc ? Infinity : (k + 1) * buoc, n, S: n * a, V: s * a });
    }
    for (let k = 0; k < nDap; k++) {
      const hi = HOFF - k * B, cuoi = k === nDap - 1, lo = cuoi ? 0 : HOFF - (k + 1) * B;
      let n = 0, s = 0;
      for (let i = lo; i < hi; i++) { n += acc.hc[i]; s -= acc.hs[i]; }
      out.dap.push({ k, tu: k * buoc, den: cuoi && -acc.dMin > (k + 1) * buoc ? Infinity : (k + 1) * buoc, n, S: n * a, V: s * a });
    }
    return out;
  }
  // Phương pháp đường đồng mức (Chuyên đề 1, Trần Trung Anh 2024, mục 1.3.4): lớp cách đều h, S_i = diện tích phần Δz ≥ i·h,
  // V = h·((S₀ + Sₙ)/2 + S₁ + … + Sₙ₋₁) + phần đỉnh trên mức cuối coi như hình chóp Sₙ·(Δz_max − n·h)/3
  function theTichDongMuc(acc, h, a) {
    const B = Math.max(1, Math.round(h * HB));
    const mot = (phia) => {
      const m = phia > 0 ? acc.dMax : -acc.dMin;
      if (!(m > 0) || !acc.hc) return { V: 0, n: 0, S: [] };
      const n = Math.floor(m / h), S = [];
      for (let i = 0; i <= n; i++) {
        let c = 0;
        if (phia > 0) for (let j = HOFF + i * B; j < HN; j++) c += acc.hc[j];
        else for (let j = 0; j < HOFF - i * B; j++) c += acc.hc[j];
        S.push(c * a);
      }
      let V = 0;
      for (let i = 0; i < n; i++) V += (h * (S[i] + S[i + 1])) / 2;
      V += (S[n] * (m - n * h)) / 3;
      return { V, n, S };
    };
    return { h, dao: mot(1), dap: mot(-1) };
  }
  // Đường đồng mức trên lưới g (w × h, NaN = trống; ô (i, j) có tâm (i + 0,5; j + 0,5)) — marching squares, nối thành đường gấp khúc
  function dongMuc(g, w, h, lv) {
    const segs = [], key = [];
    const at = (i, j) => g[j * w + i];
    const p = (i1, j1, v1, i2, j2, v2) => { const t = (lv - v1) / (v2 - v1); return [i1 + 0.5 + t * (i2 - i1), j1 + 0.5 + t * (j2 - j1)]; };
    for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      if (a !== a || b !== b || c !== c || d !== d) continue;
      const m = (a >= lv ? 8 : 0) | (b >= lv ? 4 : 0) | (c >= lv ? 2 : 0) | (d >= lv ? 1 : 0);
      if (m === 0 || m === 15) continue;
      // cạnh: 0 trên (a-b), 1 phải (b-c), 2 dưới (d-c), 3 trái (a-d) — khoá cạnh duy nhất trong lưới
      const E = [() => p(i, j, a, i + 1, j, b), () => p(i + 1, j, b, i + 1, j + 1, c), () => p(i, j + 1, d, i + 1, j + 1, c), () => p(i, j, a, i, j + 1, d)];
      const K = [2 * (j * w + i), 2 * (j * w + i + 1) + 1, 2 * ((j + 1) * w + i), 2 * (j * w + i) + 1];
      const doan = (e1, e2) => { segs.push([E[e1](), E[e2]()]); key.push([K[e1], K[e2]]); };
      const tb = (a + b + c + d) / 4 >= lv;
      switch (m) {
        case 1: case 14: doan(2, 3); break;
        case 2: case 13: doan(1, 2); break;
        case 3: case 12: doan(1, 3); break;
        case 4: case 11: doan(0, 1); break;
        case 6: case 9: doan(0, 2); break;
        case 7: case 8: doan(0, 3); break;
        // điểm yên ngựa: tâm ô (trung bình 4 góc) quyết định hai góc nào bị tách riêng
        case 5: if (tb) { doan(0, 3); doan(1, 2); } else { doan(0, 1); doan(2, 3); } break;
        case 10: if (tb) { doan(0, 1); doan(2, 3); } else { doan(0, 3); doan(1, 2); } break;
      }
    }
    // nối các đoạn có chung điểm cạnh
    const ke = new Map();
    key.forEach(([k1, k2], s) => { for (const k of [k1, k2]) { if (!ke.has(k)) ke.set(k, []); ke.get(k).push(s); } });
    const da = new Uint8Array(segs.length), out = [];
    const tiep = (k, bo) => { for (const s of ke.get(k) || []) if (!da[s] && s !== bo) return s; return -1; };
    for (let s0 = 0; s0 < segs.length; s0++) {
      if (da[s0]) continue;
      da[s0] = 1;
      const line = [segs[s0][0], segs[s0][1]];
      let k = key[s0][1], s = tiep(k, s0);
      while (s >= 0) { da[s] = 1; const xuoi = key[s][0] === k; line.push(xuoi ? segs[s][1] : segs[s][0]); k = xuoi ? key[s][1] : key[s][0]; s = tiep(k, s); }
      k = key[s0][0]; s = tiep(k, s0);
      while (s >= 0) { da[s] = 1; const xuoi = key[s][0] === k; line.unshift(xuoi ? segs[s][1] : segs[s][0]); k = xuoi ? key[s][1] : key[s][0]; s = tiep(k, s); }
      out.push(line);
    }
    return out;
  }
  // ===================== tự nhận vùng tính khối lượng (mặt nạ trên lưới → làm sạch → lần ranh) =====================
  // khoảng cách 1 chiều tới "nguồn" (f = 0 ở nguồn, 1e20 nơi khác) — đường bao dưới các parabol (Felzenszwalb & Huttenlocher, 2012)
  function kc1(f, n, out, v, z) {
    let k = -1;
    for (let q = 0; q < n; q++) {
      if (f[q] >= 1e20) continue;
      for (;;) {
        if (k < 0) { k = 0; v[0] = q; z[0] = -Infinity; z[1] = Infinity; break; }
        const s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
        if (s <= z[k]) { k--; continue; }
        k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; break;
      }
    }
    if (k < 0) { out.fill(1e20, 0, n); return; }
    for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; out[q] = (q - v[j]) * (q - v[j]) + f[v[j]]; }
  }
  // bình phương khoảng cách Euclid (đơn vị ô) từ mỗi ô tới ô có M = 1 gần nhất
  function kcO2(M, W, H) {
    const n = Math.max(W, H), f = new Float64Array(n), o = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), D = new Float64Array(W * H);
    for (let i = 0; i < W; i++) { for (let j = 0; j < H; j++) f[j] = M[j * W + i] ? 0 : 1e20; kc1(f, H, o, v, z); for (let j = 0; j < H; j++) D[j * W + i] = o[j]; }
    for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) f[i] = D[j * W + i]; kc1(f, W, o, v, z); for (let i = 0; i < W; i++) D[j * W + i] = o[i]; }
    return D;
  }
  // nở (r ô) / co (r ô; ngoài lưới coi là trống)
  function noO(M, W, H, r) { const D = kcO2(M, W, H), r2 = r * r + 1e-9, out = new Uint8Array(W * H); for (let k = 0; k < D.length; k++) out[k] = D[k] <= r2 ? 1 : 0; return out; }
  function coO(M, W, H, r) {
    const p = Math.ceil(r) + 1, W2 = W + 2 * p, H2 = H + 2 * p, N = new Uint8Array(W2 * H2).fill(1);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) N[(j + p) * W2 + i + p] = M[j * W + i] ? 0 : 1;
    const D = kcO2(N, W2, H2), r2 = r * r + 1e-9, out = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) out[j * W + i] = D[(j + p) * W2 + i + p] > r2 ? 1 : 0;
    return out;
  }
  // gán nhãn vùng liền (8 hướng cho ô có, 4 hướng cho ô trống) → {nhan Int32Array (0 = không), so, dt [số ô], cham [chạm mép lưới]}
  function ganNhan(M, W, H, tam) {
    const nhan = new Int32Array(W * H), q = new Int32Array(W * H), dt = [0], cham = [false];
    let so = 0;
    for (let k0 = 0; k0 < W * H; k0++) {
      if (!M[k0] || nhan[k0]) continue;
      so++; let dau = 0, cuoi = 0, n = 0, mep = false;
      nhan[k0] = so; q[cuoi++] = k0;
      while (dau < cuoi) {
        const k = q[dau++], i = k % W, j = (k / W) | 0; n++;
        if (i === 0 || j === 0 || i === W - 1 || j === H - 1) mep = true;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if ((!di && !dj) || (!tam && di && dj)) continue;
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
          const kk = jj * W + ii; if (M[kk] && !nhan[kk]) { nhan[kk] = so; q[cuoi++] = kk; }
        }
      }
      dt.push(n); cham.push(mep);
    }
    return { nhan, so, dt, cham };
  }
  // lấp lỗ: vùng trống (4 hướng) không chạm mép lưới
  function lapLo(M, W, H) {
    const T = new Uint8Array(W * H); for (let k = 0; k < T.length; k++) T[k] = M[k] ? 0 : 1;
    const g = ganNhan(T, W, H, false), out = M.slice();
    for (let k = 0; k < T.length; k++) if (T[k] && !g.cham[g.nhan[k]]) out[k] = 1;
    return out;
  }
  // rút gọn đường gấp khúc (Douglas–Peucker), giữ hai đầu
  function rutGonDP(pts, tol) {
    if (pts.length < 3) return pts.slice();
    const giu = new Uint8Array(pts.length); giu[0] = giu[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay);
      let dm = -1, im = -1;
      for (let i = a + 1; i < b; i++) {
        const [x, y] = pts[i], d = L > 0 ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L : Math.hypot(x - ax, y - ay);
        if (d > dm) { dm = d; im = i; }
      }
      if (dm > tol) { giu[im] = 1; st.push([a, im], [im, b]); }
    }
    return pts.filter((_, i) => giu[i]);
  }
  // vòng khép kín: tách tại điểm xa điểm đầu nhất rồi rút gọn hai nửa
  function rutGonVong(r, tol) {
    if (r.length < 5) return r;
    let im = 0, dm = -1; for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > dm) { dm = d; im = i; } }
    const a = rutGonDP(r.slice(0, im + 1), tol), b = rutGonDP(r.slice(im).concat([r[0]]), tol);
    return a.concat(b.slice(1, -1));
  }
  // mặt nền phẳng / nghiêng đều: bình phương nhỏ nhất qua ô viền vùng có dữ liệu (mép khu đo thường nằm trên mặt nền), rồi trọng số
  // Tukey (c = 4,685·σ, σ = 1,4826·MAD) trên toàn bộ ô — đống, hố chiếm tới quá nửa vùng vẫn không kéo lệch mặt nền
  function matNenBenVung(z, V, W, H) {
    const vien = [], tat = [], buoc = Math.max(1, Math.floor(Math.sqrt((W * H) / 60000)));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i; if (!V[k]) continue;
      const mep = i === 0 || j === 0 || i === W - 1 || j === H - 1 || !V[k - 1] || !V[k + 1] || !V[k - W] || !V[k + W];
      if (mep) vien.push([i, j, z[k]]);
      if (i % buoc === 0 && j % buoc === 0) tat.push([i, j, z[k]]);
    }
    let p = matPhang(vien.length >= 10 ? (vien.length > 20000 ? vien.filter((_, t) => t % Math.ceil(vien.length / 20000) === 0) : vien) : tat);
    if (!p) return null;
    const du = (q) => q[2] - (p.a0 + p.a1 * (q[0] - p.xc) + p.a2 * (q[1] - p.yc));
    let sig = 0;
    for (let lan = 0; lan < 12; lan++) {
      const r = tat.map((q) => Math.abs(du(q))).sort((a, b) => a - b);
      sig = Math.max(1.4826 * r[r.length >> 1], 1e-4);
      const c = 4.685 * sig;
      let sw = 0, sx = 0, sy = 0, sz = 0;
      const w = tat.map((q) => { const u = du(q) / c; return Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0; });
      tat.forEach((q, t) => { sw += w[t]; sx += w[t] * q[0]; sy += w[t] * q[1]; sz += w[t] * q[2]; });
      if (sw < 3) break;
      const xc = sx / sw, yc = sy / sw, zc = sz / sw;
      let a = 0, b = 0, c2 = 0, d = 0, e2 = 0;
      tat.forEach((q, t) => { const x = q[0] - xc, y = q[1] - yc, zz = q[2] - zc; a += w[t] * x * x; b += w[t] * y * y; c2 += w[t] * x * y; d += w[t] * x * zz; e2 += w[t] * y * zz; });
      const det = a * b - c2 * c2;
      const moi = Math.abs(det) > 1e-12 ? { a0: zc, a1: (d * b - e2 * c2) / det, a2: (e2 * a - d * c2) / det, xc, yc } : { a0: zc, a1: 0, a2: 0, xc, yc };
      const doi = Math.abs(moi.a0 - p.a0) + Math.abs(moi.a1 - p.a1) * W + Math.abs(moi.a2 - p.a2) * H;
      p = Object.assign(p, moi);
      if (doi < 1e-6) break;
    }
    return { tai: (i, j) => p.a0 + p.a1 * (i - p.xc) + p.a2 * (j - p.yc), sig, p };
  }
  // o: {W, H, g (m), E0, N0 (ô (i, j) có tâm E = E0 + (i + ½)g, N = N0 − (j + ½)g), z1 (hiện trạng / DEM, NaN = không có dữ liệu),
  //     z2 (tham chiếu, null), kieu "thaydoi" | "khoi" | "chung", nguong (m, NaN = tự động), le (m, NaN = tự động), sMin (m², NaN = tự động), kcDiem (m)}
  // → {vung: [{en: [[E, N]…], S, so}], nguong, sig, lech, le, sMin, nen}
  function tuNhanVung(o) {
    const { W, H, g, E0, N0, z1, z2 } = o, n = W * H;
    const V = new Uint8Array(n);
    for (let k = 0; k < n; k++) V[k] = z1[k] === z1[k] && (!z2 || z2[k] === z2[k]) ? 1 : 0;
    let nV = 0; for (let k = 0; k < n; k++) nV += V[k];
    if (nV < 9) throw new Error(z2 ? "Hai bề mặt gần như không có phần chung" : "Bề mặt không có dữ liệu trong khung xét");
    const kieu = o.kieu || (z2 ? "thaydoi" : "khoi"), M = new Uint8Array(n), kq = { kieu };
    if (kieu === "chung") M.set(V);
    else {
      const d = new Float64Array(n); d.fill(NaN);
      if (kieu === "thaydoi") {
        if (!z2) throw new Error("Vùng thay đổi cần bề mặt tham chiếu (lần đo trước)");
        for (let k = 0; k < n; k++) if (V[k]) d[k] = z1[k] - z2[k];
      } else {
        const nen = matNenBenVung(z1, V, W, H);
        if (!nen) throw new Error("Không dựng được mặt nền");
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (V[k]) d[k] = z1[k] - nen.tai(i, j); }
        const p = nen.p;   // mặt nền theo toạ độ ô → hệ số theo m (z = c0 + cE·E + cN·N)
        kq.nen = { cE: p.a1 / g, cN: -p.a2 / g, c0: p.a0 - (p.a1 / g) * (E0 + (p.xc + 0.5) * g) + (p.a2 / g) * (N0 - (p.yc + 0.5) * g) };
      }
      // lệch hệ thống + nhiễu: lấy ở phần gần 0 (vùng không đổi), σ = 1,4826·MAD
      const vs = []; for (let k = 0; k < n; k++) if (d[k] === d[k]) vs.push(d[k]);
      vs.sort((a, b) => a - b);
      const gan = vs.filter((x) => Math.abs(x) < 1), mau = gan.length >= 0.1 * vs.length ? gan : vs;
      const m0 = kieu === "thaydoi" ? mau[mau.length >> 1] : 0;
      const ad = mau.map((x) => Math.abs(x - m0)).sort((a, b) => a - b), sig = 1.4826 * ad[ad.length >> 1];
      const t = o.nguong > 0 ? o.nguong : Math.min(Math.max(3 * sig, 0.05), 2);
      for (let k = 0; k < n; k++) M[k] = d[k] === d[k] && Math.abs(d[k] - m0) > t ? 1 : 0;
      Object.assign(kq, { nguong: t, sig, lech: m0, tuDongNguong: !(o.nguong > 0) });
    }
    // làm sạch: mở (bỏ ô lẻ, gai mảnh) → đóng 2 ô (lấp khe) → bỏ cụm nhỏ → lấp lỗ
    let A = kieu === "chung" ? M : noO(coO(M, W, H, 1), W, H, 1);
    A = coO(noO(A, W, H, 2), W, H, 2);
    for (let k = 0; k < n; k++) A[k] &= V[k];
    let lb = ganNhan(A, W, H, true);
    const lon = Math.max(0, ...lb.dt.slice(1));
    const sMin = o.sMin > 0 ? o.sMin : Math.max(25 * g * g, 0.01 * lon * g * g);
    const giu = lb.dt.map((c, i) => i > 0 && c * g * g >= sMin);
    for (let k = 0; k < n; k++) A[k] = lb.nhan[k] && giu[lb.nhan[k]] ? 1 : 0;
    A = lapLo(A, W, H);
    // lề: nới ra (không cắt hụt chân đống, mép hố — phần |Δz| dưới ngưỡng), giữ trong phần có dữ liệu (co 1 ô)
    const le = kieu === "chung" ? 0 : o.le > 0 ? o.le : Math.max(2 * g, 3 * (o.kcDiem || 0));
    if (le > 0) A = noO(A, W, H, le / g);
    const Vt = coO(V, W, H, 1);
    for (let k = 0; k < n; k++) A[k] &= Vt[k];
    A = lapLo(A, W, H);
    lb = ganNhan(A, W, H, true);
    const vung = [];
    for (let c = 1; c <= lb.so; c++) {
      if (lb.dt[c] < 4) continue;
      let i0 = W, i1 = -1, j0 = H, j1 = -1;
      for (let k = 0; k < n; k++) if (lb.nhan[k] === c) { const i = k % W, j = (k / W) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
      const w = i1 - i0 + 3, h = j1 - j0 + 3, G = new Float32Array(w * h);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (lb.nhan[j * W + i] === c) G[(j - j0 + 1) * w + (i - i0 + 1)] = 1;
      const ds = dongMuc(G, w, h, 0.5);
      if (!ds.length) continue;
      let vong = ds[0]; for (const l of ds) if (l.length > vong.length) vong = l;
      if (vong.length > 2 && vong[0][0] === vong[vong.length - 1][0] && vong[0][1] === vong[vong.length - 1][1]) vong = vong.slice(0, -1);
      vong = rutGonVong(vong, 0.5);
      if (vong.length < 3) continue;
      const en = vong.map(([u, v]) => [E0 + (u - 1 + i0) * g, N0 - (v - 1 + j0) * g]);
      let S2 = 0; for (let i = 0; i < en.length; i++) { const a = en[i], b = en[(i + 1) % en.length]; S2 += (a[0] - en[0][0]) * (b[1] - en[0][1]) - (b[0] - en[0][0]) * (a[1] - en[0][1]); }
      if (S2 < 0) en.reverse();
      vung.push({ en, S: Math.abs(S2) / 2, so: lb.dt[c] });
    }
    vung.sort((a, b) => b.S - a.S);
    return Object.assign(kq, { vung, le, sMin, nV });
  }

  // điểm trong đa giác (vòng [[x, y]…])
  function trongDaGiac(poly, x, y) {
    let ok = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
    }
    return ok;
  }
  // Đọc file điểm dạng chữ (TXT, CSV, XYZ, DAT máy đo): tự tìm cặp cột X (Bắc 500 000–2 650 000) – Y (Đông 330 000–670 000) liền nhau
  // theo bất kỳ thứ tự nào, cột độ cao Z là cột số ngay sau cặp đó → {X, Y, Z (mảng), n, loi: [số dòng], dao (X Y đảo)}
  function docDiemChu(text, toiDa = 8e6) {
    const dong = text.split(/\r?\n/);
    const tach = (s) => {
      s = s.trim(); if (!s || /^[#%/]/.test(s)) return null;
      let t = s.split(/[\s;]+/);
      if (t.length < 3) t = s.split(/\s*,\s*/); else t = t.map((x) => x.replace(",", "."));
      return t;
    };
    const laX = (v) => v >= 500000 && v <= 2650000, laY = (v) => v >= 330000 && v <= 670000;
    const dem = new Map();
    for (let i = 0, thu = 0; i < dong.length && thu < 300; i++) {
      const t = tach(dong[i]); if (!t) continue;
      const so = []; t.forEach((x, c) => { if (x !== "" && isFinite(+x)) so.push([c, +x]); });
      for (let q = 0; q + 2 < so.length; q++) {
        const [c1, v1] = so[q], [c2, v2] = so[q + 1], [c3] = so[q + 2];
        let k = null;
        if (laX(v1) && laY(v2)) k = `${c1},${c2},${c3},0`; else if (laY(v1) && laX(v2)) k = `${c2},${c1},${c3},1`;
        if (k) { dem.set(k, (dem.get(k) || 0) + 1); thu++; break; }
      }
    }
    if (!dem.size) throw new Error("Không tìm thấy cột toạ độ VN-2000 (X Bắc 500 000–2 650 000, Y Đông 330 000–670 000) kèm độ cao Z");
    const [cx, cy, cz, dao] = [...dem.entries()].sort((p, q) => q[1] - p[1])[0][0].split(",").map(Number);
    const X = new Float64Array(Math.min(dong.length, toiDa)), Y = new Float64Array(X.length), Z = new Float64Array(X.length), loi = [];
    let n = 0;
    for (let i = 0; i < dong.length && n < X.length; i++) {
      const t = tach(dong[i]); if (!t) continue;
      const x = +t[cx], y = +t[cy], z = +t[cz];
      if (t[cx] === "" || t[cy] === "" || t[cz] === "" || !isFinite(x) || !isFinite(y) || !isFinite(z) || !laX(x) || !laY(y)) { if (loi.length < 2000) loi.push(i + 1); continue; }
      X[n] = x; Y[n] = y; Z[n] = z; n++;
    }
    return { X: X.subarray(0, n), Y: Y.subarray(0, n), Z: Z.subarray(0, n), n, loi, dao: !!dao };
  }
  // Đọc LAS 1.0–1.4 không nén (định dạng điểm 0–10): X = Đông, Y = Bắc theo quy ước LAS; matDat → chỉ lấy lớp 2 (mặt đất) nếu file có
  function docLasDau(dv, choNen) {
    if (dv.byteLength < 227 || String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== "LASF") throw new Error("Không phải file LAS");
    const vMin = dv.getUint8(25), hs = dv.getUint16(94, true), off = dv.getUint32(96, true), fRaw = dv.getUint8(104), len = dv.getUint16(105, true);
    if ((fRaw & 0xc0) && !choNen) throw new Error("File LAS nén (LAZ) — mở bằng đuôi .laz để giải nén");
    const fmt = fRaw & 0x3f;
    if (fmt > 10) throw new Error(`Định dạng điểm LAS ${fmt} chưa hỗ trợ`);
    let n = dv.getUint32(107, true);
    if (vMin >= 4 && hs >= 375 && dv.byteLength >= 255) { const n64 = Number(dv.getBigUint64(247, true)); if (n64) n = n64; }
    const rgb = { 2: 20, 3: 28, 5: 28, 7: 30, 8: 30, 10: 30 }[fmt];          // vị trí màu R G B (16 bit) trong bản ghi điểm
    return { vMin, off, fmt, len, n, nen: !!(fRaw & 0xc0), sx: dv.getFloat64(131, true), sy: dv.getFloat64(139, true), sz: dv.getFloat64(147, true),
      ox: dv.getFloat64(155, true), oy: dv.getFloat64(163, true), oz: dv.getFloat64(171, true), lop: fmt >= 6 ? 16 : 15, mask: fmt >= 6 ? 0xff : 0x1f, rgb: rgb && rgb + 6 <= len ? rgb : 0 };
  }
  function docLasDiem(dauLas, buf, X, Y, Z, C, tu, M) {
    const dv = new DataView(buf), L = dauLas.len, m = Math.floor(buf.byteLength / L), rg = dauLas.rgb;
    for (let i = 0; i < m; i++) {
      const p = i * L, k = tu + i;
      Y[k] = dv.getInt32(p, true) * dauLas.sx + dauLas.ox;      // LAS X = Đông
      X[k] = dv.getInt32(p + 4, true) * dauLas.sy + dauLas.oy;  // LAS Y = Bắc
      Z[k] = dv.getInt32(p + 8, true) * dauLas.sz + dauLas.oz;
      C[k] = dv.getUint8(p + dauLas.lop) & dauLas.mask;
      if (M) { M[3 * k] = dv.getUint16(p + rg, true); M[3 * k + 1] = dv.getUint16(p + rg + 2, true); M[3 * k + 2] = dv.getUint16(p + rg + 4, true); }
    }
    return m;
  }
  // màu LAS 16 bit → 8 bit (phần mềm ghi 0–255 thì giữ, 0–65535 thì lấy byte cao)
  function mau8(M) {
    if (!M) return null;
    let lon = false; for (let i = 0; i < M.length; i++) if (M[i] > 255) { lon = true; break; }
    const o = new Uint8Array(M.length); for (let i = 0; i < M.length; i++) o[i] = lon ? M[i] >> 8 : M[i];
    return o;
  }
  // Tô lưới tam giác (TIN) lên lưới ô: ô có tâm trong tam giác lấy độ cao nội suy tuyến tính (như griddata "linear" của Matlab — VolMining)
  // px, py: toạ độ điểm theo ô lưới (ô (i, j) có tâm (i + 0,5; j + 0,5)); tri: chỉ số đỉnh; maxCanh: bỏ tam giác có cạnh dài hơn (ô), 0 = không giới hạn
  // Ranh bề mặt theo dữ liệu (kiểu χ-shape — Duckham và cs., 2008, Pattern Recognition 41(10)): lưới tam giác Delaunay phủ
  // cả bao lồi, chỗ lõm không có điểm (khoảng trống giữa hai dải đo, ngoài khu đo) bị lấp bằng tam giác rất dài → bóc dần
  // các tam giác ở mép có cạnh mép dài hơn L, cạnh dài nhất trước, chỉ khi ranh vẫn là một đa giác đơn (đỉnh đối diện chưa
  // nằm trên mép, hoặc tam giác "tai" mà đỉnh nhọn chỉ thuộc tam giác đó), rồi bóc tiếp tam giác có cạnh mép dài hơn 3L
  // (cầu nối tới cụm điểm lẻ ở xa — cho phép tách rời). Vùng thưa bên trong không bị khoét.
  // co [x0, y0, x1, y1…]; tri, he = triangles, halfedges của Delaunator → {giu: Uint8Array số tam giác, bo: số tam giác bỏ, vong: [chỉ số đỉnh của ranh]}
  function catMep(co, tri, he, L) {
    const nt = tri.length / 3, nv = co.length / 2, giu = new Uint8Array(nt).fill(1), tren = new Uint8Array(nv), cnt = new Uint32Array(nv);
    const nx = (e) => (e % 3 === 2 ? e - 2 : e + 1), pv = (e) => (e % 3 === 0 ? e + 2 : e - 1), tg = (e) => (e / 3) | 0;
    const dai = (e) => { const a = tri[e], b = tri[nx(e)]; return Math.hypot(co[2 * b] - co[2 * a], co[2 * b + 1] - co[2 * a + 1]); };
    const mep = (e) => he[e] < 0 || !giu[tg(he[e])];
    for (let e = 0; e < tri.length; e++) cnt[tri[e]]++;
    // đống (heap) lớn nhất theo độ dài cạnh
    const hE = [], hL = [];
    const day = (e, l) => { let i = hE.length; hE.push(e); hL.push(l); while (i) { const p = (i - 1) >> 1; if (hL[p] >= hL[i]) break; [hE[p], hE[i]] = [hE[i], hE[p]]; [hL[p], hL[i]] = [hL[i], hL[p]]; i = p; } };
    const lay = () => {
      const e = hE[0], le = hE.pop(), ll = hL.pop();
      if (hE.length) { hE[0] = le; hL[0] = ll; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < hE.length && hL[a] > hL[m]) m = a; if (b < hE.length && hL[b] > hL[m]) m = b; if (m === i) break; [hE[m], hE[i]] = [hE[i], hE[m]]; [hL[m], hL[i]] = [hL[i], hL[m]]; i = m; } }
      return e;
    };
    let bo = 0;
    const bo1 = (t) => { giu[t] = 0; bo++; for (let k = 0; k < 3; k++) cnt[tri[3 * t + k]]--; };
    // bước 1 — χ-shape: bóc tam giác mép có cạnh mép > L, giữ ranh là một đa giác đơn
    const buoc1 = () => {
      tren.fill(0);
      for (let e = 0; e < tri.length; e++) if (giu[tg(e)] && mep(e)) { tren[tri[e]] = 1; tren[tri[nx(e)]] = 1; const l = dai(e); if (l > L) day(e, l); }
      while (hE.length) {
        const e = lay(), t = tg(e);
        if (!giu[t] || !mep(e)) continue;
        const c = [3 * t, 3 * t + 1, 3 * t + 2], m = c.filter(mep);
        if (m.length === 1) { const v = tri[pv(e)]; if (tren[v]) continue; tren[v] = 1; }
        else if (m.length === 2) {
          const f = m[0] === e ? m[1] : m[0], s2 = tri[nx(e)] === tri[f] ? tri[f] : tri[e];   // đỉnh chung của hai cạnh mép
          if (cnt[s2] !== 1) continue;
          tren[s2] = 0;                                          // đỉnh nhọn chỉ thuộc tam giác này → bỏ luôn (điểm lẻ)
        } else continue;
        bo1(t);
        for (const f of c) { const g = he[f]; if (!m.includes(f) && g >= 0 && giu[tg(g)]) { const l = dai(g); if (l > L) day(g, l); } }
      }
    };
    // bước 2 — cầu nối tới cụm điểm lẻ ở xa: cạnh mép > 3L → bóc tiếp (cho phép tách rời cụm điểm lẻ)
    const L3 = 3 * L;
    const buoc2 = () => {
      for (let e = 0; e < tri.length; e++) if (giu[tg(e)] && mep(e)) { const l = dai(e); if (l > L3) day(e, l); }
      while (hE.length) {
        const e = lay(), t = tg(e);
        if (!giu[t] || !mep(e)) continue;
        bo1(t);
        for (let k = 0; k < 3; k++) { const g = he[3 * t + k]; if (g >= 0 && giu[tg(g)]) { const l = dai(g); if (l > L3) day(g, l); } }
      }
    };
    for (let vong = 0; vong < 4; vong++) { const truoc = bo; buoc1(); buoc2(); if (bo === truoc) break; }
    if (!bo) return { giu, bo, vong: null };
    // ranh mới: nối các cạnh mép của tam giác còn giữ (đỉnh thắt có 2 cạnh ra → đi tiếp cạnh chưa dùng); lấy vòng dài nhất
    const ra = new Map(), dung = new Uint8Array(tri.length), dsMep = [];
    for (let e = 0; e < tri.length; e++) if (giu[tg(e)] && mep(e)) { dsMep.push(e); const a = tri[e]; if (ra.has(a)) ra.get(a).push(e); else ra.set(a, [e]); }
    let vong = null;
    for (const e0 of dsMep) {
      if (dung[e0]) continue;
      const r = []; let e = e0;
      while (e >= 0 && !dung[e]) { dung[e] = 1; r.push(tri[e]); const ds = ra.get(tri[nx(e)]); const f = ds ? ds.find((x) => !dung[x]) : undefined; e = f === undefined ? -1 : f; }
      if (!vong || r.length > vong.length) vong = r;
    }
    return { giu, bo, vong };
  }
  function toTin(px, py, pz, tri, W, H, maxCanh = 0) {
    const v = new Float32Array(W * H); v.fill(NaN);
    const m2 = maxCanh > 0 ? maxCanh * maxCanh : Infinity;
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2];
      const x1 = px[a], y1 = py[a], x2 = px[b], y2 = py[b], x3 = px[c], y3 = py[c];
      if (m2 !== Infinity && ((x2 - x1) ** 2 + (y2 - y1) ** 2 > m2 || (x3 - x2) ** 2 + (y3 - y2) ** 2 > m2 || (x1 - x3) ** 2 + (y1 - y3) ** 2 > m2)) continue;
      const det = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
      if (!det) continue;
      const i0 = Math.max(0, Math.ceil(Math.min(x1, x2, x3) - 0.5)), i1 = Math.min(W - 1, Math.floor(Math.max(x1, x2, x3) - 0.5));
      const j0 = Math.max(0, Math.ceil(Math.min(y1, y2, y3) - 0.5)), j1 = Math.min(H - 1, Math.floor(Math.max(y1, y2, y3) - 0.5));
      const e = -1e-9 * Math.abs(det);
      for (let j = j0; j <= j1; j++) {
        const y = j + 0.5;
        for (let i = i0; i <= i1; i++) {
          const x = i + 0.5;
          const w1 = (y2 - y3) * (x - x3) + (x3 - x2) * (y - y3), w2 = (y3 - y1) * (x - x3) + (x1 - x3) * (y - y3), w3 = det - w1 - w2;
          if (det > 0 ? w1 >= e && w2 >= e && w3 >= e : w1 <= -e && w2 <= -e && w3 <= -e) v[j * W + i] = (w1 * pz[a] + w2 * pz[b] + w3 * pz[c]) / det;
        }
      }
    }
    return v;
  }
  // Lưới ô vuông 4 góc (Chuyên đề 1, mục 1.3.5): V = S/4·(h₁ + h₂ + h₃ + h₄) cho mỗi ô vuông có đủ 4 góc trong vùng;
  // nut: mảng h (Δz) theo lưới cot × hang (NaN = ngoài vùng / trống), S = L²
  function luoi4Goc(nut, cot, hang, L) {
    let dao = 0, dap = 0, so = 0;
    for (let j = 0; j + 1 < hang; j++) for (let i = 0; i + 1 < cot; i++) {
      const a = nut[j * cot + i], b = nut[j * cot + i + 1], c = nut[(j + 1) * cot + i + 1], d = nut[(j + 1) * cot + i];
      if (a !== a || b !== b || c !== c || d !== d) continue;
      const v = ((L * L) / 4) * (a + b + c + d);
      if (v > 0) dao += v; else dap -= v;
      so++;
    }
    return { dao, dap, so, S: so * L * L };
  }
  // Công thức lăng trụ (mặt cắt ngang — Chuyên đề 1, mục 1.3.3): V = D/6·(A₁ + 4M + A₂)
  const langTru = (D, A1, M, A2) => (D / 6) * (A1 + 4 * M + A2);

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
  // toạ độ giả định (đám mây điểm / vùng bao không thuộc miền VN-2000, vd file kiểm tra thuật toán): chỉ tính, không vẽ lên bản đồ
  const GD = "gd", laGD = (L) => L === GD, tenHe = (L) => (L === GD ? "toạ độ giả định" : `KTT ${L}°`);
  const LOI_GD = "Bề mặt dùng toạ độ giả định (không phải VN-2000) — chỉ tính được ở thẻ ☁ Mây điểm, với vùng bao cùng hệ (bao lồi / khung bao của đám mây điểm, file vùng bao toạ độ giả định)";
  const S = { map: null, h: null, kq: null, tin: [], tinSeq: 0, an: false, mau: new Map(), pv: { kieu: "tat", lop: null, buoc: "", dm: "dz", luoi: "tu" }, nhanDm: [], nhanCos: [] };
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
  const dsDem = () => (VN.dh3dDs ? VN.dh3dDs() : []).filter((d) => d.vn && d.duyet && d.vn.crs !== "wgs84").concat(S.tin || []);
  function dsVung() {
    const out = [];
    for (const h of (VN.hinhVeDs ? VN.hinhVeDs() : [])) if (h.loai === "vung" && h.pts && h.pts.length >= 3) out.push({ ma: "hv:" + h.id, ten: `⬠ ${h.ten} (${h.pts.length} đỉnh)`, wgs: h.pts });
    for (const v of S.vungBao || []) out.push({ ma: v.ma, ten: `📄 ${v.ten} (${v.en.length} đỉnh)`, vn: v.vn, lon0: v.lon0, en: v.en, nhom: v.nhom, tep: v.tep });
    for (const d of S.tin || []) {
      out.push({ ma: "tin:" + d.id, ten: `⬡ ${d.ranh ? "Ranh dữ liệu" : "Bao lồi"} điểm đo: ${d.ten} (${d.bao.length} đỉnh)`, vn: d.bao, lon0: d.vn.lon0 });
      if (d.khung) { const [x0, y0, x1, y1] = d.khung; out.push({ ma: "khung:" + d.id, ten: `▭ Khung chữ nhật bao điểm đo: ${d.ten}`, vn: [[x0, y0], [x0, y1], [x1, y1], [x1, y0]], lon0: d.vn.lon0 }); }
    }
    const kq = S.h.getKq ? S.h.getKq() : null;
    if (kq && kq.rows && kq.rows.length >= 3) {
      const rs = kq.rows.slice().sort((a, b) => VN.comparePointNames(a.name, b.name));
      out.push({ ma: "kq", ten: `📋 Ranh thửa ở Kết quả (${rs.length} điểm, nối theo tên)`, vn: rs.map((r) => [r.x, r.y]), lon0: kq.lon0 });
    }
    return out;
  }
  // vùng → VN-2000 theo KTT lon0 (của DEM)
  function vungVn(v, lon0) {
    if (v.lon0 !== lon0 && (laGD(lon0) || laGD(v.lon0))) throw new Error(LOI_GD);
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

  // ---------- lưới xem (≤ 1024 điểm ảnh mỗi chiều): trung bình Δz và cos tự nhiên của các ô DEM rơi vào mỗi điểm ảnh ----------
  function taoXem(x0, y0, x1, y1) {
    const W = x1 - x0, H = y1 - y0, s = Math.max(1, Math.ceil(Math.max(W, H) / 1024));
    const w = Math.ceil(W / s), h = Math.ceil(H / s), sd = new Float64Array(w * h), sz = new Float64Array(w * h), n = new Uint32Array(w * h);
    const xm = { x0, y0, x1, y1, s, w, h,
      dat: (c, r, d, z) => { const k = (((r - y0) / s) | 0) * w + (((c - x0) / s) | 0); sd[k] += d; sz[k] += z; n[k]++; },
      xong() {
        xm.v = new Float32Array(w * h); xm.z = new Float32Array(w * h);
        for (let k = 0; k < w * h; k++) { xm.v[k] = n[k] ? sd[k] / n[k] : NaN; xm.z[k] = n[k] ? sz[k] / n[k] : NaN; }
      } };
    return xm;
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
    if (x1 <= x0 || y1 <= y0) throw new Error("Vùng tính nằm ngoài DEM / bề mặt — kiểm tra vùng và kinh tuyến trục của DEM hoặc của bề mặt điểm đo");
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
        if (c.kieu === "min") { const z = mep.reduce((m, p) => Math.min(m, p[2]), Infinity); ref = { p0: z, pc: 0, pr: 0 }; kq.z0 = z; }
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
      // cos mặt chuẩn tại điểm VN-2000 (X Bắc, Y Đông)
      const mp = kq.mp, z0 = kq.z0;
      kq.chuanTai = mp ? (X, Y) => mp.a0 + mp.a1 * (Y - mp.xc) + mp.a2 * (X - mp.yc) : () => z0;
    }
    const acc = khoiTao(true), xem = taoXem(x0, y0, x1, y1);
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
    xem.xong();
    Object.assign(kq, acc, { Vdao: acc.dao * a, Vdap: acc.dap * a, xem, ref, dem: d, dem2: o.dem2 || null });
    return kq;
  }

  // ======================================================================= giao diện: khối lượng
  function luaChonDem(sel, giu, tru) {
    const ds = dsDem().filter((d) => d !== tru), cu = giu || sel.value;
    sel.innerHTML = ds.length ? ds.map((d) => `<option value="${e(d.id)}">${d.laTin ? "📍 " : ""}${e(d.ten)} (${d.laTin ? "điểm đo, " : ""}${cm(d.dem.gsd)}, ${tenHe(d.vn.lon0)})</option>`).join("")
      : `<option value="">— chưa có DEM: mở file DEM ở mục 📂 Lớp file hoặc dựng từ điểm đo bên dưới —</option>`;
    if (ds.some((d) => d.id === cu)) sel.value = cu;
  }
  function luaChonVung(sel, themToan) {
    const ds = dsVung(), cu = sel.value;
    sel.innerHTML = (themToan ? `<option value="toan">${themToan === true ? "Toàn bộ phần chung của 2 DEM" : themToan}</option>` : "") +
      (ds.length ? ds.map((v) => `<option value="${e(v.ma)}">${e(v.ten)}</option>`).join("") : themToan ? "" : `<option value="">— chưa có vùng: bấm ✏️ Vẽ vùng —</option>`);
    if ([...sel.options].some((op) => op.value === cu)) sel.value = cu;
  }
  function capNhatMuc(selDem, selVung, selMuc, laHai) {
    const d = dsDem().find((x) => x.id === selDem.value);
    if (!d) { selMuc.innerHTML = ""; return; }
    let dt = 0;
    const v = dsVung().find((x) => x.ma === selVung.value);
    try { if (v) dt = dienTichGauss(vungVn(v, d.vn.lon0)).S; } catch (_) { dt = 0; }   // vùng khác hệ (toạ độ giả định): báo khi bấm tính
    if (!dt) { const he = heDem(d); dt = he.a0 * d.muc[0].w * d.muc[0].h; }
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
    if (laGD(d.vn.lon0) || (hai && dsDem().some((x) => x.id === $("tdg-sau").value && laGD(x.vn.lon0)))) { S.h.toast(LOI_GD); return; }
    let d2 = null;
    if (hai) {
      d2 = dsDem().find((x) => x.id === $("tdg-sau").value);
      if (!d2 || d2.id === d.id) { S.h.toast("Chọn 2 DEM khác nhau: DEM trước và DEM sau"); return; }
    }
    let vn, v = null;
    if (hai && selVung.value === "toan") {
      // phần chung 2 DEM: khung DEM trước ∩ khung DEM sau (theo VN-2000 của DEM trước)
      const he = heDem(d), m0 = d.muc[0];
      vn = d.bao ? d.bao.map((p) => p.slice()) : [[0, 0], [m0.w, 0], [m0.w, m0.h], [0, m0.h]].map(([c, r]) => he.pxVn(c, r));
      v = { ten: d.bao ? "Toàn bộ bề mặt trước (bao lồi điểm đo)" : "Toàn bộ DEM trước" };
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
      donBanDo("kl");
      S.kq = r; S.luoi = null; S.pv.lop = null; S.pv.kieu = "tat";
      veVung(vn, d.vn.lon0);
      r.pc = phanCap(r, S.pv.buoc ? +S.pv.buoc : buocTuDong(Math.max(r.dMax, -r.dMin)), r.a);
      hienKhoiLuong(r, hai);
      await capNhatHienThi({ anh: true, dm: true, luoi: true });
      if (S.an) anHien(true);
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
  function hienKhoiLuong(r, hai, dich) {
    const el = dich || $("tdg-kq"); if (!dich) el.oninput = null; const dt = r.co * r.a, thieu = r.n ? r.trong / r.n : 0;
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
      [hai ? "Trước → sau" : "Bề mặt", hai ? `${e(r.dem.ten)} → ${e(r.dem2.ten)}` : e(r.dem.ten)],
      ["Hệ toạ độ", `VN-2000, KTT ${r.dem.vn.lon0}° (toạ độ phẳng)`],
      ["Cỡ ô tính", `${cm(r.o)} × ${cm(r.o)} = ${soChu(r.a, 5)} m²${hai ? ` · DEM sau đọc ở ô ${cm(r.o2)}` : ""}`],
      ["Số ô trong vùng", `${r.n.toLocaleString("vi-VN")} ô, có số liệu ${r.co.toLocaleString("vi-VN")}${thieu > 0.001 ? ` — <span class="tdg-canh">thiếu ${soChu(thieu * 100, 1)} %</span>` : ""}`],
      ["Diện tích vùng (Gauss)", `${soChu(r.gauss.S, 2)} m² · phủ số liệu ${soChu(dt, 2)} m²`],
    ];
    if (!hai) dong.push(["Mặt chuẩn", e(chuanChu)]);
    dong.push([`Cao độ ${ten1} trong vùng`, `thấp nhất ${soChu(r.zMin, 2)} · cao nhất ${soChu(r.zMax, 2)} · trung bình ${soChu(zTB, 2)} m`],
      ["Chênh cao Δz", `${soChu(r.dMin, 2)} … ${soChu(r.dMax, 2)} m`],
      [vd, m3(r.Vdao), "tdg-dao tdg-bam"], [vp, m3(r.Vdap), "tdg-dap tdg-bam"],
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
    el.innerHTML = `<h3>${hai ? "⇄ Khối lượng giữa hai bề mặt" : "⛏ Khối lượng đào / đắp"}</h3>` + bang(dong) +
      `<div id="tdg-pv-hop"></div>
      <div class="tdg-nut"><button type="button" class="btn small" data-tdg-act="an">👁 Ẩn / hiện trên bản đồ</button>
        <button type="button" class="btn small" data-tdg-act="zoom">⤢ Phóng tới vùng</button>
        <button type="button" class="btn small" data-tdg-act="chep">📋 Sao chép kết quả</button>
        <button type="button" class="btn small" data-tdg-act="csv">⬇ CSV</button>${hai && !dich && VN.tdgHlTinh ? `
        <button type="button" class="btn small" data-tdg-act="hople">🔎 Kiểm tra độ hợp lý</button>` : ""}</div><div id="tdg-hl-hop"></div>
      <div id="tdg-ss-hop"></div>
      <details class="tdg-ct-hop"><summary>Công thức (phương pháp lưới ô vuông)</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}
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
    el.onchange = (ev) => {
      const t = ev.target;
      if (t.matches("[data-pv-buoc]")) { S.pv.buoc = t.value; S.pv.lop = null; capNhatHienThi({ anh: true, dm: true }); }
      else if (t.matches("[data-pv-dm]")) { S.pv.dm = t.value; capNhatHienThi({ dm: true }); }
      else if (t.matches("[data-pv-luoi]")) { S.pv.luoi = t.value; capNhatHienThi({ luoi: true }); }
    };
    el.onclick = (ev) => {
      const hang = ev.target.closest("tr.tdg-bam, tr[data-lop], button[data-pv]");
      if (hang) {
        if (hang.dataset.pv) { S.pv.kieu = hang.dataset.pv; S.pv.lop = null; }
        else if (hang.dataset.lop) { S.pv.lop = S.pv.lop === hang.dataset.lop ? null : hang.dataset.lop; S.pv.kieu = "tat"; }
        else { const k = hang.classList.contains("tdg-dao") ? "dao" : "dap"; S.pv.kieu = S.pv.kieu === k ? "tat" : k; S.pv.lop = null; }
        if (S.an) anHien(true);
        capNhatHienThi({ anh: true, dm: true }).then(() => veLuoi());
        cuonToiBanDo();
        return;
      }
      const b = ev.target.closest("[data-tdg-act]"); if (!b) return;
      const act = b.dataset.tdgAct;
      if (act === "hople") {
        b.disabled = true; const o = $("tdg-hl-hop"), td = tienDo($("tdg-tien")); td(0.3, "đang so chênh cao ngoài vùng tính…");
        VN.tdgHlTinh({ d: r.dem, d2: r.dem2, vn: r.vn, S: r.co * r.a, dao: r.Vdao, dap: r.Vdap, li: r.li, bd: S.bd && S.bd.mat && (S.bd.mat.d === r.dem || S.bd.mat.d === r.dem2) ? S.bd : null })
          .then((k) => { if (S.kq !== r) return; const x = document.createElement("div"); x.innerHTML = VN.tdgHlHtml(k); o.replaceChildren(x); VN.tdgHlGan(x, k); }).catch((err) => { S.h.toast("⚠ " + (err.message || err)); }).finally(() => { b.disabled = false; $("tdg-tien").hidden = true; });
      } else if (act === "an") anHien(!!S.an);
      else if (act === "luoicsv") {
        const lu = S.luoi; if (!lu) { S.h.toast("Chưa có lưới cos"); return; }
        const q = (x) => `"${String(x).replace(/"/g, '""')}"`, f = (v, k = 3) => (isFinite(v) ? v.toFixed(k) : "");
        const tieu = hai ? ["TT", "X (Bắc)", "Y (Đông)", "Z trước (m)", "Z sau (m)", `Vi = (Z trước − Z sau)·${lu.L}² (m³)`, "Loại"]
          : ["TT", "X (Bắc)", "Y (Đông)", "Zht — cos tự nhiên (m)", "Ztc — cos mặt chuẩn / thiết kế (m)", `Vi = (Zht − Ztc)·${lu.L}² (m³)`, "Loại"];
        const ds = lu.ds.map(([X, Y], t) => { const hh = lu.z[t] - lu.z0[t]; return [t + 1, f(X), f(Y), f(lu.z[t]), f(lu.z0[t]), f(hh * lu.L * lu.L, 2), hh !== hh ? "" : hh > 0 ? (hai ? "hạ thấp" : "đào") : hh < 0 ? (hai ? "bồi" : "đắp") : "0"]; });
        const csv = "\ufeff" + [tieu, ...ds].map((x) => x.map(q).join(",")).join("\r\n");
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        a.download = `luoi_cos_${lu.L}m.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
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

  // ======================================================================= phân vùng đào / đắp, đồng mức, lưới cos trên bản đồ
  const MAU_DAO = ["#fdd0c2", "#fc9272", "#fb6a4a", "#de2d26", "#a50f15", "#5c0010"];
  const MAU_DAP = ["#d4e6f6", "#9ecae1", "#6baed6", "#3182bd", "#08519c", "#062a63"];
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const RGB_DAO = MAU_DAO.map(hex), RGB_DAP = MAU_DAP.map(hex);
  const so2 = (v) => soChu(v, Math.abs(v) < 10 ? 2 : Math.abs(v) < 100 ? 1 : 0);
  const chuLop = (c, phia) => (c.den === Infinity ? `≥ ${so2(c.tu)}` : `${so2(c.tu)} – ${so2(c.den)}`) + " m" + (phia === "dap" ? " (dưới)" : "");
  const LOP_TDG = ["tdg-xem", "tdg-luoi", "tdg-dm", "tdg-dm0", "tdg-vung", "tdg-nut"];

  // điểm ảnh của lưới xem (px, py) → [kinh, vĩ]
  function xemLonLat(kq, px, py) {
    const xm = kq.xem, he = kq.he, mf = kq.mf;
    const [X, Y] = he.pxVn((xm.x0 + px * xm.s) * mf.fx, (xm.y0 + py * xm.s) * mf.fy);
    const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, he.lon0);
    return [lo, la];
  }
  // đọc độ cao song tuyến tại các điểm (toạ độ điểm ảnh mức li) — gom theo khối 256
  async function docDiem(d, li, pts) {
    const out = new Float64Array(pts.length); out.fill(NaN);
    const nhom = new Map();
    pts.forEach((p, i) => { if (!(isFinite(p[0]) && isFinite(p[1]))) return; const k = `${Math.floor(p[0] / 256)},${Math.floor(p[1] / 256)}`; if (!nhom.has(k)) nhom.set(k, []); nhom.get(k).push(i); });
    for (const [, ids] of nhom) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const i of ids) { const [x, y] = pts[i]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const bx = Math.floor(x0 - 1), by = Math.floor(y0 - 1), w = await d.docVung(li, bx, by, Math.ceil(x1 + 2), Math.ceil(y1 + 2));
      if (!w) continue;
      const ox = Math.max(0, bx), oy = Math.max(0, by);
      for (const i of ids) out[i] = songTuyen(w, pts[i][0] - 0.5 - ox, pts[i][1] - 0.5 - oy);
    }
    return out;
  }
  // độ cao 2 mặt (z, z₀) tại các điểm VN-2000 [[X, Y]…] theo KTT của DEM tính
  async function caoDoTai(kq, ds) {
    const he = kq.he, mf = kq.mf;
    const pA = ds.map(([X, Y]) => { const [c, r] = he.vnPx(X, Y); return [c / mf.fx, r / mf.fy]; });
    const z = await docDiem(kq.dem, kq.li, pA);
    let z0;
    if (kq.dem2) {
      const he2 = heDem(kq.dem2), mf2 = kq.dem2.muc[kq.li2];
      const pB = ds.map(([X, Y]) => {
        let X2 = X, Y2 = Y;
        if (he2.lon0 !== he.lon0) { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, he.lon0); [X2, Y2] = wgsVn(la, lo, he2.lon0); }
        const [c, r] = he2.vnPx(X2, Y2); return [c / mf2.fx, r / mf2.fy];
      });
      z0 = await docDiem(kq.dem2, kq.li2, pB);
    } else z0 = Float64Array.from(ds, ([X, Y]) => kq.chuanTai(X, Y));
    return { z, z0 };
  }

  // ---- ảnh phân vùng (tô theo cấp) ----
  function veAnh() {
    const kq = S.kq, m = S.map; if (!kq) return;
    const xm = kq.xem, pc = kq.pc, b = pc.buoc, pv = S.pv;
    const nDao = pc.dao.length, nDap = pc.dap.length;
    const D = new Uint8ClampedArray(xm.w * xm.h * 4);
    const [lp, lk] = pv.lop ? pv.lop.split(":") : [null, -1];
    for (let i = 0; i < xm.v.length; i++) {
      const d = xm.v[i]; if (d !== d) continue;
      const phia = d >= 0 ? "dao" : "dap";
      if (pv.kieu !== "tat" && pv.kieu !== phia) continue;
      const n = phia === "dao" ? nDao : nDap; if (!n) continue;
      const k = Math.min(n - 1, Math.floor(Math.abs(d) / b)), o = i * 4;
      if (lp && (lp !== phia || +lk !== k)) { D[o] = D[o + 1] = D[o + 2] = 150; D[o + 3] = 45; continue; }
      const c = (phia === "dao" ? RGB_DAO : RGB_DAP)[Math.min(5, k)];
      D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 215;
    }
    const goc = [[0, 0], [xm.w, 0], [xm.w, xm.h], [0, xm.h]].map(([px, py]) => xemLonLat(kq, px, py));
    const he = kq.he, mf = kq.mf, ids = m.getStyle().layers.map((l) => l.id);
    // điểm VN-2000 → điểm ảnh lưới xem (ngược của xemLonLat)
    const vnPx = (X, Y) => { const [c, r] = he.vnPx(X, Y); return [(c / mf.fx - xm.x0) / xm.s, (r / mf.fy - xm.y0) / xm.s]; };
    const mPx = Math.sqrt(he.a0 * mf.fx * mf.fy) * xm.s;
    anhPhu("tdg-xem", { rgba: D, w: xm.w, h: xm.h, lon0: he.lon0, vnPx, goc, m: mPx }, { paint: { "raster-opacity": 0.82 } }, ids.includes("nen-ranh-tinh") ? "nen-ranh-tinh" : undefined);
    // ảnh bề mặt điểm đo / bình đồ không được che phân vùng vừa tính
    { const id2 = m.getStyle().layers.map((l) => l.id), t = id2.reduce((a, l, i) => (/^tdg-tin.*-anh$/.test(l) ? i : a), -1); if (t > id2.indexOf("tdg-xem")) m.moveLayer("tdg-xem", id2[t + 1]); }
  }
  // ======================================================================= ảnh phủ trên bản đồ dạng ô raster
  // Nguồn "image" của MapLibre bị cắt mất một phần khi bật địa hình 3D (ảnh chỉ vẽ trên một số ô địa hình) →
  // vẽ thành ô raster 256 px qua giao thức "tdganh://": mỗi ô lấy mẫu ảnh theo lưới 9×9 điểm đổi WGS84 → VN-2000
  // bằng VN.wgs84ToVn2000 (thuật toán của ứng dụng), nội suy song tuyến vị trí, lấy điểm ảnh gần nhất.
  // a = {rgba (Uint8ClampedArray w·h·4), w, h, lon0, vnPx(X bắc, Y đông) → [cột, hàng], goc [[lon, lat]…] 4 góc, m (m / điểm ảnh)}
  const ANH = new Map();
  let anhDK = false, anhSeqV = 0, oTrongBuf = null;
  async function pngTu(rgba, w, h) {
    if (typeof OffscreenCanvas !== "undefined") {
      const cv = new OffscreenCanvas(w, h); cv.getContext("2d").putImageData(new ImageData(rgba, w, h), 0, 0);
      return (await cv.convertToBlob({ type: "image/png" })).arrayBuffer();
    }
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").putImageData(new ImageData(rgba, w, h), 0, 0);
    return (await new Promise((ok) => cv.toBlob(ok, "image/png"))).arrayBuffer();
  }
  async function oTrongAnh() { if (!oTrongBuf) oTrongBuf = await pngTu(new Uint8ClampedArray(4), 1, 1); return oTrongBuf.slice(0); }
  async function veOAnh(a, z, x, y) {
    const n = 2 ** z, lonAt = (t) => (t / n) * 360 - 180, latAt = (t) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * t) / n))) * 180) / Math.PI;
    if (lonAt(x + 1) < a.bb[0] || lonAt(x) > a.bb[2] || latAt(y) < a.bb[1] || latAt(y + 1) > a.bb[3]) return oTrongAnh();
    const G = 9, gp = new Float64Array(G * G * 2);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const [X, Y] = VN.wgs84ToVn2000(latAt(y + j / (G - 1)), lonAt(x + i / (G - 1)), 0, a.lon0), [c, r] = a.vnPx(X, Y);
      gp[2 * (j * G + i)] = c; gp[2 * (j * G + i) + 1] = r;
    }
    const T = 256, st = (G - 1) / T, out = new Uint8ClampedArray(T * T * 4), src = a.rgba, W = a.w, H = a.h;
    let co = false;
    for (let v = 0; v < T; v++) {
      const fy = (v + 0.5) * st, j = Math.min(G - 2, fy | 0), ty = fy - j;
      for (let u = 0; u < T; u++) {
        const fx = (u + 0.5) * st, i = Math.min(G - 2, fx | 0), tx = fx - i, k = 2 * (j * G + i), k2 = k + 2 * G;
        const c = Math.floor((gp[k] * (1 - tx) + gp[k + 2] * tx) * (1 - ty) + (gp[k2] * (1 - tx) + gp[k2 + 2] * tx) * ty);
        const r = Math.floor((gp[k + 1] * (1 - tx) + gp[k + 3] * tx) * (1 - ty) + (gp[k2 + 1] * (1 - tx) + gp[k2 + 3] * tx) * ty);
        if (c < 0 || r < 0 || c >= W || r >= H) continue;
        const s4 = (r * W + c) * 4; if (!src[s4 + 3]) continue;
        const o = (v * T + u) * 4; out[o] = src[s4]; out[o + 1] = src[s4 + 1]; out[o + 2] = src[s4 + 2]; out[o + 3] = src[s4 + 3]; co = true;
      }
    }
    return co ? pngTu(out, T, T) : oTrongAnh();
  }
  function anhPhu(id, a, lop, truoc) {
    const m = S.map;
    if (!anhDK && root.maplibregl && root.maplibregl.addProtocol) {
      anhDK = true;
      root.maplibregl.addProtocol("tdganh", async (params) => {
        const k = /^tdganh:\/\/([^/]+)\/\d+\/(\d+)\/(\d+)\/(\d+)/.exec(params.url), a2 = k && ANH.get(k[1]);
        return { data: a2 ? await veOAnh(a2, +k[2], +k[3], +k[4]) : await oTrongAnh() };
      });
    }
    const lo = a.goc.map((q) => q[0]), la = a.goc.map((q) => q[1]), dl = (Math.max(...lo) - Math.min(...lo)) * 0.01, dt = (Math.max(...la) - Math.min(...la)) * 0.01;
    a.bb = [Math.min(...lo) - dl, Math.min(...la) - dt, Math.max(...lo) + dl, Math.max(...la) + dt];
    ANH.set(id, a);
    const tiles = [`tdganh://${id}/${++anhSeqV}/{z}/{x}/{y}`], src = m.getSource(id);
    if (src && src.setTiles) { src.setTiles(tiles); return; }
    // mức phóng lớn nhất có ô riêng: ô 256 điểm ảnh ≈ cỡ điểm ảnh của ảnh; phóng to hơn thì MapLibre phóng ô
    const lat = ((a.bb[1] + a.bb[3]) / 2) * Math.PI / 180, mPx = a.m > 0 ? a.m : 1;
    const zMax = Math.max(1, Math.min(22, Math.ceil(Math.log2((156543.03 * Math.cos(lat)) / mPx)) + 1));
    m.addSource(id, { type: "raster", tiles, tileSize: 256, maxzoom: zMax, bounds: [Math.max(-180, a.bb[0]), Math.max(-85, a.bb[1]), Math.min(180, a.bb[2]), Math.min(85, a.bb[3])] });
    m.addLayer({ id, type: "raster", source: id, ...(lop.layout ? { layout: lop.layout } : {}), paint: { "raster-fade-duration": 0, ...(lop.paint || {}) } }, truoc);
  }
  // ảnh xem trước của bề mặt từ điểm (màu độ cao / màu thật) → ảnh phủ
  function anhTin(d) {
    const A = d.anh, E0 = A.E0, N0 = A.N0, sz = A.sz;
    return { rgba: d.xem === "mau" && A.mau ? A.mau : A.cao, w: A.w, h: A.h, lon0: A.lon0, vnPx: (X, Y) => [(Y - E0) / sz, (N0 - X) / sz], goc: A.goc, m: sz };
  }
  function boLop(ids) {
    const m = S.map;
    for (const id of ids) ANH.delete(id);
    for (const id of ids) { if (m.getLayer(id)) m.removeLayer(id); }
    for (const id of ids) { if (m.getSource(id)) m.removeSource(id); }
  }
  function boHienThi() {
    const m = S.map;
    for (const id of ["tdg-dm0", "tdg-dm", "tdg-luoi", "tdg-nut"]) if (m.getLayer(id)) m.removeLayer(id);
    for (const id of ["tdg-dm", "tdg-luoi", "tdg-nut"]) if (m.getSource(id)) m.removeSource(id);
    boLop(["tdg-xem"]);
    for (const mk of S.nhanDm || []) mk.remove();
    for (const mk of S.nhanCos || []) mk.m.remove();
    S.nhanDm = []; S.nhanCos = [];
  }
  // dọn lớp bản đồ của các công cụ khác (khối lượng / mặt cắt / kiểm tra dùng chung khung kết quả)
  function donBanDo(giu) {
    if (VN.tdgHlXoa) VN.tdgHlXoa();
    if (S.pvGoc) { S.pv = S.pvGoc; S.pvGoc = null; }           // 🗺 So bình đồ dùng cách hiện riêng
    if (giu !== "kl") { boHienThi(); boLop(["tdg-vung"]); S.kq = null; S.luoi = null; S.chuoiKq = null; }
    if (giu !== "mc") boMatCatBanDo();
    if (giu !== "kt") boLop(["tdg-kt"]);
    if (giu !== "md") boMdBanDo();
    if (giu !== "bd") boBdBanDo();
  }
  function datThuTu() {
    const m = S.map;
    for (const id of ["tdg-luoi", "tdg-dm", "tdg-dm0", "tdg-vung", "tdg-nut", "tdg-bt-duong", "tdg-bt-diem"]) if (m.getLayer(id)) m.moveLayer(id);
  }
  function datGeo(id, gj, lop) {
    const m = S.map;
    if (m.getSource(id)) m.getSource(id).setData(gj);
    else { m.addSource(id, { type: "geojson", data: gj }); for (const l of lop) m.addLayer(l); }
  }

  // ---- đường đồng mức: chênh cao Δz hoặc cos tự nhiên ----
  function veDongMuc() {
    const kq = S.kq; if (!kq) return;
    for (const mk of S.nhanDm || []) mk.remove();
    S.nhanDm = [];
    const xm = kq.xem, pv = S.pv;
    let f = [];
    if (pv.dm) {
      const src = pv.dm === "cos" ? xm.z : xm.v;
      // lưới thô hơn (trung bình khối) cho đường mượt và nhẹ
      const k = Math.max(1, Math.ceil(Math.max(xm.w, xm.h) / 360)), gw = Math.ceil(xm.w / k), gh = Math.ceil(xm.h / k), g = new Float32Array(gw * gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        let s = 0, n = 0;
        for (let jj = j * k; jj < Math.min(xm.h, (j + 1) * k); jj++) for (let ii = i * k; ii < Math.min(xm.w, (i + 1) * k); ii++) { const v = src[jj * xm.w + ii]; if (v === v) { s += v; n++; } }
        g[j * gw + i] = n ? s / n : NaN;
      }
      let b, lo, hi;
      if (pv.dm === "cos") { lo = kq.zMin; hi = kq.zMax; b = buocTuDong(hi - lo, 12); }
      else { lo = kq.dMin; hi = kq.dMax; b = kq.pc.buoc; while ((hi - lo) / b > 40) b *= 2; }
      const lvs = [];
      for (let t = Math.ceil(lo / b) * b; t < hi; t += b) {
        const lv = Math.round(t * 1e6) / 1e6;
        if (lv <= lo) continue;
        if (pv.dm === "dz" && ((pv.kieu === "dao" && lv < 0) || (pv.kieu === "dap" && lv > 0))) continue;
        lvs.push(lv);
      }
      const nhan = [];
      for (const lv of lvs) {
        const kind = pv.dm === "cos" ? "cos" : lv === 0 ? "0" : lv > 0 ? "dao" : "dap";
        for (const line of dongMuc(g, gw, gh, lv)) {
          if (line.length < 2) continue;
          const coords = line.map(([x, y]) => xemLonLat(kq, x * k, y * k));
          f.push({ type: "Feature", properties: { lv, k: kind }, geometry: { type: "LineString", coordinates: coords } });
          nhan.push({ lv, kind, n: line.length, c: coords[Math.floor(coords.length / 2)] });
        }
      }
      // nhãn: các đường dài nhất, ≤ 4 nhãn mỗi mức, ≤ 48 nhãn
      nhan.sort((p, q) => q.n - p.n);
      const dem = new Map();
      for (const n of nhan) {
        if (S.nhanDm.length >= 48 || n.n < 6) break;
        if ((dem.get(n.lv) || 0) >= 4) continue;
        dem.set(n.lv, (dem.get(n.lv) || 0) + 1);
        const el = document.createElement("div");
        el.className = "tdg-dm-nhan tdg-k-" + (n.kind === "0" ? "0" : n.kind);
        el.textContent = n.kind === "cos" ? soChu(n.lv, b < 1 ? 1 : 0).replace(/,0$/, "") : n.lv === 0 ? "0" : (n.lv > 0 ? "+" : "−") + so2(Math.abs(n.lv)).replace(/,00$/, "").replace(/(,\d)0$/, "$1");
        el.title = n.kind === "cos" ? `Đường đồng mức cao độ ${soChu(n.lv, 2)} m` : n.lv === 0 ? "Ranh giới đào – đắp (Δz = 0)" : `Chênh cao Δz = ${soChu(n.lv, 2)} m`;
        S.nhanDm.push(new root.maplibregl.Marker({ element: el }).setLngLat(n.c));
      }
      if (!S.an) for (const mk of S.nhanDm) mk.addTo(S.map);
    }
    datGeo("tdg-dm", { type: "FeatureCollection", features: f }, [
      { id: "tdg-dm", type: "line", source: "tdg-dm", filter: ["!=", ["get", "k"], "0"],
        paint: { "line-color": ["match", ["get", "k"], "dao", "#7a0010", "dap", "#0b2f6b", "#5d4037"], "line-width": 1.3, "line-opacity": 0.9 } },
      { id: "tdg-dm0", type: "line", source: "tdg-dm", filter: ["==", ["get", "k"], "0"], paint: { "line-color": "#111", "line-width": 2.6, "line-dasharray": [3, 1.5] } },
    ]);
    datThuTu();
  }

  // ---- lưới ô vuông cos: nút cách đều L m theo toạ độ VN-2000 ----
  const LUOI = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 500];
  const luoiTuDong = (S0) => { for (const L of LUOI) if (S0 / (L * L) <= 400) return L; return 1000; };
  async function tinhLuoi(L) {
    const kq = S.kq, vn = kq.vn;
    const Es = vn.map((p) => p[1]), Ns = vn.map((p) => p[0]);
    const E0 = Math.ceil(Math.min(...Es) / L) * L, N0 = Math.floor(Math.max(...Ns) / L) * L;
    const cot = Math.floor((Math.max(...Es) - E0) / L) + 1, hang = Math.floor((N0 - Math.min(...Ns)) / L) + 1;
    if (cot < 1 || hang < 1) return null;
    if (cot * hang > 40000) throw new Error(`Lưới ${soChu(L, 1)} m quá dày (${(cot * hang).toLocaleString("vi-VN")} nút) — chọn cạnh lưới lớn hơn`);
    const trong = new Uint8Array(cot * hang), ds = [], idx = [];
    for (let j = 0; j < hang; j++) for (let i = 0; i < cot; i++) {
      const X = N0 - j * L, Y = E0 + i * L;
      if (trongDaGiac(vn, X, Y)) { trong[j * cot + i] = 1; ds.push([X, Y]); idx.push(j * cot + i); }
    }
    const { z, z0 } = await caoDoTai(kq, ds);
    const h = new Float64Array(cot * hang); h.fill(NaN);
    idx.forEach((k, t) => { h[k] = z[t] - z0[t]; });
    return { L, E0, N0, cot, hang, ds, idx, z, z0, h };
  }
  function veLuoi() {
    const kq = S.kq, lu = S.luoi, lon0 = kq.he.lon0;
    for (const mk of S.nhanCos || []) mk.m.remove();
    S.nhanCos = [];
    const fl = [], fn = [];
    if (lu && S.pv.luoi !== "tat") {
      const ll = (X, Y) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, lon0); return [lo, la]; };
      const polyEN = kq.vn;
      // các đường lưới cắt theo vùng (cạnh song song trục toạ độ)
      for (let j = 0; j < lu.hang; j++) {
        const X = lu.N0 - j * lu.L, xs = quetHang(polyEN.map(([a, b2]) => [b2, a]), X);
        for (let k = 0; k + 1 < xs.length; k += 2) fl.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [ll(X, xs[k]), ll(X, xs[k + 1])] } });
      }
      for (let i = 0; i < lu.cot; i++) {
        const Y = lu.E0 + i * lu.L, xs = quetHang(polyEN, Y);
        for (let k = 0; k + 1 < xs.length; k += 2) fl.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [ll(xs[k], Y), ll(xs[k + 1], Y)] } });
      }
      lu.ds.forEach(([X, Y], t) => {
        const hh = lu.z[t] - lu.z0[t];
        const p = ll(X, Y), k = hh !== hh ? "na" : hh > 0 ? "dao" : hh < 0 ? "dap" : "0";
        if (S.pv.kieu !== "tat" && k !== S.pv.kieu && k !== "na") return;
        fn.push({ type: "Feature", properties: { k, t }, geometry: { type: "Point", coordinates: p } });
        const el = document.createElement("div");
        el.className = "tdg-cos";
        const hai = !!kq.dem2;
        el.innerHTML = hh !== hh ? `<span>không có số liệu</span>`
          : `<b class="tdg-k-${k}">${hai ? (hh >= 0 ? "hạ " : "bồi ") : hh >= 0 ? "đào " : "đắp "}${soChu(Math.abs(hh), 2)}</b><span>${hai ? "S" : "TK"} ${soChu(lu.z0[t], 2)}</span><span>${hai ? "T" : "TN"} ${soChu(lu.z[t], 2)}</span>`;
        el.title = hai ? `Nút (${soChu(X, 1)}; ${soChu(Y, 1)}) — cos trước ${soChu(lu.z[t], 3)} m, cos sau ${soChu(lu.z0[t], 3)} m`
          : `Nút (${soChu(X, 1)}; ${soChu(Y, 1)}) — cos thiết kế / mặt chuẩn ${soChu(lu.z0[t], 3)} m, cos tự nhiên ${soChu(lu.z[t], 3)} m`;
        S.nhanCos.push({ m: new root.maplibregl.Marker({ element: el, anchor: "top-left", offset: [4, 3] }).setLngLat(p), p, on: false });
      });
    }
    datGeo("tdg-luoi", { type: "FeatureCollection", features: fl }, [{ id: "tdg-luoi", type: "line", source: "tdg-luoi", paint: { "line-color": "#455a64", "line-width": 0.8, "line-opacity": 0.75 } }]);
    datGeo("tdg-nut", { type: "FeatureCollection", features: fn }, [{ id: "tdg-nut", type: "circle", source: "tdg-nut",
      paint: { "circle-radius": 3.2, "circle-color": ["match", ["get", "k"], "dao", "#c62828", "dap", "#1565c0", "na", "#9e9e9e", "#111"], "circle-stroke-color": "#fff", "circle-stroke-width": 1 } }]);
    datThuTu();
    nhanCosTheoKhung();
  }
  // nhãn cos chỉ hiện khi các nút cách nhau đủ xa trên màn hình và ≤ 300 nút trong khung nhìn
  function nhanCosTheoKhung() {
    const ds = S.nhanCos || [], m = S.map;
    if (!ds.length) return;
    let hien = !S.an;
    if (hien && ds.length > 1) {
      const a = m.project(ds[0].p), lu = S.luoi, kq = S.kq;
      const [la, lo] = VN.vn2000ToWgs84(lu.ds[0][0], lu.ds[0][1] + lu.L, 0, kq.he.lon0), b = m.project([lo, la]);
      hien = Math.hypot(b.x - a.x, b.y - a.y) >= 74;
    }
    const kh = m.getBounds();
    let so = 0;
    for (const n of ds) {
      const vao = hien && kh.contains(n.p) && so < 300;
      if (vao) so++;
      if (vao && !n.on) { n.m.addTo(m); n.on = true; } else if (!vao && n.on) { n.m.remove(); n.on = false; }
    }
  }

  // ---- so sánh phương pháp (Chuyên đề 1 — Trần Trung Anh 2024) ----
  function soSanhHtml(kq) {
    const lech = (v, g) => (g > 0 ? `${((v - g) / g) * 100 >= 0 ? "+" : ""}${soChu(((v - g) / g) * 100, 2)} %` : "—");
    const r = [[`Lưới ô DEM ${cm(kq.o)} (lăng trụ từng ô — như VolMining)`, kq.Vdao, kq.Vdap, "", ""]];
    // khoảng cao đều 1 m (bản đồ địa hình 1:500–1:1000) và bằng bước phân cấp đang chọn
    for (const h of [...new Set([1, kq.pc.buoc])].filter((x) => Math.max(kq.dMax, -kq.dMin) / x <= 4000)) {
      const dm = theTichDongMuc(kq, h, kq.a);
      r.push([`Đường đồng mức, khoảng cao đều h = ${so2(h)} m (CĐ1 mục 1.3.4)`, dm.dao.V, dm.dap.V, lech(dm.dao.V, kq.Vdao), lech(dm.dap.V, kq.Vdap)]);
    }
    const lu = S.luoi;
    if (lu) {
      let d1 = 0, d2 = 0, n = 0;
      for (const k of lu.idx) { const hh = lu.h[k]; if (hh !== hh) continue; n++; if (hh > 0) d1 += hh * lu.L * lu.L; else d2 -= hh * lu.L * lu.L; }
      r.push([`Lưới ô vuông ${so2(lu.L)} m, giá trị tại tâm ô (VolMining, Grid = ${so2(lu.L)} m) — ${n} ô, phủ ${soChu((n * lu.L * lu.L / kq.gauss.S) * 100, 1)} % vùng`, d1, d2, lech(d1, kq.Vdao), lech(d2, kq.Vdap)]);
      const g4 = luoi4Goc(lu.h, lu.cot, lu.hang, lu.L);
      r.push([`Lưới ô vuông ${so2(lu.L)} m, 4 góc V = S/4·Σh (CĐ1 mục 1.3.5) — chỉ ${g4.so} ô vuông nằm trọn trong vùng (${soChu((g4.S / kq.gauss.S) * 100, 1)} % diện tích)`, g4.dao, g4.dap, "", ""]);
    }
    return `<details class="tdg-ss"><summary>So sánh phương pháp tính (Chuyên đề 1 — TS. Trần Trung Anh)</summary>
      <table class="tdg-pc"><thead><tr><th>Phương pháp</th><th>${kq.dem2 ? "Hạ thấp" : "Đào"} (m³)</th><th>${kq.dem2 ? "Bồi" : "Đắp"} (m³)</th><th>Lệch</th></tr></thead><tbody>
      ${r.map(([t, a, b, la, lb]) => `<tr><td>${t}</td><td>${soChu(a, 1)}</td><td>${soChu(b, 1)}</td><td>${la}${lb ? `<br>${lb}` : ""}</td></tr>`).join("")}</tbody></table>
      <p class="muted small">Lệch tính so với lưới ô DEM (chính xác nhất — mỗi ô DEM một lăng trụ). Đường đồng mức: S<sub>i</sub> = diện tích phần Δz ≥ i·h lấy đúng từ các ô DEM,
      V = h·((S₀ + Sₙ)/2 + S₁ + … + Sₙ₋₁), phần đỉnh coi là hình chóp — chênh lệch giảm khi h nhỏ lại. Lưới ô vuông thưa (nút cos) chỉ lấy độ cao tại nút
      nên lệch nhiều ở địa hình gồ ghề; 4 góc bỏ các ô vuông bị ranh vùng cắt. Nguồn: Trần Trung Anh (2024), Chuyên đề 1 <i>Nghiên cứu lựa chọn phương pháp
      tính toán khối lượng khai thác mỏ bằng công nghệ UAV và công nghệ quét LiDAR mặt đất</i>, ĐH Mỏ - Địa chất.</p></details>`;
  }

  // ---- khung "Trên bản đồ": chọn kiểu hiện, bước phân cấp, đồng mức, lưới cos; bảng các cấp ----
  function phanVungHtml(kq) {
    const pv = S.pv, pc = kq.pc, hai = !!kq.dem2, tenDao = hai ? "Hạ thấp" : "Đào", tenDap = hai ? "Bồi" : "Đắp";
    const tongS = pc.dao.reduce((s, c) => s + c.S, 0) + pc.dap.reduce((s, c) => s + c.S, 0) || 1;
    const dong = (c, phia) => {
      const ma = `${phia}:${c.k}`, mau = (phia === "dao" ? MAU_DAO : MAU_DAP)[Math.min(5, c.k)], tong = phia === "dao" ? kq.Vdao : kq.Vdap;
      return `<tr data-lop="${ma}" class="${pv.lop === ma ? "chon" : ""}" title="Bấm để chỉ hiện cấp này trên bản đồ"><td><i class="tdg-o-mau" style="background:${mau}"></i>${phia === "dao" ? tenDao : tenDap} ${chuLop(c, phia)}</td>
        <td>${soChu(c.S, 1)}<small> ${soChu((c.S / tongS) * 100, 1)} %</small></td><td>${soChu(c.V, 1)}<small> ${tong > 0 ? soChu((c.V / tong) * 100, 1) : "0"} %</small></td></tr>`;
    };
    const buocOpt = [["", `Tự động (${so2(buocTuDong(Math.max(kq.dMax, -kq.dMin)))} m)`], ...BUOC.filter((b) => b >= 0.05 && Math.max(kq.dMax, -kq.dMin) / b <= 60 && Math.max(kq.dMax, -kq.dMin) / b >= 0.5).map((b) => [String(b), so2(b) + " m"])];
    const luoiOpt = [["tat", "Tắt"], ["tu", `Tự động (${so2(luoiTuDong(kq.gauss.S))} m)`], ...LUOI.filter((L) => kq.gauss.S / (L * L) <= 20000 && kq.gauss.S / (L * L) >= 4).map((L) => [String(L), so2(L) + " m"])];
    const sel = (ds, v) => ds.map(([a, b]) => `<option value="${a}"${String(v) === a ? " selected" : ""}>${b}</option>`).join("");
    return `<div class="tdg-pv">
      <div class="tdg-pv-dau">🗺 Phân vùng trên bản đồ <span class="muted small">— bấm vào vùng tô màu trên bản đồ để xem cos tại điểm</span></div>
      <div class="segmented tdg-pv-kieu" role="tablist">
        <button type="button" data-pv="tat" aria-selected="${pv.kieu === "tat"}">${tenDao} + ${tenDap.toLowerCase()}</button>
        <button type="button" data-pv="dao" aria-selected="${pv.kieu === "dao"}">Chỉ ${tenDao.toLowerCase()}</button>
        <button type="button" data-pv="dap" aria-selected="${pv.kieu === "dap"}">Chỉ ${tenDap.toLowerCase()}</button></div>
      <div class="tdg-pv-chon">
        <label>Phân cấp mỗi <select data-pv-buoc>${sel(buocOpt, pv.buoc || "")}</select></label>
        <label>Đường đồng mức <select data-pv-dm>${sel([["dz", "Chênh cao Δz (ranh đào/đắp đậm)"], ["cos", "Cos tự nhiên" + (hai ? " (DEM trước)" : "")], ["", "Tắt"]], pv.dm)}</select></label>
        <label>Lưới ô vuông cos <select data-pv-luoi>${sel(luoiOpt, pv.luoi)}</select></label>
      </div>
      <table class="tdg-pc tdg-pc-lop"><thead><tr><th>Cấp Δz</th><th>Diện tích (m²)</th><th>Khối lượng (m³)</th></tr></thead><tbody>
        ${pc.dao.map((c) => dong(c, "dao")).join("")}${pc.dap.map((c) => dong(c, "dap")).join("")}
        ${kq.nKhong ? `<tr><td><i class="tdg-o-mau"></i>Δz = 0</td><td>${soChu(kq.nKhong * kq.a, 1)}</td><td>0</td></tr>` : ""}</tbody></table>
      <p class="muted small tdg-pv-ghi">${hai ? "Hạ thấp = DEM trước cao hơn DEM sau; bồi = thấp hơn." : "Đào = cos tự nhiên (DEM) cao hơn mặt chuẩn; đắp = thấp hơn."}
        Đường đen đứt = ranh giới ${hai ? "hạ thấp – bồi" : "đào – đắp"} (Δz = 0). Nút lưới cos ghi ${hai ? "<b>hạ / bồi</b>, cos <b>S</b>au, cos <b>T</b>rước" : "<b>đào / đắp</b> (chiều cao thi công), <b>TK</b> = cos mặt chuẩn / thiết kế, <b>TN</b> = cos tự nhiên"} — phóng to bản đồ để thấy nhãn.</p>
      <div class="tdg-nut"><button type="button" class="btn small" data-tdg-act="luoicsv">⬇ CSV lưới cos (TT, X, Y, Zht, Ztc, Vi)</button></div>
    </div>`;
  }
  async function capNhatHienThi(phan) {
    const kq = S.kq; if (!kq) return;
    const pv = S.pv;
    const b = pv.buoc ? +pv.buoc : buocTuDong(Math.max(kq.dMax, -kq.dMin));
    if (!kq.pc || kq.pc.buoc !== b) kq.pc = phanCap(kq, b, kq.a);
    if (phan.luoi) {
      const L = pv.luoi === "tu" || pv.luoi === "tat" ? luoiTuDong(kq.gauss.S) : +pv.luoi;
      if (!S.luoi || S.luoi.L !== L) {
        try { S.luoi = await tinhLuoi(L); } catch (err) { S.h.toast(err.message); S.luoi = null; }
      }
    }
    if (phan.anh) veAnh();
    if (phan.dm) veDongMuc();
    if (phan.luoi || phan.anh) veLuoi();
    if (S.an) anHien(false, true);
    const ho = $("tdg-pv-hop"), ss = $("tdg-ss-hop");
    if (ho) { ho.innerHTML = phanVungHtml(kq); }
    if (ss) { const mo = ss.querySelector("details[open]"); ss.innerHTML = soSanhHtml(kq); if (mo) ss.querySelector("details").open = true; }
    if (!S.pvGoc) S.h.store.set("tdgPv", JSON.stringify({ buoc: pv.buoc, dm: pv.dm, luoi: pv.luoi }));
  }
  function anHien(hien, chiLop) {
    const m = S.map;
    S.an = !hien;
    for (const id of [...LOP_TDG, "tdg-dm0"]) if (m.getLayer(id)) m.setLayoutProperty(id, "visibility", hien ? "visible" : "none");
    if (chiLop) return;
    for (const mk of S.nhanDm || []) { if (hien) mk.addTo(m); else mk.remove(); }
    if (!hien) for (const n of S.nhanCos || []) { n.m.remove(); n.on = false; } else nhanCosTheoKhung();
  }
  // bấm bản đồ trong vùng tính → cos tại điểm (ô thông tin ở cột trái)
  async function bamBanDo(e) {
    const kq = S.kq;
    if (!kq || S.an || VN.dangVe || VN.dangGhim) return;
    if (S.map.getLayer("tdg-kt") && S.map.queryRenderedFeatures(e.point, { layers: ["tdg-kt"] }).length) return;
    const lon0 = kq.he.lon0, [X, Y] = wgsVn(e.lngLat.lat, e.lngLat.lng, lon0);
    if (!trongDaGiac(kq.vn, X, Y)) return;
    const { z, z0 } = await caoDoTai(kq, [[X, Y]]);
    const hai = !!kq.dem2, hh = z[0] - z0[0];
    let lop = "";
    if (hh === hh && kq.pc) {
      const phia = hh >= 0 ? "dao" : "dap", ds = kq.pc[phia], c = ds.length ? ds[Math.min(ds.length - 1, Math.floor(Math.abs(hh) / kq.pc.buoc))] : null;
      if (c) lop = `<tr><th>Thuộc cấp</th><td><i class="tdg-o-mau" style="background:${(phia === "dao" ? MAU_DAO : MAU_DAP)[Math.min(5, c.k)]}"></i>${chuLop(c, phia)}</td></tr>`;
    }
    const nhan = hh !== hh ? "không có số liệu" : hai ? (hh >= 0 ? `Hạ thấp <b>${soChu(hh, 3)}</b> m` : `Bồi thêm <b>${soChu(-hh, 3)}</b> m`) : hh >= 0 ? `Đào <b>${soChu(hh, 3)}</b> m` : `Đắp <b>${soChu(-hh, 3)}</b> m`;
    const html = `<div class="tdg-pop"><h4>${hai ? "⇄ Hai lần đo tại điểm" : "⛏ Cos tại điểm"}</h4><table>
      <tr><th>X (Bắc) · Y (Đông)</th><td>${soChu(X, 3)} · ${soChu(Y, 3)}</td></tr>
      <tr><th>${hai ? "Cos DEM trước" : "Cos tự nhiên (DEM)"}</th><td>${soChu(z[0], 3)} m</td></tr>
      <tr><th>${hai ? "Cos DEM sau" : "Cos mặt chuẩn / thiết kế"}</th><td>${soChu(z0[0], 3)} m</td></tr>
      <tr class="tdg-pop-h"><th>${hai ? "Thay đổi" : "Chiều cao thi công"}</th><td class="tdg-k-${hh >= 0 ? "dao" : "dap"}">${nhan}</td></tr>${lop}
      </table><p class="muted small">VN-2000, KTT ${lon0}° · ${e2(kq.dem.ten)}${hai ? " → " + e2(kq.dem2.ten) : ""}</p></div>`;
    setTimeout(() => new root.maplibregl.Popup({ maxWidth: "320px" }).setLngLat(e.lngLat).setHTML(html).addTo(S.map), 0);
  }
  const e2 = (s) => e(s);

  // ======================================================================= bề mặt từ điểm đo / đám mây điểm (như VolMining)
  const DELAU = "https://cdn.jsdelivr.net/npm/delaunator@5.1.0/delaunator.min.js";
  let delauP = null;
  function napDelaunator() {
    if (root.Delaunator) return Promise.resolve(root.Delaunator);
    if (delauP) return delauP;
    delauP = new Promise((ok, loi) => {
      const s = document.createElement("script"); s.src = DELAU; s.async = true;
      s.onload = () => (root.Delaunator ? ok(root.Delaunator) : loi(new Error("Delaunator")));
      s.onerror = () => { delauP = null; loi(new Error("Không tải được thư viện lưới tam giác (Delaunator) — cần mạng lần đầu")); };
      document.head.appendChild(s);
    });
    return delauP;
  }
  // lọc điểm mặt đất (lớp 2) nếu có, kiểm X Bắc / Y Đông
  function locDiem(X, Y, Z, C, tong, matDat, ten, M) {
    let soDat = 0;
    if (matDat && C) for (let i = 0; i < tong; i++) if (C[i] === 2) soDat++;
    let chon = null;
    if (soDat > 0) { chon = new Uint32Array(soDat); for (let i = 0, k = 0; i < tong; i++) if (C[i] === 2) chon[k++] = i; }
    const k0 = chon ? chon[0] : 0, dao = !(X[k0] >= 500000 && X[k0] <= 2650000) && Y[k0] >= 500000 && Y[k0] <= 2650000;
    const lay = (A, T) => (chon ? T.from(chon, (i) => A[i]) : A);
    let Xs = lay(X, Float64Array), Ys = lay(Y, Float64Array);
    if (dao) [Xs, Ys] = [Ys, Xs];
    const gd = !(Xs[0] >= 500000 && Xs[0] <= 2650000 && Ys[0] >= 330000 && Ys[0] <= 670000);   // ngoài miền VN-2000 → toạ độ giả định
    let Ms = null;
    if (M) { if (chon) { Ms = new Uint8Array(3 * chon.length); chon.forEach((i, k) => { Ms[3 * k] = M[3 * i]; Ms[3 * k + 1] = M[3 * i + 1]; Ms[3 * k + 2] = M[3 * i + 2]; }); } else Ms = M; }
    return { X: Xs, Y: Ys, Z: lay(Z, Float64Array), M: Ms, n: chon ? chon.length : tong, tong, soDat, loi: [], ten, gd };
  }
  async function docTepDiem(file, matDat, td) {
    const ten = file.name;
    if (/\.ply$/i.test(ten)) {
      if (file.size > 1.5e9) throw new Error("File PLY quá lớn (> 1,5 GB)");
      const r = docPly(await file.arrayBuffer()); r.ten = ten; r.tong = r.n;
      if (r.n < 3) throw new Error("Cần ít nhất 3 điểm");
      return r;
    }
    if (/\.(las|laz)$/i.test(ten)) {
      const dau = docLasDau(new DataView(await file.slice(0, 400).arrayBuffer()), true);
      if (/\.laz$/i.test(ten) || dau.nen) { const r = await docLaz(file, td); return locDiem(r.X, r.Y, r.Z, r.C, r.tong, matDat, ten, mau8(r.M)); }
      const tong = Math.min(dau.n, Math.floor((file.size - dau.off) / dau.len));
      if (!(tong > 0)) throw new Error("File LAS không có điểm");
      if (tong > 30e6) {                                      // quá nhiều để dựng lưới tam giác: đọc cả file, lấy đều 1 trong b điểm (≤ 15 triệu)
        const b = Math.ceil(tong / 15e6), m0 = Math.ceil(tong / b), CH = b * Math.floor((1 << 20) / b), rg = dau.rgb ? new Uint16Array(3 * m0) : null;
        const T = [Float64Array, Float64Array, Float64Array, Uint8Array], K = T.map((A) => new A(m0)), P = T.map((A) => new A(CH)), PM = rg ? new Uint16Array(3 * CH) : null; let k = 0;
        for (let i = 0; i < tong; i += CH) {
          const m = Math.min(CH, tong - i), buf = await file.slice(dau.off + i * dau.len, dau.off + (i + m) * dau.len).arrayBuffer();
          docLasDiem(dau, buf, P[0], P[1], P[2], P[3], 0, PM);
          for (let j = 0; j < m; j += b, k++) { for (let q = 0; q < 4; q++) K[q][k] = P[q][j]; if (rg) for (let q = 0; q < 3; q++) rg[3 * k + q] = PM[3 * j + q]; }
          td && td(i / tong, `đang đọc ${ten}, lấy 1/${b} điểm… ${Math.round((i / tong) * 100)} %`); await nhuong();
        }
        return locDiem(K[0], K[1], K[2], K[3], k, matDat, `${ten} (lấy 1/${b} điểm)`, mau8(rg));
      }
      const X = new Float64Array(tong), Y = new Float64Array(tong), Z = new Float64Array(tong), C = new Uint8Array(tong), M = dau.rgb ? new Uint16Array(3 * tong) : null;
      const CH = 1 << 20;
      for (let i = 0; i < tong; i += CH) {
        const m = Math.min(CH, tong - i), buf = await file.slice(dau.off + i * dau.len, dau.off + (i + m) * dau.len).arrayBuffer();
        docLasDiem(dau, buf, X, Y, Z, C, i, M);
        td && td(i / tong, `đang đọc ${ten}… ${Math.round((i / tong) * 100)} %`);
        await nhuong();
      }
      return locDiem(X, Y, Z, C, tong, matDat, ten, mau8(M));
    }
    const r = docDiemChu(await file.text());
    r.ten = ten; r.tong = r.n;
    if (r.n < 3) throw new Error("Cần ít nhất 3 điểm có X, Y, Z");
    return r;
  }
  const O_TIN = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50];
  // ảnh xem trước của bề mặt / đám mây điểm: màu độ cao + bóng đổ (từ lưới v), màu thật RGB (từ điểm, nếu file có màu)
  const THANG_CAO = [[0, [43, 131, 186]], [0.25, [171, 221, 164]], [0.5, [255, 255, 191]], [0.75, [253, 174, 97]], [1, [215, 25, 28]]];
  function mauCao(t) {
    t = Math.max(0, Math.min(1, t));
    for (let k = 1; k < THANG_CAO.length; k++) if (t <= THANG_CAO[k][0]) {
      const [t0, a] = THANG_CAO[k - 1], [t1, b] = THANG_CAO[k], u = (t - t0) / (t1 - t0 || 1);
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    }
    return THANG_CAO[THANG_CAO.length - 1][1];
  }
  function anhXemTin(v, W, H, o, E0, N0, lon0, X, Y, M, n) {
    const f = Math.max(1, Math.ceil(Math.max(W, H) / 1600)), pw = Math.ceil(W / f), ph = Math.ceil(H / f), sz = o * f;
    const zp = new Float32Array(pw * ph), dem = new Uint16Array(pw * ph);
    for (let j = 0; j < H; j++) { const r = ((j / f) | 0) * pw; for (let i = 0; i < W; i++) { const z = v[j * W + i]; if (z === z) { zp[r + ((i / f) | 0)] += z; dem[r + ((i / f) | 0)]++; } } }
    const vals = [];
    for (let k = 0; k < zp.length; k++) { zp[k] = dem[k] ? zp[k] / dem[k] : NaN; if (dem[k] && k % 7 === 0) vals.push(zp[k]); }
    vals.sort((a, b) => a - b);
    const lo = vals[Math.floor(vals.length * 0.01)] ?? 0, hi = vals[Math.floor(vals.length * 0.99)] ?? 1;
    const d = new Uint8ClampedArray(pw * ph * 4);
    const zA = (i, j) => { i = Math.max(0, Math.min(pw - 1, i)); j = Math.max(0, Math.min(ph - 1, j)); const z = zp[j * pw + i]; return z === z ? z : NaN; };
    const az = (315 * Math.PI) / 180, al = (45 * Math.PI) / 180;
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const k = j * pw + i, z = zp[k];
      if (z !== z) continue;
      let dx = (zA(i + 1, j) - zA(i - 1, j)) / (2 * sz), dy = (zA(i, j - 1) - zA(i, j + 1)) / (2 * sz);
      if (dx !== dx) dx = 0; if (dy !== dy) dy = 0;
      const doc = Math.atan(Math.hypot(dx, dy)), huong = Math.atan2(dy, -dx);
      const sh = Math.max(0, Math.cos(al) * Math.cos(doc) + Math.sin(al) * Math.sin(doc) * Math.cos(az - Math.PI / 2 - huong));
      const c = mauCao((z - lo) / (hi - lo || 1)), b = 0.55 + 0.45 * sh;
      d[4 * k] = c[0] * b; d[4 * k + 1] = c[1] * b; d[4 * k + 2] = c[2] * b; d[4 * k + 3] = 235;
    }
    const cao = d;
    let mau = null;
    if (M) {
      const sr = new Uint32Array(pw * ph), sg = new Uint32Array(pw * ph), sb = new Uint32Array(pw * ph), sn = new Uint32Array(pw * ph);
      for (let i = 0; i < n; i++) {
        const c = Math.floor((Y[i] - E0) / sz), r = Math.floor((N0 - X[i]) / sz);
        if (c < 0 || r < 0 || c >= pw || r >= ph) continue;
        const k = r * pw + c; sr[k] += M[3 * i]; sg[k] += M[3 * i + 1]; sb[k] += M[3 * i + 2]; sn[k]++;
      }
      const d2 = new Uint8ClampedArray(pw * ph * 4);
      for (let k = 0; k < pw * ph; k++) if (sn[k]) { d2[4 * k] = sr[k] / sn[k]; d2[4 * k + 1] = sg[k] / sn[k]; d2[4 * k + 2] = sb[k] / sn[k]; d2[4 * k + 3] = 255; }
      mau = d2;
    }
    const goc = [[E0, N0], [E0 + pw * sz, N0], [E0 + pw * sz, N0 - ph * sz], [E0, N0 - ph * sz]].map(([E, Nb]) => { const [la, lo2] = VN.vn2000ToWgs84(Nb, E, 0, lon0); return [lo2, la]; });
    return { cao, mau, goc, lo, hi, w: pw, h: ph, E0, N0, sz, lon0 };
  }
  // độ dài cạnh mép tối đa tự động: max(10 × trung vị, 2 × phân vị 99 %) độ dài cạnh tam giác
  function canhTuDong(co, tri) {
    const m = tri.length; if (!m) return Infinity;
    const buoc = Math.max(1, Math.floor(m / 200000)) | 1, ds = [];
    for (let e = 0; e < m; e += buoc) { const a = tri[e], b = tri[e % 3 === 2 ? e - 2 : e + 1]; ds.push(Math.hypot(co[2 * b] - co[2 * a], co[2 * b + 1] - co[2 * a + 1])); }
    ds.sort((x, y) => x - y);
    return Math.max(10 * ds[ds.length >> 1], 2 * ds[Math.floor(0.99 * (ds.length - 1))]);
  }
  // canh: "tu" = ranh theo dữ liệu (bỏ tam giác dài ở mép, cạnh mép tối đa opt.L hoặc tự động), "0" = phủ cả bao lồi,
  //       số = bỏ mọi tam giác có cạnh dài hơn số ô lưới đó
  async function dungBeMat(p, oChon, canh, lon0, td, opt = {}) {
    const D = await napDelaunator();
    let n = p.n, X = p.X, Y = p.Y, Z = p.Z, M = p.M || null, thua = 1;
    if (n > 6e6) {
      thua = Math.ceil(n / 6e6); const m = Math.ceil(n / thua), lay = (i) => i % thua === 0;
      X = X.filter((_, i) => lay(i)); Y = Y.filter((_, i) => lay(i)); Z = Z.filter((_, i) => lay(i));
      if (M) { const M2 = new Uint8Array(3 * m); for (let i = 0, k = 0; i < n; i += thua, k++) { M2[3 * k] = M[3 * i]; M2[3 * k + 1] = M[3 * i + 1]; M2[3 * k + 2] = M[3 * i + 2]; } M = M2; }
      n = m;
    }
    let eMin = Infinity, eMax = -Infinity, nMin = Infinity, nMax = -Infinity;
    for (let i = 0; i < n; i++) { if (Y[i] < eMin) eMin = Y[i]; if (Y[i] > eMax) eMax = Y[i]; if (X[i] < nMin) nMin = X[i]; if (X[i] > nMax) nMax = X[i]; }
    td && td(0.1, `đang dựng lưới tam giác ${n.toLocaleString("vi-VN")} điểm…`); await nhuong();
    // lưới tam giác + bộ nội suy lân cận tự nhiên (aplas.js) — điểm trùng toạ độ lấy Z trung bình như MATLAB
    const nn = VN.nnTao(Y, X, Z, D), dl = nn.dl;
    Z = nn.z;
    // bao lồi, hoặc ranh theo dữ liệu (bỏ tam giác dài lấp chỗ lõm / ngoài khu đo); diện tích
    let bao = Array.from(dl.hull, (i) => [X[i], Y[i]]), triV = dl.triangles, ranh = null;
    if (canh === "tu" || opt.L > 0) {
      const L = opt.L > 0 ? opt.L : canhTuDong(nn.co, dl.triangles), r = catMep(nn.co, dl.triangles, dl.halfedges, L);
      if (r.bo && r.vong && r.vong.length >= 3) {
        const t2 = new Uint32Array(3 * (dl.triangles.length / 3 - r.bo));
        for (let t = 0, k = 0; t < r.giu.length; t++) if (r.giu[t]) { t2[k++] = dl.triangles[3 * t]; t2[k++] = dl.triangles[3 * t + 1]; t2[k++] = dl.triangles[3 * t + 2]; }
        triV = t2; bao = r.vong.map((i) => [X[i], Y[i]]); ranh = { L, bo: r.bo };
      }
    }
    const Sb = Math.abs(dienTichGauss(bao).hai) / 2;
    let o = +oChon;
    if (!o) {
      const kc = Math.sqrt(Sb / n) / 4, gh = Math.sqrt(((eMax - eMin) * (nMax - nMin)) / 4e6);
      o = O_TIN.find((v) => v >= Math.max(kc, gh)) || 50;
    }
    const E0 = Math.floor(eMin / o) * o, N0 = Math.ceil(nMax / o) * o;
    const W = Math.max(1, Math.ceil((eMax - E0) / o)), H = Math.max(1, Math.ceil((N0 - nMin) / o));
    if (W * H > 30e6) throw new Error(`Lưới ${soChu(o, 2)} m có ${(W * H / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} triệu ô — chọn cỡ ô lớn hơn`);
    td && td(0.6, `đang nội suy lưới ${W}×${H} ô (${cm(o)})…`); await nhuong();
    const px = new Float64Array(n), py = new Float64Array(n);
    for (let i = 0; i < n; i++) { px[i] = (Y[i] - E0) / o; py[i] = (N0 - X[i]) / o; }
    const v = toTin(px, py, Z, triV, W, H, +canh || 0);
    td && td(0.85, "đang vẽ ảnh xem trước…"); await nhuong();
    let anh = null; if (!laGD(lon0)) try { anh = anhXemTin(v, W, H, o, E0, N0, lon0, X, Y, M, n); } catch (_) { anh = null; }
    // mức thô hơn (×2, ×4…) — tính nhanh vùng rộng
    const muc = [{ w: W, h: H, v, f: 1 }];
    while (muc[muc.length - 1].w > 512 || muc[muc.length - 1].h > 512) {
      const a = muc[muc.length - 1], w = Math.ceil(a.w / 2), h = Math.ceil(a.h / 2), b = new Float32Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        let s = 0, c = 0;
        for (let jj = 2 * j; jj < Math.min(a.h, 2 * j + 2); jj++) for (let ii = 2 * i; ii < Math.min(a.w, 2 * i + 2); ii++) { const z = a.v[jj * a.w + ii]; if (z === z) { s += z; c++; } }
        b[j * w + i] = c ? s / c : NaN;
      }
      muc.push({ w, h, v: b, f: a.f * 2 });
    }
    let zMin = Infinity, zMax = -Infinity; for (let i = 0; i < n; i++) { if (Z[i] < zMin) zMin = Z[i]; if (Z[i] > zMax) zMax = Z[i]; }
    // mẫu điểm để vẽ (≤ 20 000)
    const buoc = Math.max(1, Math.ceil(n / 20000)), mau = [];
    for (let i = 0; i < n; i += buoc) mau.push([X[i], Y[i]]);
    const T = 256;
    const id = "tin" + ++S.tinSeq;
    return {
      id, ten: p.ten, laTin: true, n, tong: p.tong, soDat: p.soDat, thua, o, zMin, zMax, Sb, bao, ranh, mau, khung: [nMin, eMin, nMax, eMax], canh: +canh || 0, nn, anh, xem: anh ? (anh.mau ? "mau" : "cao") : "an",
      dem: { gsd: o }, vn: { aff: [E0, o, 0, N0, 0, -o], crs: "vn2000", lon0 },
      muc: muc.map((m) => ({ w: m.w, h: m.h, fx: W / m.w, fy: H / m.h, tw: T, th: T, tiled: true })),
      async duyet(li, x0, y0, x1, y1, cb) {
        const L = muc[li];
        x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(L.w, Math.ceil(x1)); y1 = Math.min(L.h, Math.ceil(y1));
        if (x1 <= x0 || y1 <= y0) return;
        const ds = [];
        for (let ty = Math.floor(y0 / T); ty <= Math.floor((y1 - 1) / T); ty++) for (let tx = Math.floor(x0 / T); tx <= Math.floor((x1 - 1) / T); tx++) ds.push([tx * T, ty * T]);
        for (let k = 0; k < ds.length; k++) {
          const [ox, oy] = ds[k], w = Math.min(T, L.w - ox), h = Math.min(T, L.h - oy), t = new Float32Array(T * T);
          t.fill(NaN);
          for (let j = 0; j < h; j++) t.set(L.v.subarray((oy + j) * L.w + ox, (oy + j) * L.w + ox + w), j * T);
          if ((await cb({ v: t, w: T, h: T, wHieu: w, hHieu: h }, ox, oy, k, ds.length)) === false) return;
        }
      },
      async docVung(li, x0, y0, x1, y1) {
        const L = muc[li];
        x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(L.w, Math.ceil(x1)); y1 = Math.min(L.h, Math.ceil(y1));
        if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) > 2048 * 2048) return null;
        const w = x1 - x0, h = y1 - y0, out = new Float32Array(w * h);
        for (let j = 0; j < h; j++) out.set(L.v.subarray((y0 + j) * L.w + x0, (y0 + j) * L.w + x1), j * w);
        return { w, h, v: out };
      },
    };
  }
  function veTin(d) {
    if (laGD(d.vn.lon0)) return;
    const m = S.map, lon0 = d.vn.lon0, ll = ([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, lon0); return [lo, la]; };
    const ring = d.bao.map(ll); ring.push(ring[0]);
    const gj = { type: "FeatureCollection", features: [{ type: "Feature", properties: { k: "bao" }, geometry: { type: "LineString", coordinates: ring } }]
      .concat(d.mau.map((p) => ({ type: "Feature", properties: { k: "d" }, geometry: { type: "Point", coordinates: ll(p) } }))) };
    const id = "tdg-" + d.id;
    // ảnh bề mặt nằm DƯỚI các lớp bản vẽ (📂 Lớp file: giao thông, thuỷ hệ… của bình đồ phải đè lên trên)
    const lopCad = m.getStyle().layers.find((l) => /^lf\d+-/.test(l.id));
    if (d.anh) anhPhu(id + "-anh", anhTin(d), { layout: { visibility: d.xem === "an" ? "none" : "visible" }, paint: { "raster-opacity": 0.92 } }, lopCad ? lopCad.id : undefined);
    m.addSource(id, { type: "geojson", data: gj });
    m.addLayer({ id: id + "-bao", type: "line", source: id, filter: ["==", ["get", "k"], "bao"], paint: { "line-color": "#6a1b9a", "line-width": 1.8, "line-dasharray": [2, 1] } });
    m.addLayer({ id: id + "-diem", type: "circle", source: id, minzoom: d.anh ? 19 : 15, filter: ["==", ["get", "k"], "d"], paint: { "circle-radius": 1.6, "circle-color": "#6a1b9a", "circle-opacity": 0.7 } });
  }
  function boTin(id) {
    const m = S.map, d = S.tin.find((x) => x.id === id);
    for (const s of ["-diem", "-bao", "-anh"]) if (m.getLayer("tdg-" + id + s)) m.removeLayer("tdg-" + id + s);
    for (const s of ["", "-anh"]) if (m.getSource("tdg-" + id + s)) m.removeSource("tdg-" + id + s);
    ANH.delete("tdg-" + id + "-anh");
    S.tin = S.tin.filter((x) => x.id !== id);
    if (S.kq && [S.kq.dem, S.kq.dem2].some((q) => q && (q === d || q.goc === d))) { boHienThi(); boLop(["tdg-vung"]); S.kq = null; $("tdg-kq").innerHTML = ""; }
    veDsTin(); lamMoiDs();
  }
  function veDsTin() {
    const ul = $("tdg-tin-ds"); if (!ul) return;
    ul.innerHTML = S.tin.map((d) => `<li data-id="${d.id}"><b>📍 ${e(d.ten)}</b> — ${d.n.toLocaleString("vi-VN")} điểm${d.soDat ? " mặt đất (lớp 2)" : ""}${d.thua > 1 ? ` (lấy 1/${d.thua})` : ""},
      ô ${cm(d.o)}, cos ${soChu(d.zMin, 2)} … ${soChu(d.zMax, 2)} m, ${d.ranh ? `ranh theo dữ liệu ${soChu(d.Sb, 0)} m² (bỏ ${d.ranh.bo.toLocaleString("vi-VN")} tam giác mép dài > ${soChu(d.ranh.L, 0)} m)` : `bao lồi ${soChu(d.Sb, 0)} m²`}, ${laGD(d.vn.lon0) ? "<b>toạ độ giả định</b> (không hiện trên bản đồ)" : `KTT ${d.vn.lon0}°`}
      <span class="tdg-tin-nut">${d.anh ? `<button type="button" class="btn small ghost" data-tin-act="xem" title="Ảnh trên bản đồ: ${d.anh.mau ? "màu thật (RGB của điểm) → " : ""}màu độ cao → ẩn">${{ mau: "🎨", cao: "⛰", an: "🙈" }[d.xem]}</button>` : ""}${laGD(d.vn.lon0) ? "" : `<button type="button" class="btn small ghost" data-tin-act="zoom" title="Phóng tới">⤢</button>`}<button type="button" class="btn small ghost" data-tin-act="xoa" title="Bỏ bề mặt này">✕</button></span></li>`).join("");
  }
  async function moTepDiem(file) {
    const td = tienDo($("tdg-tien"));
    try {
      td(0, `đang đọc ${file.name}…`);
      const p = await docTepDiem(file, $("tdg-tin-dat").checked, td);
      const lon0 = p.gd ? GD : lon0Tep();
      const d = await dungBeMat(p, $("tdg-tin-o").value, $("tdg-tin-canh").value, lon0, td);
      S.tin.push(d); veTin(d); veDsTin(); lamMoiDs();
      const xs = p.gd ? null : d.bao.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, lon0); return [lo, la]; });
      if (xs) S.map.fitBounds([[Math.min(...xs.map((q) => q[0])), Math.min(...xs.map((q) => q[1]))], [Math.max(...xs.map((q) => q[0])), Math.max(...xs.map((q) => q[1]))]], { padding: 40, maxZoom: 19 });
      // chọn sẵn bề mặt vừa dựng + bao lồi của nó
      if (S.tab === "md") {
        // file đầu → hiện trạng; đã có hiện trạng → file mới làm hiện trạng, file cũ làm tham chiếu (mở chu kỳ 1 rồi chu kỳ 2)
        const cu = $("tdg-md-ht").value;
        $("tdg-md-ht").value = d.id;
        if (cu && cu !== d.id) $("tdg-md-tc").value = cu;
        if (p.gd) $("tdg-md-vung").value = "khung:" + d.id;
      }
      const sel = $(S.tab === "hai" ? "tdg-sau" : "tdg-dem"); sel.value = d.id;
      const sv = $(S.tab === "hai" ? "tdg-vung2" : "tdg-vung"); if ([...sv.options].some((op) => op.value === "tin:" + d.id)) sv.value = "tin:" + d.id;
      if (S.tab === "hai") capNhatMuc($("tdg-truoc"), $("tdg-vung2"), $("tdg-muc2"), true); else capNhatMuc($("tdg-dem"), $("tdg-vung"), $("tdg-muc"));
      S.h.toast(`Đã dựng bề mặt từ ${d.n.toLocaleString("vi-VN")} điểm${p.loi.length ? ` (bỏ ${p.loi.length} dòng không đọc được: ${p.loi.slice(0, 5).join(", ")}${p.loi.length > 5 ? "…" : ""})` : ""}${p.gd ? " — toạ độ không thuộc miền VN-2000: coi là toạ độ giả định, chỉ tính ở thẻ ☁ Mây điểm, không hiện trên bản đồ" : ""}`);
    } catch (err) {
      S.h.toast("⚠ " + (err.message || err));
    } finally { $("tdg-tien").hidden = true; }
  }

  // ======================================================================= chuỗi DEM, mặt cắt tự động, kiểm tra DEM, LAZ / PLY (hàm thuần)
  // lý trình "Km0+010", "Km1+250,5"
  function lyTrinhChu(l) {
    const km = Math.floor(l / 1000 + 1e-9), m = Math.max(0, l - km * 1000);
    const le = Math.abs(m - Math.round(m)) >= 0.05, s = le ? m.toFixed(1).replace(".", ",") : String(Math.round(m));
    return `Km${km}+${s.padStart(le ? 5 : 3, "0")}`;
  }
  // diện tích đào (d > 0) và đắp (d < 0) của một mặt cắt: d cách đều `buoc`, tuyến tính từng đoạn (cắt đúng chỗ d = 0), bỏ đoạn có NaN
  function dienTichMatCat(d, buoc) {
    let dao = 0, dap = 0, rong = 0;
    for (let i = 0; i + 1 < d.length; i++) {
      const a = d[i], b = d[i + 1];
      if (a !== a || b !== b) continue;
      rong += buoc;
      if (a >= 0 && b >= 0) dao += ((a + b) / 2) * buoc;
      else if (a <= 0 && b <= 0) dap -= ((a + b) / 2) * buoc;
      else {
        const t = a / (a - b);
        if (a > 0) { dao += (a * t * buoc) / 2; dap += (-b * (1 - t) * buoc) / 2; }
        else { dap += (-a * t * buoc) / 2; dao += (b * (1 - t) * buoc) / 2; }
      }
    }
    return { dao, dap, rong };
  }
  // trạm mặt cắt dọc tuyến pts [[X Bắc, Y Đông]…]: lý trình 0, kc, 2kc… và điểm cuối; pháp tuyến phải (nX, nY) — mặt cắt vẽ từ trái sang phải
  function tramTuyen(pts, kc) {
    const seg = []; let L = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy);
      if (l > 1e-9) { seg.push({ a: pts[i], dx: dx / l, dy: dy / l, l0: L, l }); L += l; }
    }
    if (!seg.length || !(kc > 0)) return { L: 0, tram: [] };
    const ls = [];
    for (let l = 0; l < L - 1e-6; l += kc) ls.push(l);
    ls.push(L);
    const tram = ls.map((l) => {
      let k = seg.findIndex((s) => l <= s.l0 + s.l + 1e-9); if (k < 0) k = seg.length - 1;
      const s = seg[k], t = Math.min(s.l, Math.max(0, l - s.l0));
      let tx = s.dx, ty = s.dy;
      if (s.l - t < 1e-6 && k + 1 < seg.length) { tx += seg[k + 1].dx; ty += seg[k + 1].dy; }   // tại đỉnh gãy: phân giác
      const nn = Math.hypot(tx, ty) || 1; tx /= nn; ty /= nn;
      return { l, X: s.a[0] + s.dx * t, Y: s.a[1] + s.dy * t, tX: tx, tY: ty, nX: -ty, nY: tx };
    });
    return { L, tram };
  }
  // kiểm tra DEM bằng điểm đo — Điều 9 khoản 1 điểm đ, e TT 07/2021/TT-BTNMT: m ≤ m_cp; |v| ≤ Δ = 2·m_cp; số điểm có |v| ∈ [0,7Δ; Δ] ≤ 10 %
  function thongKeKiemTra(v, mcp) {
    let n = 0, s = 0, s2 = 0, mx = 0, vuot = 0, n70 = 0;
    const gh = 2 * mcp;
    for (const x of v) {
      if (x !== x) continue;
      n++; s += x; s2 += x * x;
      const a = Math.abs(x); if (a > mx) mx = a;
      if (a > gh) vuot++; else if (a >= 0.7 * gh) n70++;
    }
    if (!n) return { n: 0 };
    const tb = s / n, m = Math.sqrt(s2 / n);
    let sv = 0; for (const x of v) if (x === x) sv += (x - tb) ** 2;
    const sigma = n > 1 ? Math.sqrt(sv / (n - 1)) : NaN;
    return { n, tb, m, sigma, max: mx, mcp, gh, vuot, n70, ty70: n70 / n, dat: { m: m <= mcp, gh: vuot === 0, ty: n70 / n <= 0.1 } };
  }
  // chuỗi lần đo: cộng dồn từng kỳ (CM) và đầu – cuối (FLSM) — Wen, Yao và cs. (2026); thay đổi thuần = bồi − hạ
  function tongChuoi(ky, dc) {
    const cm = ky.reduce((a, k) => ({ dao: a.dao + k.Vdao, dap: a.dap + k.Vdap }), { dao: 0, dap: 0 });
    const netCM = cm.dap - cm.dao, netF = dc.Vdap - dc.Vdao;
    return { cm, netCM, netF, lech: Math.abs(netCM - netF), lechTD: netF ? Math.abs(netCM - netF) / Math.abs(netF) : NaN };
  }
  // PLY (ascii, binary_little_endian, binary_big_endian): phần tử vertex x, y, z → {X Bắc, Y Đông, Z}
  function docPly(buf) {
    const u8 = new Uint8Array(buf), head = new TextDecoder("latin1").decode(u8.subarray(0, Math.min(u8.length, 1 << 16)));
    const k = head.indexOf("end_header");
    if (!/^ply\s/.test(head) || k < 0) throw new Error("Không phải file PLY");
    let p0 = k + 10; if (head[p0] === "\r") p0++; if (head[p0] === "\n") p0++;
    let fmt = ""; const els = []; let cur = null;
    for (const ln of head.slice(0, k).split(/\r?\n/)) {
      const t = ln.trim().split(/\s+/);
      if (t[0] === "format") fmt = t[1];
      else if (t[0] === "element") { cur = { ten: t[1], n: +t[2], props: [] }; els.push(cur); }
      else if (t[0] === "property" && cur) cur.props.push(t[1] === "list" ? { list: true, ten: t[4] } : { kieu: t[1], ten: t[2] });
    }
    const vi = els.findIndex((e) => e.ten === "vertex");
    if (vi < 0) throw new Error("File PLY không có phần tử vertex");
    const v = els[vi], ix = v.props.findIndex((p) => p.ten === "x"), iy = v.props.findIndex((p) => p.ten === "y"), iz = v.props.findIndex((p) => p.ten === "z");
    if (ix < 0 || iy < 0 || iz < 0) throw new Error("File PLY thiếu x, y hoặc z");
    const n = v.n, A = new Float64Array(n), B = new Float64Array(n), Z = new Float64Array(n);
    if (fmt === "ascii") {
      const dong = new TextDecoder("latin1").decode(u8.subarray(p0)).split(/\r?\n/);
      let r = 0; for (let e = 0; e < vi; e++) r += els[e].n;
      for (let i = 0; i < n; i++) { const t = (dong[r + i] || "").trim().split(/\s+/); A[i] = +t[ix]; B[i] = +t[iy]; Z[i] = +t[iz]; }
    } else if (/^binary_(little|big)_endian$/.test(fmt)) {
      const le = fmt === "binary_little_endian", KT = { char: 1, int8: 1, uchar: 1, uint8: 1, short: 2, int16: 2, ushort: 2, uint16: 2, int: 4, int32: 4, uint: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };
      const coDinh = (e) => { let s = 0; for (const p of e.props) { if (p.list || !KT[p.kieu]) throw new Error("PLY nhị phân có danh sách / kiểu lạ trước hoặc trong vertex — chưa đọc được"); s += KT[p.kieu]; } return s; };
      let off = p0; for (let e = 0; e < vi; e++) off += coDinh(els[e]) * els[e].n;
      const L = coDinh(v), dv = new DataView(buf), vt = [];
      let o = 0; for (const p of v.props) { vt.push(o); o += KT[p.kieu]; }
      const doc = (p, q) => {
        switch (v.props[p].kieu) {
          case "char": case "int8": return dv.getInt8(q); case "uchar": case "uint8": return dv.getUint8(q);
          case "short": case "int16": return dv.getInt16(q, le); case "ushort": case "uint16": return dv.getUint16(q, le);
          case "int": case "int32": return dv.getInt32(q, le); case "uint": case "uint32": return dv.getUint32(q, le);
          case "float": case "float32": return dv.getFloat32(q, le); default: return dv.getFloat64(q, le);
        }
      };
      if (off + L * n > buf.byteLength) throw new Error("File PLY bị cụt");
      for (let i = 0; i < n; i++) { const q = off + i * L; A[i] = doc(ix, q + vt[ix]); B[i] = doc(iy, q + vt[iy]); Z[i] = doc(iz, q + vt[iz]); }
    } else throw new Error(`Định dạng PLY "${fmt}" chưa hỗ trợ`);
    // x = Đông, y = Bắc (thường gặp); ngược thì đảo
    const laN = (x) => x >= 500000 && x <= 2650000, laE = (x) => x >= 330000 && x <= 670000;
    if (laE(A[0]) && laN(B[0])) return { X: B, Y: A, Z, n, loi: [], dao: false };
    if (laN(A[0]) && laE(B[0])) return { X: A, Y: B, Z, n, loi: [], dao: true };
    return { X: B, Y: A, Z, n, loi: [], dao: false, gd: true };   // toạ độ giả định (hoặc phần mềm đã dời gốc khi xuất)
  }

  // ======================================================================= LAZ (laz-perf, WebAssembly)
  const LAZP = "https://cdn.jsdelivr.net/npm/laz-perf@0.0.7/lib/web/";
  let lazP = null;
  function napLazPerf() {
    if (lazP) return lazP;
    lazP = new Promise((ok, loi) => {
      const xong = () => root.createLazPerf({ locateFile: (f) => LAZP + f }).then(ok, loi);
      if (root.createLazPerf) { xong(); return; }
      const s = document.createElement("script"); s.src = LAZP + "laz-perf.js"; s.async = true;
      s.onload = () => (root.createLazPerf ? xong() : loi(new Error("laz-perf")));
      s.onerror = () => { lazP = null; loi(new Error("Không tải được bộ giải nén LAZ (laz-perf) — cần mạng lần đầu")); };
      document.head.appendChild(s);
    });
    return lazP;
  }
  async function docLaz(file, td) {
    if (file.size > 1.5e9) throw new Error("File LAZ quá lớn để giải nén trên trình duyệt (> 1,5 GB) — tách / thưa điểm trước");
    const buf = new Uint8Array(await file.arrayBuffer());
    const dau = docLasDau(new DataView(buf.buffer), true);
    const LP = await napLazPerf();
    const fp = LP._malloc(buf.byteLength);
    LP.HEAPU8.set(buf, fp);
    const lz = new LP.LASZip();
    try {
      lz.open(fp, buf.byteLength);
      const tong = lz.getCount(), len = lz.getPointLength();
      if (tong > 30e6) throw new Error(`File có ${tong.toLocaleString("vi-VN")} điểm — quá nhiều (≤ 30 triệu)`);
      const dp = LP._malloc(len), X = new Float64Array(tong), Y = new Float64Array(tong), Z = new Float64Array(tong), C = new Uint8Array(tong), rg = dau.rgb, M = rg ? new Uint16Array(3 * tong) : null;
      let H8 = LP.HEAPU8, dv = new DataView(H8.buffer);
      for (let i = 0; i < tong; i++) {
        lz.getPoint(dp);
        // bộ nhớ wasm có thể nới rộng khi giải nén khúc mới → buffer cũ bị tách, lấy lại
        if (LP.HEAPU8.buffer !== H8.buffer) { H8 = LP.HEAPU8; dv = new DataView(H8.buffer); }
        Y[i] = dv.getInt32(dp, true) * dau.sx + dau.ox;
        X[i] = dv.getInt32(dp + 4, true) * dau.sy + dau.oy;
        Z[i] = dv.getInt32(dp + 8, true) * dau.sz + dau.oz;
        C[i] = H8[dp + dau.lop] & dau.mask;
        if (M) { M[3 * i] = dv.getUint16(dp + rg, true); M[3 * i + 1] = dv.getUint16(dp + rg + 2, true); M[3 * i + 2] = dv.getUint16(dp + rg + 4, true); }
        if (i % 250000 === 249999) { td && td(i / tong, `đang giải nén ${file.name}… ${Math.round((i / tong) * 100)} %`); await nhuong(); }
      }
      LP._free(dp);
      return { X, Y, Z, C, M, tong, dau };
    } finally { lz.delete(); LP._free(fp); }
  }

  // ======================================================================= chuỗi nhiều lần đo (CM / FLSM)
  function veDsChuoi() {
    const ul = $("tdg-chuoi-ds"); if (!ul) return;
    const ds = dsDem(), co = new Set(ds.map((d) => d.id));
    S.chuoi = (S.chuoi || []).filter((x) => co.has(x.id));
    for (const d of ds) if (!S.chuoi.some((x) => x.id === d.id)) S.chuoi.push({ id: d.id, chon: true });
    ul.innerHTML = S.chuoi.map((x, i) => { const d = ds.find((q) => q.id === x.id);
      return `<li data-id="${e(x.id)}"><label><input type="checkbox" data-chuoi-chon ${x.chon ? "checked" : ""}> <b>${i + 1}.</b> <span>${d.laTin ? "📍 " : ""}${e(d.ten)}</span></label>
        <span><button type="button" class="btn small ghost" data-chuoi="len" title="Lên (sớm hơn)" ${i ? "" : "disabled"}>⬆</button><button type="button" class="btn small ghost" data-chuoi="xuong" title="Xuống (muộn hơn)" ${i < S.chuoi.length - 1 ? "" : "disabled"}>⬇</button></span></li>`; }).join("")
      || `<li class="muted">Chưa có DEM / bề mặt nào</li>`;
  }
  async function tinhChuoi() {
    const ds = dsDem(), chon = (S.chuoi || []).filter((x) => x.chon).map((x) => ds.find((d) => d.id === x.id)).filter(Boolean);
    if (chon.length < 2) { S.h.toast("Chọn ít nhất 2 DEM / bề mặt (nên ≥ 3) theo thứ tự thời gian"); return; }
    if (chon.some((d) => laGD(d.vn.lon0))) { S.h.toast(LOI_GD); return; }
    const kqEl = $("tdg-kq"), td = tienDo($("tdg-tien")), d0 = chon[0];
    let vn, ten;
    const sv = $("tdg-vung2").value;
    if (sv === "toan") { const he = heDem(d0), m0 = d0.muc[0]; vn = d0.bao ? d0.bao.map((p) => p.slice()) : [[0, 0], [m0.w, 0], [m0.w, m0.h], [0, m0.h]].map(([c, r]) => he.pxVn(c, r)); ten = `Toàn bộ ${d0.ten}`; }
    else { const v = dsVung().find((x) => x.ma === sv); if (!v) { S.h.toast("Chọn vùng tính"); return; } vn = vungVn(v, d0.vn.lon0); ten = v.ten; }
    // cỡ ô chung: mức tự chọn của DEM đầu, các DEM sau lấy mức có cỡ ô gần nhất
    const S0 = dienTichGauss(vn).S, oMuc = cacMuc(d0, S0)[mucTuDong(cacMuc(d0, S0))].o;
    const mucGan = (d, vnd) => { const ms = cacMuc(d, dienTichGauss(vnd).S); let b = ms[0]; for (const m of ms) if (Math.abs(Math.log(m.o / oMuc)) < Math.abs(Math.log(b.o / oMuc))) b = m; return b.li; };
    const qd = docQuyDoi();
    $("tdg-tinh3").disabled = true; kqEl.innerHTML = "";
    const t0 = performance.now();
    try {
      const cap = [];
      for (let i = 0; i + 1 < chon.length; i++) cap.push([chon[i], chon[i + 1], `Kỳ ${i + 1}`]);
      if (chon.length > 2) cap.push([chon[0], chon[chon.length - 1], "Đầu – cuối"]);
      const kqs = [];
      for (let k = 0; k < cap.length; k++) {
        const [a, b, nhan] = cap[k], vnA = a.vn.lon0 === d0.vn.lon0 ? vn : vn.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, d0.vn.lon0); return wgsVn(la, lo, a.vn.lon0); });
        const r = await tinhKhoiLuong({ dem: a, dem2: b, vungVn: vnA, li: mucGan(a, vnA), tienDo: (p, ch) => td((k + p) / cap.length, `${nhan}: ${a.ten} → ${b.ten} — ${ch}`) });
        Object.assign(r, { dem: a, dem2: b, vung: { ten }, qd, nhan, giay: 0 });
        r.pc = phanCap(r, buocTuDong(Math.max(r.dMax, -r.dMin)), r.a);
        kqs.push(r);
      }
      const ky = chon.length > 2 ? kqs.slice(0, -1) : kqs, dc = kqs[kqs.length - 1];
      const tc = tongChuoi(ky, dc);
      donBanDo("kl");
      S.chuoiKq = { kqs, ky, dc, tc, chon, ten, giay: (performance.now() - t0) / 1000 };
      veChuoi();
      await chonKyChuoi(kqs.length - 1);
      cuonToiKq();
    } catch (err) {
      kqEl.innerHTML = `<p class="tdg-loi">⚠ ${e(err.message || err)}</p>`;
    } finally { $("tdg-tinh3").disabled = false; $("tdg-tien").hidden = true; }
  }
  function veChuoi() {
    const c = S.chuoiKq, tc = c.tc, kqEl = $("tdg-kq"), nhieu = c.chon.length > 2;
    const dong = (r, i) => `<tr data-ky="${i}" class="${S.chuoiChon === i ? "chon" : ""}" title="Bấm để xem phân vùng của kỳ này trên bản đồ"><td>${e(r.nhan)}: ${e(r.dem.ten)} → ${e(r.dem2.ten)}</td>
      <td>${soChu(r.Vdao, 1)}</td><td>${soChu(r.Vdap, 1)}</td><td>${soChu(r.Vdap - r.Vdao, 1)}</td></tr>`;
    const ct = [`V_{\\text{CM}} = \\sum_{i=1}^{${c.chon.length - 1}} V\\bigl(\\text{DEM}_i - \\text{DEM}_{i+1}\\bigr),\\qquad V_{\\text{FLSM}} = V\\bigl(\\text{DEM}_1 - \\text{DEM}_{${c.chon.length}}\\bigr)`,
      `\\Delta V_{\\text{thuần}} = V_{\\text{bồi}} - V_{\\text{hạ}},\\qquad \\delta = \\frac{\\lvert \\Delta V_{\\text{CM}} - \\Delta V_{\\text{FLSM}}\\rvert}{\\lvert \\Delta V_{\\text{FLSM}}\\rvert} = \\frac{${tx(tc.lech, 1)}}{${tx(Math.abs(tc.netF), 1)}} = ${tx(tc.lechTD * 100, 3)}\\,\\%`];
    kqEl.innerHTML = `<h3>📅 Chuỗi ${c.chon.length} lần đo — ${e(c.ten)}</h3>
      <table class="tdg-pc tdg-pc-ky"><thead><tr><th>Kỳ</th><th>Hạ thấp (m³)</th><th>Bồi (m³)</th><th>Thuần (m³)</th></tr></thead><tbody>
      ${c.kqs.map(dong).join("")}</tbody></table>
      ${nhieu ? bang([
        ["Cộng dồn từng kỳ (CM)", `hạ thấp <b>${soChu(tc.cm.dao, 1)}</b> · bồi <b>${soChu(tc.cm.dap, 1)}</b> · thuần ${soChu(tc.netCM, 1)} m³`, "tdg-dao"],
        ["Đầu – cuối (FLSM)", `hạ thấp <b>${soChu(c.dc.Vdao, 1)}</b> · bồi <b>${soChu(c.dc.Vdap, 1)}</b> · thuần ${soChu(tc.netF, 1)} m³`, "tdg-dap"],
        ["CM − FLSM (hạ thấp)", `${soChu(tc.cm.dao - c.dc.Vdao, 1)} m³ — phần đào rồi lấp lại giữa các kỳ (FLSM không thấy)`],
        ["Độ khớp thay đổi thuần δ", `${soChu(tc.lech, 1)} m³ = ${soChu(tc.lechTD * 100, 3)} %${tc.lechTD > 0.02 ? ' — <span class="tdg-canh">lớn: kiểm tra vùng phủ, cỡ ô, độ khớp các DEM</span>' : ""}`],
        ["Thời gian tính", `${soChu(c.giay, 1)} giây`]]) : ""}
      <div id="tdg-chuoi-ct"></div>
      <details class="tdg-ct-hop"><summary>Công thức (Wen, Yao và cs., 2026)</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}
      <p class="muted small">CM (Cumulative Method) cộng khối lượng hạ thấp / bồi của từng cặp lần đo liên tiếp — thấy cả chỗ đào rồi lấp lại (khai thác, san lấp nhiều đợt);
      FLSM (First–Last Subtraction Method) chỉ trừ lần đầu với lần cuối — ít cộng dồn sai số DEM khi không có đào lấp lặp lại. Thay đổi thuần hai cách gần bằng nhau
      (về lý thuyết bằng nhau); chênh lệch δ cho biết độ khớp giữa các DEM và cách nội suy. Nguồn: Wen Y., Yao X. và cs. (2026), <i>Calculation of Excavation Volume in
      Open-Pit Mines Under Complex Conditions Based on Multi-Source Stereo Remote Sensing</i>, Remote Sensing 18(4):654.</p></details>`;
    veCongThuc(kqEl);
    kqEl.onchange = null;
    kqEl.onclick = (ev) => { const tr = ev.target.closest("tr[data-ky]"); if (tr) chonKyChuoi(+tr.dataset.ky); };
  }
  async function chonKyChuoi(i) {
    const c = S.chuoiKq, r = c.kqs[i];
    S.chuoiChon = i;
    document.querySelectorAll("#tdg-kq tr[data-ky]").forEach((tr) => tr.classList.toggle("chon", +tr.dataset.ky === i));
    boHienThi();
    S.kq = r; S.luoi = null; S.pv.lop = null; S.pv.kieu = "tat";
    veVung(r.vn, r.dem.vn.lon0);
    hienKhoiLuong(r, true, $("tdg-chuoi-ct"));
    // bấm hàng kỳ vẫn hoạt động sau khi khung chi tiết gắn sự kiện riêng
    await capNhatHienThi({ anh: true, dm: true, luoi: true });
    if (S.an) anHien(true);
  }

  // ======================================================================= mặt cắt tự động theo tuyến
  function dsTuyen() { return (VN.hinhVeDs ? VN.hinhVeDs() : []).filter((h) => h.loai === "duong" && h.pts && h.pts.length >= 2); }
  async function tinhMatCatTuyen() {
    const d = dsDem().find((x) => x.id === $("tdg-mc-dem").value);
    if (!d) { S.h.toast("Chưa có DEM / bề mặt"); return; }
    if (laGD(d.vn.lon0)) { S.h.toast(LOI_GD); return; }
    const tu = dsTuyen().find((h) => "hv:" + h.id === $("tdg-mc-tuyen").value);
    if (!tu) { S.h.toast("Chọn tuyến (bấm 〰 Vẽ tuyến để vẽ trên bản đồ)"); return; }
    const kieu = $("tdg-mc-chuan").value, z0 = soVao($("tdg-mc-z0").value), kc = soVao($("tdg-mc-kc").value), W = soVao($("tdg-mc-rong").value);
    let d2 = null;
    if (kieu === "dem") { d2 = dsDem().find((x) => x.id === $("tdg-mc-dem2").value); if (!d2 || d2.id === d.id) { S.h.toast("Chọn bề mặt so sánh khác bề mặt chính"); return; } }
    else if (!isFinite(z0)) { S.h.toast("Nhập cao trình z₀"); return; }
    if (!(kc > 0) || !(W > 0)) { S.h.toast("Nhập khoảng cách mặt cắt và bề rộng"); return; }
    S.h.store.set("tdgMc", JSON.stringify({ kieu, z0: $("tdg-mc-z0").value, kc: $("tdg-mc-kc").value, W: $("tdg-mc-rong").value }));
    const he = heDem(d), lon0 = d.vn.lon0, td = tienDo($("tdg-tien")), kqEl = $("tdg-kq");
    const pts = tu.pts.map(([lo, la]) => wgsVn(la, lo, lon0));
    const { L, tram } = tramTuyen(pts, kc);
    if (tram.length < 2) { S.h.toast("Tuyến quá ngắn"); return; }
    if (tram.length > 2000) { S.h.toast("Quá nhiều mặt cắt — tăng khoảng cách"); return; }
    $("tdg-mc-tinh").disabled = true; kqEl.innerHTML = "";
    try {
      const li = 0, o = Math.sqrt(he.a0 * d.muc[0].fx * d.muc[0].fy), buoc = Math.max(o, (2 * W) / 400), nS = Math.round((2 * W) / buoc) + 1;
      const kq0 = { dem: d, dem2: d2, he, mf: d.muc[li], li, chuanTai: () => z0 };
      if (d2) { const he2 = heDem(d2); let l2 = 0; for (let k = 0; k < d2.muc.length; k++) if (Math.sqrt(he2.a0 * d2.muc[k].fx * d2.muc[k].fy) <= buoc * 1.01) l2 = k; kq0.li2 = l2; }
      // mặt cắt ngang
      const mc = [];
      for (let t = 0; t < tram.length; t++) {
        const s = tram[t], ds = [];
        for (let k = 0; k < nS; k++) { const off = -W + k * buoc; ds.push([s.X + s.nX * off, s.Y + s.nY * off]); }
        const { z, z0: zr } = await caoDoTai(kq0, ds);
        const dz = Array.from(z, (v, k) => v - zr[k]), a = dienTichMatCat(dz, buoc);
        mc.push({ ...s, z, zr, dz, ...a, tim: z[Math.floor(nS / 2)], timR: zr[Math.floor(nS / 2)] });
        if (t % 10 === 9) { td(t / tram.length * 0.6, `mặt cắt ${t + 1}/${tram.length}…`); await nhuong(); }
      }
      // trắc dọc
      const nD = Math.min(2000, Math.max(50, Math.round(L / buoc))), dsD = [];
      const { tram: tD } = tramTuyen(pts, L / nD);
      for (const s of tD) dsD.push([s.X, s.Y]);
      const doc = await caoDoTai(kq0, dsD);
      // khối lượng theo TT 34 từ diện tích đào / đắp các mặt cắt
      const vDao = khoiLuongMatCat(mc.map((m, i) => ({ t: "MC" + (i + 1), l: m.l, S: m.dao })), null, "tt34");
      const vDap = khoiLuongMatCat(mc.map((m, i) => ({ t: "MC" + (i + 1), l: m.l, S: m.dap })), null, "tt34");
      // đối chiếu: lưới ô trên dải giới hạn bởi đầu hai bên các mặt cắt
      const trai = mc.map((m) => [m.X - m.nX * W, m.Y - m.nY * W]), phai = mc.map((m) => [m.X + m.nX * W, m.Y + m.nY * W]);
      const dai = trai.concat(phai.reverse());
      let luoi = null;
      try {
        td(0.7, "đang tính lưới ô trên cùng dải để đối chiếu…");
        const ms = cacMuc(d, dienTichGauss(dai).S);
        luoi = await tinhKhoiLuong({ dem: d, dem2: d2, vungVn: dai, li: mucTuDong(ms), chuan: d2 ? null : { kieu: "co", z0 }, tienDo: (p) => td(0.7 + 0.3 * p, "đang tính lưới ô trên cùng dải…") });
      } catch (_) { luoi = null; }
      donBanDo("mc");
      S.mc = { d, d2, z0, kc, W, L, buoc, mc, tD, doc, vDao, vDap, luoi, lon0, ten: tu.ten, chon: 0 };
      veMatCatBanDo();
      hienMatCat();
      cuonToiKq();
    } catch (err) {
      kqEl.innerHTML = `<p class="tdg-loi">⚠ ${e(err.message || err)}</p>`;
    } finally { $("tdg-mc-tinh").disabled = false; $("tdg-tien").hidden = true; }
  }
  // biểu đồ SVG: trục x lý trình / khoảng cách, đường đất (nâu), đường chuẩn (đỏ đứt / xanh), tô đào đỏ, đắp xanh
  function svgCat(xs, z, zr, nhanX, cao = 190, sau = false) {
    const W = 360, H = cao, l = 40, r = 8, t = 10, b = 24;
    const ok = (v) => v === v && isFinite(v);
    let y0 = Infinity, y1 = -Infinity; for (const v of [...z, ...zr]) if (ok(v)) { y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
    if (!(y1 >= y0)) return `<p class="muted small">Không có số liệu độ cao trên mặt cắt này.</p>`;
    const pad = Math.max(0.5, (y1 - y0) * 0.08); y0 -= pad; y1 += pad;
    const x0 = xs[0], x1 = xs[xs.length - 1], X = (v) => l + ((v - x0) / (x1 - x0 || 1)) * (W - l - r), Y = (v) => t + (1 - (v - y0) / (y1 - y0)) * (H - t - b);
    let mien = "";
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = z[i] - zr[i], c = z[i + 1] - zr[i + 1];
      if (!ok(a) || !ok(c)) continue;
      mien += `<polygon points="${X(xs[i])},${Y(z[i])} ${X(xs[i + 1])},${Y(z[i + 1])} ${X(xs[i + 1])},${Y(zr[i + 1])} ${X(xs[i])},${Y(zr[i])}" fill="${a + c >= 0 ? "#e53935" : "#1e88e5"}" fill-opacity=".35" stroke="none"/>`;
    }
    const duong = (arr) => { let s = "", m = false; arr.forEach((v, i) => { if (!ok(v)) { m = false; return; } s += `${m ? "L" : "M"}${X(xs[i]).toFixed(1)},${Y(v).toFixed(1)}`; m = true; }); return s; };
    const buocY = buocTuDong(y1 - y0, 5), buocX = buocTuDong(x1 - x0, 6);
    let luoi = "";
    for (let v = Math.ceil(y0 / buocY) * buocY; v <= y1; v += buocY) luoi += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" class="tdg-svg-luoi"/><text x="${l - 4}" y="${Y(v) + 3}" text-anchor="end">${soChu(v, buocY < 1 ? 1 : 0)}</text>`;
    for (let v = Math.ceil(x0 / buocX) * buocX; v <= x1 + 1e-9; v += buocX) luoi += `<line y1="${t}" y2="${H - b}" x1="${X(v)}" x2="${X(v)}" class="tdg-svg-luoi"/><text x="${X(v)}" y="${H - b + 12}" text-anchor="middle">${nhanX(v)}</text>`;
    return `<svg class="tdg-svg" viewBox="0 0 ${W} ${H}" role="img">${luoi}${mien}
      <path d="${duong(zr)}" class="${sau ? "tdg-svg-sau" : "tdg-svg-chuan"}"/><path d="${duong(z)}" class="tdg-svg-dat"/></svg>`;
  }
  function hienMatCat() {
    const m = S.mc, kqEl = $("tdg-kq"), hai = !!m.d2, lu = m.luoi;
    const lech = (a, g) => (g > 0 ? `${((a - g) / g) * 100 >= 0 ? "+" : ""}${soChu(((a - g) / g) * 100, 2)} %` : "—");
    const s = m.mc[m.chon];
    const dong = [
      ["Tuyến", `${e(m.ten)} — dài ${soChu(m.L, 2)} m, ${m.mc.length} mặt cắt cách ${soChu(m.kc, 1)} m, rộng ${soChu(m.W, 1)} m mỗi bên`],
      ["Bề mặt", `${e(m.d.ten)}${hai ? " → " + e(m.d2.ten) : ` so với cao trình z₀ = ${soChu(m.z0, 3)} m`} · lấy mẫu ${cm(m.buoc)} · VN-2000 KTT ${m.lon0}°`],
      [`${hai ? "Hạ thấp" : "Đào"} theo mặt cắt (TT 34/2018)`, `<b>${soChu(m.vDao.V, 1)}</b> m³${lu ? ` · lưới ô cùng dải ${soChu(lu.Vdao, 1)} m³ (${lech(m.vDao.V, lu.Vdao)})` : ""}`, "tdg-dao"],
      [`${hai ? "Bồi" : "Đắp"} theo mặt cắt (TT 34/2018)`, `<b>${soChu(m.vDap.V, 1)}</b> m³${lu ? ` · lưới ô cùng dải ${soChu(lu.Vdap, 1)} m³ (${lech(m.vDap.V, lu.Vdap)})` : ""}`, "tdg-dap"],
    ];
    if (m.kc > 20) dong.push(["⚠ Khoảng cách", `<span class="tdg-canh">TT 34/2018 Điều 12: mặt cắt cách tối đa 20 m (bản đồ 1/1000), 10 m (1/500)</span>`]);
    const ct = [`S = \\int_{-W}^{W}\\max(z - z_0,\\,0)\\,dl \\approx \\sum \\tfrac{\\Delta l}{2}\\,(d_k + d_{k+1}),\\qquad \\Delta l = ${tx(m.buoc, 3)}\\ \\text{m}`,
      `\\frac{S_{\\text{nhỏ}}}{S_{\\text{lớn}}} \\le \\tfrac23:\\ V = \\frac{h}{3}\\bigl(S_1 + S_2 + \\sqrt{S_1 S_2}\\bigr),\\qquad > \\tfrac23:\\ V = \\frac{h}{2}(S_1 + S_2)`];
    kqEl.innerHTML = `<h3>✂ Mặt cắt theo tuyến</h3>${bang(dong)}
      <div class="tdg-mc-hinh"><div class="tdg-mc-tieu">Trắc dọc tuyến <span class="muted small">— nâu: ${hai ? "bề mặt trước" : "mặt đất (DEM)"}, ${hai ? "xanh: bề mặt sau" : "đỏ đứt: cao trình"}; tô đỏ ${hai ? "hạ thấp" : "đào"}, xanh ${hai ? "bồi" : "đắp"}</span></div>
        ${svgCat(m.tD.map((t) => t.l), Array.from(m.doc.z), Array.from(m.doc.z0), (v) => lyTrinhChu(v), 190, hai)}</div>
      <div class="tdg-mc-hinh"><div class="tdg-mc-tieu">Mặt cắt ngang <b>MC${m.chon + 1}</b> — ${lyTrinhChu(s.l)}: ${hai ? "hạ" : "đào"} ${soChu(s.dao, 2)} m², ${hai ? "bồi" : "đắp"} ${soChu(s.dap, 2)} m²
        <span class="muted small">(trái → phải theo hướng tuyến)</span></div>
        ${svgCat(Array.from({ length: s.z.length }, (_, k) => -m.W + k * m.buoc), Array.from(s.z), Array.from(s.zr), (v) => soChu(v, 0), 190, hai)}</div>
      <div class="tdg-nut"><button type="button" class="btn small" data-mc-act="truoc">◀ MC trước</button><button type="button" class="btn small" data-mc-act="sau">MC sau ▶</button>
        <button type="button" class="btn small" data-mc-act="csv">⬇ CSV mặt cắt</button><button type="button" class="btn small" data-mc-act="bt">➜ Đưa sang bài toán Mặt cắt</button></div>
      <table class="tdg-pc tdg-pc-mc"><thead><tr><th>Mặt cắt · lý trình</th><th>${hai ? "Hạ" : "Đào"} (m²)</th><th>${hai ? "Bồi" : "Đắp"} (m²)</th><th>Cos tim</th></tr></thead><tbody>
      ${m.mc.map((c, i) => `<tr data-mc="${i}" class="${i === m.chon ? "chon" : ""}"><td>MC${i + 1} · ${lyTrinhChu(c.l)}</td><td>${soChu(c.dao, 2)}</td><td>${soChu(c.dap, 2)}</td><td>${soChu(c.tim, 2)}</td></tr>`).join("")}</tbody></table>
      <details class="tdg-ct-hop"><summary>Công thức</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}
      <p class="muted small">Diện tích mặt cắt lấy mẫu độ cao song tuyến trên DEM mỗi ${cm(m.buoc)}, tính tuyến tính từng đoạn (cắt đúng chỗ Δz = 0). Khối lượng giữa hai mặt cắt liền kề theo Điều 12 khoản 1
      Thông tư 34/2018/TT-BCT (phương pháp mặt cắt thẳng đứng song song; mặt cắt ngang — Chuyên đề 1, Trần Trung Anh 2024). Đối chiếu: phương pháp lưới ô trên đúng dải giới hạn bởi hai đầu các mặt cắt —
      chênh lệch do mặt cắt chỉ lấy mẫu từng ${soChu(m.kc, 1)} m dọc tuyến.</p></details>`;
    veCongThuc(kqEl);
    kqEl.onchange = null;
    kqEl.onclick = (ev) => {
      const tr = ev.target.closest("tr[data-mc]"), b = ev.target.closest("[data-mc-act]");
      if (tr) { m.chon = +tr.dataset.mc; hienMatCat(); veMatCatBanDo(true); return; }
      if (!b) return;
      const act = b.dataset.mcAct;
      if (act === "truoc" || act === "sau") { m.chon = Math.max(0, Math.min(m.mc.length - 1, m.chon + (act === "sau" ? 1 : -1))); hienMatCat(); veMatCatBanDo(true); }
      else if (act === "csv") {
        const q = (x) => `"${String(x).replace(/"/g, '""')}"`, f = (v, k = 3) => (isFinite(v) ? v.toFixed(k) : "");
        const rows = [["Mặt cắt", "Lý trình (m)", "Lý trình", "X tim (Bắc)", "Y tim (Đông)", hai ? "S hạ thấp (m²)" : "S đào (m²)", hai ? "S bồi (m²)" : "S đắp (m²)", "Cos tim (m)", hai ? "Cos tim sau (m)" : "Cao trình (m)"],
          ...m.mc.map((c, i) => ["MC" + (i + 1), f(c.l, 2), lyTrinhChu(c.l), f(c.X), f(c.Y), f(c.dao, 3), f(c.dap, 3), f(c.tim), f(c.timR)])];
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.map((x) => x.map(q).join(",")).join("\r\n")], { type: "text/csv" }));
        a.download = "mat_cat_tuyen.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } else if (act === "bt") {
        S.h.store.set("tdgBT_matcat", JSON.stringify({ ds: m.mc.map((c, i) => `MC${i + 1} ${c.l.toFixed(2).replace(".", ",")} ${c.dao.toFixed(3).replace(".", ",")}`).join("\n"), ct: "tt34", tl: m.kc > 10 ? "1000" : "500" }));
        $("tdg-loai").value = "matcat"; S.h.store.set("tdgLoai", "matcat"); chonTab("bt");
        S.h.toast(`Đã đưa diện tích ${hai ? "hạ thấp" : "đào"} của ${m.mc.length} mặt cắt sang bài toán Mặt cắt — chọn công thức rồi bấm Giải`);
      }
    };
  }
  function veMatCatBanDo(chiChon) {
    const m = S.mc, map = S.map, ll = ([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, m.lon0); return [lo, la]; };
    if (!chiChon) {
      for (const mk of S.nhanMc || []) mk.remove();
      S.nhanMc = [];
      const f = m.mc.map((c, i) => ({ type: "Feature", properties: { i }, geometry: { type: "LineString", coordinates: [ll([c.X - c.nX * m.W, c.Y - c.nY * m.W]), ll([c.X + c.nX * m.W, c.Y + c.nY * m.W])] } }));
      f.push({ type: "Feature", properties: { i: -1 }, geometry: { type: "LineString", coordinates: m.tD.map((t) => ll([t.X, t.Y])) } });
      datGeo("tdg-mc", { type: "FeatureCollection", features: f }, [
        { id: "tdg-mc", type: "line", source: "tdg-mc", paint: { "line-color": ["case", ["<", ["get", "i"], 0], "#ff6f00", "#6d4c41"], "line-width": ["case", ["<", ["get", "i"], 0], 3, 1.2] } },
        { id: "tdg-mc-chon", type: "line", source: "tdg-mc", filter: ["==", ["get", "i"], m.chon], paint: { "line-color": "#d50000", "line-width": 4 } },
      ]);
      const buocNhan = Math.max(1, Math.ceil(m.mc.length / 40));
      m.mc.forEach((c, i) => {
        if (i % buocNhan && i !== m.mc.length - 1) return;
        const el = document.createElement("div"); el.className = "tdg-dm-nhan tdg-k-cos"; el.textContent = "MC" + (i + 1);
        S.nhanMc.push(new root.maplibregl.Marker({ element: el, anchor: "left", offset: [4, 0] }).setLngLat(ll([c.X + c.nX * m.W, c.Y + c.nY * m.W])).addTo(map));
      });
      const xs = m.mc.flatMap((c) => [ll([c.X - c.nX * m.W, c.Y - c.nY * m.W]), ll([c.X + c.nX * m.W, c.Y + c.nY * m.W])]);
      map.fitBounds([[Math.min(...xs.map((p) => p[0])), Math.min(...xs.map((p) => p[1]))], [Math.max(...xs.map((p) => p[0])), Math.max(...xs.map((p) => p[1]))]], { padding: 40, maxZoom: 19 });
    } else if (map.getLayer("tdg-mc-chon")) map.setFilter("tdg-mc-chon", ["==", ["get", "i"], m.chon]);
    datThuTu();
  }
  function boMatCatBanDo() {
    for (const id of ["tdg-mc-chon", "tdg-mc"]) if (S.map.getLayer(id)) S.map.removeLayer(id);
    if (S.map.getSource("tdg-mc")) S.map.removeSource("tdg-mc");
    for (const mk of S.nhanMc || []) mk.remove();
    S.nhanMc = [];
  }

  // ======================================================================= kiểm tra độ chính xác DEM bằng điểm đo
  async function kiemTraDem() {
    const d = dsDem().find((x) => x.id === $("tdg-kt-dem").value);
    if (!d) { S.h.toast("Chưa có DEM / bề mặt"); return; }
    if (laGD(d.vn.lon0)) { S.h.toast(LOI_GD); return; }
    const mcp = Number($("tdg-kt-kcd").value), lon0D = d.vn.lon0;
    let ds = [];
    if ($("tdg-kt-nguon").value === "kq") {
      const kq = S.h.getKq ? S.h.getKq() : null, rows = (kq && kq.rows) || [];
      if (!rows.length) { S.h.toast("Bảng Kết quả chưa có điểm"); return; }
      if (!rows.some((r) => isFinite(r.h) && r.h !== 0)) { S.h.toast("Các điểm ở bảng Kết quả không có độ cao H"); return; }
      ds = rows.filter((r) => isFinite(r.h)).map((r) => ({ ten: r.name, X: r.x, Y: r.y, H: r.h, lon0: kq.lon0 }));
    } else {
      if (!S.ktDiem) { S.h.toast("Chọn file điểm kiểm tra"); return; }
      ds = S.ktDiem;
    }
    S.h.store.set("tdgKt", JSON.stringify({ nguon: $("tdg-kt-nguon").value, kcd: $("tdg-kt-kcd").value }));
    const he = heDem(d), li = 0, mf = d.muc[0];
    const vnD = ds.map((p) => (p.lon0 === lon0D ? [p.X, p.Y] : (() => { const [la, lo] = VN.vn2000ToWgs84(p.X, p.Y, 0, p.lon0); return wgsVn(la, lo, lon0D); })()));
    const z = await docDiem(d, li, vnD.map(([X, Y]) => { const [c, r] = he.vnPx(X, Y); return [c / mf.fx, r / mf.fy]; }));
    const v = Array.from(z, (zz, i) => zz - ds[i].H);
    const tk = thongKeKiemTra(v, mcp);
    donBanDo("kt");
    S.kt = { d, ds, z, v, tk, mcp, lon0: lon0D, vnD };
    veKiemTraBanDo();
    hienKiemTra();
    cuonToiKq();
  }
  function hienKiemTra() {
    const k = S.kt, tk = k.tk, kqEl = $("tdg-kq");
    if (!tk.n) { kqEl.innerHTML = `<p class="tdg-loi">⚠ Không điểm nào nằm trong DEM (kiểm tra kinh tuyến trục của điểm và của DEM)</p>`; return; }
    const ngoai = k.v.length - tk.n, dat = (ok) => (ok ? `<b class="tdg-dat">✓ đạt</b>` : `<b class="tdg-khong">✗ không đạt</b>`);
    const dong = [
      ["DEM / bề mặt", `${e(k.d.ten)} · VN-2000 KTT ${k.lon0}°`],
      ["Số điểm kiểm tra", `${tk.n}${ngoai ? ` (bỏ ${ngoai} điểm ngoài DEM / ô trống)` : ""}`],
      ["Sai số trung phương m = √([vv]/n)", `<b>${soChu(tk.m, 3)}</b> m — cho phép ${soChu(tk.mcp, 3)} m ${dat(tk.dat.m)}`],
      ["Sai số giới hạn Δ = 2·m_cp", `${soChu(tk.gh, 3)} m · lớn nhất |v| = ${soChu(tk.max, 3)} m · ${tk.vuot} điểm vượt ${dat(tk.dat.gh)}`],
      ["Số điểm có |v| trong 70–100 % Δ", `${tk.n70} điểm = ${soChu(tk.ty70 * 100, 1)} % (≤ 10 %) ${dat(tk.dat.ty)}`],
      ["Số trung bình v̄ (lệch hệ thống)", `${soChu(tk.tb, 3)} m · độ lệch chuẩn ${soChu(tk.sigma, 3)} m${Math.abs(tk.tb) > tk.m / 2 ? ' — <span class="tdg-canh">DEM lệch hệ thống: kiểm tra độ cao gốc, điểm khống chế</span>' : ""}`],
    ];
    const ds = k.v.map((x, i) => ({ i, x })).filter((q) => q.x === q.x).sort((a, b) => Math.abs(b.x) - Math.abs(a.x)).slice(0, 30);
    const ct = [`v_i = Z_i^{\\text{DEM}} - Z_i^{\\text{đo}},\\qquad m = \\sqrt{\\frac{[vv]}{n}} = \\sqrt{\\frac{${tx(tk.m * tk.m * tk.n, 4)}}{${tk.n}}} = ${tx(tk.m, 3)}\\ \\text{m}`,
      `\\Delta_{\\text{gh}} = 2\\,m_{\\text{cp}} = 2\\times${tx(tk.mcp, 3)} = ${tx(tk.gh, 3)}\\ \\text{m},\\qquad \\frac{n_{0,7\\Delta\\ldots\\Delta}}{n} = \\frac{${tk.n70}}{${tk.n}} = ${tx(tk.ty70 * 100, 1)}\\,\\%`];
    kqEl.innerHTML = `<h3>🎯 Kiểm tra độ chính xác DEM</h3>${bang(dong)}
      <div class="tdg-nut"><button type="button" class="btn small" data-kt-act="sh">Dùng m = ${soChu(tk.m, 3)} m làm σh tính sai số khối lượng</button>
        <button type="button" class="btn small" data-kt-act="csv">⬇ CSV số chênh</button></div>
      <table class="tdg-pc"><thead><tr><th>Điểm (lớn nhất trước)</th><th>Z đo</th><th>Z DEM</th><th>v (m)</th></tr></thead><tbody>
      ${ds.map(({ i, x }) => `<tr data-kt="${i}" class="${Math.abs(x) > tk.gh ? "tdg-vuot" : ""}"><td>${e(k.ds[i].ten || "#" + (i + 1))}</td><td>${soChu(k.ds[i].H, 3)}</td><td>${soChu(k.z[i], 3)}</td><td>${x >= 0 ? "+" : ""}${soChu(x, 3)}</td></tr>`).join("")}</tbody></table>
      <p class="muted small">Màu trên bản đồ: xanh lá |v| ≤ m_cp, cam ≤ Δ, đỏ > Δ. Bấm hàng để phóng tới điểm.</p>
      <details class="tdg-ct-hop"><summary>Công thức, quy định</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}
      <p class="muted small">Thông tư 07/2021/TT-BTNMT (VBHN 104/2026/VBHN-TT-BNNMT) Điều 9 khoản 1: điểm đ — sai số trung phương độ cao DEM không vượt Bảng 3 (0,125 / 0,25 / 0,80 / 1,70 m với khoảng cao đều 0,5 / 1 / 2,5 / 5 m);
      điểm e — sai số giới hạn không vượt 2 lần sai số trung phương; sai lệch các trị đo kiểm tra không vượt sai số giới hạn; số trị đo trong khoảng 70–100 % sai số giới hạn không vượt 10 %;
      điểm g — đo kiểm tra bằng máy toàn đạc điện tử hoặc GNSS từ điểm lưới đo vẽ cấp 2 trở lên. Độ cao DEM lấy song tuyến ở mức chi tiết nhất.</p></details>`;
    veCongThuc(kqEl);
    kqEl.onchange = null;
    kqEl.onclick = (ev) => {
      const tr = ev.target.closest("tr[data-kt]"), b = ev.target.closest("[data-kt-act]");
      if (tr) { const [X, Y] = k.vnD[+tr.dataset.kt], [la, lo] = VN.vn2000ToWgs84(X, Y, 0, k.lon0); S.map.flyTo({ center: [lo, la], zoom: Math.max(S.map.getZoom(), 19) }); cuonToiBanDo(); return; }
      if (!b) return;
      if (b.dataset.ktAct === "sh") { $("tdg-sh").value = "tu"; $("tdg-sh-tu").hidden = false; $("tdg-sh-tu").value = tk.m.toFixed(3).replace(".", ","); docQuyDoi(); S.h.toast(`Đã đặt σh = ${soChu(tk.m, 3)} m cho tính sai số khối lượng`); }
      else {
        const q = (x) => `"${String(x).replace(/"/g, '""')}"`, f = (x, n = 3) => (isFinite(x) ? x.toFixed(n) : "");
        const rows = [["Tên", "X (Bắc)", "Y (Đông)", "Z đo (m)", "Z DEM (m)", "v = Z DEM − Z đo (m)", "Vượt sai số giới hạn"], ...k.ds.map((p, i) => [p.ten || "", f(p.X), f(p.Y), f(p.H), f(k.z[i]), f(k.v[i]), Math.abs(k.v[i]) > tk.gh ? "có" : ""])];
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.map((x) => x.map(q).join(",")).join("\r\n")], { type: "text/csv" }));
        a.download = "kiem_tra_DEM.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
    };
  }
  function veKiemTraBanDo() {
    const k = S.kt, ll = ([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, k.lon0); return [lo, la]; };
    const f = k.vnD.map((p, i) => ({ type: "Feature", properties: { i, loai: k.ds[i].loai || 1, a: Math.abs(k.v[i]), na: k.v[i] !== k.v[i] }, geometry: { type: "Point", coordinates: ll(p) } }));
    datGeo("tdg-kt", { type: "FeatureCollection", features: f }, [{ id: "tdg-kt", type: "circle", source: "tdg-kt", paint: {
      "circle-radius": 5.5, "circle-stroke-color": "#fff", "circle-stroke-width": 1.5,
      "circle-color": ["case", ["get", "na"], "#9e9e9e", ["<=", ["get", "a"], k.mcp], "#2e7d32", ["<=", ["get", "a"], k.tk.gh || 2 * k.mcp], "#ef6c00", "#c62828"] } }]);
    if (S.map.getSource("tdg-kt")) S.map.getSource("tdg-kt").setData({ type: "FeatureCollection", features: f });
    if (S.map.getLayer("tdg-kt")) S.map.setPaintProperty("tdg-kt", "circle-color", ["case", ["get", "na"], "#9e9e9e", ["<=", ["get", "a"], k.mcp], "#2e7d32", ["<=", ["get", "a"], k.tk.gh || 2 * k.mcp], "#ef6c00", "#c62828"]);
    S.map.setFilter("tdg-kt", null); S.map.moveLayer("tdg-kt");
  }
  function bamDiemKt(ev) {
    const k = S.kt; if (!k || !ev.features || !ev.features.length) return;
    const i = ev.features[0].properties.i, p = k.ds[i], v = k.v[i];
    const html = `<div class="tdg-pop"><h4>${k.bd ? "🗺" : "🎯 Điểm kiểm tra"} ${e(p.ten || "#" + (i + 1))}</h4><table>
      <tr><th>X (Bắc) · Y (Đông)</th><td>${soChu(k.vnD[i][0], 3)} · ${soChu(k.vnD[i][1], 3)}</td></tr>
      <tr><th>${k.bd ? "Z bình đồ" : "Z đo"}</th><td>${soChu(p.H, 3)} m</td></tr><tr><th>Z DEM</th><td>${soChu(k.z[i], 3)} m</td></tr>
      <tr class="tdg-pop-h"><th>${k.bd ? "v = Z DEM − Z bình đồ" : "v = Z DEM − Z đo"}</th><td class="${Math.abs(v) > k.tk.gh ? "tdg-khong" : ""}">${v >= 0 ? "+" : ""}${soChu(v, 3)} m</td></tr></table></div>`;
    setTimeout(() => new root.maplibregl.Popup({ maxWidth: "320px" }).setLngLat(ev.lngLat).setHTML(html).addTo(S.map), 0);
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
      ["ct", "chon", "Công thức", [["tt34", "TT 34/2018: chóp cụt khi S nhỏ/S lớn ≤ 2/3, còn lại trung bình"], ["lt", "Lăng trụ V = D/6·(A₁ + 4M + A₂) — cần mặt cắt giữa cách đều (mặt cắt ngang)"], ["tb", "Trung bình hai mặt cắt V = h/2·(S₁ + S₂)"]]],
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
      const cach = lay("ct") || "tt34", r = khoiLuongMatCat(ds, { dau: soVao(lay("dau")), cuoi: soVao(lay("cuoi")) }, cach), toiDa = lay("tl") === "500" ? 10 : 20;
      const ten = (x, l) => (x ? e(x) + " " : "") + soChu(l, 2).replace(/,00$/, "");
      const kc = (d) => (d.ct === "lt" ? d.h / 2 : d.h), qua = r.doan.filter((d) => kc(d) > toiDa + 1e-9);
      dong = r.doan.map((d) => d.ct === "lt"
        ? [`${ten(d.t1, d.l1)} → ${ten(d.t2, d.l2)}, giữa ${ten(d.tg, d.lg)} (D = ${soChu(d.h, 2)} m)`,
          `A₁ ${soChu(d.S1, 2)} · M ${soChu(d.M, 2)} · A₂ ${soChu(d.S2, 2)} m² · công thức lăng trụ → <b>${soChu(d.V, 2)}</b> m³`, kc(d) > toiDa + 1e-9 ? "tdg-canh-dong" : ""]
        : [`${ten(d.t1, d.l1)} → ${ten(d.t2, d.l2)} (h = ${soChu(d.h, 2)} m)`,
          `${soChu(d.S1, 2)} / ${soChu(d.S2, 2)} m² · tỷ số ${soChu(d.ti, 3)} · ${d.ct === "chop" ? "công thức chóp cụt" : "trung bình hai mặt cắt"} → <b>${soChu(d.V, 2)}</b> m³`, d.h > toiDa + 1e-9 ? "tdg-canh-dong" : ""]);
      for (const v of r.ven) dong.push([`Khối ven rìa ${v.o} (h′ = ${soChu(v.h, 2)} m)`, `S = ${soChu(v.S, 2)} m² → <b>${soChu(v.V, 2)}</b> m³`]);
      dong.push(["Tổng khối lượng", `<b>${soChu(r.V, 2)}</b> m³`, "tdg-dao"]);
      if (qua.length) dong.push(["⚠ Khoảng cách mặt cắt", `<span class="tdg-canh">${qua.length} khoảng dài hơn ${toiDa} m — Điều 12 khoản 1 quy định tối đa ${toiDa} m với bản đồ 1/${lay("tl")}</span>`]);
      ct = [`\\frac{S_{\\text{nhỏ}}}{S_{\\text{lớn}}} \\le \\tfrac23:\\quad V = \\frac{h}{3}\\left(S_1 + S_2 + \\sqrt{S_1 S_2}\\right)`, `\\frac{S_{\\text{nhỏ}}}{S_{\\text{lớn}}} > \\tfrac23:\\quad V = \\frac{h}{2}\\,(S_1 + S_2)`, `\\text{Khối ven rìa (chóp, nêm): } V = \\frac{h'}{3}\\,S`];
      const d0 = r.doan[0];
      if (cach === "lt") ct.unshift(`V = \\frac{D}{6}\\left(A_1 + 4M + A_2\\right)\\quad\\text{(mặt cắt ngang, công thức lăng trụ — mặt cắt giữa } M \\text{ cách đều hai đầu)}`);
      ct.push(d0.ct === "lt" ? `V_1 = \\frac{${tx(d0.h, 2)}}{6}\\left(${tx(d0.S1, 2)} + 4\\cdot${tx(d0.M, 2)} + ${tx(d0.S2, 2)}\\right) = ${tx(d0.V, 2)}\\ \\text{m}^3`
        : d0.ct === "chop" ? `V_1 = \\frac{${tx(d0.h, 2)}}{3}\\left(${tx(d0.S1, 2)} + ${tx(d0.S2, 2)} + \\sqrt{${tx(d0.S1, 2)}\\cdot${tx(d0.S2, 2)}}\\right) = ${tx(d0.V, 2)}\\ \\text{m}^3`
        : `V_1 = \\frac{${tx(d0.h, 2)}}{2}\\,(${tx(d0.S1, 2)} + ${tx(d0.S2, 2)}) = ${tx(d0.V, 2)}\\ \\text{m}^3`);
      ct.push(`V = \\sum V_i = ${tx(r.V, 2)}\\ \\text{m}^3`);
      nguon = "Thông tư 34/2018/TT-BCT ngày 11/10/2018 của Bộ Công Thương, Điều 12 khoản 1 (phương pháp mặt cắt thẳng đứng song song); công thức lăng trụ (mặt cắt ngang) theo Trần Trung Anh (2024), Chuyên đề 1, ĐH Mỏ - Địa chất, mục 1.3.3. Diện tích mặt cắt tính từ bản vẽ mặt cắt (CAD) hoặc mục Diện tích theo toạ độ.";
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

  // ======================================================================= ☁ khối lượng từ đám mây điểm theo ApLAS (aplas.js)
  // kinh tuyến trục của file điểm / vùng bao: ô chọn riêng, để trống = theo mục 🧭 Chuyển đổi
  function lon0Tep() {
    const v = $("tdg-tin-lon0") ? $("tdg-tin-lon0").value : "";
    if (v) return Number(v);
    return S.h.getLon0 ? S.h.getLon0() : 106.25;
  }
  function taiXuong(blob, ten) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = ten; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  // ---------- vùng bao nhập từ file (xlsx nhiều sheet như ApLAS, csv/txt, dxf)
  async function nhapVungBao(file) {
    const ten = file.name, goc = ten.replace(/\.[^.]+$/, ""), L = lon0Tep();
    const ds = [];
    if (/\.(xlsx|xlsm)$/i.test(ten)) {
      if (!VN.docBangTinh) throw new Error("Thiếu bộ đọc bảng tính");
      for (const sh of await VN.docBangTinh(await file.arrayBuffer(), ten)) ds.push({ ten: sh.ten, p: VN.aplasVungTuBang(sh.hang) });
    } else if (/\.xls$/i.test(ten)) throw new Error("File .xls cũ — mở bằng Excel rồi lưu thành .xlsx");
    else if (/\.dxf$/i.test(ten)) {
      if (!VN.parseDxf) throw new Error("Thiếu bộ đọc DXF");
      const ents = VN.parseDxf(VN.dxfDecode(await file.arrayBuffer()));
      let ls = ents.filter((x) => x.t === "line" && x.pts && x.pts.length >= 3)
        .filter((x) => x.closed || (x.pts[0][0] === x.pts[x.pts.length - 1][0] && x.pts[0][1] === x.pts[x.pts.length - 1][1]))
        .map((x) => ({ ten: x.l || x.layer || "", p: x.pts.map((q) => [q[0], q[1]]) }));
      ls.sort((a, b) => VN.aplasDienTich(b.p).S - VN.aplasDienTich(a.p).S);
      if (ls.length > 20) { S.h.toast(`DXF có ${ls.length} đường khép kín — lấy đường bao lớn nhất`); ls = ls.slice(0, 1); }
      ls.forEach((x, i) => ds.push({ ten: x.ten || `vùng ${i + 1}`, p: x.p }));
    } else {
      const hang = (await file.text()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(/[\t;,]+|\s+/));
      ds.push({ ten: goc, p: VN.aplasVungTuBang(hang) });
    }
    const nhom = "f" + ++S.vbSeq, moi = [];
    for (const x of ds) {
      const { pts } = VN.aplasVungEN(x.p);
      if (pts.length < 3) continue;
      const vn = pts.map(([E, N]) => [N, E]);
      const gd = !(vn[0][0] >= 500000 && vn[0][0] <= 2650000 && vn[0][1] >= 330000 && vn[0][1] <= 670000);   // ngoài miền VN-2000 → toạ độ giả định
      const v = { ma: "vb:" + ++S.vbSeq, ten: ds.length > 1 ? `${ten} › ${x.ten}` : ten, en: pts, vn, lon0: gd ? GD : L, nhom, tep: goc };
      S.vungBao.push(v); moi.push(v);
    }
    if (!moi.length) throw new Error(`${ten}: không thấy vùng bao nào (cần ≥ 3 dòng có 2 cột số x, y)`);
    veVungBao(); lamMoiDs();
    const sel = $("tdg-md-vung"); sel.value = moi.length > 1 ? "vbf:" + nhom : moi[0].ma;
    const ll = moi.filter((v) => !laGD(v.lon0)).flatMap((v) => v.vn.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, v.lon0); return [lo, la]; }));
    if (ll.length) S.map.fitBounds([[Math.min(...ll.map((q) => q[0])), Math.min(...ll.map((q) => q[1]))], [Math.max(...ll.map((q) => q[0])), Math.max(...ll.map((q) => q[1]))]], { padding: 40, maxZoom: 19 });
    S.h.toast(`Đã nhập ${moi.length} vùng bao từ ${ten} (${tenHe(moi[0].lon0)})`);
  }
  function veVungBao() {
    const m = S.map, f = S.vungBao.filter((v) => !laGD(v.lon0)).map((v) => {
      const ring = v.vn.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, v.lon0); return [lo, la]; }); ring.push(ring[0]);
      return { type: "Feature", properties: { ma: v.ma }, geometry: { type: "LineString", coordinates: ring } };
    });
    datGeo("tdg-vb", { type: "FeatureCollection", features: f }, [{ id: "tdg-vb", type: "line", source: "tdg-vb", paint: { "line-color": "#ff6d00", "line-width": 2.2, "line-dasharray": [3, 1.5] } }]);
    const ul = $("tdg-md-vb-ds");
    if (ul) ul.innerHTML = S.vungBao.map((v) => `<li data-ma="${e(v.ma)}"><span>📄 ${e(v.ten)} — ${v.en.length} đỉnh, ${soChu(VN.aplasDienTich(v.en).S, 2)} m², ${tenHe(v.lon0)}</span>
      <span class="tdg-tin-nut">${laGD(v.lon0) ? "" : `<button type="button" class="btn small ghost" data-vb-act="zoom" title="Phóng tới">⤢</button>`}<button type="button" class="btn small ghost" data-vb-act="xoa" title="Bỏ vùng bao này">✕</button></span></li>`).join("");
  }
  // các vùng chọn được ở thẻ ☁ (thêm "tất cả vùng của một file")
  function luaChonVungMd() {
    const sel = $("tdg-md-vung"), cu = sel.value, ds = dsVung(), nhom = new Map();
    for (const v of S.vungBao) { if (!nhom.has(v.nhom)) nhom.set(v.nhom, []); nhom.get(v.nhom).push(v); }
    sel.innerHTML = [...nhom].filter(([, a]) => a.length > 1).map(([k, a]) => `<option value="vbf:${k}">📄 ${e(a[0].tep)} — tất cả ${a.length} vùng bao (như ApLAS)</option>`).join("") +
      (ds.length ? ds.map((v) => `<option value="${e(v.ma)}">${e(v.ten)}</option>`).join("") : `<option value="">— chưa có vùng bao: 📂 Nhập vùng bao hoặc ⬠ Vẽ —</option>`);
    if ([...sel.options].some((op) => op.value === cu)) sel.value = cu;
  }
  // độ cao bề mặt d tại các điểm [[E, N]…] (mặt phẳng VN-2000 KTT L)
  async function zMat(d, pts, L) {
    const doi = (E, N) => { if (d.vn.lon0 === L) return [N, E]; const [la, lo] = VN.vn2000ToWgs84(N, E, 0, L); return wgsVn(la, lo, d.vn.lon0); };
    if (d.nn) {
      const out = new Float64Array(pts.length);
      for (let k = 0; k < pts.length; k++) {
        const [X, Y] = doi(pts[k][0], pts[k][1]);
        out[k] = d.nn.zTai(Y, X);
        if (k % 20000 === 19999) await nhuong();
      }
      return out;
    }
    const he = heDem(d);
    return docDiem(d, 0, pts.map(([E, N]) => he.vnPx(...doi(E, N))));
  }
  async function tinhAplas(opt = {}) {
    const ds = dsDem(), ht = ds.find((d) => d.id === $("tdg-md-ht").value);
    if (!ht) { S.h.toast("Chưa có đám mây điểm / bề mặt hiện trạng — bấm 📂 Mở đám mây điểm"); return; }
    const laCo = $("tdg-md-loai").value === "co", tc = laCo ? null : ds.find((d) => d.id === $("tdg-md-tc").value);
    const z0 = laCo ? soVao($("tdg-md-z0").value) : NaN;
    if (laCo && !isFinite(z0)) { S.h.toast("Nhập cao trình tham chiếu"); return; }
    if (!laCo && !tc) { S.h.toast("Chọn đám mây điểm tham chiếu (chu kỳ trước)"); return; }
    if (tc && tc.vn.lon0 !== ht.vn.lon0 && (laGD(tc.vn.lon0) || laGD(ht.vn.lon0))) { S.h.toast("Hiện trạng và tham chiếu phải cùng hệ toạ độ (một bên là toạ độ giả định)"); return; }
    const D = soVao($("tdg-md-d").value), fft = Number($("tdg-md-fft").value);
    if (!(D > 0)) { S.h.toast("Cạnh ô lưới D phải > 0"); return; }
    const sv = $("tdg-md-vung").value, L = ht.vn.lon0;
    let vungs;
    if (sv.startsWith("vbf:")) vungs = S.vungBao.filter((v) => v.nhom === sv.slice(4));
    else { const v = dsVung().find((x) => x.ma === sv); vungs = v ? [v] : []; }
    if (!vungs.length) { S.h.toast("Chọn vùng bao (📂 Nhập vùng bao hoặc ⬠ Vẽ)"); return; }
    S.h.store.set("tdgMd", JSON.stringify({ loai: $("tdg-md-loai").value, z0: $("tdg-md-z0").value, D: $("tdg-md-d").value, fft: $("tdg-md-fft").value }));
    const kqEl = $("tdg-kq"), td = tienDo($("tdg-tien")), t0 = performance.now();
    $("tdg-md-tinh").disabled = true; kqEl.innerHTML = "";
    try {
      const kqs = [];
      for (let k = 0; k < vungs.length; k++) {
        const v = vungs[k];
        // vùng bao theo (Đông, Bắc) của mặt phẳng hiện trạng — cùng KTT thì lấy nguyên số trong file như ApLAS
        const en = v.en && v.lon0 === L ? v.en : vungVn(v, L).map(([X, Y]) => [Y, X]);
        td(k / vungs.length, `${v.ten}: dựng lưới ô ${soChu(D, 2)} m…`); await nhuong();
        const luoi = VN.aplasO(en, D);
        if (!luoi || VN.aplasLamTron(luoi.S, fft) <= D * D) { kqs.push({ boQua: true, ten: v.ten }); continue; }
        const tam = luoi.o.map((c) => [c.cx, c.cy]);
        td((k + 0.3) / vungs.length, `${v.ten}: nội suy ${tam.length.toLocaleString("vi-VN")} ô — hiện trạng…`); await nhuong();
        const zht = await zMat(ht, tam, L);
        td((k + 0.6) / vungs.length, `${v.ten}: nội suy — tham chiếu…`); await nhuong();
        const ztc = tc ? await zMat(tc, tam, L) : new Float64Array(tam.length).fill(z0);
        const r = VN.aplasKetQua(luoi, zht, ztc, fft);
        Object.assign(r, { so: k + 1, ten: v.ten, tep: v.tep || "" });
        // đối chiếu: phương pháp lưới mịn của ứng dụng (TIN tuyến tính / DEM, ô có tâm trong vùng)
        try {
          td((k + 0.8) / vungs.length, `${v.ten}: đối chiếu lưới mịn…`); await nhuong();
          const vnH = en.map(([E, N]) => [N, E]), ms = cacMuc(ht, VN.aplasDienTich(en).S), li = mucTuDong(ms);
          const ss = await tinhKhoiLuong({ dem: ht, dem2: tc, chuan: tc ? null : { kieu: "co", z0 }, vungVn: vnH, li, tienDo: () => {} });
          r.min = { dao: ss.Vdao, dap: ss.Vdap, o: ms[li].o, S: ss.co * ss.a };
        } catch (_) { r.min = null; }
        kqs.push(r);
      }
      donBanDo("md");
      S.md = { kqs: kqs.filter((r) => !r.boQua), boQua: kqs.filter((r) => r.boQua), ht, tc, z0, D, fft, L, hoi: opt.hoi === true, giay: (performance.now() - t0) / 1000 };
      if (!S.md.kqs.length) throw new Error("Vùng bao nhỏ hơn một ô lưới (diện tích ≤ D²) — giảm D");
      if (!laGD(L)) veMdBanDo(true);
      hienMd(); cuonToiKq();
    } catch (err) {
      kqEl.innerHTML = `<p class="tdg-loi">⚠ ${e(err.message || err)}</p>`;
    } finally { $("tdg-md-tinh").disabled = false; $("tdg-tien").hidden = true; }
  }
  // ---------- ✨ tự nhận vùng tính khối lượng ----------
  const TEN_TN = { thaydoi: "vùng thay đổi", khoi: "khối nổi / hố lõm", chung: "vùng chung hai bề mặt" };
  // khung [Emin, Nmin, Emax, Nmax] của bề mặt theo KTT L
  function khungMat(d, L) {
    const he = heDem(d), m0 = d.muc[0];
    const en = [[0, 0], [m0.w, 0], [0, m0.h], [m0.w, m0.h], [m0.w / 2, 0], [m0.w / 2, m0.h], [0, m0.h / 2], [m0.w, m0.h / 2]].map(([c, r]) => {
      const [X, Y] = he.pxVn(c, r);
      if (d.vn.lon0 === L) return [Y, X];
      const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, d.vn.lon0), [x2, y2] = wgsVn(la, lo, L); return [y2, x2];
    });
    return [Math.min(...en.map((q) => q[0])), Math.min(...en.map((q) => q[1])), Math.max(...en.map((q) => q[0])), Math.max(...en.map((q) => q[1]))];
  }
  const coO0 = (d) => cacMuc(d, 1)[0].o;
  const kcDiemMat = (d) => (d.laTin && d.n ? Math.sqrt(d.Sb / d.n) : coO0(d));
  // độ cao bề mặt d tại tâm các ô lưới (E0, N0, g, W × H) theo KTT L — mức chi tiết thô nhất mà ô DEM ≤ ¾ ô lưới; NaN = không có dữ liệu
  async function luoiMat(d, E0, N0, g, W, H, L) {
    const he = heDem(d), ms = cacMuc(d, 1);
    let li = 0; for (const m of ms) if (m.o <= 0.75 * g) li = m.li;
    const mf = d.muc[li], pts = new Array(W * H);
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
      const E = E0 + (i + 0.5) * g, N = N0 - (j + 0.5) * g;
      let X = N, Y = E;
      if (d.vn.lon0 !== L) { const [la, lo] = VN.vn2000ToWgs84(N, E, 0, L); [X, Y] = wgsVn(la, lo, d.vn.lon0); }
      const [c, r] = he.vnPx(X, Y); pts[k] = [c / mf.fx, r / mf.fy];
    }
    return Float32Array.from(await docDiem(d, li, pts));
  }
  function tuyChonTn() {
    const so = (id) => { const v = soVao($(id).value); return v > 0 ? v : NaN; };
    S.h.store.set("tdgTn", JSON.stringify({ kieu: $("tdg-tn-kieu").value, ng: $("tdg-tn-ng").value, le: $("tdg-tn-le").value, s: $("tdg-tn-s").value, tinh: $("tdg-tn-tinh").checked }));
    return { kieu: $("tdg-tn-kieu").value, nguong: so("tdg-tn-ng"), le: so("tdg-tn-le"), sMin: so("tdg-tn-s"), tinh: $("tdg-tn-tinh").checked };
  }
  // the: "md" (☁ mây điểm — mọi vùng, như vùng bao nhiều sheet của ApLAS) | "kl" (⛏ một DEM) | "hai" (⇄ hai DEM) — vùng lớn nhất
  async function tuNhanVungTinh(the, xong) {                 // xong(mã vùng): ❓ hỏi từng bước chỉ lấy vùng, chưa tính
    const ds = dsDem(), tc0 = tuyChonTn(), lay = (id) => ds.find((d) => d.id === $(id).value);
    let ht, tc = null;
    if (the === "md") { ht = lay("tdg-md-ht"); if ($("tdg-md-loai").value === "dem") tc = lay("tdg-md-tc"); }
    else if (the === "kl") ht = lay("tdg-dem");
    else { ht = lay("tdg-truoc"); tc = lay("tdg-sau"); }
    if (!ht) { S.h.toast(the === "md" ? "Chưa có đám mây điểm / bề mặt hiện trạng" : "Chưa có DEM"); return; }
    let kieu = tc0.kieu;
    if (kieu === "tu" || (the === "kl" && kieu === "thaydoi")) kieu = tc ? "thaydoi" : "khoi";
    if (kieu === "khoi") tc = null;
    if (kieu === "thaydoi" && !tc) { S.h.toast("Vùng thay đổi cần bề mặt tham chiếu (lần đo trước) — chọn Tham chiếu là đám mây điểm / bề mặt, hoặc đổi kiểu nhận"); return; }
    if (tc && tc.id === ht.id) { S.h.toast("Hai bề mặt đang trùng nhau — chọn bề mặt khác làm tham chiếu"); return; }
    const L = ht.vn.lon0;
    if (tc && tc.vn.lon0 !== L && (laGD(L) || laGD(tc.vn.lon0))) { S.h.toast("Hai bề mặt phải cùng hệ toạ độ (một bên là toạ độ giả định)"); return; }
    const td = tienDo($("tdg-tien")), nut = $(the === "md" ? "tdg-md-tn" : the === "kl" ? "tdg-tn" : "tdg-tn2");
    nut.disabled = true;
    try {
      td(0.05, `tự nhận ${TEN_TN[kieu]}: dựng lưới xét…`); await nhuong();
      let [e0, n0, e1, n1] = khungMat(ht, L);
      if (tc) { const k2 = khungMat(tc, L); e0 = Math.max(e0, k2[0]); n0 = Math.max(n0, k2[1]); e1 = Math.min(e1, k2[2]); n1 = Math.min(n1, k2[3]); }
      if (!(e1 > e0 && n1 > n0)) throw new Error("Hai bề mặt không chồng lên nhau");
      const g = Math.max(coO0(ht), tc ? coO0(tc) : 0, Math.sqrt(((e1 - e0) * (n1 - n0)) / 360000));
      const W = Math.max(3, Math.ceil((e1 - e0) / g)), H = Math.max(3, Math.ceil((n1 - n0) / g));
      td(0.2, `đọc độ cao ${(W * H).toLocaleString("vi-VN")} ô ${cm(g)}…`); await nhuong();
      const z1 = await luoiMat(ht, e0, n1, g, W, H, L);
      td(0.45, "đọc độ cao bề mặt tham chiếu…"); await nhuong();
      const z2 = tc ? await luoiMat(tc, e0, n1, g, W, H, L) : null;
      td(0.7, "tách vùng, làm sạch, lần ranh…"); await nhuong();
      const r = tuNhanVung({ W, H, g, E0: e0, N0: n1, z1, z2, kieu, nguong: tc0.nguong, le: tc0.le, sMin: tc0.sMin, kcDiem: Math.max(kcDiemMat(ht), tc ? kcDiemMat(tc) : 0) });
      if (!r.vung.length) throw new Error(`Không nhận ra ${TEN_TN[kieu]} nào${r.nguong ? ` (|ΔZ| > ${soChu(r.nguong, 2)} m)` : ""} — giảm ngưỡng hoặc bỏ cụm nhỏ hơn`);
      const nhom = "tn" + ++S.vbSeq, tongS = r.vung.reduce((a, v) => a + v.S, 0);
      const tt = `✨ Tự nhận ${r.vung.length} ${TEN_TN[kieu]}${r.nguong !== undefined ? ` (|ΔZ${kieu === "khoi" ? " so với mặt nền" : ""}| > ${soChu(r.nguong, 2)} m${r.tuDongNguong ? " — tự động 3σ, σ nhiễu " + soChu(r.sig, 3) + " m" : ""}${kieu === "thaydoi" && Math.abs(r.lech) >= 0.005 ? `, lệch hệ thống ${soChu(r.lech, 3)} m` : ""})` : ""}, nới lề ${soChu(r.le, 1)} m, ô xét ${cm(g)}: tổng ${soChu(tongS, 0)} m²`;
      const moi = r.vung.map((v, k) => ({ ma: "vb:" + ++S.vbSeq, ten: `✨ ${TEN_TN[kieu]} ${k + 1} — ${soChu(v.S, 0)} m²`, en: v.en, vn: v.en.map(([E, N]) => [N, E]), lon0: L, nhom, tep: `Tự nhận ${TEN_TN[kieu]}`, tn: { kieu, nguong: r.nguong, le: r.le } }));
      S.vungBao.push(...moi); veVungBao(); lamMoiDs();
      if (the === "md") { $("tdg-md-vung").value = moi.length > 1 ? "vbf:" + nhom : moi[0].ma; const p = $("tdg-md-tn-tt"); p.textContent = tt; p.hidden = false; }
      else if (the === "kl") { $("tdg-vung").value = moi[0].ma; capNhatMuc($("tdg-dem"), $("tdg-vung"), $("tdg-muc")); }
      else { $("tdg-vung2").value = moi[0].ma; capNhatMuc($("tdg-truoc"), $("tdg-vung2"), $("tdg-muc2"), true); }
      if (!laGD(L)) {
        const ll = moi.flatMap((v) => v.vn.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, L); return [lo, la]; }));
        S.map.fitBounds([[Math.min(...ll.map((q) => q[0])), Math.min(...ll.map((q) => q[1]))], [Math.max(...ll.map((q) => q[0])), Math.max(...ll.map((q) => q[1]))]], { padding: 40, maxZoom: 19 });
      }
      S.h.toast(the === "md" || moi.length === 1 ? tt : `${tt} — đã chọn vùng lớn nhất; ${moi.length - 1} vùng khác có trong danh sách Vùng tính`, 6000);
      $("tdg-tien").hidden = true;
      if (xong) xong(the === "md" ? $("tdg-md-vung").value : moi[0].ma);
      else if (tc0.tinh) { if (the === "md") await tinhAplas(); else await chayKhoiLuong(the === "hai"); }
    } catch (err) { S.h.toast("⚠ " + (err.message || err), 6000); }
    finally { nut.disabled = false; $("tdg-tien").hidden = true; }
  }
  function hienMd() {
    const m = S.md, kqEl = $("tdg-kq"), f = (x) => soChu(x, m.fft), nhieu = m.kqs.length > 1;
    const tong = m.kqs.reduce((a, r) => ({ dao: a.dao + r.dao, dap: a.dap + r.dap, V: a.V + r.V, S: a.S + r.S, n: a.n + r.vGrid }), { dao: 0, dap: 0, V: 0, S: 0, n: 0 });
    const r0 = m.kqs[0];
    const dong = [
      [m.hoi ? "Phần trước (cột Z<sub>ht</sub>)" : "Hiện trạng Z<sub>ht</sub>", `${e(m.ht.ten)} — ${m.ht.nn ? `nội suy lân cận tự nhiên (Sibson) từ ${m.ht.n.toLocaleString("vi-VN")} điểm` : "DEM, nội suy song tuyến"}`],
      [m.hoi ? "Phần sau (cột Z<sub>tc</sub>)" : "Tham chiếu Z<sub>tc</sub>", m.tc ? `${e(m.tc.ten)} — ${m.tc.nn ? `lân cận tự nhiên, ${m.tc.n.toLocaleString("vi-VN")} điểm` : "DEM, song tuyến"}` : `cao trình cố định ${soChu(m.z0, 3)} m`],
      ["Lưới ô", `cạnh D = ${soChu(m.D, 2)} m, phủ vùng bao mở rộng D mỗi phía · độ cao lấy tại trọng tâm phần ô trong vùng bao · ${laGD(m.L) ? "toạ độ giả định (không hiện trên bản đồ)" : `VN-2000 KTT ${m.L}°`} · làm tròn ${m.fft} số lẻ`],
    ];
    if (!nhieu) dong.push(
      ["Vùng bao", `${e(r0.ten)}`],
      ["Đào — ΔZ ≥ 0 (Cut)", `<b>${f(r0.dao)}</b> m³`, "tdg-dao"],
      ["Đắp — ΔZ < 0 (Fill)", `<b>${f(r0.dap)}</b> m³`, "tdg-dap"],
      ["Tổng ΣV = Σ(Z<sub>ht</sub> − Z<sub>tc</sub>)·S", `<b>${f(r0.V)}</b> m³`],
      ["Số ô tính / cần tính", `${r0.vGrid.toLocaleString("vi-VN")} / ${r0.nGrid.toLocaleString("vi-VN")} ô`],
      ["Diện tích tính / vùng bao", `${f(r0.S)} / ${f(r0.SVB)} m² · sai lệch ${soChu(Math.abs(r0.sai) < 5e-5 ? 0 : r0.sai, Math.max(2, m.fft))} %`]);
    const doiChieu = (r) => (r.min ? `lưới mịn ô ${cm(r.min.o)}: đào ${f(r.min.dao)} · đắp ${f(-r.min.dap)} · tổng ${f(r.min.dao - r.min.dap)} m³ (${r.V ? (((r.min.dao - r.min.dap - r.V) / Math.abs(r.V)) * 100 >= 0 ? "+" : "") + soChu(((r.min.dao - r.min.dap - r.V) / Math.abs(r.V)) * 100, 2) + " % so với ApLAS" : ""})` : "—");
    if (!nhieu) dong.push(["Đối chiếu (TIN tuyến tính, ô có tâm trong vùng)", doiChieu(r0)]);
    dong.push(["Thời gian tính", `${soChu(m.giay, 1)} giây`]);
    const bangVung = nhieu ? `<table class="tdg-pc"><thead><tr><th>Vùng bao</th><th>Đào (m³)</th><th>Đắp (m³)</th><th>Tổng (m³)</th><th>Ô</th><th>S tính / vùng bao (m²)</th></tr></thead><tbody>
      ${m.kqs.map((r) => `<tr><td>Volume${r.so}: ${e(r.ten)}</td><td>${f(r.dao)}</td><td>${f(r.dap)}</td><td><b>${f(r.V)}</b></td><td>${r.vGrid}/${r.nGrid}</td><td>${f(r.S)} / ${f(r.SVB)} (${soChu(Math.abs(r.sai) < 5e-5 ? 0 : r.sai, 2)} %)</td></tr>`).join("")}
      <tr class="tdg-tong"><td>Cộng</td><td>${f(tong.dao)}</td><td>${f(tong.dap)}</td><td><b>${f(tong.V)}</b></td><td>${tong.n}</td><td>${f(tong.S)}</td></tr></tbody></table>
      <p class="muted small">Đối chiếu lưới mịn: ${m.kqs.map((r) => `Volume${r.so} — ${doiChieu(r)}`).join("; ")}</p>` : "";
    const ct = [`V = \\sum_i \\left(Z_{ht,i} - Z_{tc,i}\\right) S_i,\\qquad S_i = S\\bigl(\\square_i \\cap \\text{vùng bao}\\bigr)`,
      `Z(x) = \\sum_k \\lambda_k\\, z_k,\\qquad \\lambda_k = \\frac{A_k}{\\sum_j A_j}\\ \\text{(lân cận tự nhiên Sibson — }A_k\\text{: phần ô Voronoi của điểm }k\\text{ bị chiếm)}`,
      `\\delta_S = \\frac{\\sum S_i - S_{\\text{vùng bao}}}{S_{\\text{vùng bao}}} \\cdot 100\\%`];
    const MAX = 400, hang = r0.hang.slice(0, MAX);
    kqEl.innerHTML = `<h3>☁ Khối lượng từ đám mây điểm — thuật toán ApLAS</h3>${bang(dong)}${bangVung}${kiemTraMauHtml(m)}
      ${laGD(m.L) ? `<canvas id="tdg-md-cv" class="tdg-bd-cv" aria-label="Ô lưới tô theo ΔZ (toạ độ giả định)"></canvas><p class="muted small">Toạ độ giả định — ô lưới tô theo ΔZ (đỏ dương, xanh âm), viền đỏ là vùng bao.</p>` : ""}
      ${m.boQua.length ? `<p class="tdg-canh small">Bỏ qua (vùng bao ≤ D²): ${m.boQua.map((r) => e(r.ten)).join(", ")}</p>` : ""}
      <p class="muted small">${m.hoi ? (m.tc ? "ΔZ = phần trước − phần sau: <b>Đào (dương)</b> là phần đã bị lấy đi, <b>Đắp (âm)</b> là phần bồi thêm." : "ΔZ = phần trước − cos: <b>Đào</b> là phần nằm trên cos, <b>Đắp</b> là phần còn thiếu dưới cos.") + "</p><p hidden>" : ""}ΔZ = Z<sub>ht</sub> − Z<sub>tc</sub>. Hai lần đo (Z<sub>ht</sub> lần sau, Z<sub>tc</sub> lần trước): <b>Đắp (âm)</b> là khối lượng bị hạ thấp — đã khai thác; <b>Đào (dương)</b> là phần bồi thêm.
        So với cao trình thiết kế: Đào là phần cao hơn cao trình phải đào đi, Đắp là phần thấp hơn phải đắp.</p>
      <div class="tdg-nut"><button type="button" class="btn small" data-md-act="xlsx" title="Bảng 9 cột như ApLAS: X tâm ô, Y tâm ô, Zht, Ztc, ΔZ, S, V, hàng, cột — mỗi vùng bao một sheet">⬇ Excel (ApLAS)</button>
        <button type="button" class="btn small" data-md-act="dxf" title="Bản vẽ ô lưới như ApLAS: lớp V1_region, V1_Cell, V1_Volume — toạ độ x = Đông, y = Bắc">⬇ DXF (ApLAS)</button>
        <button type="button" class="btn small" data-md-act="csv">⬇ CSV</button>
        ${laGD(m.L) ? "" : `<button type="button" class="btn small" data-md-act="phong">⤢ Phóng tới</button>`}</div>
      <details class="tdg-ct-hop"><summary>Công thức</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}
        <p class="muted small">Thuật toán: mã nguồn hàm tính khối lượng của ApLAS 2025 (TS. Trần Trung Anh, ĐH Mỏ - Địa chất) — MATLAB <i>scatteredInterpolant(…, 'natural', 'nearest')</i>, <i>polyshape</i> / <i>intersect</i> / <i>centroid</i>.
          Ngoài bao lồi các điểm: lấy độ cao điểm gần nhất. Điểm trùng toạ độ: Z trung bình.</p></details>
      <table class="tdg-pc tdg-pc-md"><thead><tr><th>Ô</th><th>Z<sub>ht</sub></th><th>Z<sub>tc</sub></th><th>ΔZ</th><th>S (m²)</th><th>V (m³)</th></tr></thead><tbody>
      ${hang.map((h) => `<tr data-md-o="${h[9]}"><td>${VN.aplasNhan(h[7], h[8])}</td><td>${f(h[2])}</td><td>${f(h[3])}</td><td>${f(h[4])}</td><td>${f(h[5])}</td><td class="tdg-k-${h[6] >= 0 ? "dao" : "dap"}">${f(h[6])}</td></tr>`).join("")}
      </tbody></table>${r0.hang.length > MAX ? `<p class="muted small">… còn ${(r0.hang.length - MAX).toLocaleString("vi-VN")} ô — xem đủ trong file Excel.</p>` : ""}`;
    veCongThuc(kqEl);
    if (laGD(m.L)) veXemMd($("tdg-md-cv"));
    kqEl.onclick = (ev) => {
      const b = ev.target.closest("[data-md-act]");
      if (b) { xuatMd(b.dataset.mdAct); return; }
      const tr = ev.target.closest("tr[data-md-o]");
      if (tr) { const c = S.mdO && S.mdO.get(r0.so + ":" + tr.dataset.mdO); if (c) { S.map.flyTo({ center: c.ll, zoom: Math.max(S.map.getZoom(), Math.min(21, Math.log2((78271.517 * Math.cos((c.ll[1] * Math.PI) / 180) * 60) / c.D))) }); moPopupMd(c, c.ll); cuonToiBanDo(); } }
    };
  }
  // ======================================================================= 🧪 Kiểm tra thuật toán bằng hình mẫu
  // Hình biết trước V (cục gạch, bán cầu, chỏm cầu, nón) → 2 đám mây điểm mặt trên / mặt dưới → tính V′ bằng đúng
  // tinhAplas → so V′ với V (như kiểm tra tổng 3 góc tam giác = 180°). Hoặc khớp mặt cầu từ đám mây điểm thật (Cau2.las).
  function docMau() {
    const loai = $("tdg-mau-loai").value, g = (id) => soVao($(id).value);
    return { loai, a: g("tdg-mau-a"), b: g("tdg-mau-b"), c: g("tdg-mau-c"), g: g("tdg-mau-g") || 0, R: g("tdg-mau-r"), h: g("tdg-mau-h"), s: g("tdg-mau-s"), z0: g("tdg-mau-z0") || 0 };
  }
  function hienOMau() {
    const loai = $("tdg-mau-loai").value;
    for (const el of document.querySelectorAll("#tdg-mau [data-mau]")) el.hidden = !el.dataset.mau.split(" ").includes(loai);
  }
  async function taoMau() {
    const p = docMau(), td = tienDo($("tdg-tien")), nut = $("tdg-mau-tao");
    if (!(p.s > 0)) { S.h.toast("Nhập khoảng cách điểm > 0"); return; }
    S.h.store.set("tdgMau", JSON.stringify({ loai: p.loai, a: $("tdg-mau-a").value, b: $("tdg-mau-b").value, c: $("tdg-mau-c").value, g: $("tdg-mau-g").value, R: $("tdg-mau-r").value, h: $("tdg-mau-h").value, s: $("tdg-mau-s").value, z0: $("tdg-mau-z0").value }));
    // đặt hình ở tâm bản đồ (VN-2000 theo KTT đang chọn) để xem được trên bản đồ; ngoài miền VN-2000 thì toạ độ giả định quanh gốc 0
    let L = lon0Tep(), E0 = 0, N0 = 0;
    try {
      const c = S.map.getCenter(), [X, Y] = wgsVn(c.lat, c.lng, L);
      if (X >= 500000 && X <= 2650000 && Y >= 330000 && Y <= 670000) { E0 = Math.round(Y); N0 = Math.round(X); } else L = GD;
    } catch (_) { L = GD; }
    nut.disabled = true;
    try {
      const m = VN.aplasMauHinh(p.loai, { ...p, E0, N0 });
      td(0.05, `${m.ten}: dựng mặt trên (${m.so.toLocaleString("vi-VN")} điểm)…`); await nhuong();
      const mat = async (o, ten) => dungBeMat({ X: o.N, Y: o.E, Z: o.Z, M: null, n: o.E.length, tong: o.E.length, soDat: 0, ten, loi: [] }, "", 0, L, td);
      const tren = await mat(m.tren, `🧪 ${m.ten} — mặt trên`);
      td(0.5, `${m.ten}: dựng mặt dưới…`); await nhuong();
      const duoi = await mat(m.duoi, `🧪 ${m.ten} — mặt dưới`);
      S.tin.push(tren, duoi); veTin(tren); veTin(duoi); veDsTin();
      const nhom = "f" + ++S.vbSeq, v = { ma: "vb:" + ++S.vbSeq, ten: `🧪 ${m.ten} — vùng bao`, en: m.vung, vn: m.vung.map(([E, N]) => [N, E]), lon0: L, nhom, tep: "hinh_mau_" + p.loai };
      S.vungBao.push(v); veVungBao();
      S.mau.set(tren.id, { ...m, tcId: duoi.id, vbMa: v.ma, L });
      lamMoiDs();
      $("tdg-md-ht").value = tren.id; $("tdg-md-loai").value = "dem"; $("tdg-md-loai").dispatchEvent(new Event("change"));
      $("tdg-md-tc").value = duoi.id; $("tdg-md-vung").value = v.ma;
      if (!laGD(L)) {
        const ll = m.vung.map(([E, N]) => { const [la, lo] = VN.vn2000ToWgs84(N, E, 0, L); return [lo, la]; });
        S.map.fitBounds([[Math.min(...ll.map((q) => q[0])), Math.min(...ll.map((q) => q[1]))], [Math.max(...ll.map((q) => q[0])), Math.max(...ll.map((q) => q[1]))]], { padding: 40, maxZoom: 21 });
      }
      veTtMau(tren.id);
      $("tdg-tien").hidden = true;
      await tinhAplas();
    } catch (err) { S.h.toast("⚠ " + (err.message || err)); $("tdg-tien").hidden = true; }
    finally { nut.disabled = false; }
  }
  // thông tin hình mẫu / mặt cầu khớp được + nút tải dữ liệu thử (để chạy thử cả ở ApLAS, CloudCompare, Global Mapper)
  function veTtMau(id) {
    const mu = S.mau.get(id), el = $("tdg-mau-tt"); if (!el) return;
    if (!mu) { el.innerHTML = ""; return; }
    if (mu.cau) {
      const c = mu.cau;
      el.innerHTML = `<p>◯ <b>${e(mu.ten)}</b> — khớp từ ${c.nCau.toLocaleString("vi-VN")} điểm nhô lên khỏi mặt nền (${c.nNen.toLocaleString("vi-VN")} điểm mặt nền):
        tâm Đông ${soChu(c.E, 4)}, Bắc ${soChu(c.N, 4)}, Z<sub>tâm</sub> ${soChu(c.Zc, 4)} m · <b>R = ${soChu(c.R, 4)} m</b> · mặt nền z = ${soChu(c.zNen, 3)} m ·
        chỏm cao h = ${soChu(c.h, 4)} m, bán kính chân a = ${soChu(c.a, 4)} m · độ lệch điểm so với mặt cầu: trung phương ${soChu(c.rms, 4)} m, lớn nhất ${soChu(c.max, 4)} m ·
        <b>V = ${soChu(c.V, 2)} m³</b>${c.banCau ? ` (bán cầu: ½ · 4/3 · πR³)` : ""}. Vùng bao “◯ vòng tròn bao chân cầu” đã chọn sẵn — chọn tham chiếu, D rồi bấm Tính.</p>`;
      return;
    }
    el.innerHTML = `<p>🧪 <b>${e(mu.ten)}</b> — mặt trên ${mu.tren.E.length.toLocaleString("vi-VN")} điểm, mặt dưới ${mu.duoi.E.length.toLocaleString("vi-VN")} điểm, cách ${soChu(docMau().s, 2)} m;
      ${laGD(mu.L) ? "toạ độ giả định" : `đặt ở tâm bản đồ, VN-2000 KTT ${mu.L}°`}. <b>V đáp án = ${soChu(mu.V, 4)} m³</b>.</p>
      <div class="tdg-nut"><button type="button" class="btn small" data-mau-tai="tren">⬇ LAS mặt trên</button><button type="button" class="btn small" data-mau-tai="duoi">⬇ LAS mặt dưới</button>
        <button type="button" class="btn small" data-mau-tai="vung">⬇ Vùng bao .xlsx</button></div>
      <p class="muted small">Ba file này dùng để chạy thử cùng hình mẫu ở ApLAS / CloudCompare / Global Mapper.</p>`;
    el.onclick = (ev) => {
      const b = ev.target.closest("[data-mau-tai]"); if (!b) return;
      const k = b.dataset.mauTai, goc = "hinh_mau_" + mu.loai;
      if (k === "vung") { taiXuong(new Blob([VN.xlsxGhi([{ ten: "Sheet1", hang: mu.vung.map(([E, N]) => [E, N]) }])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), goc + "_vung_bao.xlsx"); return; }
      const o = mu[k];
      taiXuong(new Blob([VN.bdLas({ X: o.E, Y: o.N, Z: o.Z, NG: new Uint8Array(o.E.length) }, { lon0: laGD(mu.L) ? null : mu.L, phanMem: "Hinh mau kiem tra" })], { type: "application/octet-stream" }), `${goc}_${k === "tren" ? "mat_tren" : "mat_duoi"}.las`);
    };
  }
  // khớp mặt cầu từ đám mây điểm hiện trạng (vd Cau2.las: bán cầu R = 200 m trên mặt nền z = 3 m)
  function khopCau() {
    const ht = dsDem().find((d) => d.id === $("tdg-md-ht").value);
    if (!ht || !ht.nn) { S.h.toast("Chọn đám mây điểm hiện trạng (mở .las ở 📂 Mở .las…)"); return; }
    try {
      const nn = ht.nn, n = nn.n, E = new Float64Array(n), N = new Float64Array(n);
      for (let i = 0; i < n; i++) { E[i] = nn.co[2 * i] + nn.E0; N[i] = nn.co[2 * i + 1] + nn.N0; }
      const c = VN.aplasCauKhop(E, N, nn.z), D = soVao($("tdg-md-d").value) || 1;
      // vùng bao: vòng tròn bao chân cầu + lề (nội suy quanh chân cầu dốc đứng cần vài khoảng cách điểm)
      const le = Math.max(0.05 * c.a, 3 * c.kc, 2 * D), poly = VN.aplasVongTron(c.E, c.N, c.a + le, 360);
      const nhom = "f" + ++S.vbSeq, v = { ma: "vb:" + ++S.vbSeq, ten: `◯ Vòng tròn bao chân cầu (a ${soChu(c.a, 2)} + lề ${soChu(le, 2)} m) — ${ht.ten}`, en: poly, vn: poly.map(([x, y]) => [y, x]), lon0: ht.vn.lon0, nhom, tep: ht.ten.replace(/\.[^.]+$/, "") };
      S.vungBao.push(v); veVungBao();
      S.mau.set(ht.id, { loai: "cau", ten: c.banCau ? "Bán cầu (khớp từ đám mây điểm)" : "Chỏm cầu (khớp từ đám mây điểm)", V: c.V, zNen: c.zNen, chan: { kieu: "tron", E: c.E, N: c.N, a: c.a }, cau: c, tcId: null, L: ht.vn.lon0,
        ct: c.banCau ? `V = \\tfrac{1}{2}\\cdot\\tfrac{4}{3}\\pi R^3 = \\tfrac{2}{3}\\pi \\cdot ${tx(c.R, 4)}^3` : `V = \\frac{\\pi h^2 (3R - h)}{3},\\quad R = ${tx(c.R, 4)},\\ h = ${tx(c.h, 4)}` });
      lamMoiDs(); $("tdg-md-vung").value = v.ma;
      if ($("tdg-md-loai").value === "co" && !$("tdg-md-z0").value) $("tdg-md-z0").value = "0";
      veTtMau(ht.id);
      S.h.toast(`Khớp mặt cầu: R = ${soChu(c.R, 3)} m, mặt nền z = ${soChu(c.zNen, 3)} m — bấm Tính khối lượng để đối chiếu`);
    } catch (err) { S.h.toast("⚠ " + (err.message || err)); }
  }
  // phần "🧪 Kiểm tra thuật toán" trong kết quả: V đáp án ↔ V′ tính được
  function kiemTraMauHtml(m) {
    const mu = S.mau.get(m.ht.id); if (!mu) return "";
    const zRef = m.tc ? (m.tc.id === mu.tcId ? mu.zNen : NaN) : m.z0;
    const f = (x, k = 4) => soChu(x, k), dong = [], ct = [mu.ct];
    for (const r of m.kqs) {
      const da = VN.aplasDapAn(mu, r.poly, zRef), ten = m.kqs.length > 1 ? `Volume${r.so}: ` : "";
      if (!da.ok) { dong.push([`${ten}Đáp án`, `<span class="tdg-canh">${e(da.ly)}</span>`]); continue; }
      const nen = mu.chan.kieu === "tron" && Math.abs(mu.zNen - zRef) > 1e-9;
      const dV = r.V - da.V, dt = da.V ? (dV / da.V) * 100 : NaN, tuyet = Math.abs(dV) <= 1e-6 * Math.max(1, Math.abs(da.V));
      dong.push([`${ten}V hình (công thức)`, `${f(mu.V)} m³`]);
      if (nen) dong.push([`${ten}Phần mặt nền (z<sub>nền</sub> − z<sub>tc</sub>)·S<sub>vùng</sub>`, `(${f(mu.zNen, 3)} − ${f(zRef, 3)}) × ${f(da.S)} = ${f((mu.zNen - zRef) * da.S)} m³`]);
      if (mu.chan.kieu === "nhat" && Math.abs(mu.zTop - zRef - (mu.zTop - mu.zNen)) > 1e-9) dong.push([`${ten}Theo vùng bao`, `(z<sub>mặt trên</sub> − z<sub>tc</sub>)·S<sub>vùng</sub> = (${f(mu.zTop, 3)} − ${f(zRef, 3)}) × ${f(da.S)}`]);
      dong.push([`${ten}<b>V đáp án</b>`, `<b>${f(da.V)}</b> m³`],
        [`${ten}<b>V′ tính (ApLAS)</b>`, `<b>${f(r.V)}</b> m³`],
        [`${ten}Chênh V′ − V`, `${f(dV)} m³ · <b>δ = ${tuyet ? "0" : soChu(dt, 4)} %</b>`, tuyet || Math.abs(dt) <= 0.1 ? "tdg-dat" : "tdg-canh"]);
      if (r.min) { const vm = r.min.dao - r.min.dap; dong.push([`${ten}Đối chiếu lưới mịn (TIN tuyến tính)`, `${f(vm, 2)} m³ · δ = ${soChu(((vm - da.V) / da.V) * 100, 4)} %`]); }
      if (mu.chan.kieu === "tron" && da.le < 2 * (mu.cau ? mu.cau.kc : docMau().s) - 1e-6) dong.push([`${ten}Lưu ý`, `<span class="tdg-canh">vùng bao chỉ cách chân hình ${f(da.le, 2)} m (< 2 khoảng cách điểm) — nội suy quanh chân dốc đứng bị cắt bớt, δ lớn hơn thực tế</span>`]);
      dong.push([`${ten}Kết luận`, tuyet ? "✓ <b>Khớp tuyệt đối</b> — thuật toán (lưới ô, cắt ô theo vùng bao, V = ΔZ·S) đúng, như tổng 3 góc tam giác = 180°"
        : Math.abs(dt) <= 0.1 ? `✓ <b>Đạt</b> — sai số ${soChu(Math.abs(dt), 4)} % do nội suy mặt cong từ điểm rời rạc (không phải do công thức); điểm dày hơn / ô nhỏ hơn thì δ giảm`
          : Math.abs(dt) <= 1 ? `⚠ Sai số ${soChu(Math.abs(dt), 3)} % — tăng mật độ điểm hoặc giảm D` : `✗ Sai số ${soChu(Math.abs(dt), 3)} % — kiểm tra lại vùng bao, tham chiếu`]);
    }
    if (!(zRef === zRef)) dong.push(["Đáp án", `<span class="tdg-canh">Tham chiếu không phải mặt nền đã biết — chọn ${mu.tcId ? "mặt dưới của hình mẫu" : "cao trình cố định"} để có đáp án</span>`]);
    ct.push(mu.chan.kieu === "tron" ? `V_{\\text{đáp án}} = V_{\\text{hình}} + \\left(z_{\\text{nền}} - z_{tc}\\right) S_{\\text{vùng bao}}` : `V_{\\text{đáp án}} = \\left(z_{\\text{mặt trên}} - z_{tc}\\right) S_{\\text{vùng bao}}`,
      `\\delta = \\frac{V' - V_{\\text{đáp án}}}{V_{\\text{đáp án}}} \\cdot 100\\%`);
    if (mu.cau) ct.push(`\\min_{E_c, N_c, Z_c, R} \\sum_i \\left(d_i - R\\right)^2`, `d_i = \\sqrt{(E_i - E_c)^2 + (N_i - N_c)^2 + (Z_i - Z_c)^2}`);
    return `<h4>🧪 Kiểm tra thuật toán — ${e(mu.ten)}</h4>${bang(dong)}
      <details class="tdg-ct-hop" open><summary>Công thức đáp án</summary>${ct.map((t) => `<div class="ct" data-tex="${e(t)}"></div>`).join("")}
        <p class="muted small">Hình cầu: V = 4/3·πR³, S = 4πR², d = 2R; bán cầu lấy một nửa. Chỏm cầu cao h: V = πh²(3R − h)/3. ${mu.cau ? "Mặt cầu khớp bằng bình phương nhỏ nhất (đại số Kåsa rồi hình học Gauss–Newton) qua các điểm nhô lên khỏi mặt nền; mặt nền = độ cao gặp nhiều nhất." : ""}</p></details>`;
  }
  // xem nhanh ô lưới khi toạ độ giả định (không có bản đồ)
  function veXemMd(cv) {
    const m = S.md; if (!cv || !m) return;
    const W = cv.clientWidth || 360, H = Math.round(W * 0.75), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + "px";
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, vmax = 0;
    for (const r of m.kqs) { for (const [x, y] of r.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } for (const h of r.hang) vmax = Math.max(vmax, Math.abs(h[4])); }
    const k = Math.min((W - 16) / (x1 - x0 || 1), (H - 16) / (y1 - y0 || 1)), X = (x) => 8 + (x - x0) * k, Y = (y) => H - 8 - (y - y0) * k;
    for (const r of m.kqs) {
      const d = Math.max(1, r.D * k);
      for (const h of r.hang) { const t = Math.min(1, Math.abs(h[4]) / (vmax || 1)); g.fillStyle = h[4] >= 0 ? `rgba(229,57,53,${0.1 + 0.8 * t})` : `rgba(30,136,229,${0.1 + 0.8 * t})`; g.fillRect(X(h[0]) - d / 2, Y(h[1]) - d / 2, d, d); }
      g.strokeStyle = "#d50000"; g.lineWidth = 1.5; g.beginPath(); r.poly.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); g.stroke();
    }
  }
  function tenTepMd() { const m = S.md, r = m.kqs[0]; return (r.tep || (r.ten || "vung_bao").replace(/[\\/:*?"<>|›]+/g, "_").trim() || "vung_bao") + "_volume"; }
  function xuatMd(loai) {
    const m = S.md; if (!m) return;
    if (loai === "phong") { veMdBanDo(true); cuonToiBanDo(); return; }
    if (loai === "xlsx") {
      try { taiXuong(new Blob([VN.xlsxGhi(m.kqs.map((r) => ({ ten: VN.aplasTenSheet(r.so, r), hang: r.hang.map((h) => h.slice(0, 9)) })))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), tenTepMd() + ".xlsx"); }
      catch (err) { S.h.toast("⚠ " + err.message); }
    } else if (loai === "dxf") taiXuong(new Blob([VN.aplasDxf(m.kqs)], { type: "application/dxf" }), tenTepMd() + ".dxf");
    else {
      const q = (x) => (typeof x === "number" ? String(x) : `"${String(x).replace(/"/g, '""')}"`);
      const rows = [["Vùng", "Ô", "Đông (x tâm ô)", "Bắc (y tâm ô)", "Zht", "Ztc", "dZ = Zht - Ztc", "S (m2)", "V (m3)", "Hàng", "Cột"]];
      for (const r of m.kqs) for (const h of r.hang) rows.push([`Volume${r.so}`, VN.aplasNhan(h[7], h[8]), ...h.slice(0, 9)]);
      taiXuong(new Blob(["﻿" + rows.map((x) => x.map(q).join(",")).join("\r\n")], { type: "text/csv" }), tenTepMd() + ".csv");
    }
  }
  // ô lưới trên bản đồ (tô theo ΔZ), vùng bao, nhãn khi phóng to
  function veMdBanDo(phong) {
    const m = S.md, map = S.map, L = m.L, f = [], vb = [];
    S.mdO = new Map();
    const ll = (E, N) => { const [la, lo] = VN.vn2000ToWgs84(N, E, 0, L); return [lo, la]; };
    let vmax = 0;
    for (const r of m.kqs) for (const h of r.hang) vmax = Math.max(vmax, Math.abs(h[4]));
    for (const r of m.kqs) {
      const ring = r.poly.map(([E, N]) => ll(E, N)); ring.push(ring[0]);
      vb.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ring } });
      if (r.hang.length > 60000) continue;
      const h2 = r.D / 2;
      for (const h of r.hang) {
        const [x, y] = h, nhan = VN.aplasNhan(h[7], h[8]);
        const c = { so: r.so, nhan, h, D: r.D, fft: r.fft, ll: ll(x, y) };
        S.mdO.set(r.so + ":" + h[9], c);
        f.push({ type: "Feature", properties: { k: r.so + ":" + h[9], dz: h[4], v: h[6] }, geometry: { type: "Polygon", coordinates: [[ll(x - h2, y - h2), ll(x + h2, y - h2), ll(x + h2, y + h2), ll(x - h2, y + h2), ll(x - h2, y - h2)]] } });
      }
    }
    const t = Math.max(0.05, vmax);
    datGeo("tdg-md", { type: "FeatureCollection", features: f }, [
      { id: "tdg-md", type: "fill", source: "tdg-md", paint: { "fill-color": ["case", [">=", ["get", "dz"], 0], "#e53935", "#1e88e5"], "fill-opacity": ["interpolate", ["linear"], ["abs", ["get", "dz"]], 0, 0.08, t, 0.75] } },
      { id: "tdg-md-vien", type: "line", source: "tdg-md", minzoom: 16, paint: { "line-color": "#455a64", "line-width": 0.6, "line-opacity": 0.6 } },
    ]);
    datGeo("tdg-md-vb", { type: "FeatureCollection", features: vb }, [{ id: "tdg-md-vb", type: "line", source: "tdg-md-vb", paint: { "line-color": "#d50000", "line-width": 2.2 } }]);
    if (phong) {
      const xs = vb.flatMap((x) => x.geometry.coordinates);
      map.fitBounds([[Math.min(...xs.map((p) => p[0])), Math.min(...xs.map((p) => p[1]))], [Math.max(...xs.map((p) => p[0])), Math.max(...xs.map((p) => p[1]))]], { padding: 40, maxZoom: 19 });
    }
    nhanMdTheoKhung();
  }
  function boMdBanDo() {
    for (const id of ["tdg-md-vien", "tdg-md", "tdg-md-vb"]) if (S.map.getLayer(id)) S.map.removeLayer(id);
    for (const id of ["tdg-md", "tdg-md-vb"]) if (S.map.getSource(id)) S.map.removeSource(id);
    for (const mk of S.nhanMd || []) mk.remove();
    S.nhanMd = []; S.md = null; S.mdO = null;
  }
  // nhãn ô (tên ô, V) khi ô đủ lớn trên màn hình (≥ 60 điểm ảnh), ≤ 250 nhãn trong khung
  function nhanMdTheoKhung() {
    for (const mk of S.nhanMd || []) mk.remove();
    S.nhanMd = [];
    const m = S.md, map = S.map;
    if (!m || !S.mdO || !map.getLayer("tdg-md")) return;
    const c = map.getCenter(), mpp = (78271.517 * Math.cos((c.lat * Math.PI) / 180)) / 2 ** map.getZoom();
    if (m.D / mpp < 34) return;
    const b = map.getBounds(), ds = [];
    for (const o of S.mdO.values()) if (b.contains(o.ll)) { ds.push(o); if (ds.length > 250) return; }
    for (const o of ds) {
      const el = document.createElement("div"); el.className = "tdg-md-nhan";
      el.innerHTML = `<b>${o.nhan}</b><span class="tdg-k-${o.h[6] >= 0 ? "dao" : "dap"}">${soChu(o.h[6], o.fft)}</span>`;
      S.nhanMd.push(new root.maplibregl.Marker({ element: el }).setLngLat(o.ll).addTo(map));
    }
  }
  function moPopupMd(c, lngLat) {
    const h = c.h, f = (x) => soChu(x, c.fft);
    const html = `<div class="tdg-pop"><h4>☁ Ô ${c.nhan} — Volume${c.so}</h4><table>
      <tr><th>Tâm ô (Đông · Bắc)</th><td>${soChu(h[0], 3)} · ${soChu(h[1], 3)}</td></tr>
      <tr><th>Z hiện trạng</th><td>${soChu(h[2], 3)} m</td></tr><tr><th>Z tham chiếu</th><td>${soChu(h[3], 3)} m</td></tr>
      <tr class="tdg-pop-h"><th>ΔZ</th><td class="tdg-k-${h[4] >= 0 ? "dao" : "dap"}">${soChu(h[4], 3)} m</td></tr>
      <tr><th>S trong vùng bao</th><td>${f(h[5])} m²</td></tr><tr class="tdg-pop-h"><th>V = ΔZ·S</th><td class="tdg-k-${h[6] >= 0 ? "dao" : "dap"}">${f(h[6])} m³</td></tr>
      </table><p class="muted small">Lưới ${soChu(c.D, 2)} m · thuật toán ApLAS</p></div>`;
    setTimeout(() => new root.maplibregl.Popup({ maxWidth: "320px" }).setLngLat(lngLat).setHTML(html).addTo(S.map), 0);
  }
  function bamOMd(ev) {
    if (VN.dangVe || VN.dangGhim) return;
    const f = ev.features && ev.features[0]; if (!f || !S.mdO) return;
    const c = S.mdO.get(f.properties.k); if (c) moPopupMd(c, ev.lngLat);
  }
  // mở file điểm từ nơi khác (Lớp file, kéo thả): mở mục Trắc địa, thẻ ☁
  async function moTepDiemNgoai(file) {
    if (VN.moMuc) VN.moMuc("tracdia");
    if (!["kl", "hai", "mc", "md", "hd"].includes(S.tab)) chonTab("md");
    if (S.tab !== "hd") $("tdg-tin").open = true;
    await moTepDiem(file);
  }

  // ======================================================================= 🗺 bình đồ AutoCAD → tập điểm XYZ (binhdo.js)
  const BD_MAU = { z: "#2e7d32", z0: "#00897b", nhan: "#1565c0", ke: "#ef6c00", suy: "#ad1457", tay: "#6a1b9a", "": "#d50000", "3d": "#546e7a" };
  const BD_TEN = { z: "có Z sẵn", z0: "Z = 0 hợp lý theo độ cao xung quanh", nhan: "theo nhãn trên đường", ke: "theo đường kề — nên xem lại", suy: "theo gợi ý nội suy — nên xem lại", tay: "gán tay", "": "chưa có độ cao", "3d": "đường 3D (Z từng đỉnh)" };
  const BD_TYLE = [200, 500, 1000, 2000, 5000, 10000, 25000];
  function lon0Bd() { const v = $("tdg-bd-lon0").value; return v ? Number(v) : S.h.getLon0 ? S.h.getLon0() : 106.25; }
  // toạ độ bản vẽ là VN-2000 (x Đông, y Bắc)? — theo trung vị toạ độ các đối tượng
  function laVnBd(dl) {
    const xs = [], ys = [];
    for (const d of dl.duong) if (d.n) { xs.push(d.p[0]); ys.push(d.p[1]); }
    for (const p of dl.diem) { xs.push(p.x); ys.push(p.y); }
    if (!xs.length) return false;
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const x = xs[xs.length >> 1], y = ys[ys.length >> 1];
    return x > 1e5 && x < 9e5 && y > 8e5 && y < 2.7e6;
  }
  async function moBinhDo(file) {
    const td = tienDo($("tdg-tien"));
    try {
      td(0.05, `đang đọc ${file.name}…`); await nhuong();
      let text;
      if (/\.dwg$/i.test(file.name)) {
        if (!VN.dwgToDxf) throw new Error("Chưa nạp bộ đọc DWG");
        td(0.15, "đang đổi DWG → DXF (LibreDWG, lần đầu tải bộ đọc ~ 10 MB)…"); await nhuong();
        text = await VN.dwgToDxf(await file.arrayBuffer());
      } else text = VN.dxfDecode ? VN.dxfDecode(await file.arrayBuffer()) : await file.text();
      td(0.5, "đang đọc đối tượng của bản vẽ…"); await nhuong();
      const dl = VN.bdDocDxf(text);
      text = null;
      td(0.75, "đang nhận vai trò các lớp…"); await nhuong();
      const g = VN.bdDoanVaiTro(dl);
      boBdBanDo();
      const mm = {};
      for (const c of dl.chu) { const a = mm[c.l] || (mm[c.l] = [Infinity, -Infinity]); if (c.v < a[0]) a[0] = c.v; if (c.v > a[1]) a[1] = c.v; }
      S.bd = { ten: file.name, goc: file.name.replace(/\.[^.]+$/, ""), file, dl, g, vt: Object.assign({}, g.vt), kcLop: Object.assign({}, g.kcLop), tay: {}, kq: null, md: null, mm, laVn: laVnBd(dl) };
      // đoán tỷ lệ theo cỡ chữ ghi chú độ cao (~ 2 mm trên bản đồ)
      const hs = dl.chu.filter((c) => g.vt["c:" + c.l] === "chu" || g.vt["c:" + c.l] === "nhan").map((c) => c.h).sort((a, b) => a - b);
      if (hs.length) {
        const t = hs[hs.length >> 1] / 0.002;
        let best = BD_TYLE[0]; for (const s of BD_TYLE) if (Math.abs(Math.log(s / t)) < Math.abs(Math.log(best / t))) best = s;
        $("tdg-bd-tyle").value = String(best); S.bd.tyLeDoan = best;
      }
      $("tdg-bd-ten").textContent = `${file.name} — ${dl.duong.length.toLocaleString("vi-VN")} đường, ${dl.diem.length.toLocaleString("vi-VN")} điểm / ký hiệu, ${dl.chu.length.toLocaleString("vi-VN")} chữ số${S.bd.laVn ? "" : " · toạ độ không phải VN-2000 (hệ giả định): chỉ xuất file, không hiện trên bản đồ"}`;
      veBangLop(); lamMoiDs(); veTtDb();
      $("tdg-bd-cau").hidden = false;
      S.h.toast(`Đã đọc ${file.name}: tự nhận ${Object.values(g.vt).filter((v) => v === "dm").length} lớp đồng mức, ${Object.values(g.vt).filter((v) => v === "diem").length} lớp điểm độ cao — ${S.tab === "hd" ? "đang dựng bề mặt" : S.tab === "db" ? "bấm So DEM với bình đồ" : "kiểm tra bảng vai trò rồi bấm Xử lý"}`);
      if (S.hdBd) await S.hdBd();
    } catch (err) {
      S.h.toast("⚠ " + (err.message || err));
    } finally { $("tdg-tien").hidden = true; }
  }
  function veBangLop() {
    const b = S.bd, hang = [];
    for (const L of b.dl.lop) {
      const khoi = Object.entries(L.khoi).sort((a, c) => c[1] - a[1]).slice(0, 2).map(([k]) => k).join(", ");
      if (L.duong) hang.push({ k: "d:" + L.ten, l: L.ten, n: L.duong, mo: `〰 ${L.duong} đường${L.duongZ ? ` · ${L.duongZ} có Z` : ""}${L.duong3d ? ` · ${L.duong3d} đường 3D` : ""}`, ds: [["", "— bỏ qua"], ["dm", "Đường đồng mức"]] });
      if (L.diem + L.kh) hang.push({ k: "p:" + L.ten, l: L.ten, n: L.diem + L.kh, mo: `• ${L.diem ? `${L.diem} điểm${L.diemZ ? ` (${L.diemZ} có Z)` : ""}` : ""}${L.diem && L.kh ? " · " : ""}${L.kh ? `${L.kh} ký hiệu${khoi ? ` ${khoi}` : ""}${L.khZ ? ` (${L.khZ} có Z)` : ""}${L.khAt ? ` (${L.khAt} có thuộc tính số)` : ""}` : ""}`, ds: [["", "— bỏ qua"], ["diem", "Điểm độ cao"]] });
      if (L.chuSo) { const m = b.mm[L.ten] || [0, 0]; hang.push({ k: "c:" + L.ten, l: L.ten, n: L.chuSo, mo: `🔤 ${L.chuSo} chữ số (${soChu(m[0], 2)} … ${soChu(m[1], 2)})`, ds: [["", "— bỏ qua"], ["chu", "Chữ ghi chú độ cao"], ["nhan", "Nhãn đồng mức"]] }); }
    }
    hang.sort((a, c) => (b.vt[c.k] ? 1 : 0) - (b.vt[a.k] ? 1 : 0) || c.n - a.n);
    $("tdg-bd-lop").innerHTML = hang.map((h) => `<tr class="${b.vt[h.k] ? "co" : ""}"><td>${e(h.l)}</td><td class="muted">${e(h.mo)}</td>
      <td><select data-bd-vt="${e(h.k)}">${h.ds.map(([v, t]) => `<option value="${v}"${(b.vt[h.k] || "") === v ? " selected" : ""}>${t}</option>`).join("")}</select>
      ${h.k.startsWith("d:") && b.vt[h.k] === "dm" ? `<span class="tdg-bd-kc">kc <input data-bd-kc="${e(h.l)}" inputmode="decimal" value="${b.kcLop[h.l] ? String(b.kcLop[h.l]).replace(".", ",") : ""}" placeholder="${String(b.g.kc).replace(".", ",")}"> m</span>` : ""}</td></tr>`).join("");
  }
  // ghép chữ – điểm, gán độ cao đồng mức, lấy tập điểm theo các ô đang chọn (dùng cho thẻ 🗺 Bình đồ và 🗺 So bình đồ)
  async function xuLyBdLoi(td) {
    const b = S.bd, tyLe = +$("tdg-bd-tyle").value, cm2 = +$("tdg-bd-buoc").value;
    b.tyLe = tyLe; b.lon0 = lon0Bd();
    S.h.store.set("tdgBd", JSON.stringify({ buoc: $("tdg-bd-buoc").value, dinh: $("tdg-bd-dinh").checked, le: $("tdg-bd-le").checked, tho: $("tdg-bd-tho").checked }));
    td(0.1, "đang ghép chữ với điểm, gán độ cao đồng mức theo nhãn và đường kề…"); await nhuong();
    const Del = await napDelaunator();
    b.opt = { vt: b.vt, kcLop: b.kcLop, kc: b.g.kc, zLo: b.g.zLo, zHi: b.g.zHi, tyLe, buoc: (cm2 / 100) * tyLe, giuDinh: $("tdg-bd-dinh").checked, chuLe: $("tdg-bd-le").checked, boDiemTrai: $("tdg-bd-tho").checked, Del, tay: b.tay };
    b.kq = VN.bdXuLy(b.dl, b.opt); b.doiVt = false;
  }
  async function xuLyBd() {
    const b = S.bd; if (!b) { S.h.toast("Mở file bình đồ trước"); return; }
    const td = tienDo($("tdg-tien")), kqEl = $("tdg-kq"), t0 = performance.now();
    $("tdg-bd-xl").disabled = true;
    try {
      await xuLyBdLoi(td);
      td(0.85, "đang kiểm tra mật độ điểm…"); await nhuong();
      b.md = matDoBd();
      b.giay = (performance.now() - t0) / 1000;
      donBanDo("bd"); veBdBanDo(true); hienBd(); cuonToiKq();
    } catch (err) {
      kqEl.innerHTML = `<p class="tdg-loi">⚠ ${e(err.message || err)}</p>`;
    } finally { $("tdg-bd-xl").disabled = false; $("tdg-tien").hidden = true; }
  }
  function matDoBd() {
    const b = S.bd, r = b.kq, sv = $("tdg-bd-vung").value;
    let vung = null;
    if (sv === "") vung = ranhBd(b);                                  // mặc định: ranh dữ liệu (không xét chỗ lõm ngoài khu đo)
    else if (sv !== "bao" && b.laVn) { const v = dsVung().find((x) => x.ma === sv); if (v && !laGD(v.lon0)) vung = vungVn(v, b.lon0).map(([X, Y]) => [Y, X]); }
    try { return VN.bdMatDo(r.diem.filter((p) => !p.bo).map((p) => [p.x, p.y]), r.dm.map((o) => o.d), b.tyLe, vung); } catch (err) { return { loi: err.message }; }
  }
  // ranh dữ liệu bình đồ [[Đông, Bắc]] — cùng cách bóc mép như bề mặt (catMep, cạnh mép > 6 cm trên bản đồ); null → bao lồi
  function ranhBd(b) {
    const r = b.kq;
    if (r.ranhMd !== undefined) return r.ranhMd;
    r.ranhMd = null;
    const D = root.Delaunator, n = r.X.length;
    if (!D || n < 3) return null;
    const x0 = r.X[0], y0 = r.Y[0], co = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) { co[2 * i] = r.X[i] - x0; co[2 * i + 1] = r.Y[i] - y0; }
    try {
      const dl = new D(co), k = catMep(co, dl.triangles, dl.halfedges, 0.06 * (b.tyLe || 500));
      if (k.vong && k.vong.length >= 3) r.ranhMd = k.vong.map((i) => [co[2 * i] + x0, co[2 * i + 1] + y0]);
    } catch (_) { r.ranhMd = null; }
    return r.ranhMd;
  }
  // sau khi gán tay / nhận gợi ý: lấy lại điểm, đếm lại
  function capNhatBd() {
    const b = S.bd, r = b.kq;
    Object.assign(r, VN.bdLayMau(r.diem, r.dm, b.opt));
    r.ranhMd = undefined;
    const dem = (ng) => r.dm.filter((o) => o.ng === ng).length;
    Object.assign(r.tk.dm, { z: dem("z"), nhan: dem("nhan"), ke: dem("ke"), suy: dem("suy"), tay: dem("tay"), thieu: dem("") });
    r.tk.n = r.X.length;
    veBdBanDo(false); hienBd();
  }
  function hienBd() {
    const b = S.bd, r = b.kq, t = r.tk, kqEl = $("tdg-kq"), so = (n) => Number(n || 0).toLocaleString("vi-VN");
    const md = b.md, cm2 = +$("tdg-bd-buoc").value;
    const dong = [
      ["Bản vẽ", `${e(b.ten)} · tỷ lệ 1:${so(b.tyLe)}${b.tyLeDoan ? ` (đoán theo cỡ chữ: 1:${so(b.tyLeDoan)})` : ""}${b.laVn ? ` · VN-2000 KTT ${String(b.lon0).replace(".", ",")}°` : " · hệ toạ độ giả định"}`],
      ["Điểm ghi chú độ cao", `<b>${so(t.diem.dung)}</b> điểm: ${so(t.diem.z)} có Z sẵn · ${so(t.diem.chu)} lấy theo chữ ghi chú${t.diem.at ? ` · ${so(t.diem.at)} theo thuộc tính khối` : ""}${t.diem.z0 ? ` · <span style="color:${BD_MAU.z0}">${so(t.diem.z0)} Z = 0 hợp lý</span>` : ""}${t.diem.le ? ` · ${so(t.diem.le)} chữ không có ký hiệu` : ""}`],
    ];
    if (t.diem.thieu || t.diem.lech || t.diem.zLa) dong.push(["Điểm cần xem", `${t.diem.thieu ? `${so(t.diem.thieu)} ký hiệu không có độ cao` : ""}${t.diem.lech ? ` · ${so(t.diem.lech)} điểm Z khác chữ ghi chú` : ""}${t.diem.zLa ? ` · ${so(t.diem.zLa)} điểm Z lệch xa (bỏ)` : ""}`, "tdg-canh"]);
    dong.push(["Đường đồng mức", `<b>${so(t.dm.tong)}</b> đường: <span style="color:${BD_MAU.z}">${so(t.dm.z)} có Z sẵn</span>${t.dm.z0 ? ` · <span style="color:${BD_MAU.z0}">${so(t.dm.z0)} Z = 0 hợp lý (đồng bằng, ven biển)</span>` : ""} · <span style="color:${BD_MAU.nhan}">${so(t.dm.nhan)} theo nhãn</span> · <span style="color:${BD_MAU.ke}">${so(t.dm.ke)} theo đường kề</span>${t.dm.suy ? ` · <span style="color:${BD_MAU.suy}">${so(t.dm.suy)} theo gợi ý</span>` : ""}${t.dm.tay ? ` · <span style="color:${BD_MAU.tay}">${so(t.dm.tay)} gán tay</span>` : ""}${t.dm.d3 ? ` · ${so(t.dm.d3)} đường 3D` : ""}`]);
    if (t.dm.thieu) dong.push(["Đồng mức chưa có độ cao", `<b style="color:${BD_MAU[""]}">${so(t.dm.thieu)}</b> đường (Z = 0, không nhãn, không có đường kề đã biết) — không vào tập điểm. ${b.laVn ? "Bấm đường trên bản đồ" : "Bấm dòng trong mục Cần xem lại"} để gán, hoặc ✓ Nhận gợi ý`, "tdg-canh"]);
    const kt = [];
    if (t.dm.lechKe) kt.push(`${so(t.dm.lechKe)} cặp đường liền nhau chênh hơn một khoảng cao đều`);
    if (t.dm.koBoi) kt.push(`${so(t.dm.koBoi)} đường Z không chia hết khoảng cao đều`);
    if (t.dm.nhanLech) kt.push(`${so(t.dm.nhanLech)} đường có Z khác nhãn`);
    if (t.dm.nhanNghi) kt.push(`${so(t.dm.nhanNghi)} nhãn trái với đường kề (đã bỏ)`);
    if (t.dm.nhanKhacLop) kt.push(`${so(t.dm.nhanKhacLop)} nhãn của bộ đồng mức khác (bỏ qua)`);
    if (kt.length) dong.push(["Kiểm tra đồng mức", kt.join(" · ")]);
    const ch = t.ch;
    if (ch && (ch.xet || ch.loan)) {
      dong.push(["Chuẩn hoá: điểm ghi chú – đồng mức", `${so(ch.xet)} điểm có đồng mức bao quanh: <b>${so(ch.dat)}</b> nằm đúng dải giữa hai đường${ch.trai ? ` · <b style="color:#d50000">${so(ch.trai)}</b> lệch ngoài dải quá sai số cho phép` : ""}${ch.bo ? ` (${so(ch.bo)} sai thô đã bỏ khỏi tập điểm)` : ""}${ch.loan ? ` · ${so(ch.loan)} điểm có hai đường bao chênh quá một khoảng cao đều (không xét)` : ""}`, ch.trai ? "tdg-canh" : ""]);
      if (ch.nghi) dong.push(["Đồng mức nghi sai", `<b>${so(ch.nghi)}</b> đường trái với phần lớn điểm ghi chú ở hai dải kề — có độ cao đề xuất (bấm đường trên bản đồ / mục Cần xem lại)`, "tdg-canh"]);
    }
    dong.push(["Lấy điểm trên đồng mức", `cách ${soChu(r.buoc, 2)} m (${String(cm2).replace(".", ",")} cm × 1:${so(b.tyLe)})${b.opt.giuDinh ? ", giữ đỉnh gốc" : ", lấy đều"}`]);
    dong.push(["Tập điểm XYZ", `<b>${so(r.X.length)}</b> điểm`]);
    let mdHtml = "";
    if (md && md.loi) mdHtml = `<p class="tdg-loi">⚠ Mật độ: ${e(md.loi)}</p>`;
    else if (md) {
      mdHtml = `<h4>Mật độ điểm ghi chú độ cao — Thông tư 68/2015/TT-BTNMT</h4>
        <p class="muted small">Trong 1 dm² trên bản đồ (ô ${soChu(md.L, 0)} × ${soChu(md.L, 0)} m ở tỷ lệ 1:${so(b.tyLe)}) không ít hơn <b>10 điểm</b> (gồm cả điểm đặc trưng và điểm độ cao rải đều); vùng bằng phẳng không vẽ được đường đồng mức không ít hơn <b>25 điểm</b>. Ô cắt mép vùng: yêu cầu theo tỷ lệ diện tích, ô < 25 % không xét.</p>
        ${bang([
          ["Số ô 1 dm² được xét", `${so(md.dat + md.thieu)} ô${md.le ? ` (thêm ${so(md.le)} ô sát mép không xét)` : ""}`],
          ["Đạt", `<b>${so(md.dat)}</b> ô`, "tdg-dat"],
          ["Không đạt (thiếu điểm)", `<b>${so(md.thieu)}</b> ô`, md.thieu ? "tdg-vuot" : ""],
          ["Ô không có đường đồng mức (cần ≥ 25 điểm)", `${so(md.phang)} ô`],
          ["Mật độ trung bình", `${soChu(md.matDoTB, 1)} điểm / dm²`],
        ])}`;
    }
    // cảnh báo theo nhóm
    const nhom = {};
    for (const c of r.canh) {
      if (c.k !== undefined && (c.loai === "dm_thieu") && r.dm.find((o) => o.i === c.k && o.ng !== "")) continue;
      (nhom[c.loai] || (nhom[c.loai] = [])).push(c);
    }
    const TEN_CANH = { dm_nghi: "Đồng mức nghi sai (trái điểm ghi chú)", diem_tho: "Điểm ghi chú sai thô", diem_trai: "Điểm ghi chú lệch đồng mức", dm_thieu: "Đồng mức chưa có độ cao", lech_ke: "Đường liền nhau chênh > khoảng cao đều", nhan_lech: "Z khác nhãn", nhan_nghi: "Nhãn trái với đường kề", nhan_xung: "Nhãn khác nhau trên một đường", ko_boi: "Z không chia hết khoảng cao đều", suy_yeu: "Gợi ý chưa chắc", diem_thieu: "Ký hiệu không có độ cao", chu_lech: "Z điểm khác chữ", z_la: "Z lệch xa" };
    S.bdCanh = [];
    const canhHtml = Object.entries(nhom).map(([l, a]) => `<details class="tdg-bd-canh"><summary>${e(TEN_CANH[l] || l)} (${so(a.length)}${a.length >= 200 ? "+" : ""})</summary><ul>${a.slice(0, 60).map((c) => { S.bdCanh.push(c); return `<li data-bd-canh="${S.bdCanh.length - 1}">${e(c.msg)} <span class="muted">· lớp ${e(c.l)}</span></li>`; }).join("")}</ul></details>`).join("");
    const goiY = r.dm.filter((o) => o.ng === "" && o.goiY !== undefined).length;
    kqEl.innerHTML = `<h3>🗺 Bình đồ → tập điểm XYZ</h3>${bang(dong)}
      <div class="tdg-nut">
        <button type="button" class="btn small" data-bd-act="xyz" title="Mỗi dòng: Đông (x) Bắc (y) Z — CloudCompare, Global Mapper đọc thẳng">⬇ XYZ</button>
        <button type="button" class="btn small" data-bd-act="xyz2" title="Mỗi dòng: X (Bắc) Y (Đông) Z — thứ tự VN-2000">⬇ XYZ (Bắc Đông)</button>
        <button type="button" class="btn small" data-bd-act="las" title="LAS 1.2, lớp 2 (mặt đất); User Data = nguồn: 1 điểm độ cao, 2 đồng mức, 3 đường 3D, 4 chữ độ cao${b.laVn && { 103: 1, 104: 1, 104.5: 1, 104.75: 1, 105.5: 1, 105.75: 1, 106: 1, 106.25: 1, 106.5: 1, 107: 1, 107.25: 1, 107.5: 1, 108.25: 1, 108.5: 1 }[b.lon0] ? " · ghi hệ toạ độ EPSG VN-2000 TM-3" : ""}">⬇ LAS</button>
        <button type="button" class="btn small" data-bd-act="dxf" title="Đồng mức đã gán độ cao (POLYLINE có cao độ, lớp theo nguồn), điểm độ cao (POINT có Z), ô mật độ chưa đạt">⬇ DXF đã gán Z</button>
        <button type="button" class="btn small" data-bd-act="csv">⬇ CSV đồng mức</button>
        ${t.ch && t.ch.nghi ? `<button type="button" class="btn small" data-bd-act="dexuat" title="Gán độ cao đề xuất cho ${so(t.ch.nghi)} đường nghi sai (thành gán tay) rồi xử lý lại">✓ Nhận ${so(t.ch.nghi)} đề xuất chuẩn hoá</button>` : ""}
        ${goiY ? `<button type="button" class="btn small" data-bd-act="goiy" title="Gán giá trị gợi ý (nội suy từ điểm độ cao và đường đã biết, làm tròn khoảng cao đều) cho ${so(goiY)} đường chưa có độ cao">✓ Nhận ${so(goiY)} gợi ý</button>` : ""}
        <button type="button" class="btn small" data-bd-act="mat"${b.laVn ? "" : " disabled title=\"Cần toạ độ VN-2000\""} title="Dựng bề mặt (lưới tam giác) từ tập điểm — dùng ngay ở ⛏ Khối lượng, ⇄ So DEM, ✂ Mặt cắt, ☁ Mây điểm">➜ Dựng bề mặt</button>
        ${b.laVn && VN.lopFileMoCad ? `<button type="button" class="btn small" data-bd-act="cad" title="Mở chính bản vẽ này ở 📂 Lớp file với màu, lớp như AutoCAD — giao thông, thuỷ hệ, nhà… nằm đè lên ảnh bề mặt; bật / tắt, đổi màu từng lớp ở ☰ Lớp">🗺 Bản vẽ CAD đè lên bề mặt</button>` : ""}
        ${b.laVn ? `<button type="button" class="btn small" data-bd-act="phong">⤢ Phóng tới</button>` : ""}
      </div>
      <canvas id="tdg-bd-cv" class="tdg-bd-cv"></canvas>
      <p class="tdg-bd-chu small">${Object.entries(BD_TEN).map(([k, t2]) => `<span><i style="background:${BD_MAU[k]}"></i>${t2.replace(/ — .*/, "")}</span>`).join("")}<span><i class="o-thieu"></i>ô mật độ chưa đạt</span></p>
      ${mdHtml}${canhHtml ? `<h4>Cần xem lại</h4>${canhHtml}` : ""}
      <p class="muted small">Thời gian: ${soChu(b.giay || 0, 1)} giây. File LAS mở thẳng bằng CloudCompare / Global Mapper; file XYZ: chọn cột X Y Z.</p>`;
    veXemBd();
    kqEl.onclick = (ev) => {
      const a = ev.target.closest("[data-bd-act]");
      if (a) { hanhDongBd(a.dataset.bdAct); return; }
      if (ev.target.closest(".tdg-bd-gan")) {
        const nut = ev.target.closest("[data-gan-k]");
        if (nut) {
          const k = +nut.dataset.ganK, z = soVao(nut.parentElement.querySelector("input").value), o = r.dm[k];
          if (!(z === z)) { S.h.toast("Nhập độ cao (m)"); return; }
          o.z = z; o.ng = "tay"; b.tay[o.i] = z; capNhatBd();
          S.h.toast(`Đã gán ${soChu(z, 2)} m cho đường lớp ${o.d.l}`);
        }
        return;
      }
      const li = ev.target.closest("[data-bd-canh]");
      if (li) {
        const c = S.bdCanh[+li.dataset.bdCanh]; if (!c) return;
        const k = c.k !== undefined ? r.dm.findIndex((o) => o.i === c.k) : -1;
        b.chonK = k; veXemBd();
        if (b.laVn) {
          const [la, lo] = VN.vn2000ToWgs84(c.y, c.x, 0, b.lon0);
          S.map.flyTo({ center: [lo, la], zoom: Math.max(S.map.getZoom(), 16) });
          if (k >= 0) chonDmBd(k, [lo, la]);
          cuonToiBanDo();
        } else if (k >= 0 && r.dm[k].ng !== "3d" && !li.querySelector(".tdg-bd-gan")) {
          // toạ độ giả định: không có bản đồ → gán ngay trong danh sách
          const o = r.dm[k], g0 = o.z === o.z ? o.z : o.goiY !== undefined ? o.goiY : "";
          li.insertAdjacentHTML("beforeend", `<div class="tdg-bd-gan"><input type="text" inputmode="decimal" value="${String(g0).replace(".", ",")}" aria-label="Độ cao"> m <button type="button" class="btn small primary" data-gan-k="${k}">Gán độ cao</button></div>`);
        }
      }
    };
  }
  function hanhDongBd(act) {
    const b = S.bd, r = b.kq, so3 = (x) => x.toFixed(3);
    if (act === "xyz" || act === "xyz2") taiXuong(new Blob([VN.bdXyz(r, act === "xyz2")], { type: "text/plain" }), `${b.goc}${act === "xyz2" ? "_BacDong" : ""}.xyz`);
    else if (act === "las") taiXuong(new Blob([VN.bdLas(r, { lon0: b.laVn ? b.lon0 : undefined })], { type: "application/octet-stream" }), `${b.goc}.las`);
    else if (act === "dxf") taiXuong(new Blob([VN.bdDxf(r, b.md && !b.md.loi ? b.md : null)], { type: "application/dxf" }), `${b.goc}_da_gan_Z.dxf`);
    else if (act === "csv") {
      const q = (x) => `"${String(x).replace(/"/g, '""')}"`;
      const rows = [["STT", "Lớp", "Số đỉnh", "Độ cao (m)", "Nguồn độ cao", "Nhãn trên đường", "Gợi ý (m)", "Nghi sai: điểm trái / điểm kề", "Đề xuất chuẩn hoá (m)", "Đông đầu", "Bắc đầu"]];
      r.dm.forEach((o, k) => rows.push([k + 1, q(o.d.l), o.d.n, o.z === o.z ? o.z : "", q(BD_TEN[o.ng]), q((o.nhan || []).join("; ")), o.goiY !== undefined ? o.goiY : "", o.nghi ? q(`${o.nghi.sai}/${o.nghi.tong}`) : "", o.nghi ? o.nghi.deXuat : "", so3(o.d.p[0]), so3(o.d.p[1])]));
      taiXuong(new Blob(["\ufeff" + rows.map((x) => x.join(",")).join("\r\n")], { type: "text/csv" }), `${b.goc}_dong_muc.csv`);
    } else if (act === "goiy") {
      for (const o of r.dm) if (o.ng === "" && o.goiY !== undefined) { o.z = o.goiY; o.ng = "suy"; }
      capNhatBd(); S.h.toast("Đã nhận các giá trị gợi ý — đường màu hồng, nên xem lại");
    } else if (act === "dexuat") {
      let n = 0;
      for (const o of r.dm) if (o.nghi && o.nghi.deXuat !== undefined) { b.tay[o.i] = o.nghi.deXuat; n++; }
      S.h.toast(`Đã nhận ${n} độ cao đề xuất (thành gán tay) — đang xử lý lại…`);
      xuLyBd();
    } else if (act === "mat") dungMatBd();
    else if (act === "cad") {
      if (!b.file || !VN.lopFileMoCad) return;
      S.h.toast("Đang mở bản vẽ ở 📂 Lớp file (cùng kinh tuyến trục) — giao thông, thuỷ hệ… sẽ nằm đè lên bề mặt");
      VN.lopFileMoCad(b.file, { crs: "vn2000", lon0: b.lon0 }).then((ok) => { if (ok) S.h.toast("Đã hiện bản vẽ CAD trên bề mặt — bật / tắt, đổi màu từng lớp ở mục 📂 Lớp file (☰ Lớp)", 5000); });
    }
    else if (act === "phong") { veBdBanDo(true); cuonToiBanDo(); }
  }
  // bề mặt của bình đồ đang mở; tập điểm, kinh tuyến trục, cỡ ô chưa đổi thì dùng lại bề mặt đã dựng
  async function matBd(td, anAnh) {
    const b = S.bd, r = b.kq, o = $("tdg-tin-o").value, cu = b.mat;
    if (cu && cu.X === r.X && cu.lon0 === b.lon0 && cu.o === o && S.tin.includes(cu.d)) return cu.d;
    const p = { X: r.Y, Y: r.X, Z: r.Z, M: null, n: r.X.length, tong: r.X.length, soDat: 0, ten: `${b.goc} (bình đồ)`, loi: [] };
    const d = await dungBeMat(p, o, "tu", b.laVn ? b.lon0 : GD, td, { L: 0.06 * (b.tyLe || 500) });   // cạnh mép > 6 cm trên bản đồ = không có dữ liệu
    if (cu && S.tin.includes(cu.d)) boTin(cu.d.id);
    if (anAnh) d.xem = "an";
    d.laBd = true;
    b.mat = { d, X: r.X, lon0: b.lon0, o };
    S.tin.push(d); veTin(d); veDsTin(); lamMoiDs();
    return d;
  }
  async function dungMatBd() {
    const td = tienDo($("tdg-tien"));
    try {
      const d = await matBd(td);
      S.h.toast(`Đã dựng bề mặt "${d.ten}" từ ${d.n.toLocaleString("vi-VN")} điểm — có trong danh sách DEM / bề mặt của các thẻ ⛏ ⇄ ✂ ☁`);
    } catch (err) { S.h.toast("⚠ " + (err.message || err)); } finally { $("tdg-tien").hidden = true; }
  }
  // ---- bản đồ
  function veBdBanDo(phong) {
    const b = S.bd, r = b.kq;
    if (!b || !r) return;
    if (!b.laVn) { boBdBanDo(); return; }
    const L = b.lon0, tol = 0.0002 * b.tyLe;
    const ll = (x, y) => { const [la, lo] = VN.vn2000ToWgs84(y, x, 0, L); return [lo, la]; };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const fD = r.dm.map((o, k) => {
      const d = o.d, c = [];
      let px = 0, py = 0;
      for (let j = 0; j < d.n; j++) {
        const x = d.p[3 * j], y = d.p[3 * j + 1];
        if (j === 0 || j === d.n - 1 || Math.abs(x - px) + Math.abs(y - py) >= tol) { const q = ll(x, y); c.push(q); px = x; py = y; }
      }
      return { type: "Feature", properties: { k, ng: o.ng, nghi: o.nghi ? 1 : 0 }, geometry: { type: "LineString", coordinates: c } };
    });
    const fP = r.diem.map((p, i) => {
      const q = ll(p.x, p.y);
      if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
      return { type: "Feature", properties: { i, ng: p.ng, z: p.z, t: p.trai ? (p.trai.tho ? 2 : 1) : 0 }, geometry: { type: "Point", coordinates: q } };
    });
    const md = b.md && !b.md.loi ? b.md : null;
    const fM = md ? md.o.map((o, i) => ({ type: "Feature", properties: { i, ok: o.ok ? 1 : 0, xet: o.xet ? 1 : 0 }, geometry: { type: "Polygon", coordinates: [[ll(o.x0, o.y0), ll(o.x0 + o.L, o.y0), ll(o.x0 + o.L, o.y0 + o.L), ll(o.x0, o.y0 + o.L), ll(o.x0, o.y0)]] } })) : [];
    if (md) for (const f of fM) for (const q of f.geometry.coordinates[0]) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    const FC = (f) => ({ type: "FeatureCollection", features: f });
    datGeo("tdg-bd-md", FC(fM), [
      { id: "tdg-bd-md", type: "fill", source: "tdg-bd-md", paint: { "fill-color": ["case", ["==", ["get", "xet"], 0], "#9e9e9e", ["==", ["get", "ok"], 1], "#43a047", "#e53935"], "fill-opacity": ["case", ["==", ["get", "xet"], 0], 0.05, ["==", ["get", "ok"], 1], 0.05, 0.25] } },
      { id: "tdg-bd-md-vien", type: "line", source: "tdg-bd-md", paint: { "line-color": "#455a64", "line-width": 0.7, "line-dasharray": [3, 3], "line-opacity": 0.6 } },
    ]);
    const mau = ["match", ["get", "ng"], "z", BD_MAU.z, "z0", BD_MAU.z0, "nhan", BD_MAU.nhan, "ke", BD_MAU.ke, "suy", BD_MAU.suy, "tay", BD_MAU.tay, "3d", BD_MAU["3d"], BD_MAU[""]];
    datGeo("tdg-bd-dm", FC(fD), [
      { id: "tdg-bd-nghi", type: "line", source: "tdg-bd-dm", filter: ["==", ["get", "nghi"], 1], paint: { "line-color": "#ff1744", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 5, 18, 10], "line-opacity": 0.35 } },
      { id: "tdg-bd-dm", type: "line", source: "tdg-bd-dm", paint: { "line-color": mau, "line-width": ["interpolate", ["linear"], ["zoom"], 12, ["case", ["==", ["get", "ng"], ""], 1.6, 0.9], 18, ["case", ["==", ["get", "ng"], ""], 3.5, 2.2]] } },
      { id: "tdg-bd-chon", type: "line", source: "tdg-bd-dm", filter: ["==", ["get", "k"], -1], paint: { "line-color": "#ffeb3b", "line-width": 6, "line-opacity": 0.9 } },
    ]);
    datGeo("tdg-bd-diem", FC(fP), [{ id: "tdg-bd-diem", type: "circle", source: "tdg-bd-diem", minzoom: 12, paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, ["case", [">", ["get", "t"], 0], 3, 1.4], 18, ["case", [">", ["get", "t"], 0], 7, 4]],
      "circle-color": ["case", [">", ["get", "t"], 0], "#d50000", ["match", ["get", "ng"], "le", "#ff6f00", "z0", BD_MAU.z0, "#111"]],
      "circle-stroke-color": ["case", ["==", ["get", "t"], 2], "#ffeb3b", "#fff"], "circle-stroke-width": ["case", [">", ["get", "t"], 0], 1.6, 0.6] } }]);
    if (S.map.getLayer("tdg-bd-chon")) S.map.moveLayer("tdg-bd-chon");
    if (phong) {
      if (!(x0 < x1)) for (const f of fD) for (const q of f.geometry.coordinates) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      if (x0 < x1) S.map.fitBounds([[x0, y0], [x1, y1]], { padding: 40, maxZoom: 18 });
    }
    nhanBdTheoKhung();
  }
  function boBdBanDo() {
    for (const mk of S.nhanBd || []) mk.remove();
    S.nhanBd = [];
    if (S.map) boLop(["tdg-bd-chon", "tdg-bd-dm", "tdg-bd-nghi", "tdg-bd-diem", "tdg-bd-md-vien", "tdg-bd-md"]);
  }
  // nhãn ô mật độ (số điểm / số cần) khi ô ≥ 70 điểm ảnh trên màn hình
  function nhanBdTheoKhung() {
    for (const mk of S.nhanBd || []) mk.remove();
    S.nhanBd = [];
    const b = S.bd, map = S.map;
    if (!b || !b.kq || !b.laVn || !b.md || b.md.loi || !map.getLayer("tdg-bd-md")) return;
    const c = map.getCenter(), mpp = (78271.517 * Math.cos((c.lat * Math.PI) / 180)) / 2 ** map.getZoom();
    if (b.md.L / mpp < 70) return;
    const bb = map.getBounds(), ds = [];
    for (const o of b.md.o) {
      if (!o.xet) continue;
      const [la, lo] = VN.vn2000ToWgs84(o.y0 + o.L / 2, o.x0 + o.L / 2, 0, b.lon0);
      if (bb.contains([lo, la])) { ds.push([o, [lo, la]]); if (ds.length > 200) return; }
    }
    for (const [o, q] of ds) {
      const el = document.createElement("div"); el.className = "tdg-bd-nhan " + (o.ok ? "ok" : "thieu");
      el.textContent = `${o.n}/${Math.ceil(o.can - 1e-9)}${o.coDm ? "" : " phẳng"}`;
      S.nhanBd.push(new root.maplibregl.Marker({ element: el }).setLngLat(q).addTo(map));
    }
  }
  function chonDmBd(k, lngLat) {
    const b = S.bd; if (!b || !b.kq || k < 0) return;
    if (b.chonK !== k) { b.chonK = k; veXemBd(); }
    if (S.map.getLayer("tdg-bd-chon")) S.map.setFilter("tdg-bd-chon", ["==", ["get", "k"], k]);
    const o = b.kq.dm[k], d = o.d, f = (x) => (x === x && x !== undefined ? soChu(x, 3) + " m" : "—");
    const keChu = (o.ke || []).map((kk) => { if (kk < 0) return "—"; const q = b.kq.dm[kk]; return q.z === q.z ? `${soChu(q.z, 2)} (${q.d.l})` : `chưa có (${q.d.l})`; }).join(" · ");
    const div = document.createElement("div");
    div.className = "tdg-pop";
    div.innerHTML = `<h4>〰 Đường đồng mức — lớp ${e(d.l)}</h4><table>
      <tr class="tdg-pop-h"><th>Độ cao</th><td style="color:${BD_MAU[o.ng]}">${o.z === o.z ? f(o.z) : "chưa có"}</td></tr>
      <tr><th>Nguồn</th><td>${BD_TEN[o.ng]}${o.tin !== undefined && (o.ng === "ke" || o.ng === "suy") ? ` (${Math.round(o.tin * 100)} %)` : ""}</td></tr>
      ${o.nhan ? `<tr><th>Nhãn trên đường</th><td>${o.nhan.map((v) => soChu(v, 2)).join(", ")}</td></tr>` : ""}
      ${o.boNhan !== undefined ? `<tr><th>Nhãn đã bỏ</th><td>${soChu(o.boNhan, 2)} (trái với đường kề)</td></tr>` : ""}
      ${o.ng === "" && o.goiY !== undefined ? `<tr><th>Gợi ý</th><td>${f(o.goiY)} (${Math.round(o.tin * 100)} % vị trí đồng ý)</td></tr>` : ""}
      ${o.ng === "z0" && o.uoc !== undefined ? `<tr><th>Độ cao xung quanh</th><td>≈ ${f(o.uoc)} → giữ Z = 0</td></tr>` : ""}
      ${o.nghi ? `<tr class="tdg-vuot"><th>Nghi sai</th><td>trái với ${o.nghi.sai}/${o.nghi.tong} điểm ghi chú ở hai dải kề — <b>đề xuất ${f(o.nghi.deXuat)}</b>${o.nghi.keOk ? "" : " (vẫn lệch đường kề — xem cả đường kề)"}</td></tr>` : ""}
      <tr><th>Đường kề hai bên</th><td>${keChu || "—"}</td></tr>
      <tr><th>Số đỉnh · khép kín</th><td>${d.n} · ${d.kin ? "có" : "không"}</td></tr></table>
      ${o.ng !== "3d" ? `<div class="tdg-bd-gan"><input type="text" inputmode="decimal" value="${o.nghi ? String(o.nghi.deXuat).replace(".", ",") : o.z === o.z ? String(o.z).replace(".", ",") : o.goiY !== undefined ? String(o.goiY).replace(".", ",") : ""}" aria-label="Độ cao"> m
        <button type="button" class="btn small primary" data-gan>Gán độ cao</button></div>
        <p class="muted small">Gán xong bấm <b>Xử lý bình đồ</b> lần nữa để lan độ cao sang các đường kề chưa có.</p>` : ""}`;
    div.addEventListener("click", (ev) => {
      if (!ev.target.closest("[data-gan]")) return;
      const z = soVao(div.querySelector("input").value);
      if (!(z === z)) { S.h.toast("Nhập độ cao (m)"); return; }
      o.z = z; o.ng = "tay"; b.tay[o.i] = z;
      capNhatBd(); chonDmBd(k, lngLat);
      S.h.toast(`Đã gán ${soChu(z, 2)} m cho đường lớp ${d.l}`);
    });
    setTimeout(() => new root.maplibregl.Popup({ maxWidth: "340px" }).setLngLat(lngLat || [d.p[0], d.p[1]]).setDOMContent(div).addTo(S.map), 0);
  }
  function bamDmBd(ev) {
    if (VN.dangVe || VN.dangGhim) return;
    const f = ev.features && ev.features[0]; if (!f) return;
    chonDmBd(f.properties.k, ev.lngLat);
  }
  // ---- hình xem nhanh (cả khi toạ độ không phải VN-2000)
  function veXemBd() {
    const cv = $("tdg-bd-cv"), b = S.bd; if (!cv || !b || !b.kq) return;
    const r = b.kq, W = cv.clientWidth || 300, H = Math.round(Math.min(360, Math.max(200, W * 0.7))), dpr = root.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + "px";
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    // khung theo phân vị (bỏ đối tượng lạc xa)
    const xs = [], ys = [];
    for (const p of r.diem) { xs.push(p.x); ys.push(p.y); }
    for (const o of r.dm) for (let j = 0; j < o.d.n; j += Math.max(1, o.d.n >> 3)) { xs.push(o.d.p[3 * j]); ys.push(o.d.p[3 * j + 1]); }
    if (!xs.length) return;
    xs.sort((a, c) => a - c); ys.sort((a, c) => a - c);
    const q = (s, t) => s[Math.min(s.length - 1, Math.round(t * (s.length - 1)))];
    let ax = q(xs, 0.005), bx = q(xs, 0.995), ay = q(ys, 0.005), by = q(ys, 0.995);
    const mx = (bx - ax) * 0.04 || 1, my = (by - ay) * 0.04 || 1; ax -= mx; bx += mx; ay -= my; by += my;
    const s = Math.min(W / (bx - ax), H / (by - ay)), ox = (W - (bx - ax) * s) / 2, oy = (H - (by - ay) * s) / 2;
    const X = (x) => ox + (x - ax) * s, Y = (y) => H - oy - (y - ay) * s;
    const md = b.md && !b.md.loi ? b.md : null;
    if (md) for (const o of md.o) if (o.xet && !o.ok) { g.fillStyle = "rgba(229,57,53,.18)"; g.fillRect(X(o.x0), Y(o.y0 + o.L), o.L * s, o.L * s); }
    g.lineWidth = 0.8;
    for (const ng of ["z", "nhan", "ke", "suy", "tay", "3d", ""]) {
      g.strokeStyle = BD_MAU[ng]; g.lineWidth = ng === "" ? 1.4 : 0.8; g.beginPath();
      for (const o of r.dm) {
        if (o.ng !== ng) continue;
        const d = o.d;
        g.moveTo(X(d.p[0]), Y(d.p[1]));
        for (let j = 1; j < d.n; j++) g.lineTo(X(d.p[3 * j]), Y(d.p[3 * j + 1]));
      }
      g.stroke();
    }
    g.fillStyle = "#111";
    for (const p of r.diem) if (!p.trai) g.fillRect(X(p.x) - 1, Y(p.y) - 1, 2, 2);
    g.fillStyle = "#d50000";
    for (const p of r.diem) if (p.trai) { g.beginPath(); g.arc(X(p.x), Y(p.y), p.trai.tho ? 3.5 : 2.5, 0, 2 * Math.PI); g.fill(); }
    const o = b.chonK >= 0 ? r.dm[b.chonK] : null;
    if (o) {
      const d = o.d;
      g.strokeStyle = "rgba(255,214,0,.95)"; g.lineWidth = 5; g.beginPath(); g.moveTo(X(d.p[0]), Y(d.p[1]));
      for (let j = 1; j < d.n; j++) g.lineTo(X(d.p[3 * j]), Y(d.p[3 * j + 1]));
      g.stroke(); g.strokeStyle = BD_MAU[o.ng]; g.lineWidth = 1.6; g.stroke();
    }
  }

  // ======================================================================= khởi tạo
  // ======================================================================= 🗺 so DEM với bình đồ
  function veTtDb() {
    const b = S.bd, o = $("tdg-db-ten"); if (!o) return;
    if (!b) { o.textContent = "Chưa mở bình đồ."; return; }
    const dem = (v) => Object.values(b.vt).filter((x) => x === v).length, nd = dem("dm"), np = dem("diem"), nc = dem("chu");
    o.innerHTML = `<b>${e(b.ten)}</b> — tỷ lệ 1:${Number($("tdg-bd-tyle").value).toLocaleString("vi-VN")}, khoảng cao đều ${String(b.g.kc || "?").replace(".", ",")} m; tự nhận ${nd} lớp đồng mức, ${np} lớp điểm độ cao, ${nc} lớp chữ độ cao.${b.laVn ? "" : ` <span class="tdg-canh">Toạ độ bản vẽ không phải VN-2000 nên không so được với DEM.</span>`}
      Nhận sai lớp thì sửa ở thẻ <button type="button" class="btn small ghost" data-db-act="bd">🗺 Bình đồ</button>`;
  }
  // DEM trừ một hằng số độ cao (bản sao, DEM gốc giữ nguyên)
  function demTru(d, dz) {
    const tru = (v) => { const r = new Float32Array(v.length); for (let i = 0; i < v.length; i++) r[i] = v[i] - dz; return r; };
    return Object.assign({}, d, { goc: d, ten: `${d.ten} (đã trừ ${dz >= 0 ? "" : "−"}${soChu(Math.abs(dz), 3)} m)`,
      duyet: (li, x0, y0, x1, y1, cb) => d.duyet(li, x0, y0, x1, y1, (t, ...k) => cb(Object.assign({}, t, { v: tru(t.v) }), ...k)),
      docVung: async (...a) => { const w = await d.docVung(...a); return w ? Object.assign({}, w, { v: tru(w.v) }) : w; } });
  }
  const trungViSo = (v) => { const a = v.filter((x) => x === x).sort((p, q) => p - q), n = a.length; return n ? (n & 1 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2) : NaN; };
  // điểm có độ cao của bình đồ: điểm ghi chú (loai 1) và điểm lấy trên đồng mức (loai 2, rải đều ≤ toiDa) → [{ten, X (Bắc), Y (Đông), H, loai}]
  function diemBinhDo(kq, toiDa = 20000) {
    const ds = []; let k = 0;
    for (const p of kq.diem) { if (p.bo || !(p.z === p.z)) continue; ds.push({ ten: "Điểm ghi chú " + ++k, X: p.y, Y: p.x, H: p.z, loai: 1 }); }
    const i2 = []; for (let i = 0; i < kq.NG.length; i++) if (kq.NG[i] === 2 || kq.NG[i] === 3) i2.push(i);
    const b = Math.max(1, i2.length / toiDa);
    for (let q = 0; q < i2.length; q += b) { const i = i2[Math.floor(q)]; ds.push({ ten: `Đồng mức ${soChu(kq.Z[i], 2)}`, X: kq.Y[i], Y: kq.X[i], H: kq.Z[i], loai: 2 }); }
    return ds;
  }
  async function soBinhDo() {
    const kqEl = $("tdg-kq"), td = tienDo($("tdg-tien")), b = S.bd, nut = $("tdg-db-tinh");
    const dem = dsDem().find((x) => x.id === $("tdg-db-dem").value);
    if (!b) { S.h.toast("Mở bình đồ (.dwg, .dxf) trước"); return; }
    if (!dem || (b.mat && dem === b.mat.d)) { S.h.toast("Chưa có DEM — mở file DEM (.tif) ở mục 📂 Lớp file, hoặc dựng bề mặt từ điểm đo ở khung bên trên"); return; }
    if (!b.laVn || laGD(dem.vn.lon0)) { S.h.toast(LOI_GD); return; }
    const luaVung = $("tdg-db-vung").value, vChon = luaVung === "toan" ? null : dsVung().find((x) => x.ma === luaVung), demTruoc = $("tdg-db-tt").value === "dem", truLech = $("tdg-db-lech").checked;
    nut.disabled = true; kqEl.innerHTML = ""; const t0 = performance.now();
    S.h.store.set("tdgDb", JSON.stringify({ kcd: $("tdg-db-kcd").value, tt: $("tdg-db-tt").value, lech: truLech }));
    try {
      if (!b.kq || b.doiVt || b.lon0 !== lon0Bd() || b.tyLe !== +$("tdg-bd-tyle").value) await xuLyBdLoi(td);
      const kc = b.g.kc > 0 ? b.g.kc : 1, mcp = Number($("tdg-db-kcd").value) || VN.bdSaiSoCao(kc), L = dem.vn.lon0;
      // 1. chênh cao tại từng điểm của bình đồ
      td(0.35, "đang đọc độ cao DEM tại các điểm của bình đồ…"); await nhuong();
      let ds = diemBinhDo(b.kq); if (!ds.length) throw new Error("Bình đồ chưa có điểm hay đường đồng mức nào có độ cao — chọn lại vai trò các lớp ở thẻ 🗺 Bình đồ");
      const sang = (X, Y) => { if (b.lon0 === L) return [X, Y]; const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, b.lon0); return wgsVn(la, lo, L); };
      const vung = vChon ? vungVn(vChon, L) : null;
      let vnD = ds.map((p) => sang(p.X, p.Y));
      if (vung) { const giu = vnD.map(([X, Y]) => trongDaGiac(vung, X, Y)); ds = ds.filter((_, i) => giu[i]); vnD = vnD.filter((_, i) => giu[i]); if (!ds.length) throw new Error("Vùng so sánh không chứa điểm nào của bình đồ"); }
      const he = heDem(dem), mf = dem.muc[0], z = await docDiem(dem, 0, vnD.map(([X, Y]) => { const [c, r] = he.vnPx(X, Y); return [c / mf.fx, r / mf.fy]; }));
      const v = Array.from(z, (q, i) => q - ds[i].H), loc = (l) => v.filter((_, i) => ds[i].loai === l);
      const tk1 = thongKeKiemTra(loc(1), mcp), tk2 = thongKeKiemTra(loc(2), mcp), tk = thongKeKiemTra(v, mcp);
      if (!tk.n) throw new Error("DEM và bình đồ không chồng lên nhau — kiểm tra kinh tuyến trục của bình đồ và của DEM");
      const lech = trungViSo(loc(tk1.n ? 1 : 2));
      // 2. chênh cao liên tục, khối lượng: bề mặt bình đồ – DEM
      const mat = await matBd(td, true), dA = truLech ? demTru(dem, lech) : dem;
      const d1 = demTruoc ? dA : mat, d2 = demTruoc ? mat : dA, vn = vungVn(vChon || { vn: mat.bao, lon0: b.lon0 }, d1.vn.lon0);
      const li = mucTuDong(cacMuc(d1, dienTichGauss(vn).S)), r = await tinhKhoiLuong({ dem: d1, dem2: d2, vungVn: vn, li, tienDo: td });
      r.giay = (performance.now() - t0) / 1000; r.vung = vChon || { ten: "Phần có số liệu của bình đồ" }; r.qd = docQuyDoi();
      donBanDo("kl"); S.kq = r; S.luoi = null; S.pvGoc = S.pv; S.pv = Object.assign({}, S.pv, { lop: null, kieu: "tat", dm: "", luoi: "tat" });   // mặc định chỉ tô màu + điểm, đỡ rối; bật thêm ở khung phân vùng
      veVung(vn, d1.vn.lon0);
      r.pc = phanCap(r, S.pv.buoc ? +S.pv.buoc : buocTuDong(Math.max(r.dMax, -r.dMin)), r.a);
      S.kt = { d: dem, ds, z, v, tk, mcp, lon0: L, vnD, bd: b.ten };
      S.db = { tk1, tk2, lech, kc, mcp, truLech, demTruoc, mat, dem, b };
      hienSoBd();
      await capNhatHienThi({ anh: true, dm: true, luoi: true });
      veKiemTraBanDo(); if (tk1.n) S.map.setFilter("tdg-kt", ["==", ["get", "loai"], 1]);
      if (S.an) anHien(true);
      const ring = vn.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, d1.vn.lon0); return [lo, la]; }), xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
      S.map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, maxZoom: 20 });
      cuonToiKq();
    } catch (err) {
      kqEl.innerHTML = `<p class="tdg-loi">⚠ ${e(err.message || err)}</p>`;
    } finally { nut.disabled = false; $("tdg-tien").hidden = true; }
  }
  function hienSoBd() {
    const k = S.kt, q = S.db, { tk1, tk2, mcp } = q, kqEl = $("tdg-kq"), gh = 2 * mcp, dau = (x, n = 3) => (x > 0 ? "+" : "") + soChu(x, n), ds = k.ds;
    const chinh = tk1.n ? tk1 : tk2, ngoai = k.v.length - k.tk.n, dat = (ok) => (ok ? `<b class="tdg-dat">✓</b>` : `<b class="tdg-khong">✗</b>`);
    const cot = [["Điểm ghi chú", tk1, 1], ["Trên đồng mức", tk2, 2]].filter((c) => c[1].n);
    const ty = (l, a, b) => { let n = 0, c = 0; k.v.forEach((x, i) => { if (ds[i].loai !== l || x !== x) return; n++; const t = Math.abs(x); if (t > a && t <= b) c++; }); return `${c.toLocaleString("vi-VN")} (${soChu((c / n) * 100, 1)} %)`; };
    const hang = [
      ["Số điểm so", (t) => t.n.toLocaleString("vi-VN")],
      ["Lệch trung bình v̄ (m)", (t) => dau(t.tb)],
      ["Sai số trung phương m (m)", (t) => `<b>${soChu(t.m, 3)}</b> ${dat(t.dat.m)}`],
      ["Độ tản mát quanh v̄ (m)", (t) => soChu(t.sigma, 3)],
      ["|v| lớn nhất (m)", (t) => soChu(t.max, 3)],
      [`|v| ≤ ${soChu(mcp, 3)} m`, (t, l) => ty(l, -1, mcp)],
      [`${soChu(mcp, 3)} – ${soChu(gh, 3)} m`, (t, l) => ty(l, mcp, gh)],
      [`> ${soChu(gh, 3)} m (vượt giới hạn)`, (t, l) => ty(l, gh, Infinity)],
    ];
    // lệch đều cả khu: |trung vị| lớn hơn độ tản mát và hơn nửa sai số cho phép
    const lechDeu = Math.abs(q.lech) > Math.max(mcp / 2, chinh.sigma || 0), huong = q.lech > 0 ? "cao hơn" : "thấp hơn";
    const nhanXet = lechDeu ? `DEM <b>${huong}</b> bình đồ khá đều cả khu, khoảng <b>${soChu(Math.abs(q.lech), 3)} m</b> (trung vị). Thường do khác hệ độ cao hoặc mốc gốc (độ cao trắc địa GNSS – độ cao thuỷ chuẩn). ${q.truLech ? "Khối lượng dưới đây đã trừ phần này." : "Nên kiểm tra độ cao gốc; hoặc đánh dấu <b>Trừ phần lệch đều của DEM</b> rồi so lại, vì khối lượng dưới đây đang gồm cả phần lệch này."}`
      : `DEM và bình đồ không lệch đều đáng kể (trung vị ${dau(q.lech)} m).${q.truLech ? " Khối lượng dưới đây đã trừ phần này." : ""}`;
    const thieu = q.b.kq.tk.dm.thieu, loai = tk1.n ? 1 : 2;
    const lon = k.v.map((x, i) => ({ i, x })).filter((p) => p.x === p.x && ds[p.i].loai === loai).sort((a, c) => Math.abs(c.x) - Math.abs(a.x)).slice(0, 30);
    kqEl.innerHTML = `<h3>🗺 DEM so với bình đồ</h3>
      <p class="small">${e(k.d.ten)} (KTT ${String(k.lon0).replace(".", ",")}°) — ${e(k.bd)} (KTT ${String(q.b.lon0).replace(".", ",")}°, khoảng cao đều ${String(q.kc).replace(".", ",")} m)</p>
      <p class="tdg-chua${lechDeu && !q.truLech ? "" : " tdg-db-ok"} small">${nhanXet}</p>
      <table class="tdg-pc tdg-db-bang"><thead><tr><th>v = Z DEM − Z bình đồ</th>${cot.map((c) => `<th>${c[0]}</th>`).join("")}</tr></thead><tbody>${hang.map(([t, f]) => `<tr><td>${t}</td>${cot.map((c) => `<td>${f(c[1], c[2])}</td>`).join("")}</tr>`).join("")}</tbody></table>
      ${ngoai ? `<p class="muted small">Bỏ ${ngoai.toLocaleString("vi-VN")} điểm ngoài DEM hoặc ở ô trống.</p>` : ""}${thieu ? `<p class="tdg-canh small">${thieu.toLocaleString("vi-VN")} đường đồng mức chưa có độ cao nên không dùng — gán ở thẻ 🗺 Bình đồ.</p>` : ""}
      <div class="tdg-nut"><button type="button" class="btn small" data-db-act="mc" title="Cắt mặt cắt dọc, ngang: vẽ cả đường DEM và đường bình đồ">✂ Mặt cắt DEM – bình đồ</button>
        ${tk1.n && tk2.n ? `<button type="button" class="btn small" data-db-act="diem">Hiện cả điểm trên đồng mức</button>` : ""}
        <button type="button" class="btn small" data-db-act="csv">⬇ CSV số chênh</button></div>
      <details class="tdg-ct-hop"><summary>Điểm lệch nhiều nhất</summary><table class="tdg-pc"><thead><tr><th>Điểm</th><th>Z bình đồ</th><th>Z DEM</th><th>v (m)</th></tr></thead><tbody>
      ${lon.map(({ i, x }) => `<tr data-kt="${i}" class="${Math.abs(x) > gh ? "tdg-vuot" : ""}"><td>${e(ds[i].ten)}</td><td>${soChu(ds[i].H, 3)}</td><td>${soChu(k.z[i], 3)}</td><td>${dau(x)}</td></tr>`).join("")}</tbody></table>
      <p class="muted small">Bấm hàng để phóng tới điểm. Màu điểm trên bản đồ: xanh lá trong sai số cho phép, cam tới 2 lần, đỏ vượt.</p></details>
      <div id="tdg-db-kl"></div>
      <p class="muted small">Sai số cho phép ${soChu(mcp, 3)} m lấy theo Bảng 3, Điều 9 Thông tư 07/2021/TT-BTNMT (VBHN 104/2026/VBHN-TT-BNNMT) — quy định cho điểm đo kiểm tra ngoài thực địa. Bình đồ cũng có sai số riêng và có thể đo khác thời điểm, nên ✓ ✗ ở đây để tham khảo, không thay đo kiểm tra (thẻ 🎯 Kiểm tra DEM).</p>`;
    hienKhoiLuong(S.kq, true, $("tdg-db-kl"));
    $("tdg-db-kl").querySelector("h3").textContent = "⇄ Khối lượng chênh giữa hai bề mặt";
    kqEl.onchange = null;
    kqEl.onclick = (ev) => {
      const tr = ev.target.closest("tr[data-kt]"), n = ev.target.closest("[data-db-act]");
      if (tr) { const [X, Y] = k.vnD[+tr.dataset.kt], [la, lo] = VN.vn2000ToWgs84(X, Y, 0, k.lon0); S.map.flyTo({ center: [lo, la], zoom: Math.max(S.map.getZoom(), 19) }); cuonToiBanDo(); return; }
      if (!n) return; const a = n.dataset.dbAct;
      if (a === "mc") {
        if (!S.tin.includes(q.mat) || !dsDem().includes(q.dem)) { S.h.toast("Bề mặt đã bị gỡ — so lại"); return; }
        chonTab("mc"); $("tdg-mc-dem").value = q.dem.id; $("tdg-mc-chuan").value = "dem"; $("tdg-mc-chuan").dispatchEvent(new Event("change")); $("tdg-mc-dem2").value = q.mat.id;
        S.h.toast("Đã chọn sẵn DEM và bình đồ — vẽ / chọn tuyến rồi bấm Cắt mặt cắt");
      } else if (a === "diem") { const ca = n.dataset.ca !== "1"; n.dataset.ca = ca ? "1" : ""; S.map.setFilter("tdg-kt", ca ? null : ["==", ["get", "loai"], 1]); n.textContent = ca ? "Chỉ hiện điểm ghi chú" : "Hiện cả điểm trên đồng mức"; }
      else if (a === "csv") {
        const c = (x) => `"${String(x).replace(/"/g, '""')}"`, f = (x) => (isFinite(x) ? x.toFixed(3) : "");
        const rows = [["Tên", "Loại", `X (Bắc, KTT ${q.b.lon0})`, `Y (Đông, KTT ${q.b.lon0})`, "Z bình đồ (m)", "Z DEM (m)", "v = Z DEM − Z bình đồ (m)", "Vượt giới hạn"], ...ds.map((p, i) => [p.ten, p.loai === 1 ? "điểm ghi chú" : "đồng mức", f(p.X), f(p.Y), f(p.H), f(k.z[i]), f(k.v[i]), Math.abs(k.v[i]) > gh ? "có" : ""])];
        taiXuong(new Blob(["\ufeff" + rows.map((x) => x.map(c).join(",")).join("\r\n")], { type: "text/csv" }), `${q.b.goc}_so_DEM.csv`);
      }
    };
  }
  function chonTab(t) {
    S.tab = t; S.h.store.set("tdgTab", t); if (t !== "hd") S.h.store.set("tdgCc", t);
    $("tdg-hd").hidden = t !== "hd"; $("tdg-tab").hidden = t === "hd";
    document.querySelectorAll("#tdg-card [data-tdg-che]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.tdgChe === "hd") === (t === "hd"))));
    document.querySelectorAll("#tdg-card [data-tdg]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tdg === t)));
    for (const k of ["kl", "hai", "db", "mc", "kt", "md", "bd", "bt"]) $("tdg-" + k).hidden = k !== t;
    $("tdg-qd").hidden = t === "hd" || t === "bt" || t === "kt" || t === "md" || t === "bd";
    $("tdg-tin").hidden = t === "hd" || t === "bt" || t === "bd";
    if (t === "md") $("tdg-tin").open = true;
    $("tdg-kq").innerHTML = "";
    if (t === "hd" && S.hdMo) S.hdMo();
    lamMoiDs();
    if (t === "bt") veFormBT();
    if (t === "db") { veTtDb(); $("tdg-db-lon0").value = $("tdg-bd-lon0").value; }
  }
  function lamMoiDs() {
    if (!$("tdg-card")) return;
    luaChonDem($("tdg-dem")); luaChonDem($("tdg-truoc")); luaChonDem($("tdg-sau"));
    luaChonDem($("tdg-mc-dem")); luaChonDem($("tdg-mc-dem2")); luaChonDem($("tdg-kt-dem"));
    luaChonDem($("tdg-db-dem"), null, S.bd && S.bd.mat ? S.bd.mat.d : null); luaChonVung($("tdg-db-vung"), "Phần có số liệu của bình đồ");
    luaChonDem($("tdg-md-ht")); luaChonDem($("tdg-md-tc")); luaChonVungMd();
    { const sel = $("tdg-bd-vung"), cu = sel.value; sel.innerHTML = `<option value="">Ranh dữ liệu bình đồ (bỏ chỗ lõm không có số liệu)</option><option value="bao">Bao lồi dữ liệu bình đồ</option>` + dsVung().map((v) => `<option value="${e(v.ma)}">${e(v.ten)}</option>`).join(""); if ([...sel.options].some((op) => op.value === cu)) sel.value = cu; }
    { const sel = $("tdg-mc-tuyen"), cu = sel.value, ds2 = dsTuyen();
      sel.innerHTML = ds2.length ? ds2.map((h) => `<option value="hv:${h.id}">〰 ${e(h.ten)} (${h.pts.length} đỉnh)</option>`).join("") : `<option value="">— chưa có tuyến: bấm 〰 Vẽ tuyến —</option>`;
      if ([...sel.options].some((op) => op.value === cu)) sel.value = cu; }
    veDsChuoi();
    const ds = dsDem();
    if (ds.length > 1 && $("tdg-sau").value === $("tdg-truoc").value) $("tdg-sau").value = ds[ds.length - 1].id;
    luaChonVung($("tdg-vung")); luaChonVung($("tdg-vung2"), true);
    capNhatMuc($("tdg-dem"), $("tdg-vung"), $("tdg-muc"));
    capNhatMuc($("tdg-truoc"), $("tdg-vung2"), $("tdg-muc2"), true);
    $("tdg-z0-o").hidden = $("tdg-chuan").value !== "co";
    if (ds.length > 1 && $("tdg-mc-dem2").value === $("tdg-mc-dem").value) $("tdg-mc-dem2").value = ds[ds.length - 1].id;
    if (ds.length > 1 && $("tdg-md-tc").value === $("tdg-md-ht").value) $("tdg-md-tc").value = ds.find((d) => d.id !== $("tdg-md-ht").value).id;
    const co = ds.length > 0;
    $("tdg-chua-dem").hidden = co || S.tab === "bd" || S.tab === "bt" || S.tab === "hd";
    if (S.hdLam) S.hdLam();
  }
  function init(map, helpers) {
    S.map = map; S.h = helpers || {};
    if (!$("tdg-card")) return;
    S.tin = []; S.tinSeq = 0; S.an = false; S.vungBao = []; S.vbSeq = 0;
    S.pv = { kieu: "tat", lop: null, buoc: "", dm: "dz", luoi: "tu" };
    try { Object.assign(S.pv, JSON.parse(S.h.store.get("tdgPv", "{}")) || {}); } catch (_) { /* bỏ qua */ }
    map.on("click", bamBanDo);
    // chuỗi nhiều lần đo
    $("tdg-tinh3").addEventListener("click", tinhChuoi);
    $("tdg-chuoi-ds").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-chuoi]"); if (!b) return;
      const id = b.closest("li").dataset.id, i = S.chuoi.findIndex((x) => x.id === id), j = i + (b.dataset.chuoi === "len" ? -1 : 1);
      if (i < 0 || j < 0 || j >= S.chuoi.length) return;
      [S.chuoi[i], S.chuoi[j]] = [S.chuoi[j], S.chuoi[i]]; veDsChuoi();
    });
    $("tdg-chuoi-ds").addEventListener("change", (ev) => { const c = ev.target.closest("[data-chuoi-chon]"); if (!c) return; const x = S.chuoi.find((q) => q.id === c.closest("li").dataset.id); if (x) x.chon = c.checked; });
    // mặt cắt theo tuyến
    try { const m = JSON.parse(S.h.store.get("tdgMc", "{}")) || {}; if (m.kieu) $("tdg-mc-chuan").value = m.kieu; if (m.z0) $("tdg-mc-z0").value = m.z0; if (m.kc) $("tdg-mc-kc").value = m.kc; if (m.W) $("tdg-mc-rong").value = m.W; } catch (_) { /* bỏ qua */ }
    const mcChuan = () => { const dem = $("tdg-mc-chuan").value === "dem"; $("tdg-mc-z0-o").hidden = dem; $("tdg-mc-dem2-o").hidden = !dem; };
    $("tdg-mc-chuan").addEventListener("change", mcChuan); mcChuan();
    $("tdg-mc-tinh").addEventListener("click", tinhMatCatTuyen);
    $("tdg-mc-ve").addEventListener("click", () => {
      if (!VN.hinhVeBatDau) return;
      S.choTuyen = new Set(dsTuyen().map((h) => h.id)); S.choTuyenXong = null;
      VN.hinhVeBatDau("duong"); cuonToiBanDo();
      S.h.toast("Chạm / bấm lên bản đồ để vẽ tuyến (từ đầu tới cuối), bấm ✓ Xong khi xong");
    });
    // kiểm tra DEM bằng điểm đo
    try { const k = JSON.parse(S.h.store.get("tdgKt", "{}")) || {}; if (k.nguon) $("tdg-kt-nguon").value = k.nguon; if (k.kcd) $("tdg-kt-kcd").value = k.kcd; } catch (_) { /* bỏ qua */ }
    const ktNguon = () => { $("tdg-kt-tep-o").hidden = $("tdg-kt-nguon").value !== "tep"; };
    $("tdg-kt-nguon").addEventListener("change", ktNguon); ktNguon();
    $("tdg-kt-mo").addEventListener("click", () => $("tdg-kt-tep").click());
    $("tdg-kt-tep").addEventListener("change", async (ev) => {
      const f = ev.target.files[0]; ev.target.value = ""; if (!f) return;
      try {
        const r = docDiemChu(await f.text()), lon0 = S.h.getLon0();
        S.ktDiem = Array.from({ length: r.n }, (_, i) => ({ ten: "", X: r.X[i], Y: r.Y[i], H: r.Z[i], lon0 }));
        $("tdg-kt-tep-ten").textContent = ` ${f.name}: ${r.n} điểm, KTT ${lon0}°${r.loi.length ? ` (bỏ ${r.loi.length} dòng)` : ""}`;
      } catch (err) { S.h.toast("⚠ " + err.message); }
    });
    $("tdg-kt-tinh").addEventListener("click", () => kiemTraDem().catch((err) => { $("tdg-kq").innerHTML = `<p class="tdg-loi">⚠ ${e(err.message || err)}</p>`; }));
    map.on("click", "tdg-kt", bamDiemKt);
    map.on("moveend", nhanCosTheoKhung);
    // ☁ khối lượng từ đám mây điểm (ApLAS)
    try { const m = JSON.parse(S.h.store.get("tdgMd", "{}")) || {}; if (m.loai) $("tdg-md-loai").value = m.loai; if (m.z0) $("tdg-md-z0").value = m.z0; if (m.D) $("tdg-md-d").value = m.D; if (m.fft) $("tdg-md-fft").value = m.fft; } catch (_) { /* bỏ qua */ }
    const mdLoai = () => { const co = $("tdg-md-loai").value === "co"; $("tdg-md-z0-o").hidden = !co; $("tdg-md-tc-o").hidden = co; };
    $("tdg-md-loai").addEventListener("change", mdLoai); mdLoai();
    $("tdg-md-mo").addEventListener("click", () => $("tdg-tin-tep").click());
    $("tdg-md-nhap").addEventListener("click", () => $("tdg-md-tep").click());
    try { const t = JSON.parse(S.h.store.get("tdgTn", "{}")) || {}; if (t.kieu) $("tdg-tn-kieu").value = t.kieu; for (const [k, id] of [["ng", "tdg-tn-ng"], ["le", "tdg-tn-le"], ["s", "tdg-tn-s"]]) if (t[k]) $(id).value = t[k]; if (t.tinh === false) $("tdg-tn-tinh").checked = false; } catch (_) { /* bỏ qua */ }
    $("tdg-md-tn").addEventListener("click", () => tuNhanVungTinh("md"));
    $("tdg-tn").addEventListener("click", () => tuNhanVungTinh("kl"));
    $("tdg-tn2").addEventListener("click", () => tuNhanVungTinh("hai"));
    $("tdg-md-tep").addEventListener("change", async (ev) => {
      const fs = [...ev.target.files]; ev.target.value = "";
      for (const f of fs) { try { await nhapVungBao(f); if (S.hdNhap && S.tab === "hd") S.hdNhap($("tdg-md-vung").value); } catch (err) { S.h.toast("⚠ " + (err.message || err)); } }
    });
    $("tdg-md-ve").addEventListener("click", () => {
      if (!VN.hinhVeBatDau) return;
      S.choVung = { sel: "tdg-md-vung", truoc: new Set((VN.hinhVeDs ? VN.hinhVeDs() : []).map((h) => h.id)) };
      VN.hinhVeBatDau("vung"); cuonToiBanDo();
      S.h.toast("Chạm / bấm lên bản đồ để vẽ vùng bao, bấm ✓ Xong khi xong");
    });
    $("tdg-md-vb-ds").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-vb-act]"); if (!b) return;
      const ma = b.closest("li").dataset.ma, v = S.vungBao.find((x) => x.ma === ma); if (!v) return;
      if (b.dataset.vbAct === "xoa") { S.vungBao = S.vungBao.filter((x) => x !== v); veVungBao(); lamMoiDs(); return; }
      const ll = v.vn.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, v.lon0); return [lo, la]; });
      S.map.fitBounds([[Math.min(...ll.map((q) => q[0])), Math.min(...ll.map((q) => q[1]))], [Math.max(...ll.map((q) => q[0])), Math.max(...ll.map((q) => q[1]))]], { padding: 40, maxZoom: 19 });
      cuonToiBanDo();
    });
    $("tdg-md-tinh").addEventListener("click", () => tinhAplas());
    try { const m = JSON.parse(S.h.store.get("tdgMau", "{}")) || {}; for (const [k, id] of [["loai", "tdg-mau-loai"], ["a", "tdg-mau-a"], ["b", "tdg-mau-b"], ["c", "tdg-mau-c"], ["g", "tdg-mau-g"], ["R", "tdg-mau-r"], ["h", "tdg-mau-h"], ["s", "tdg-mau-s"], ["z0", "tdg-mau-z0"]]) if (m[k] != null && m[k] !== "") $(id).value = m[k]; } catch (_) { /* bỏ qua */ }
    $("tdg-mau-loai").addEventListener("change", hienOMau); hienOMau();
    $("tdg-mau-tao").addEventListener("click", taoMau);
    $("tdg-mau-cau").addEventListener("click", khopCau);
    $("tdg-md-ht").addEventListener("change", () => veTtMau($("tdg-md-ht").value));
    // 🗺 bình đồ AutoCAD
    try { const m = JSON.parse(S.h.store.get("tdgBd", "{}")) || {}; if (m.buoc) $("tdg-bd-buoc").value = m.buoc; if (m.dinh === false) $("tdg-bd-dinh").checked = false; if (m.le === false) $("tdg-bd-le").checked = false; if (m.tho === false) $("tdg-bd-tho").checked = false; } catch (_) { /* bỏ qua */ }
    $("tdg-bd-mo").addEventListener("click", () => $("tdg-bd-tep").click());
    $("tdg-bd-tep").addEventListener("change", (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) moBinhDo(f); });
    $("tdg-bd-lop").addEventListener("change", (ev) => {
      const sl = ev.target.closest("[data-bd-vt]"), ip = ev.target.closest("[data-bd-kc]");
      if (sl && S.bd) { S.bd.vt[sl.dataset.bdVt] = sl.value; S.bd.doiVt = true; veBangLop(); }
      if (ip && S.bd) { const v = soVao(ip.value); if (v > 0) S.bd.kcLop[ip.dataset.bdKc] = v; else delete S.bd.kcLop[ip.dataset.bdKc]; S.bd.doiVt = true; }
    });
    $("tdg-bd-xl").addEventListener("click", xuLyBd);
    $("tdg-bd-vung").addEventListener("change", () => { if (S.bd && S.bd.kq) { S.bd.md = matDoBd(); veBdBanDo(false); hienBd(); } });
    map.on("click", "tdg-bd-dm", bamDmBd);
    map.on("moveend", nhanBdTheoKhung);
    map.on("click", "tdg-md", bamOMd);
    map.on("moveend", nhanMdTheoKhung);
    { const sel = $("tdg-tin-lon0"); const ds2 = []; for (let k = 102; k <= 109.001; k += 0.25) ds2.push(k);
      sel.innerHTML = `<option value="">Theo mục 🧭 Chuyển đổi</option>` + ds2.map((k) => `<option value="${k}">${String(k).replace(".", ",")}°</option>`).join("");
      sel.value = S.h.store.get("tdgTinLon0", "");
      sel.addEventListener("change", () => S.h.store.set("tdgTinLon0", sel.value));
      const sb = $("tdg-bd-lon0"); sb.innerHTML = sel.innerHTML; sb.value = S.h.store.get("tdgBdLon0", "");
      sb.addEventListener("change", () => S.h.store.set("tdgBdLon0", sb.value));
      const s3 = $("tdg-db-lon0"); s3.innerHTML = sel.innerHTML; s3.value = sb.value;      // cùng một ô với thẻ 🗺 Bình đồ
      s3.addEventListener("change", () => { sb.value = s3.value; S.h.store.set("tdgBdLon0", sb.value); }); }
    // 🗺 so DEM với bình đồ
    try { const m = JSON.parse(S.h.store.get("tdgDb", "{}")) || {}; if (m.kcd) $("tdg-db-kcd").value = m.kcd; if (m.tt) $("tdg-db-tt").value = m.tt; $("tdg-db-lech").checked = !!m.lech; } catch (_) { /* bỏ qua */ }
    $("tdg-db-mo").addEventListener("click", () => $("tdg-bd-tep").click());
    $("tdg-db-ten").addEventListener("click", (ev) => { if (ev.target.closest("[data-db-act=bd]")) chonTab("bd"); });
    $("tdg-db-tinh").addEventListener("click", soBinhDo);
    // bề mặt từ điểm đo / đám mây điểm
    $("tdg-tin-mo").addEventListener("click", () => $("tdg-tin-tep").click());
    $("tdg-tin-tep").addEventListener("change", (ev) => { const f = ev.target.files[0]; ev.target.value = ""; if (f) moTepDiem(f); });
    $("tdg-tin-o").value = S.h.store.get("tdgTinO", "");
    $("tdg-tin-o").addEventListener("change", () => S.h.store.set("tdgTinO", $("tdg-tin-o").value));
    $("tdg-tin").addEventListener("toggle", () => { let k = ""; try { k = S.h.getLon0() + "°"; } catch (err) { k = "chưa hợp lệ"; } const o = $("tdg-tin-lon0").options[0]; if (o) o.textContent = `Theo mục 🧭 Chuyển đổi (${k.replace(".", ",")})`; });
    $("tdg-tin-ds").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-tin-act]"); if (!b) return;
      const id = b.closest("li").dataset.id, d = S.tin.find((x) => x.id === id); if (!d) return;
      if (b.dataset.tinAct === "xoa") boTin(id);
      else if (b.dataset.tinAct === "xem") {
        const thu = d.anh.mau ? ["mau", "cao", "an"] : ["cao", "an"];
        d.xem = thu[(thu.indexOf(d.xem) + 1) % thu.length];
        const id2 = "tdg-" + d.id + "-anh";
        if (S.map.getLayer(id2)) {
          S.map.setLayoutProperty(id2, "visibility", d.xem === "an" ? "none" : "visible");
          if (d.xem !== "an") anhPhu(id2, anhTin(d));
        }
        veDsTin();
      } else {
        const xs = d.bao.map(([X, Y]) => { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, d.vn.lon0); return [lo, la]; });
        S.map.fitBounds([[Math.min(...xs.map((q) => q[0])), Math.min(...xs.map((q) => q[1]))], [Math.max(...xs.map((q) => q[0])), Math.max(...xs.map((q) => q[1]))]], { padding: 40, maxZoom: 19 });
        cuonToiBanDo();
      }
    });
    $("tdg-card").addEventListener("click", (ev) => { const h = ev.target.closest("[data-tdg-che]"); if (h) { const t = h.dataset.tdgChe === "hd" ? "hd" : S.h.store.get("tdgCc", "kl"); if ((S.tab === "hd") !== (t === "hd")) chonTab(t); return; } const b = ev.target.closest("[data-tdg]"); if (b) chonTab(b.dataset.tdg); });
    $("tdg-chuan").value = S.h.store.get("tdgChuan", "phang");
    $("tdg-z0").value = S.h.store.get("tdgZ0", "");
    $("tdg-chuan").addEventListener("change", () => { $("tdg-z0-o").hidden = $("tdg-chuan").value !== "co"; });
    for (const id of ["tdg-dem", "tdg-vung"]) $(id).addEventListener("change", () => capNhatMuc($("tdg-dem"), $("tdg-vung"), $("tdg-muc")));
    for (const id of ["tdg-truoc", "tdg-sau", "tdg-vung2"]) $(id).addEventListener("change", () => capNhatMuc($("tdg-truoc"), $("tdg-vung2"), $("tdg-muc2"), true));
    $("tdg-tinh").addEventListener("click", () => chayKhoiLuong(false));
    $("tdg-tinh2").addEventListener("click", () => chayKhoiLuong(true));
    for (const [id, sel] of [["tdg-ve", "tdg-vung"], ["tdg-ve2", "tdg-vung2"], ["tdg-db-ve", "tdg-db-vung"]]) $(id).addEventListener("click", () => {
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
      if (S.choTuyen) {
        const moi = dsTuyen().filter((h) => !S.choTuyen.has(h.id)).pop();
        if (moi) { S.choTuyen = null; $("tdg-mc-tuyen").value = "hv:" + moi.id; if (S.choTuyenXong) { S.choTuyenXong("hv:" + moi.id); S.choTuyenXong = null; } }
      }
      const c = S.choVung; if (!c) return;
      const moi = (VN.hinhVeDs ? VN.hinhVeDs() : []).filter((h) => h.loai === "vung" && !c.truoc.has(h.id)).pop();
      if (!moi) return;
      S.choVung = null;
      if (c.xong) { c.xong("hv:" + moi.id); return; }
      const sel = $(c.sel); sel.value = "hv:" + moi.id;
      if (c.sel === "tdg-md-vung" || c.sel === "tdg-db-vung") return;
      if (c.sel === "tdg-vung") capNhatMuc($("tdg-dem"), sel, $("tdg-muc")); else capNhatMuc($("tdg-truoc"), sel, $("tdg-muc2"), true);
    });
    // mục được mở / DEM thêm bớt → làm mới danh sách; công thức nạp KaTeX khi cần
    new MutationObserver(() => { if (!$("tdg-card").classList.contains("nhom-an")) lamMoiDs(); }).observe($("tdg-card"), { attributes: true, attributeFilter: ["class"] });
    const ds = $("lf-ds"); if (ds) new MutationObserver(lamMoiDs).observe(ds, { childList: true });
    // ❓ hỏi từng bước (tracdia-hoi.js) — cách dùng mặc định
    if (VN.tdgHlInit) VN.tdgHlInit({ S, e, soChu, khungMat, coO0, luoiMat, quetHang, docQuyDoi, tinhKhoiLuong, heDem, docDiem, wgsVn, trongDaGiac, anhPhu, boLop });
    if (VN.tdgDcInit) VN.tdgDcInit({ $, S, e, soChu, so2, cm, chuLop, RGB_DAO, RGB_DAP, tienDo, nhuong, heDem, wgsVn, tinhKhoiLuong, docQuyDoi, donBanDo, veVung, phanCap, buocTuDong, caoDoTai, docDiem, zMat, quetHang, dienTichMatCat, khoiLuongMatCat, theTichDongMuc, tinhLuoi, luoi4Goc, luoiTuDong, trongDaGiac, thongKeKiemTra, saiSoKhoi, hienKhoiLuong, capNhatHienThi, anHien, taiXuong });
    if (VN.tdgHoiInit) VN.tdgHoiInit({ vungVn, mucChon,
      baoMat: (d) => { const he = heDem(d), m0 = d.muc[0]; return d.bao ? d.bao.map((p) => p.slice()) : [[0, 0], [m0.w, 0], [m0.w, m0.h], [0, m0.h]].map(([x, y]) => he.pxVn(x, y)); },
      $, S, e, soVao, soChu, cm, laGD, tenHe, dsDem, dsVung, dsTuyen, capNhatMuc, chayKhoiLuong, tinhAplas, tinhMatCatTuyen, soBinhDo, tuNhanVungTinh, moTepDiem, chonTab,
      dungBd: async () => { const td = tienDo($("tdg-tien")); try { await xuLyBdLoi(td); if (!S.bd.kq.X || S.bd.kq.X.length < 3) throw new Error("Bình đồ chưa có điểm hay đường đồng mức nào có độ cao — bấm Sửa lớp đồng mức, điểm độ cao"); await matBd(td); } finally { $("tdg-tien").hidden = true; } },
      veVungMoi: (xong) => { if (!VN.hinhVeBatDau) return; S.choVung = { xong, truoc: new Set((VN.hinhVeDs ? VN.hinhVeDs() : []).map((h) => h.id)) }; VN.hinhVeBatDau("vung"); cuonToiBanDo(); S.h.toast("Bấm lên bản đồ để vẽ vùng tính, bấm ✓ Xong khi xong"); },
      veTuyen: (xong) => { if (!VN.hinhVeBatDau) return; S.choTuyen = new Set(dsTuyen().map((h) => h.id)); S.choTuyenXong = xong; VN.hinhVeBatDau("duong"); cuonToiBanDo(); S.h.toast("Bấm lên bản đồ để vẽ tuyến từ đầu tới cuối, bấm ✓ Xong khi xong"); } });
    if (!S.h.store.get("tdgHoiDa", "")) { S.h.store.set("tdgHoiDa", "1"); S.h.store.set("tdgTab", "hd"); }
    chonTab(S.h.store.get("tdgTab", "hd"));
  }

  Object.assign(VN, { tracDiaInit: init, tdgDiemBinhDo: diemBinhDo, tdgDemTru: demTru, tdgTrungVi: trungViSo, tdgMoTepDiem: (f) => moTepDiemNgoai(f), tdgNhapVungBao: (f) => nhapVungBao(f),
    tdgDocGoc: docGoc, tdgGocDMS: gocDMS, tdgPhuongVi: phuongVi, tdgThuan: baiToanThuan, tdgNghich: baiToanNghich, tdgGiaoHoiGoc: giaoHoiGoc,
    tdgGiaoHoiCanh: giaoHoiCanh, tdgGiaoHoiNghich: giaoHoiNghich, tdgDoCao: doCaoLuongGiac, tdgGauss: dienTichGauss, tdgMatPhang: matPhang,
    tdgQuetHang: quetHang, tdgQuetO: quetO, tdgDocLyTrinh: docLyTrinh, tdgSongTuyen: songTuyen,
    tdgPhanCap: phanCap, tdgBuocTuDong: buocTuDong, tdgTheTichDongMuc: theTichDongMuc, tdgDongMuc: dongMuc, tdgTrongDaGiac: trongDaGiac,
    tdgDocDiemChu: docDiemChu, tdgDocLasDau: docLasDau, tdgDocLasDiem: docLasDiem, tdgToTin: toTin, tdgLuoi4Goc: luoi4Goc, tdgLangTru: langTru,
    tdgDungBeMat: (p, o, canh, lon0) => dungBeMat(p, o, canh, lon0),
    tdgLyTrinh: lyTrinhChu, tdgDienTichMatCat: dienTichMatCat, tdgTramTuyen: tramTuyen, tdgThongKeKiemTra: thongKeKiemTra, tdgTongChuoi: tongChuoi, tdgDocPly: docPly, tdgMatCat: khoiLuongMatCat, tdgSaiSoKhoi: saiSoKhoi, tdgKhoiTao: khoiTao, tdgTx: tx, tdgTinhKhoiLuong: tinhKhoiLuong, tdgHeDem: heDem, tdgCatMep: catMep, tdgTuNhanVung: tuNhanVung, tdgKcO2: kcO2, tdgLuoi: { ganNhan, lapLo, noO, coO, dongMuc, rutGonVong } });
})(typeof window !== "undefined" ? window : globalThis);
