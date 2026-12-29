/* Trắc địa › 🔎 kiểm tra độ hợp lý giữa hai bề mặt (phần trước, phần sau) trước khi tin vào khối lượng.
 * Ý chính: đất NGOÀI vùng tính coi như không đổi, nên chênh cao ở đó phải quanh 0. Lệch khỏi 0 là lệch giữa hai bộ số liệu, không phải khối lượng thật.
 * Ứng dụng chỉ nêu dấu hiệu; không kết luận được bề mặt nào sai nếu không có điểm đo kiểm tra.
 * Nguồn: ước lượng vững biweight Tukey (Mosteller & Tukey 1977); lệch mặt bằng theo Nuth C., Kääb A. (2011), The Cryosphere 5, 271–290 (dạng tuyến tính Δz = c − t·∇z);
 * lấy đất không đổi làm chuẩn, cách tính ảnh hưởng tới khối lượng c·S: thực hành so DEM nhiều kỳ (Höhle & Höhle 2009, ISPRS J. 64, 398–406: trung vị, NMAD). */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  let c = null;
  const pv = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))] : NaN);
  const xep = (v) => Float64Array.from(v).sort();
  const nmad = (v, m) => 1.4826 * pv(xep(v.map((x) => Math.abs(x - m))), 0.5);

  // hồi quy vững (Tukey 4,685σ): y ≈ x·X, X = [cột…] mỗi cột là mảng; → {b, s}
  function hoiQuy(cot, y) {
    const p = cot.length, n = y.length; let w = new Float64Array(n).fill(1), b = null, s = NaN, r = new Float64Array(n);
    for (let lan = 0; lan < 30; lan++) {
      const A = Array.from({ length: p }, () => new Float64Array(p + 1));
      for (let i = 0; i < n; i++) { if (!w[i]) continue; for (let a = 0; a < p; a++) { const q = w[i] * cot[a][i]; for (let k = a; k < p; k++) A[a][k] += q * cot[k][i]; A[a][p] += q * y[i]; } }
      for (let a = 0; a < p; a++) for (let k = 0; k < a; k++) A[a][k] = A[k][a];
      for (let a = 0; a < p; a++) { let m = a; for (let k = a + 1; k < p; k++) if (Math.abs(A[k][a]) > Math.abs(A[m][a])) m = k; if (!(Math.abs(A[m][a]) > 1e-9)) return null; [A[a], A[m]] = [A[m], A[a]]; for (let k = 0; k < p; k++) if (k !== a) { const f = A[k][a] / A[a][a]; for (let q = a; q <= p; q++) A[k][q] -= f * A[a][q]; } }
      const moi = A.map((h, a) => h[p] / h[a]);
      for (let i = 0; i < n; i++) { let t = y[i]; for (let a = 0; a < p; a++) t -= moi[a] * cot[a][i]; r[i] = t; }
      s = Math.max(1e-4, nmad(Array.from(r), 0));
      const xong = b && moi.every((v, a) => Math.abs(v - b[a]) <= 1e-7 * (1 + Math.abs(v))); b = moi; if (xong) break;
      for (let i = 0; i < n; i++) { const u = r[i] / (4.685 * s); w[i] = Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0; }
    }
    return { b, s };
  }

  /* o = {W, H, g, E0, N0 (góc trên trái), z1 (trước), z2 (sau), trong (Uint8: ô trong vùng tính), tol: sai số độ cao cho phép của hiệu hai bề mặt (m),
   *      bd1, bd2: bề mặt dựng từ đồng mức} → {coNen, lech, u, s, …, dau: mô hình giải thích, cum: [chỗ bất hợp lý]} ; chênh = SAU − TRƯỚC */
  function phanTich(o) {
    const { W, H, g, E0, N0, z1, z2, trong } = o, n = W * H, L = VN.tdgLuoi, tol = o.tol > 0 ? o.tol : 0.3, V = new Uint8Array(n), d = new Float32Array(n).fill(NaN);
    let nTrong = 0, nThieu = 0;
    for (let k = 0; k < n; k++) { if (Math.abs(z1[k]) > 9000) z1[k] = NaN; if (Math.abs(z2[k]) > 9000) z2[k] = NaN; if (z1[k] === z1[k] && z2[k] === z2[k]) { V[k] = 1; d[k] = z2[k] - z1[k]; } if (trong[k]) { nTrong++; if (!V[k]) nThieu++; } }
    const xa = L.noO(trong, W, H, Math.max(3, 10 / g)), ng = []; for (let k = 0; k < n; k++) if (V[k] && !xa[k]) ng.push(k);
    const kq = { g, tol, nTrong, sTrong: nTrong * g * g, thieu: nTrong ? nThieu / nTrong : 0, sNgoai: ng.length * g * g, coNen: false, lech: 0, u: NaN, s: NaN, dau: null, cum: [], mep: NaN };

    // 1. chênh cao ở đất ngoài vùng tính
    if (ng.length >= 150 && ng.length >= 0.03 * nTrong) {
      kq.coNen = true;
      const b = Math.max(1, Math.floor(ng.length / 40000)), m = ng.filter((_, i) => i % b === 0), y = m.map((k) => d[k]), mot = new Float64Array(m.length).fill(1);
      const h0 = hoiQuy([mot], y), ys = xep(y); kq.lech = h0.b[0]; kq.s = h0.s; kq.tv = pv(ys, 0.5); kq.p16 = pv(ys, 0.16); kq.p84 = pv(ys, 0.84);
      kq.cao = (kq.p84 - kq.tv) / Math.max(1e-6, kq.tv - kq.p16);               // > 1: đuôi lệch về phía "phần sau cao hơn"
      // độ tin của số lệch: sai số độ cao tương quan theo mảng → chia ô lớn 6 × 6, lấy độ tản mát của trung vị từng ô lớn
      let i0 = W, i1 = 0, j0 = H, j1 = 0; for (const k of ng) { const i = k % W, j = (k / W) | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      const B = Array.from({ length: 36 }, () => []); for (const k of m) B[Math.min(5, Math.floor((((k / W) | 0) - j0) / (j1 - j0 + 1) * 6)) * 6 + Math.min(5, Math.floor(((k % W) - i0) / (i1 - i0 + 1) * 6))].push(d[k]);
      const tv = B.filter((x) => x.length >= 15).map((x) => pv(xep(x), 0.5)); kq.soO = tv.length;
      if (tv.length >= 4) { const t = tv.reduce((a, x) => a + x, 0) / tv.length; kq.u = Math.sqrt(tv.reduce((a, x) => a + (x - t) ** 2, 0) / (tv.length - 1) / tv.length); } else kq.u = kq.s;
      // 2. lệch có quy luật không: nghiêng, lệch mặt bằng, lệch theo độ cao — chỉ nêu khi làm giảm tản mát ≥ 15 % và đủ lớn
      const E = (k) => (k % W) * g, N = (k) => -((k / W) | 0) * g, tb = (f) => m.reduce((a, k) => a + f(k), 0) / m.length, Ec = tb(E), Nc = tb(N), zc = tb((k) => z1[k]);
      const gE = new Float64Array(m.length), gN = new Float64Array(m.length), z = (k, q) => (z1[k] === z1[k] ? z1[k] : q);
      m.forEach((k, t) => { const i = k % W, j = (k / W) | 0, a = i > 0 ? k - 1 : k, e = i < W - 1 ? k + 1 : k, p = j > 0 ? k - W : k, q = j < H - 1 ? k + W : k; gE[t] = (z(e, z1[k]) - z(a, z1[k])) / (Math.max(1, e - a) * g); gN[t] = (z(p, z1[k]) - z(q, z1[k])) / (Math.max(1, (q - p) / W) * g); });
      const zs = xep(m.map((k) => z1[k])), kc = pv(zs, 0.95) - pv(zs, 0.05), ds = [];
      const thu = (ma, cot, lon) => { const h = hoiQuy([mot, ...cot], y); if (!h) return; const giam = 1 - h.s / kq.s, q = lon(h.b); ds.push({ ma, giam, ...q }); };
      thu("nghieng", [m.map((k) => (E(k) - Ec) / 1000), m.map((k) => (N(k) - Nc) / 1000)], (b2) => { const dE = b2[1], dN = b2[2], rong = Math.hypot((i1 - i0) * g, (j1 - j0) * g) / 1000; return { dE, dN, doLon: Math.hypot(dE, dN) * rong, dat: Math.hypot(dE, dN) * rong >= tol }; });
      thu("ngang", [gE, gN], (b2) => { const tE = -b2[1], tN = -b2[2], q = Math.hypot(tE, tN); return { tE, tN, doLon: q, dat: q >= Math.max(0.5, g / 2) }; });
      thu("caodo", [m.map((k) => z1[k] - zc)], (b2) => ({ hs: b2[1], doLon: Math.abs(b2[1]) * kc, dat: Math.abs(b2[1]) * kc >= tol }));
      ds.sort((a, q) => q.giam - a.giam); kq.moHinh = ds; if (ds[0] && ds[0].giam >= 0.15 && ds[0].dat) kq.dau = ds[0];
    }
    kq.coLech = kq.coNen && Math.abs(kq.lech) > Math.max(2 * kq.u, 0.05); kq.lechLon = kq.coLech && Math.abs(kq.lech) >= tol;

    // 3. từng chỗ bất hợp lý (đã trừ lệch chung)
    const c0 = kq.coLech ? kq.lech : 0, t = (kq.nguong = Math.max(tol, kq.coNen ? 2.5 * kq.s : 0, 0.3)), gan = L.noO(trong, W, H, 2), sMin = Math.max(6, 50 / (g * g));
    const them = (loai, M, loc) => {
      const lb = L.ganNhan(M, W, H, true), q = Array.from({ length: lb.so + 1 }, () => ({ n: 0, v: 0, m: 0, k: -1, cham: false, i0: W, i1: 0, j0: H, j1: 0 }));
      for (let k = 0; k < n; k++) { const l = lb.nhan[k]; if (!l) continue; const x = q[l], r = d[k] === d[k] ? d[k] - c0 : 0, i = k % W, j = (k / W) | 0; x.n++; x.v += r; if (x.k < 0 || Math.abs(r) > Math.abs(x.m)) { x.m = r; x.k = k; } if (gan[k]) x.cham = true; x.i0 = Math.min(x.i0, i); x.i1 = Math.max(x.i1, i); x.j0 = Math.min(x.j0, j); x.j1 = Math.max(x.j1, j); }
      for (let l = 1; l <= lb.so; l++) {
        const x = q[l]; if (x.n < (loc || sMin)) continue;
        const w = x.i1 - x.i0 + 3, h = x.j1 - x.j0 + 3, G = new Float32Array(w * h); for (let j = x.j0; j <= x.j1; j++) for (let i = x.i0; i <= x.i1; i++) if (lb.nhan[j * W + i] === l) G[(j - x.j0 + 1) * w + i - x.i0 + 1] = 1;
        const vien = L.dongMuc(G, w, h, 0.5).filter((y) => y.length > 3).map((y) => L.rutGonVong(y, 0.5).map(([a, b]) => [E0 + (a - 1 + x.i0) * g, N0 - (b - 1 + x.j0) * g]));
        const i = x.k % W, j = (x.k / W) | 0;
        kq.cum.push({ loai: loai === "ngoai" ? (x.v < 0 ? (x.cham ? "tran" : "ha") : "cao") : loai, S: x.n * g * g, V: x.v * g * g, max: x.m, E: E0 + (i + 0.5) * g, N: N0 - (j + 0.5) * g, z1: z1[x.k], z2: z2[x.k], vien });
      }
    };
    const mat = (f) => { const M = new Uint8Array(n); for (let k = 0; k < n; k++) M[k] = f(k) ? 1 : 0; return M; }, mo = (M) => { const A = L.noO(L.coO(M, W, H, 1), W, H, 1); for (let k = 0; k < n; k++) A[k] &= M[k]; return A; };
    them("boi", mo(mat((k) => trong[k] && V[k] && d[k] - c0 > t)));
    if (kq.coNen) { const cao = mo(mat((k) => !trong[k] && V[k] && d[k] - c0 > t)), ha = mo(mat((k) => !trong[k] && V[k] && d[k] - c0 < -t)); them("ngoai", cao); them("ngoai", ha); }
    them("thieu", mat((k) => trong[k] && !V[k]));
    // gai nhọn, hố lõm: một nhúm ô nhô / lõm hẳn so với MỌI ô ở vòng cách 2 ô
    const gai = (z, loai) => { const tg = Math.max(3, 2 * tol, 1.5 * g), M = mat((k) => { const i = k % W, j = (k / W) | 0; if (i < 2 || j < 2 || i > W - 3 || j > H - 3 || z[k] !== z[k]) return false; let lo = Infinity, hi = -Infinity, so = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== 2) continue; const v = z[k + b * W + a]; if (v !== v) continue; so++; if (v < lo) lo = v; if (v > hi) hi = v; } return so >= 12 && (z[k] - hi > tg || lo - z[k] > tg); }); them(loai, M, 1); };
    gai(z1, "gai1"); gai(z2, "gai2");
    // 4. mép vùng tính: chỗ không khai thác thì chênh cao phải quanh lệch chung
    const trongCo = L.coO(trong, W, H, 1.5); let nm = 0, xm = 0; for (let k = 0; k < n; k++) if (trong[k] && !trongCo[k] && V[k]) { nm++; if (Math.abs(d[k] - c0) > t) xm++; } kq.mep = nm ? xm / nm : NaN;
    // 5. bề mặt từ đồng mức: phần phẳng tuyệt đối (tam giác nối cùng một đường đồng mức — đỉnh đồi, khe)
    const phang = (z) => { let a = 0, b = 0; for (let k = 0; k < n; k++) { if (!trong[k] || !V[k] || k % W >= W - 1 || k >= n - W) continue; a++; if (Math.abs(z[k + 1] - z[k]) < 1e-3 && Math.abs(z[k + W] - z[k]) < 1e-3) b++; } return a ? b / a : 0; };
    kq.phang = o.bd1 ? phang(z1) : o.bd2 ? phang(z2) : 0;
    const uu = { boi: 0, tran: 1, ha: 2, cao: 3, gai1: 4, gai2: 4, thieu: 5 }; kq.cum.sort((a, b) => Math.abs(b.V) + (b.loai === "thieu" ? 0 : 1e-6) - Math.abs(a.V) || uu[a.loai] - uu[b.loai]);
    kq.ch = d; kq.W = W; kq.H = H; kq.E0 = E0; kq.N0 = N0; kq.trong = trong; kq.thang = Math.max(1, 2 * tol, kq.coNen ? Math.abs(kq.lech) + 1.5 * kq.s : 0);
    kq.tongCum = kq.cum.length; const dem = {}; kq.cum = kq.cum.filter((x) => (dem[x.loai] = (dem[x.loai] || 0) + 1) <= 8).slice(0, 30); kq.cum.forEach((x, i) => (x.so = i + 1));
    return kq;
  }

  // ------------------------------------------------------------------ lời giải thích
  const TEN = { boi: "Phần sau cao hơn trong vùng tính", tran: "Hạ thấp vượt ra ngoài vùng tính", ha: "Hạ thấp ở ngoài vùng tính", cao: "Phần sau cao hơn ở ngoài vùng tính", gai1: "Gai nhọn / hố lõm ở phần trước", gai2: "Gai nhọn / hố lõm ở phần sau", thieu: "Thiếu số liệu" };
  const VI = {
    boi: "Có thể là bãi thải, đất đắp. Nếu ở đây không đổ đất thì phần sau đang dính cây, máy móc, hoặc phần trước ghi thấp hơn thực tế.",
    tran: "Ranh vùng tính có thể chưa bao hết chỗ đã khai thác, nên khối lượng bị thiếu.",
    ha: "Chỗ này coi như đất không đổi mà lại thấp đi: có thể đã đào ở nơi khác, hoặc phần trước sai độ cao.",
    cao: "Chỗ này coi như đất không đổi mà lại cao lên: hay gặp khi phần sau còn cây, nhà, hoặc phần trước sai độ cao.",
    gai1: "Một nhúm điểm nhô hoặc lõm hẳn so với xung quanh: thường do độ cao ghi sai.", gai2: "Một nhúm điểm nhô hoặc lõm hẳn so với xung quanh: thường là cây, cột, máy móc hoặc điểm nhiễu.",
    thieu: "Một trong hai phần không có số liệu, khối lượng ở đây không được tính.",
  };
  const MAU = { boi: "#ffb300", tran: "#e53935", ha: "#e53935", cao: "#ab47bc", gai1: "#00acc1", gai2: "#00acc1", thieu: "#78909c" };
  /* các nhận định: [{muc: "nang" | "nhe" | "dat", ten, chu}]; so = định dạng số; k = kết quả phanTich, x = {S, dao, dap, daoT, dapT (đã trừ lệch)} */
  function nhanDinh(k, x, so) {
    const r = [], m = (v, c2 = 2) => `${so(Math.abs(v), c2)} m`, hon = (v) => (v > 0 ? "cao hơn" : "thấp hơn"), pt = (v) => `${so(v * 100, 0)} %`;
    if (!k.coNen) r.push({ muc: "nhe", ten: "Chưa kiểm tra được lệch chung", chu: "Ngoài vùng tính có quá ít đất mà cả hai phần cùng có số liệu. Cần số liệu rộng ra ngoài ranh, hoặc vài điểm đo kiểm tra ở chỗ đất không đổi." });
    else {
      const ro = 2 * k.u;
      if (!k.coLech) r.push({ muc: "dat", ten: "Không thấy lệch chung", chu: `Ở ${so(k.sNgoai, 0)} m² đất ngoài vùng tính, hai phần chênh nhau trung bình ${m(k.lech)}, nằm trong độ tin ±${m(ro)}.` });
      else {
        const V = Math.abs(k.lech) * x.S;
        r.push({ muc: k.lechLon ? "nang" : "nhe", ten: `Phần sau ${hon(k.lech)} phần trước ${m(k.lech)} ở chỗ đất không đổi`, chu: `Xét ${so(k.sNgoai, 0)} m² ngoài vùng tính, độ tin ±${m(ro)}${k.lechLon ? `, vượt sai số cho phép ${m(k.tol)}` : `, chưa vượt sai số cho phép ${m(k.tol)}`}. Nếu phần lệch này có ở cả trong vùng thì khối lượng ${k.lech > 0 ? "hạ thấp đang bị tính thiếu" : "hạ thấp đang bị tính thừa"} khoảng ${so(V, 0)} m³.` });
      }
      const cay = k.cao > 1.25 && k.s > k.tol && k.tv > 0;
      if (k.s > 2 * k.tol) r.push({ muc: "nang", ten: `Chênh cao ngoài vùng tản mát ±${m(k.s)}`, chu: `Lớn hơn nhiều sai số cho phép ${m(k.tol)}, nên hai phần không mô tả cùng một mặt đất ngay cả ở chỗ không đổi.${cay ? " Chênh lệch dồn về phía phần sau cao hơn: dấu hiệu phần sau còn cây cối, nhà cửa chưa lọc." : ""}` });
      else if (cay) r.push({ muc: "nhe", ten: "Dấu hiệu còn cây cối", chu: "Chênh cao ngoài vùng dồn về phía phần sau cao hơn, thường gặp khi mô hình chưa lọc cây, nhà." });
      if (k.coLech && k.s <= k.tol) r.push({ muc: "nhe", ten: "Lệch khá đều", chu: "Tản mát nhỏ mà lệch rõ: thường do hai phần khác gốc độ cao. Kiểm tra độ cao mốc khống chế, chiều cao sào, và độ cao GNSS đã quy về độ cao thuỷ chuẩn chưa (độ cao tính bằng 7 tham số chưa phải độ cao thuỷ chuẩn)." });
      const q = k.dau;
      if (q && q.ma === "nghieng") r.push({ muc: "nang", ten: `Phần sau nghiêng so với phần trước, chênh tới ${m(q.doLon, 1)} giữa hai đầu`, chu: `Đổi ${so(q.dE, 2)} m/km theo hướng Đông, ${so(q.dN, 2)} m/km theo hướng Bắc. Thường do điểm khống chế dồn một phía hoặc một điểm khống chế sai độ cao.` });
      if (q && q.ma === "ngang") r.push({ muc: "nang", ten: `Phần sau lệch mặt bằng khoảng ${m(q.doLon, 1)}`, chu: `Lệch ${m(q.tE, 1)} về phía ${q.tE > 0 ? "Đông" : "Tây"}, ${m(q.tN, 1)} về phía ${q.tN > 0 ? "Bắc" : "Nam"}: chênh cao đổi dấu theo hướng dốc. Kiểm tra kinh tuyến trục, tham số tính chuyển, điểm khống chế.` });
      if (q && q.ma === "caodo") r.push({ muc: "nang", ten: "Chênh cao đổi theo độ cao địa hình", chu: `Cứ lên cao 100 m thì chênh thêm ${so(q.hs * 100, 1)} m. Hay gặp khi đồng mức gán sai khoảng cao đều hoặc trên đồi có cây, dưới thấp thì không.` });
    }
    const dem = (l) => k.cum.filter((c2) => l.includes(c2.loai)), S = (a) => a.reduce((s, c2) => s + c2.S, 0), sh = (a) => a.map((c2) => c2.so).join(", "), b = dem(["boi"]), tr = dem(["tran"]), ng = dem(["ha", "cao"]), ga = dem(["gai1", "gai2"]);
    if (b.length) r.push({ muc: S(b) > 0.02 * k.sTrong ? "nang" : "nhe", ten: `${b.length} chỗ trong vùng tính lại cao lên`, chu: `Tổng ${so(S(b), 0)} m² (số ${sh(b)}). ${VI.boi}` });
    if (x.dap > 0.005 * x.dao && x.dapT < 0.6 * x.dap) r.push({ muc: "nhe", ten: "Phần bồi thêm chủ yếu do lệch chung", chu: `Trừ lệch chung thì bồi thêm từ ${so(x.dap, 0)} m³ còn ${so(x.dapT, 0)} m³, nên đừng coi là đất đắp thật.` });
    if (tr.length) r.push({ muc: "nang", ten: `${tr.length} chỗ hạ thấp vượt ra ngoài ranh vùng tính`, chu: `Tổng ${so(S(tr), 0)} m² (số ${sh(tr)}), khoảng ${so(Math.abs(tr.reduce((s, c2) => s + c2.V, 0)), 0)} m³ chưa được tính. Nên mở rộng ranh vùng.` });
    else if (k.mep > 0.15) r.push({ muc: "nhe", ten: `${pt(k.mep)} mép vùng tính đang có thay đổi lớn`, chu: "Ranh cắt ngang chỗ thay đổi. Nếu đây là ranh mỏ thì bình thường; nếu cần toàn bộ khối đã đào thì nên mở rộng ranh." });
    if (ng.length) r.push({ muc: "nhe", ten: `${ng.length} chỗ thay đổi lớn ở ngoài vùng tính`, chu: `Số ${sh(ng)}. Xem từng chỗ trên bản đồ để biết là thay đổi thật hay độ cao sai.` });
    if (ga.length) r.push({ muc: "nhe", ten: `${ga.length} chỗ có gai nhọn hoặc hố lõm`, chu: `Số ${sh(ga)}. Nên lọc hoặc sửa độ cao rồi tính lại.` });
    if (k.phang > 0.05) r.push({ muc: "nhe", ten: `${pt(k.phang)} bề mặt bình đồ trong vùng bị phẳng`, chu: "Đỉnh đồi, khe chỉ có đường đồng mức khép kín mà không có điểm độ cao, nên bề mặt bị cắt phẳng tới gần một khoảng cao đều." });
    if (k.thieu > 0.01) r.push({ muc: k.thieu > 0.05 ? "nang" : "nhe", ten: `${pt(k.thieu)} vùng tính thiếu số liệu`, chu: VI.thieu });
    const coc = x.saiCoc; if (coc && coc.n) r.push({ muc: "nhe", ten: `${coc.n} điểm ghi chú của bình đồ lệch khác thường`, chu: "Các điểm nằm ngoài vùng tính mà chênh vượt ngưỡng sau khi trừ lệch chung. Xem dấu ◆ trên bản đồ." });
    return r;
  }

  // ------------------------------------------------------------------ chạy trên hai bề mặt đang mở
  /* o = {d (trước), d2 (sau), vn, S, dao, dap, li, bd} */
  async function tinh(o) {
    const { d, d2, vn } = o, L = d.vn.lon0, Es = vn.map((p) => p[1]), Ns = vn.map((p) => p[0]), rong = Math.max(Math.max(...Es) - Math.min(...Es), Math.max(...Ns) - Math.min(...Ns));
    const le = Math.max(100, rong), a = c.khungMat(d, L), b = c.khungMat(d2, L), k0 = [Math.max(a[0], b[0], Math.min(...Es) - le), Math.max(a[1], b[1], Math.min(...Ns) - le), Math.min(a[2], b[2], Math.max(...Es) + le), Math.min(a[3], b[3], Math.max(...Ns) + le)];
    if (!(k0[2] > k0[0] && k0[3] > k0[1])) throw new Error("Hai bề mặt không chồng lên nhau");
    const g = Math.max(c.coO0(d), c.coO0(d2), 0.5, Math.sqrt(((k0[2] - k0[0]) * (k0[3] - k0[1])) / 160000)), W = Math.max(3, Math.floor((k0[2] - k0[0]) / g)), H = Math.max(3, Math.floor((k0[3] - k0[1]) / g)), E0 = k0[0], N0 = k0[3];
    const z1 = await c.luoiMat(d, E0, N0, g, W, H, L), z2 = await c.luoiMat(d2, E0, N0, g, W, H, L), trong = new Uint8Array(W * H), en = vn.map(([X, Y]) => [Y, X]);
    for (let j = 0; j < H; j++) { const xs = c.quetHang(en, N0 - (j + 0.5) * g); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - E0) / g - 0.5)); i < W && E0 + (i + 0.5) * g <= xs[q + 1]; i++) trong[j * W + i] = 1; }
    const qd = c.docQuyDoi(), sm = (m) => (m.laBd && o.bd ? VN.bdSaiSoCao(o.bd.g.kc > 0 ? o.bd.g.kc : 1) : isFinite(qd.sh) ? qd.sh : 0.25), tol = Math.hypot(sm(d), sm(d2));
    const k = phanTich({ W, H, g, E0, N0, z1, z2, trong, tol, bd1: d.laBd, bd2: d2.laBd }); Object.assign(k, { lon0: L, d, d2, vn });
    const x = { S: o.S, dao: o.dao, dap: o.dap };
    if (k.coLech) { const r = await c.tinhKhoiLuong({ dem: d, dem2: VN.tdgDemTru(d2, k.lech), vungVn: vn, li: o.li, tienDo: () => {} }); x.daoT = r.Vdao; x.dapT = r.Vdap; }
    // điểm ghi chú của bình đồ nằm ngoài vùng
    k.coc = [];
    if (o.bd && k.coNen) {
      const kia = d.laBd ? d2 : d, dau = d.laBd ? 1 : -1, he = c.heDem(kia), mf = kia.muc[0], q = VN.tdgDiemBinhDo(o.bd.kq).filter((p) => p.loai === 1).map((p) => { let XY = [p.X, p.Y]; if (o.bd.lon0 !== L) { const [la, lo] = VN.vn2000ToWgs84(p.X, p.Y, 0, o.bd.lon0); XY = c.wgsVn(la, lo, L); } return { ...p, XY }; }).filter((p) => !c.trongDaGiac(vn, ...p.XY));
      const z = await c.docDiem(kia, 0, q.map((p) => { let [X, Y] = p.XY; if (kia.vn.lon0 !== L) { const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, L); [X, Y] = c.wgsVn(la, lo, kia.vn.lon0); } const [u, v] = he.vnPx(X, Y); return [u / mf.fx, v / mf.fy]; }));
      q.forEach((p, i) => { const ch = dau * (z[i] - p.H); if (ch === ch && Math.abs(ch - (k.coLech ? k.lech : 0)) > k.nguong) k.coc.push({ E: p.XY[1], N: p.XY[0], H: p.H, z: z[i], ch }); });
    }
    x.saiCoc = { n: k.coc.length }; k.x = x; k.nd = nhanDinh(k, x, c.soChu); return k;
  }
  const mucChung = (k) => (k.nd.some((q) => q.muc === "nang") ? "nang" : k.nd.some((q) => q.muc === "nhe") ? "nhe" : "dat");
  const TOM = { nang: "Có điểm bất hợp lý, cần kiểm tra trước khi dùng khối lượng", nhe: "Có vài điểm nên xem lại", dat: "Chưa thấy điểm bất hợp lý" };

  // ------------------------------------------------------------------ hiện kết quả, bản đồ
  const f0 = (v) => c.soChu(Math.abs(v) < 0.5 ? 0 : v, 0), dau = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${c.soChu(Math.abs(v), 1)}`;
  function html(k) {
    const e = c.e, x = k.x, m = mucChung(k);
    return `<section class="hl hl-${m}"><h4>🔎 Kiểm tra độ hợp lý</h4><p class="hl-tom">${TOM[m]}.</p>
      <ul class="hl-nd">${k.nd.map((q) => `<li class="hl-${q.muc}"><b>${e(q.ten)}</b><span>${e(q.chu)}</span></li>`).join("")}</ul>
      ${k.coLech ? `<table class="tdg-pc"><thead><tr><th></th><th>Hạ thấp (m³)</th><th>Bồi thêm (m³)</th></tr></thead><tbody><tr><td>Theo số liệu gốc</td><td>${f0(x.dao)}</td><td>${f0(x.dap)}</td></tr><tr><td>Nếu trừ lệch chung ${dau(k.lech)} m khỏi phần sau</td><td>${f0(x.daoT)}</td><td>${f0(x.dapT)}</td></tr></tbody></table>
      <p class="muted small">Dòng thứ hai chỉ để thấy mức ảnh hưởng, chưa phải số đúng.${k.s > k.tol ? " Ngoài vùng còn tản mát lớn (có thể do cây), trong khi mặt mỏ là đất đá trống, nên không nên trừ thẳng." : ""} Muốn chốt, đo vài điểm trên nền cứng không đổi (đường nhựa, sân bê tông) rồi so với cả hai phần.</p>` : ""}
      <div class="tdg-nut"><button type="button" class="btn small" data-hl="hien">${S().hlAn ? "👁 Hiện trên bản đồ" : "🙈 Ẩn trên bản đồ"}</button></div>
      ${k.coNen ? `<div class="hl-chu"><span>Ngoài vùng tính, phần sau thấp hơn ${c.soChu(k.thang, 0)} m</span><i></i><span>cao hơn ${c.soChu(k.thang, 0)} m</span></div>` : ""}
      ${k.cum.length ? `<div class="hl-ds">${k.cum.map((q) => `<button type="button" class="hl-cho" data-hl-so="${q.so}"><i style="background:${MAU[q.loai]}">${q.so}</i><span>${TEN[q.loai]}</span><small>${f0(q.S)} m²${q.loai === "thieu" ? "" : `, chênh tới ${dau(q.max)} m`}</small></button>`).join("")}</div>${k.tongCum > k.cum.length ? `<p class="muted small">Đang hiện ${k.cum.length} trên ${k.tongCum} chỗ, ưu tiên chỗ có khối lượng lớn.</p>` : ""}` : ""}</section>`;
  }
  const S = () => c.S;
  function xoa() { const s = S(); for (const m of s.hlNhan || []) m.remove(); s.hlNhan = []; c.boLop(["tdg-hl-anh"]); for (const id of ["tdg-hl-nen", "tdg-hl"]) if (s.map.getLayer(id)) s.map.removeLayer(id); if (s.map.getSource("tdg-hl")) s.map.removeSource("tdg-hl"); }
  function moCho(k, q) {
    const ll = VN.vn2000ToWgs84(q.N, q.E, 0, k.lon0), so = c.soChu, coc = !q.loai;
    const h = `<div class="tdg-pop"><h4>${coc ? "◆ Điểm ghi chú lệch khác thường" : `${q.so}. ${TEN[q.loai]}`}</h4><table><tr><th>X (Bắc), Y (Đông)</th><td>${so(q.N, 1)}, ${so(q.E, 1)}</td></tr>
      ${coc ? `<tr><th>Độ cao ghi trên bình đồ</th><td>${so(q.H, 2)} m</td></tr><tr><th>Độ cao phần kia</th><td>${so(q.z, 2)} m</td></tr><tr><th>Sau trừ trước</th><td>${dau(q.ch)} m</td></tr>`
        : `<tr><th>Diện tích</th><td>${f0(q.S)} m²</td></tr>${q.loai === "thieu" ? "" : `<tr><th>Cao độ trước, sau</th><td>${so(q.z1, 2)} m, ${so(q.z2, 2)} m</td></tr><tr><th>Sau trừ trước</th><td>${dau(q.z2 - q.z1)} m</td></tr>${k.coLech ? `<tr><th>Đã trừ lệch chung</th><td>${dau(q.max)} m</td></tr>` : ""}`}`}</table>
      <p>${coc ? "Chỗ đất không đổi mà điểm này chênh vượt ngưỡng: kiểm tra độ cao ghi trên bình đồ, hoặc phần kia đang dính cây, nhà." : VI[q.loai]}</p></div>`;
    S().map.easeTo({ center: [ll[1], ll[0]], zoom: Math.max(S().map.getZoom(), 17) }); setTimeout(() => new root.maplibregl.Popup({ maxWidth: "320px" }).setLngLat([ll[1], ll[0]]).setHTML(h).addTo(S().map), 0);
  }
  function ve(k) {
    xoa(); if (S().hlAn) return; const m = S().map, ll = (E, N) => { const [la, lo] = VN.vn2000ToWgs84(N, E, 0, k.lon0); return [lo, la]; };
    if (k.coNen) {                                                    // tô chênh cao sau − trước ở đất ngoài vùng tính: xanh thấp hơn, trắng bằng, tím cao hơn
      const { W, H, g, E0, N0 } = k, D = new Uint8ClampedArray(W * H * 4), A = [33, 102, 172], T = [247, 247, 247], B = [142, 36, 170];
      for (let i = 0; i < W * H; i++) { const v = k.ch[i]; if (k.trong[i] || v !== v) continue; const t = Math.max(-1, Math.min(1, v / k.thang)), q = t < 0 ? A : B, a = Math.abs(t); for (let j = 0; j < 3; j++) D[4 * i + j] = T[j] + (q[j] - T[j]) * a; D[4 * i + 3] = 205; }
      c.anhPhu("tdg-hl-anh", { rgba: D, w: W, h: H, lon0: k.lon0, vnPx: (X, Y) => [(Y - E0) / g, (N0 - X) / g], goc: [[E0, N0], [E0 + W * g, N0], [E0 + W * g, N0 - H * g], [E0, N0 - H * g]].map((p) => ll(...p)), m: g }, { paint: { "raster-opacity": 0.8 } }, m.getLayer("tdg-vung") ? "tdg-vung" : undefined);
    }
    const fs = k.cum.flatMap((q) => q.vien.filter((v) => v.length > 2).map((v) => { const r = v.map(([E, N]) => ll(E, N)); r.push(r[0]); return { type: "Feature", properties: { mau: MAU[q.loai] }, geometry: { type: "Polygon", coordinates: [r] } }; }));
    m.addSource("tdg-hl", { type: "geojson", data: { type: "FeatureCollection", features: fs } });
    m.addLayer({ id: "tdg-hl-nen", type: "fill", source: "tdg-hl", paint: { "fill-color": ["get", "mau"], "fill-opacity": 0.22 } }); m.addLayer({ id: "tdg-hl", type: "line", source: "tdg-hl", paint: { "line-color": ["get", "mau"], "line-width": 2.5 } });
    const them = (q, chu, mau, lop) => { const el = document.createElement("button"); el.type = "button"; el.className = "hl-dau" + lop; el.textContent = chu; el.style.background = mau; el.title = q.loai ? TEN[q.loai] : "Điểm ghi chú lệch khác thường"; el.addEventListener("click", (ev) => { ev.stopPropagation(); if (!VN.dangVe && !VN.dangGhim) moCho(k, q); }); S().hlNhan.push(new root.maplibregl.Marker({ element: el }).setLngLat(ll(q.E, q.N)).addTo(m)); };
    for (const q of k.coc.slice(0, 60)) them(q, "◆", "#5d4037", " coc"); for (const q of k.cum) them(q, String(q.so), MAU[q.loai], "");
  }
  // gắn vào phần tử el (đã chứa html(k)); gọi được nhiều lần
  function gan(el, k) {
    ve(k); el.addEventListener("click", (ev) => { const n = ev.target.closest("[data-hl-so]"), b = ev.target.closest("[data-hl=hien]"); if (n) { if (S().hlAn) { S().hlAn = false; ve(k); el.querySelector("[data-hl=hien]").textContent = "🙈 Ẩn trên bản đồ"; } moCho(k, k.cum[+n.dataset.hlSo - 1]); } else if (b) { S().hlAn = !S().hlAn; b.textContent = S().hlAn ? "👁 Hiện trên bản đồ" : "🙈 Ẩn trên bản đồ"; ve(k); } });
  }
  Object.assign(VN, { tdgHlInit: (x) => { c = x; }, tdgHlPhanTich: phanTich, tdgHlNhanDinh: nhanDinh, tdgHlTinh: tinh, tdgHlHtml: html, tdgHlGan: gan, tdgHlXoa: () => c && xoa(), tdgHlTen: TEN, tdgHlMau: MAU, tdgHlTom: (k) => TOM[mucChung(k)] });
})(typeof window !== "undefined" ? window : globalThis);
