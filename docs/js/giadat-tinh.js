/*
 * giadat-tinh.js — hàm thuần của form dò giá đất (giao diện: giadat-form.js): đọc câu tìm, tìm đoạn đường, chọn dòng theo mặt cắt,
 * chia diện tích theo dải 30 / 60 / 90 m, tính giá thửa đất.
 * Căn cứ: Nghị quyết 41/2026/NQ-HĐND tỉnh Quảng Trị (Điều 4 khoản 1, Điều 6, Điều 7, Điều 8; Phụ lục V), NQ 12/2025/NQ-HĐND.
 * Test trong docs/tests.html (có các ví dụ của Phụ lục V).
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});

  // Loại đất: khoá giá gốc trong dữ liệu (o / tm / sx), hệ số theo Điều 6; g12 = tỉ lệ so với đất ở VT1 của NQ 12, dai12 = dải vị trí NQ 12
  const LOAI = [
    { id: "o", ten: "Đất ở", ngan: "Đất ở", goc: "o", hs: 1, nguon: "Phụ lục I", tang: true, g12: 1, dai12: [30, 60, 90] },
    { id: "tm", ten: "Đất thương mại, dịch vụ", ngan: "TMDV", goc: "tm", hs: 1, nguon: "Phụ lục II", tang: true, g12: 0.55, dai12: [60, 120, 180] },
    { id: "sx", ten: "Đất cơ sở SXKD phi nông nghiệp", ngan: "SXKD phi NN", goc: "sx", hs: 1, nguon: "Phụ lục II", tang: false, g12: 0.5, dai12: [60, 120, 180] },
    { id: "cc", ten: "Đất công cộng có mục đích kinh doanh", ngan: "Công cộng có KD", goc: "sx", hs: 0.7, nguon: "70% giá SXKD (Điều 6 khoản 5)", tang: false, g12: 0.5, dai12: [60, 120, 180] },
    { id: "ts", ten: "Đất trụ sở, sự nghiệp, tôn giáo, nghĩa trang…", ngan: "Trụ sở, sự nghiệp, tôn giáo", goc: "tm", hs: 0.7, nguon: "70% giá TMDV (Điều 6 khoản 6)", tang: false, g12: 0.55, dai12: [60, 120, 180] },
  ];
  const loai = (id) => LOAI.find((l) => l.id === id) || LOAI[0];
  // giá 4 vị trí (đ/m²) của một đoạn / khu cho loại đất id; null nếu bảng giá không quy định.
  // Phụ lục III: đất công cộng có MĐKD dùng thẳng cột SXKD (không nhân 70% — Điều 6 khoản 2 điểm b)
  function gia(d, id) {
    const l = loai(id), a = d && d[l.goc];
    if (!a || a[0] == null) return null;
    const hs = d.khu && id === "cc" ? 1 : l.hs;
    return a.map((v) => (v == null ? null : Math.round(v * hs * 100) / 100));
  }

  // ------------------------------------------------------------------ so sánh năm 2027 (NQ 41) với 2026 (NQ 12)
  // giá 4 vị trí theo NQ 12: đất ở × 1 / 0,7 / 0,5 / 0,3; TMDV 55 %, SXKD 50 % đất ở (Phụ lục III), làm tròn nghìn đồng;
  // công cộng có KD = 100 % SXKD, trụ sở… = 100 % TMDV (NQ 12 Điều 6 khoản 5–7)
  function gia12(d, id) {
    if (!d || d.g12 == null) return null;
    const r = loai(id).g12;
    return [1, 0.7, 0.5, 0.3].map((k) => Math.round((d.g12 * r * k) / 1000 + 1e-6) * 1000);
  }
  // giá bình quân 1 m² của thửa sâu s mét tính từ ranh đường (s = 0: giá vị trí 1)
  function binhQuan(g, dai, s) {
    if (!(s > 0)) return g[0];
    const moc = [0, ...dai, Infinity];
    return g.reduce((t, v, i) => t + v * Math.max(0, Math.min(s, moc[i + 1]) - moc[i]), 0) / s;
  }
  function soSanh(d, id, s) {
    const a = gia12(d, id), b = gia(d, id); if (!b) return null;
    const moi = binhQuan(b, [30, 60, 90], s); if (!a) return { cu: null, moi, lech: null, tl: null, kieu: "moi" };
    const cu = binhQuan(a, loai(id).dai12, s), lech = moi - cu;
    return { cu, moi, lech, tl: lech / cu, kieu: Math.abs(lech) < 0.5 ? "bang" : lech > 0 ? "tang" : "giam" };
  }

  // ------------------------------------------------------------------ tìm kiếm
  const boDau = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
  // chuẩn hoá: bỏ dấu, viết tắt về một dạng (Quốc lộ 9 = QL9 = QL.9; Tỉnh lộ / Đường tỉnh / ĐT; Đường huyện / ĐH; HCM), 05 → 5
  function chuan(s) {
    return (" " + boDau(s) + " ")
      .replace(/\bquoc lo\b/g, "ql").replace(/\b(tinh lo|duong tinh|dt)\b(?=[\s.]*\d)/g, "tl").replace(/\bduong huyen\b(?=[\s.]*\d)/g, "dh")
      .replace(/\bhcm\b/g, "ho chi minh").replace(/\b(ql|tl|dt|dh|dx)[\s.]*(?=\d)/g, (m, a) => (a === "dt" ? "tl" : a) + " ")
      .replace(/[^a-z0-9/]+/g, " ").replace(/\b0+(\d)/g, "$1").replace(/\s+/g, " ").trim();
  }

  // câu tìm → {tu: [từ khoá], thua, to, min, max}: "Lê Duẩn Khe Sanh", "thửa 28 tờ 70", "dưới 3 triệu", "2-5tr", "trên 10 triệu"
  function docCau(q) {
    let s = boDau(q).replace(/,(?=\d)/g, ".");
    const r = { tu: [], thua: null, to: null, min: null, max: null };
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:tr|trieu)?\s*(?:-|den)\s*(\d+(?:\.\d+)?)\s*(?:trieu|tr)\b/, (_, a, b) => { r.min = a * 1e6; r.max = b * 1e6; return " "; })
      .replace(/(<=?|>=?|duoi|tren|tu|den)\s*(\d+(?:\.\d+)?)\s*(?:trieu|tr)\b/g, (_, d, a) => { if (/^(<|duoi|den)/.test(d)) r.max = a * 1e6; else r.min = a * 1e6; return " "; });
    s = s.replace(/\bthua(?: dat)?(?: so)?\s*(\d+)/, (_, a) => { r.thua = +a; return " "; })
      .replace(/\bto(?: ban do| bddc| bd)?(?: so)?\s*(\d+)/, (_, a) => { r.to = +a; return " "; });
    r.tu = chuan(s).split(" ").filter((t) => t && t !== "/" && t !== "duong");
    return r;
  }

  // các cặp thửa / tờ nêu trong mô tả: "thửa đất số 28 và thửa đất số 86, tờ BĐĐC số 70" → [[28, 70], [86, 70]]
  function thuaTrong(s) {
    const re = /thua(?: dat)?(?: so)?\s*(\d+)((?:\s*(?:,|;|va)\s*\d+\b)*)|\bto(?: bddc| ban do| bd)?(?: so)?\s*(\d+)/g, t = boDau(s);
    const ra = []; let cho = [], m;
    while ((m = re.exec(t))) {
      if (m[3]) { cho.forEach((a) => ra.push([a, +m[3]])); cho = []; }
      else cho.push(+m[1], ...(m[2].match(/\d+/g) || []).map(Number));
    }
    return ra.concat(cho.map((a) => [a, null]));
  }

  // chỉ mục tìm: mỗi đoạn {ten, doan, xa} đã chuẩn hoá (có khoảng trắng hai đầu để so đầu từ)
  function chiMuc(doan, tenXa) {
    return doan.map((d) => ({ ten: ` ${chuan(d.duong)} `, doan: ` ${chuan([d.tu, d.den, ...(d.mt12 || [])].join(" "))} `, xa: ` ${chuan([tenXa(d), d.xa_cu].join(" "))} ` }));
  }
  // từ khoá khớp ở đầu từ; số phải khớp trọn ("9" khớp "9", "9d" nhưng không khớp "90")
  function coTu(s, t) {
    let i = -1;
    while ((i = s.indexOf(" " + t, i + 1)) >= 0) if (!/\d$/.test(t) || !/\d/.test(s[i + 1 + t.length])) return s[i + 1 + t.length] === " " ? 2 : 1;
    return 0;
  }
  function cach1(a, b) {   // khác nhau tối đa 1 ký tự (sai / thừa / thiếu)
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = a.length, k = b.length;
    while (i < j && i < k && a[i] === b[i]) i++;
    while (j > i && k > i && a[j - 1] === b[k - 1]) { j--; k--; }
    return j - i <= 1 && k - i <= 1;
  }

  /* Tìm đoạn đường. o = {q, xa (xa_id), loai, gc (bộ lọc ghi chú), loc(d, i) thêm}. Trả {ds: [chỉ số], sua: {từ gõ: từ hiểu là}, cau}.
   * Xếp: khớp ở tên đường trước, khớp trọn từ trước, rồi thứ tự phụ lục. Không ra kết quả → thử sửa từ gõ sai 1 ký tự. */
  function tim(doan, cm, o) {
    const cau = docCau(o.q || ""), id = o.loai || "o";
    const chay = (tu) => {
      const ra = [];
      for (let i = 0; i < doan.length; i++) {
        const d = doan[i];
        if (o.xa && String(d.xa_id) !== String(o.xa)) continue;
        if (o.gc === "khong" ? d.gc : o.gc && !(d.gc || "").includes(o.gc)) continue;
        if (o.loc && !o.loc(d, i)) continue;
        if (cau.min != null || cau.max != null) {
          const g = gia(d, id); if (!g || (cau.min != null && g[0] < cau.min) || (cau.max != null && g[0] > cau.max)) continue;
        }
        if (cau.thua != null || cau.to != null) {
          const c = thuaTrong(d.tu).concat(thuaTrong(d.den));
          if (!c.some(([a, b]) => (cau.thua == null || a === cau.thua) && (cau.to == null || b === cau.to))) continue;
        }
        let diem = 0, du = true;
        for (const t of tu) {
          const a = coTu(cm[i].ten, t), b = a ? 0 : coTu(cm[i].xa, t), c = a || b ? 0 : coTu(cm[i].doan, t);
          if (!a && !b && !c) { du = false; break; }
          diem += a ? 8 + 2 * a : b ? 3 + b : c;
        }
        if (!du) continue;
        if (tu.length && cm[i].ten.includes(` ${tu.join(" ")} `)) diem += 12 + (cm[i].ten.trim() === tu.join(" ") ? 6 : 0);
        else if (tu.length > 1 && cm[i].xa.includes(` ${tu.join(" ")} `)) diem += 12 + 6 * tu.length;   // gõ đúng tên xã, phường
        ra.push([diem, i]);
      }
      return ra;
    };
    let ra = chay(cau.tu), sua = {};
    if (!ra.length && cau.tu.length) {
      const von = new Map();
      cm.forEach((c, i) => { if (!o.xa || String(doan[i].xa_id) === String(o.xa)) for (const w of (c.ten + c.xa).split(" ")) if (w.length > 1 && !/\d/.test(w)) von.set(w, (von.get(w) || 0) + 1); });
      const moi = cau.tu.map((t) => {
        if (/\d/.test(t) || t.length < 3 || [...von.keys()].some((w) => w.startsWith(t))) return t;
        const w = [...von].filter(([x]) => cach1(t, x)).sort((a, b) => b[1] - a[1])[0];
        if (w) { sua[t] = w[0]; return w[0]; }
        return t;
      });
      if (Object.keys(sua).length) ra = chay(moi);
      if (!ra.length) sua = {};
    }
    ra.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    return { ds: ra.map((x) => x[1]), sua, cau };
  }

  // ------------------------------------------------------------------ đường không có trong danh mục: chọn dòng theo mặt cắt ngang
  // "từ 6m đến nhỏ hơn 10,5m" → {a: 6, b: 10.5, aKin: true, bKin: false}; null nếu mô tả không theo mặt cắt
  function khoangMatCat(s) {
    const t = boDau(s).replace(/(\d),(\d)/g, "$1.$2"), n = "(\\d+(?:\\.\\d+)?)\\s*m?\\b";
    if (!/mat (cat|duong)/.test(t)) return null;
    let m;
    if ((m = new RegExp(`tu ${n} den (nho hon|duoi)?\\s*${n}`).exec(t))) return { a: +m[1], b: +m[3], aKin: true, bKin: !m[2] };
    if ((m = new RegExp(`tren ${n}`).exec(t))) return { a: +m[1], b: Infinity, aKin: false, bKin: false };
    if ((m = new RegExp(`tu ${n} tro len`).exec(t))) return { a: +m[1], b: Infinity, aKin: true, bKin: false };
    if ((m = new RegExp(`(?:nho hon|duoi) ${n}`).exec(t))) return { a: 0, b: +m[1], aKin: true, bKin: false };
    return null;
  }
  const trongKhoang = (k, v) => !!k && (v > k.a || (k.aKin && v === k.a)) && (v < k.b || (k.bKin && v === k.b));
  // Điều 8 khoản 2: mặt cắt không đều → trung bình điểm đầu và điểm cuối
  const matCat = (a, b) => (b > 0 ? (a + b) / 2 : a);

  // ------------------------------------------------------------------ chia diện tích theo dải khoảng cách
  const DAI = [30, 60, 90];
  function dienTich(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(s) / 2; }
  // phần đa giác có khoảng cách ≤ d tới đường thẳng qua cạnh (gốc a, pháp tuyến trong n)
  function cat(p, a, n, d) {
    const h = (q) => (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1] - d, ra = [];
    p.forEach((q, i) => {
      const r = p[(i + 1) % p.length], u = h(q), v = h(r);
      if (u <= 0) ra.push(q);
      if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); ra.push([q[0] + t * (r[0] - q[0]), q[1] + t * (r[1] - q[1])]); }
    });
    return ra;
  }
  // thửa [[x, y]…], cạnh k (đỉnh k → k+1) giáp đường → diện tích 4 vị trí theo khoảng cách vuông góc tới cạnh đó
  function chiaDai(p, k, dai) {
    const D = dai || DAI, a = p[k], b = p[(k + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(L > 0)) return null;
    let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    const c = s > 0 ? 1 : -1, n = [(-c * (b[1] - a[1])) / L, (c * (b[0] - a[0])) / L];
    const q = p.map((v) => [v[0] - a[0], v[1] - a[1]]), T = dienTich(q), tich = D.map((d) => { const r = cat(q, [0, 0], n, d); return r.length > 2 ? dienTich(r) : 0; });
    return [tich[0], tich[1] - tich[0], tich[2] - tich[1], Math.max(0, T - tich[2])];
  }
  const chiaChuNhat = (rong, sau, dai) => { const D = dai || DAI, m = (x) => Math.max(0, x); return [rong * Math.min(sau, D[0]), rong * m(Math.min(sau, D[1]) - D[0]), rong * m(Math.min(sau, D[2]) - D[1]), rong * m(sau - D[2])]; };

  // ------------------------------------------------------------------ tính giá
  // Điều 7 khoản 1: mức tăng cao nhất. lien = hai đường liền cạnh, truocSau = mặt trước + mặt sau giáp đường
  function mucTang(o) {
    if (o.lien) {
      const lon = Math.max(o.rong1, o.rong2), nho = Math.min(o.rong1, o.rong2), nhua = o.nhua1 && o.nhua2;
      if (nhua && lon >= 10.5 && nho >= 3.5) return { tyLe: 0.2, can: "điểm a khoản 1 Điều 7" };
      if (nhua && nho >= 3.5) return { tyLe: 0.1, can: "điểm b khoản 1 Điều 7" };
      return { tyLe: 0.05, can: "điểm c khoản 1 Điều 7" };
    }
    return o.truocSau ? { tyLe: 0.05, can: "điểm c khoản 1 Điều 7" } : { tyLe: 0, can: "" };
  }

  /* o = {gia: [4], dt: [4], che: [3] diện tích bị che khuất nằm trong VT1–3, lui: cả thửa không giáp đường,
   *      dat: đường đất / cấp phối ×0,9, giap: [4] giá đoạn giáp ranh cao hơn, gom: 1 | 0.8 | 0.4,
   *      tang: {tyLe, dt, gia (VT1 đường giá cao hơn, trống = giá VT1 đang tính)}}
   * → {gia: [4] sau điều chỉnh, dong: [{vt, tinh (vị trí tính giá), dt, gia, tien, ghi}], tien, dt, loi: []} */
  function tinhGia(o) {
    const loi = [], hs = (o.dat ? 0.9 : 1), g = o.gia.map((v, i) => {
      let x = v * hs; if (o.giap && o.giap[i] > x) x = (x + o.giap[i]) / 2; return x * (o.gom || 1);
    });
    const dong = []; let tien = 0, dt = 0;
    const them = (vt, tinh, s, ghi) => { if (!(s > 0)) return; const t = s * g[tinh]; dong.push({ vt: vt + 1, tinh: tinh + 1, dt: s, gia: g[tinh], tien: t, ghi }); tien += t; dt += s; };
    for (let i = 0; i < 4; i++) {
      const s = o.dt[i] || 0;
      if (o.lui) { them(i, Math.min(i + 1, 3), s, i < 3 ? "lùi 1 vị trí" : "giữ vị trí 4"); continue; }
      let c = i < 3 && o.che ? o.che[i] || 0 : 0;
      if (c > s + 1e-6) { loi.push(`Phần bị che khuất ở vị trí ${i + 1} lớn hơn diện tích vị trí ${i + 1} — đã lấy bằng diện tích vị trí.`); c = s; }
      them(i, i, s - c, "");
      them(i, Math.min(i + 1, 3), c, "bị che khuất, lùi 1 vị trí");
    }
    if (o.tang && o.tang.tyLe > 0) {
      let s = o.tang.dt || 0; const s1 = o.lui ? 0 : (o.dt[0] || 0) - ((o.che && o.che[0]) || 0);
      if (s > s1 + 1e-6) { loi.push(`Diện tích được tăng chỉ tính trong phần vị trí 1 (${Math.round(Math.max(0, s1) * 100) / 100} m²).`); s = Math.max(0, s1); }
      const gt = Math.max(o.tang.gia || 0, g[0]), t = s * gt * o.tang.tyLe;
      if (t > 0) { dong.push({ vt: 0, tinh: 1, dt: s, gia: gt * o.tang.tyLe, tien: t, ghi: `tăng ${Math.round(o.tang.tyLe * 100)}% trên giá VT1`, phu: true }); tien += t; }
    }
    return { gia: g, dong, tien, dt, loi };
  }

  // NQ 12 Điều 5 khoản 2: đất nông nghiệp trong cùng thửa có đất ở = 50% giá đất ở cùng vị trí, không thấp hơn giá đất nông nghiệp độc lập
  const giaVuon = (giaO, giaNN) => Math.max((giaO || 0) * 0.5, giaNN || 0);

  const HIEU_LUC = Date.UTC(2026, 11, 31, 17);   // 00:00 ngày 01/01/2027 giờ Việt Nam
  const daHieuLuc = (now) => (now == null ? Date.now() : +now) >= HIEU_LUC;

  Object.assign(VN, { gtLoai: LOAI, gtGia: gia, gtGia12: gia12, gtBinhQuan: binhQuan, gtSoSanh: soSanh, gtChuan: chuan, gtDocCau: docCau, gtThuaTrong: thuaTrong, gtChiMuc: chiMuc, gtTim: tim, gtKhoangMatCat: khoangMatCat, gtTrongKhoang: trongKhoang,
    gtMatCat: matCat, gtChiaDai: chiaDai, gtChiaChuNhat: chiaChuNhat, gtMucTang: mucTang, gtTinhGia: tinhGia, gtGiaVuon: giaVuon, gtDaHieuLuc: daHieuLuc });
})(typeof window !== "undefined" ? window : globalThis);
