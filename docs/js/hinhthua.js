/*
 * Hình thửa — một phần của chế độ ẩn "Thửa đất" (chỉ máy đã bật cờ quản trị ?thuadat / ?thongke thấy).
 *
 * Nạp file hình thể thửa đất (ranh thửa + tờ, thửa, mục đích, diện tích, chủ, địa chỉ) xuất từ VBDLIS Desktop và chuyển
 * thành <tên>.json.gz bằng công cụ hinh_thua.py (để ngoài repo; mỗi đỉnh đã đổi VN-2000 → WGS84 bằng functions/converter.py).
 * File CHỈ đọc trên máy đang dùng (nút 📂 trong ô dưới nút "Thửa đất"), lưu nguyên file trong IndexedDB "vn_hinhthua" của
 * trình duyệt đó để lần sau mở là có; không gửi đi đâu, không nằm trong mã nguồn. "Xoá hình thửa khỏi máy này" xoá hẳn.
 *
 * Trên bản đồ (khi nút "Thửa đất" đang bật): ranh thửa màu hồng từ zoom 12, số thửa khi phóng to (≥ 17, nhãn HTML vì bản đồ
 * nền không có font cho lớp chữ), bấm vào thửa → thông tin thửa + toạ độ tâm (VN-2000, WGS84) + quy hoạch tại điểm bấm
 * (nếu lớp Quy hoạch đang bật) + 🚗 Chỉ đường / 🔗 Chia sẻ. Sau khi chuyển toạ độ: ô "Thửa đất gần đây" cho biết mỗi điểm
 * nằm trong thửa nào. Ô tìm của chế độ Thửa đất tìm cả trong hình thửa (tên chủ, địa chỉ, mục đích; "46/7" = tờ 46 thửa 7).
 *
 * Định dạng file (pb 1): { loai: "vn_hinhthua", pb, nguon, kt, cot, nhan, thua: [ { a: [giá trị theo cot], t: [vĩ, kinh tâm],
 *   x: [X Bắc, Y Đông tâm VN-2000], g: [ đa giác: [ vòng: [lon0, lat0, dlon1, dlat1, …] số nguyên 1e-7 độ cộng dồn ] ] } ] }
 * Phần thuần (giải mã, điểm trong thửa, tìm) chạy được trong Node để kiểm thử (docs/tests.html).
 *
 * Bảng Excel (nút 📑): chọn 1 hoặc nhiều tệp .xlsx/.csv (vd các trang "Bảng thống kê kết quả rà soát, phân loại thửa đất cấp
 * tỉnh" KH 515) → đọc bằng docs/js/bangtinh.js, tự gộp, tự nhận dòng tiêu đề (nhiều tầng, ô gộp), cột Tờ / Thửa làm khoá,
 * cột "Nhóm 1 / Nhóm 2…" để tô màu, cột tên xã → hộp CHỌN XÃ (gợi ý xã trùng tên xã của file hình thửa và khớp nhiều tờ/thửa
 * nhất) trước khi nhập. Chỉ dòng của xã đã chọn được lưu (IndexedDB "vn_hinhthua", khoá "bang"), ghép vào hình thửa theo
 * tờ/thửa: tô màu + bộ lọc nhóm, popup thửa có thêm các cột của bảng, ô tìm tìm cả giá trị trong bảng ("nhóm 2", số GCN…).
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  const boDau = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

  // ======================================================================= phần thuần
  // vòng mã hoá cộng dồn → [[lon, lat], …] khép kín
  function giaiVong(flat) {
    const out = [];
    let x = 0, y = 0;
    for (let k = 0; k + 1 < flat.length; k += 2) { x += flat[k]; y += flat[k + 1]; out.push([x / 1e7, y / 1e7]); }
    if (out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) out.push(out[0].slice());
    return out;
  }
  const cot = (dl, ten) => dl.cot.indexOf(ten);
  // file đã đọc (JSON) → { nguon, cot, nhan, thua: [{ a, t, x, g: [[[lon,lat]…]…], bb, tim }] }
  function giaiMa(dl) {
    if (!dl || dl.loai !== "vn_hinhthua" || !Array.isArray(dl.thua)) throw new Error("Không phải file hình thửa của ứng dụng (file .json.gz do hinh_thua.py tạo)");
    const iTo = cot(dl, "soHieuToBanDo"), iTh = cot(dl, "soThuTuThua");
    // tô màu theo một cột (vd phanLoai: Nhóm 1 / Nhóm 2 của bảng phân loại KH 515): nh = 1…n theo toMau.nhom, 0 = giá trị khác / trống
    const tm = dl.toMau && cot(dl, dl.toMau.cot) >= 0 && Array.isArray(dl.toMau.nhom) ? dl.toMau : null, jm = tm ? cot(dl, tm.cot) : -1;
    const thua = dl.thua.map((t) => {
      const g = t.g.map((p) => p.map(giaiVong));
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of g) for (const [lon, lat] of p[0]) {
        if (lon < bb[0]) bb[0] = lon; if (lat < bb[1]) bb[1] = lat; if (lon > bb[2]) bb[2] = lon; if (lat > bb[3]) bb[3] = lat;
      }
      const to = iTo >= 0 ? t.a[iTo] : "", th = iTh >= 0 ? t.a[iTh] : "";
      const nh = tm ? tm.nhom.findIndex((n) => n.gt === String(t.a[jm] == null ? "" : t.a[jm]).trim()) + 1 : 0;
      return { a: t.a, t: t.t, x: t.x, g, bb, nh, tim: " " + boDau(`${to}/${th} to ${to} thua ${th} ${t.a.join(" ")}`) + " " };
    });
    // xã của file: trường xa {ma, ten}, hoặc đọc từ nguồn "… xã Hướng Phùng (mã 19441) …", hoặc cột maXa
    const mx = /x[ãa]\s+(.+?)\s*\((?:mã\s*)?(\d{4,6})\)/i.exec(String(dl.nguon || "").normalize("NFC")), jx = cot(dl, "maXa");
    const xa = dl.xa && dl.xa.ten ? { ma: String(dl.xa.ma || ""), ten: String(dl.xa.ten) } : mx ? { ma: mx[2], ten: mx[1].trim() }
      : jx >= 0 && dl.thua[0] ? { ma: String(dl.thua[0].a[jx]), ten: "" } : null;
    return { nguon: dl.nguon || "", kt: dl.kt, cot: dl.cot, nhan: dl.nhan || dl.cot, thua, toMau: tm, xa };
  }
  function trongVong(lon, lat, v) {
    let c = false;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      const [xi, yi] = v[i], [xj, yj] = v[j];
      if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // mọi thửa chứa điểm (trong vỏ, ngoài các lỗ) — dữ liệu VBDLIS có thể có thửa chồng lấn nên có thể > 1 thửa
  function chuaDiemTatCa(thua, lon, lat) {
    const out = [];
    for (let i = 0; i < thua.length; i++) {
      const t = thua[i], b = t.bb;
      if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
      if (t.g.some((p) => trongVong(lon, lat, p[0]) && !p.slice(1).some((h) => trongVong(lon, lat, h)))) out.push(i);
    }
    return out;
  }
  const chuaDiem = (thua, lon, lat) => { const ds = chuaDiemTatCa(thua, lon, lat); return ds.length ? ds[0] : -1; };
  // tìm: mọi từ (bỏ dấu) đều có trong chuỗi tìm của thửa; "46/7" phải khớp nguyên cụm (không lẫn 46/70, 146/7)
  function timThua(thua, q) {
    const tu = boDau(q).trim().replace(/(^|\s)nhom\s+(\d+)(?=\s|$)/g, "$1nhom_$2").split(/\s+/).filter(Boolean)
      .map((w) => (/^\d+\/\d+$/.test(w) ? ` ${w} ` : /^nhom_\d+$/.test(w) ? ` ${w.replace("_", " ")} ` : w)), out = [];
    if (!tu.length) return out;
    thua.forEach((t, i) => { if (tu.every((w) => t.tim.includes(w))) out.push(i); });
    return out;
  }
  // ======================================================================= bảng Excel → hình thửa (phần thuần)
  const chuan = (s) => boDau(s).replace(/[^a-z0-9]+/g, " ").trim();
  const chuCot = (n) => { let s = ""; n += 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const laTo = (s) => /(^| )to( |$)/.test(s) && !/(^| )thua( |$)/.test(s);
  const laThua = (s) => /(^| )thua( |$)/.test(s) && !/(^| )to( |$)|dinh danh|dien tich|muc dich|loai dat|ma thua/.test(s);
  const diemThua = (s) => (/thu tu thua|so thua|^thua( dat)?( so)?$/.test(s) ? 2 : 1);
  // khoá tờ/thửa: "046" = "46" = "46.0"
  const khoaGt = (v) => { const s = String(v == null ? "" : v).trim(); return /^\d+(\.0+)?$/.test(s) ? String(parseInt(s, 10)) : boDau(s).replace(/\s+/g, ""); };
  const laKhoa = (v) => /^\d+[a-z]?$/.test(khoaGt(v));
  const MAU_ROI = /^\[[^\]]*\]$/;          // ô mẫu chưa điền, vd "[MaDoiTuong]"
  const LA_DAU = /^[xX✓✔√]$/;             // cột đánh dấu tiêu chí
  const tenXa = (s) => chuan(s).replace(/^(xa|phuong|thi tran|dac khu)\s+/, "");
  const khoaThua = (t, iTo, iTh) => khoaGt(t.a[iTo]) + "/" + khoaGt(t.a[iTh]);

  // một trang tính (VN.docBangTinh) → { tieuDe, cot: [{chu, ten, cha}], dong: [[…]], k: {to, thua} }
  function nhanDienBang(trang) {
    const hang = trang.hang || [], N = Math.min(hang.length, 40), dau = [];
    for (let r = 0; r < N; r++) dau.push(Array.from(hang[r] || [], (v) => (v == null ? "" : v)));
    for (const [r0, c0, r1, c1] of trang.gop || []) {          // ô gộp ở phần tiêu đề: điền giá trị cho cả vùng
      if (r0 >= N) continue;
      const v = (hang[r0] || [])[c0] || "";
      for (let r = r0; r <= Math.min(r1, N - 1); r++) for (let c = c0; c <= c1; c++) if (r !== r0 || c !== c0) dau[r][c] = v;
    }
    let hk = -1, kTo = -1, kTh = -1;
    for (let r = 0; r < N && hk < 0; r++) {
      const d = Array.from(dau[r], (v) => chuan(v == null ? "" : v)), to = d.findIndex(laTo);
      if (to < 0) continue;
      let tot = -Infinity, best = -1;
      d.forEach((s, c) => { if (c === to || !laThua(s)) return; const dd = diemThua(s) * 1000 - Math.abs(c - to); if (dd > tot) { tot = dd; best = c; } });
      if (best >= 0) { hk = r; kTo = to; kTh = best; }
    }
    if (hk < 0) throw new Error(`trang “${trang.ten}” không có cột Tờ bản đồ và cột Thửa (tìm trong 40 dòng đầu)`);
    let h0 = hk;                                               // khối tiêu đề nhiều tầng phía trên dòng khoá
    while (h0 > 0 && hk - h0 < 3) {
      const s = new Set(dau[h0 - 1].map((v) => String(v == null ? "" : v).trim()).filter(Boolean));
      if (s.size < 2) break;
      h0--;
    }
    let rong = 0;
    for (let r = h0; r < hang.length; r++) rong = Math.max(rong, (r < N ? dau[r] : hang[r] || []).length);
    const tieuDe = [...new Set(dau.slice(0, h0).flatMap((d) => d.map((v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim()).filter(Boolean)))].join(" ").slice(0, 240);
    const cot = [];
    for (let c = 0; c < rong; c++) {
      const ds = [];
      for (let r = h0; r <= hk; r++) { const v = String(dau[r][c] == null ? "" : dau[r][c]).replace(/\s+/g, " ").trim(); if (v && ds[ds.length - 1] !== v) ds.push(v); }
      cot.push({ chu: chuCot(c), ten: ds[ds.length - 1] || `Cột ${chuCot(c)}`, cha: ds.length > 1 ? ds[ds.length - 2] : "" });
    }
    const dong = [];
    for (let r = hk + 1; r < hang.length; r++) {
      const d = hang[r];
      if (!d || !laKhoa(d[kTo]) || !laKhoa(d[kTh])) continue;   // bỏ dòng trống, dòng cộng, dòng ghi chú
      const o = new Array(rong);
      for (let c = 0; c < rong; c++) { const v = d[c] == null ? "" : String(d[c]).replace(/\s+/g, " ").trim(); o[c] = MAU_ROI.test(v) ? "" : v; }
      dong.push(o);
    }
    if (!dong.length) throw new Error(`trang “${trang.ten}” có tiêu đề Tờ/Thửa nhưng không có dòng dữ liệu`);
    return { tieuDe, cot, dong, k: { to: kTo, thua: kTh } };
  }
  // thống kê từng cột + tự chọn cột tô màu (giá trị "Nhóm 1", "Nhóm 2"…), cột tên xã, cột STT
  function thongKeBang(b) {
    const k = b.k;
    b.cot.forEach((c, j) => {
      const s = new Map();
      let co = 0, dau = true, nhom = 0;
      for (const d of b.dong) {
        const v = d[j];
        if (!v) continue;
        co++;
        if (s.size <= 60 || s.has(v)) s.set(v, (s.get(v) || 0) + 1);
        if (dau && !LA_DAU.test(v)) dau = false;
        if (/^nhom ?\d+$/.test(chuan(v))) nhom++;
      }
      Object.assign(c, { co, khac: s.size, dau: co > 0 && dau, nhom });
    });
    const ung = (j) => j !== k.to && j !== k.thua;
    let nh = -1, tot = 0;
    b.cot.forEach((c, j) => { if (ung(j) && c.nhom > tot && c.nhom >= 0.3 * c.co) { tot = c.nhom; nh = j; } });
    if (nh < 0) nh = b.cot.findIndex((c, j) => ung(j) && /phan loai|(^| )nhom( |$)/.test(chuan(c.ten)) && c.khac >= 1 && c.khac <= 12);
    k.nhom = nh;
    k.xa = b.cot.findIndex((c, j) => ung(j) && !c.dau && c.khac >= 1 && c.khac <= 60 && /(^| )xa( |$)|don vi hanh chinh|(^| )phuong( |$)|thi tran/.test(chuan(c.ten)));
    k.stt = b.cot.findIndex((c) => ["stt", "tt", "so tt"].includes(chuan(c.ten)));
    return b;
  }
  // nhiều tệp (các trang xuất từ phần mềm) → một bảng; các tệp phải cùng cột
  function gopBang(ds) {
    if (!ds.length) throw new Error("Chưa chọn tệp");
    const a = ds[0].bang, ky = (b) => b.cot.map((c) => c.ten).join("|") + "#" + b.k.to + "," + b.k.thua;
    for (const x of ds.slice(1)) if (ky(x.bang) !== ky(a)) throw new Error(`Tệp “${x.tep}” có các cột khác tệp “${ds[0].tep}” — không gộp được`);
    return thongKeBang({ tieuDe: a.tieuDe, cot: a.cot.map((c) => ({ chu: c.chu, ten: c.ten, cha: c.cha })), dong: [].concat(...ds.map((x) => x.bang.dong)), k: { ...a.k }, tep: ds.map((x) => x.tep) });
  }
  // từng xã trong bảng: số dòng, số hình thửa khớp tờ/thửa; xã trùng tên xã của file hình thửa (hoặc khớp nhiều nhất) → gợi ý
  function goiYXa(b, thua, cotHt, xaHt) {
    const iTo = cotHt ? cotHt.indexOf("soHieuToBanDo") : -1, iTh = cotHt ? cotHt.indexOf("soThuTuThua") : -1, coHinh = new Set();
    if (thua && iTo >= 0 && iTh >= 0) for (const t of thua) coHinh.add(khoaThua(t, iTo, iTh));
    const theo = new Map();
    for (const d of b.dong) {
      const x = b.k.xa >= 0 ? d[b.k.xa] : "";
      let o = theo.get(x);
      if (!o) theo.set(x, (o = { gt: x, dong: 0, khop: 0, khoa: new Set() }));
      o.dong++;
      const kh = khoaGt(d[b.k.to]) + "/" + khoaGt(d[b.k.thua]);
      if (coHinh.has(kh)) { o.khop++; o.khoa.add(kh); }
    }
    const ten = xaHt && xaHt.ten ? tenXa(xaHt.ten) : "";
    const ds = [...theo.values()].map((o) => ({ gt: o.gt, dong: o.dong, khop: o.khop, thua: o.khoa.size, trungTen: !!ten && !!o.gt && tenXa(o.gt) === ten }));
    ds.sort((x, y) => (y.trungTen - x.trungTen) || (y.thua - x.thua) || (y.dong - x.dong) || x.gt.localeCompare(y.gt, "vi"));
    ds.forEach((o, i) => { o.goiY = i === 0; });
    return ds;
  }
  // chỉ giữ dòng của một xã ("" = bảng không có cột xã → giữ hết)
  function locXa(b, gt) {
    const dong = b.k.xa >= 0 && gt ? b.dong.filter((d) => d[b.k.xa] === gt) : b.dong.slice();
    return thongKeBang({ tieuDe: b.tieuDe, cot: b.cot.map((c) => ({ chu: c.chu, ten: c.ten, cha: c.cha })), dong, k: { ...b.k }, tep: b.tep, xa: gt || "" });
  }
  const MAU_NHOM = ["#2b9348", "#d00000", "#f48c06", "#3a86ff", "#8338ec", "#ff006e", "#6a994e", "#bc6c25", "#118ab2", "#b5179e", "#06d6a0", "#7f5539"];
  // ghép bảng vào hình thửa theo tờ/thửa → { bp: [chỉ số dòng bảng | null theo thửa], nh: [nhóm 1…n | 0], toMau, thieu: [dòng bảng không có hình], khop }
  function ghepBang(thua, cotHt, b) {
    const iTo = cotHt.indexOf("soHieuToBanDo"), iTh = cotHt.indexOf("soThuTuThua"), k = b.k, theo = new Map();
    b.dong.forEach((d, r) => { const kh = khoaGt(d[k.to]) + "/" + khoaGt(d[k.thua]), l = theo.get(kh); if (l) l.push(r); else theo.set(kh, [r]); });
    let toMau = null, gtN = [];
    if (k.nhom >= 0 && b.cot[k.nhom]) {
      const s = new Set();
      for (const d of b.dong) if (d[k.nhom]) s.add(d[k.nhom]);
      gtN = [...s].sort((x, y) => x.localeCompare(y, "vi", { numeric: true })).slice(0, MAU_NHOM.length);
      toMau = { cot: b.cot[k.nhom].chu, ten: b.cot[k.nhom].ten, nhom: gtN.map((gt, j) => ({ gt, mau: MAU_NHOM[j] })),
        khac: { ten: "Không có trong bảng Excel / ô trống", mau: "#9e9e9e" } };
    }
    const bp = new Array(thua.length).fill(null), nh = new Array(thua.length).fill(0), dung = new Set();
    let khop = 0;
    if (iTo >= 0 && iTh >= 0) thua.forEach((t, i) => {
      const kh = khoaThua(t, iTo, iTh), l = theo.get(kh);
      if (!l) return;
      khop++; dung.add(kh); bp[i] = l;
      if (toMau) for (const r of l) nh[i] = Math.max(nh[i], gtN.indexOf(b.dong[r][k.nhom]) + 1);   // trùng tờ/thửa khác nhóm → nhóm sau (Nhóm 2)
    });
    const thieu = [...theo.keys()].filter((kh) => !dung.has(kh)).sort((x, y) => x.localeCompare(y, "en", { numeric: true }))
      .map((kh) => ({ khoa: kh, nhom: k.nhom >= 0 ? [...new Set(theo.get(kh).map((r) => b.dong[r][k.nhom]).filter(Boolean))].join("; ") : "" }));
    return { bp, nh, toMau, thieu, khop, soKhoa: theo.size };
  }

  Object.assign(VN, { htGiaiVong: giaiVong, htGiaiMa: giaiMa, htChuaDiem: chuaDiem, htChuaTatCa: chuaDiemTatCa, htTim: timThua,
    htBangNhanDien: nhanDienBang, htBangGop: gopBang, htBangGoiYXa: goiYXa, htBangLocXa: locXa, htBangGhep: ghepBang, htTenXa: tenXa });

  if (typeof document === "undefined") return;

  // ======================================================================= giao diện
  // dl: hình thửa; bang: bảng Excel đã nhập (một xã); gh: kết quả ghép; tm: cách tô màu đang dùng; cho: bảng vừa đọc, chờ chọn xã
  const H = { map: null, h: null, dl: null, ten: "", luc: 0, hien: true, nhan: new Map(), popup: null, loc: null, an: new Set(), bang: null, gh: null, tm: null, cho: null };
  try { H.an = new Set(JSON.parse(localStorage.getItem("vn_ht_an") || "[]")); } catch (_) { /* bỏ qua */ }
  const $ = (id) => document.getElementById(id);
  const laQuanTri = () => { try { return localStorage.getItem("vn_tk_admin") === "1"; } catch (_) { return false; } };
  const so = () => (H.dl ? H.dl.thua.length : 0);
  const gt = (t, ten) => { const j = H.dl.cot.indexOf(ten); return j >= 0 && t.a[j] != null ? t.a[j] : ""; };
  const tieuDe = (t) => `Tờ ${gt(t, "soHieuToBanDo") || "?"} · Thửa ${gt(t, "soThuTuThua") || "?"}`;
  const soVi = (n) => Number(n || 0).toLocaleString("vi-VN");
  const nhomCua = (t) => (H.tm ? (t.nhH ? H.tm.nhom[t.nhH - 1] : { gt: (H.tm.khac && H.tm.khac.ten) || "Khác", mau: (H.tm.khac && H.tm.khac.mau) || "#9e9e9e" }) : null);
  const tenNhom = (t) => (H.tm && t.nhH ? H.tm.nhom[t.nhH - 1].gt : "");

  // ghép bảng Excel (nếu có) vào hình thửa: nhóm tô màu, chuỗi tìm có thêm giá trị trong bảng
  function apGhep() {
    H.gh = H.dl && H.bang ? ghepBang(H.dl.thua, H.dl.cot, H.bang) : null;
    H.tm = (H.gh && H.gh.toMau) || (H.dl && H.dl.toMau) || null;
    if (!H.dl) return;
    const b = H.bang, cotTim = b ? b.cot.map((c, j) => j).filter((j) => !b.cot[j].dau && j !== b.k.stt) : [];
    H.dl.thua.forEach((t, i) => {
      if (t.tim0 == null) t.tim0 = t.tim;
      t.nhH = H.gh && H.gh.toMau ? H.gh.nh[i] : t.nh;
      const l = H.gh && H.gh.bp[i];
      t.tim = l ? t.tim0 + l.map((r) => cotTim.map((j) => boDau(b.dong[r][j])).filter(Boolean).join(" ")).join(" ") + " " : t.tim0;
    });
  }

  // ---- lưu file trên máy (IndexedDB "vn_hinhthua", giữ nguyên file nén ~ vài MB)
  function moDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("vn_hinhthua", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function dbLam(che, fn) {
    const db = await moDb();
    try {
      return await new Promise((res, rej) => {
        const t = db.transaction("kv", che), q = fn(t.objectStore("kv"));
        t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
      });
    } finally { db.close(); }
  }
  const dbXoa = () => new Promise((res) => { const r = indexedDB.deleteDatabase("vn_hinhthua"); r.onsuccess = r.onerror = r.onblocked = () => res(); });

  async function docFile(buf) {
    const u8 = new Uint8Array(buf);
    let text;
    if (u8[0] === 0x1f && u8[1] === 0x8b) {
      const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
      text = await new Response(s).text();
    } else text = new TextDecoder().decode(u8);
    let dl;
    try { dl = JSON.parse(text); } catch (_) { throw new Error("File không đọc được (không phải JSON / JSON nén gzip)"); }
    return giaiMa(dl);
  }

  // ---- bản đồ
  function geojson(ds) {
    return { type: "FeatureCollection", features: ds.map((i) => { const t = H.dl.thua[i];
      return { type: "Feature", properties: { i, nh: (t.nhH == null ? t.nh : t.nhH) || 0 }, geometry: t.g.length === 1 ? { type: "Polygon", coordinates: t.g[0] } : { type: "MultiPolygon", coordinates: t.g } }; }) };
  }
  const tatCa = () => H.dl.thua.map((_, i) => i);
  function bo(id) { const m = H.map; if (m.getLayer(id)) m.removeLayer(id); }
  // lamMoi: cách tô màu đổi (vừa nhập / xoá bảng Excel, đổi cột tô màu) → vẽ lại lớp từ đầu
  function veLop(lamMoi) {
    const map = H.map; if (!map || !map.getSource) return;
    const co = H.hien && so() > 0;
    if (!co || lamMoi) {
      ["ht-loc-vien", "ht-loc", "ht-line", "ht-fill"].forEach(bo);
      for (const s of ["ht", "ht-loc"]) if (map.getSource(s)) map.removeSource(s);
    }
    if (!co) { veNhan(); return; }
    if (!map.getSource("ht")) {
      map.addSource("ht", { type: "geojson", data: geojson(tatCa()), attribution: "Hình thửa: VBDLIS (file nạp trên máy này)" });
      const truoc = map.getLayer("parcel-fill") ? "parcel-fill" : undefined;   // dưới thửa vừa chuyển đổi và chấm thửa AppSheet
      const tm = H.tm;
      // có cột tô màu: nền + viền theo nhóm; không có: nền gần trong suốt, viền hồng
      const mau = tm ? ["match", ["get", "nh"], ...tm.nhom.flatMap((n, k) => [k + 1, n.mau]), (tm.khac && tm.khac.mau) || "#9e9e9e"] : null;
      map.addLayer({ id: "ht-fill", type: "fill", source: "ht", minzoom: 12,
        paint: { "fill-color": mau || "#ffffff", "fill-opacity": tm ? ["interpolate", ["linear"], ["zoom"], 12, 0.45, 17, 0.32] : ["interpolate", ["linear"], ["zoom"], 12, 0.02, 17, 0.08] } }, truoc);
      map.addLayer({ id: "ht-line", type: "line", source: "ht", minzoom: 12,
        paint: { "line-color": mau || "#ff006e", "line-opacity": 0.9, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.4, 16, 1.2, 19, 2.4] } }, truoc);
    } else map.getSource("ht").setData(geojson(tatCa()));
    locNhom(); veLoc(); veNhan();
  }
  // bộ lọc nhóm: chỉ hiện các nhóm đang tích (nh trong H.an bị ẩn)
  function locNhom() {
    const map = H.map; if (!map || !map.getLayer || !map.getLayer("ht-fill")) return;
    const an = [...H.an];
    const f = H.dl && H.tm && an.length ? ["!", ["in", ["get", "nh"], ["literal", an]]] : null;
    for (const id of ["ht-fill", "ht-line"]) if (map.setFilter) map.setFilter(id, f);
  }
  function veNhom() {
    const hop = $("ht-nhom"); if (!hop) return;
    const tm = H.dl && H.tm;
    if (!tm || !H.hien) { hop.hidden = true; hop.innerHTML = ""; return; }
    const dem = new Map();
    for (const t of H.dl.thua) dem.set(t.nhH, (dem.get(t.nhH) || 0) + 1);
    const e = H.h.escapeHtml;
    const dong = (nh, ten, mau) => `<label class="ht-nh"><input type="checkbox" data-nh="${nh}"${H.an.has(nh) ? "" : " checked"}>` +
      `<span class="sw" style="background:${e(mau)}"></span>${e(ten)} <small class="muted">(${(dem.get(nh) || 0).toLocaleString("vi-VN")})</small></label>`;
    hop.innerHTML = `<div class="ht-nh-dau" title="${e(tm.nguon || (H.bang ? "Bảng Excel: " + H.bang.ten : ""))}">Tô màu: ${e(tm.ten || tm.cot)}</div>` +
      tm.nhom.map((n, k) => dong(k + 1, n.gt, n.mau)).join("") +
      (dem.get(0) ? dong(0, (tm.khac && tm.khac.ten) || "Khác", (tm.khac && tm.khac.mau) || "#9e9e9e") : "");
    hop.hidden = false;
  }
  // thửa khớp tìm kiếm: viền đỏ đậm
  function veLoc() {
    const map = H.map; if (!map || !map.getSource) return;
    const co = H.hien && so() > 0 && H.loc && H.loc.length;
    if (!co) { ["ht-loc-vien", "ht-loc"].forEach(bo); if (map.getSource("ht-loc")) map.removeSource("ht-loc"); return; }
    const data = geojson(H.loc);
    if (map.getSource("ht-loc")) map.getSource("ht-loc").setData(data);
    else {
      map.addSource("ht-loc", { type: "geojson", data });
      const truoc = map.getLayer("parcel-fill") ? "parcel-fill" : undefined;
      map.addLayer({ id: "ht-loc", type: "fill", source: "ht-loc", paint: { "fill-color": "#ff006e", "fill-opacity": 0.25 } }, truoc);
      map.addLayer({ id: "ht-loc-vien", type: "line", source: "ht-loc", paint: { "line-color": "#d00000", "line-width": 3 } }, truoc);
    }
  }
  // số thửa trên các thửa đang thấy (zoom ≥ 17)
  function veNhan() {
    const map = H.map, moi = new Map();
    if (map && map.getLayer && map.getLayer("ht-fill") && map.getZoom() >= 17) {
      let fs = [];
      try { fs = map.queryRenderedFeatures({ layers: ["ht-fill"] }); } catch (_) { fs = []; }
      for (const f of fs) {
        const i = f.properties.i;
        if (moi.has(i)) continue;
        if (moi.size >= 300) break;
        const t = H.dl.thua[i];
        let mk = H.nhan.get(i);
        if (!mk) {
          const el = document.createElement("div"); el.className = "ht-so";
          el.textContent = gt(t, "soThuTuThua");
          mk = new root.maplibregl.Marker({ element: el }).setLngLat([t.t[1], t.t[0]]).addTo(map);
        }
        moi.set(i, mk);
      }
    }
    for (const [i, mk] of H.nhan) if (!moi.has(i)) mk.remove();
    H.nhan = moi;
  }

  const chiDuong = (t) => `https://www.google.com/maps/dir/?api=1&destination=${t.t[0].toFixed(7)},${t.t[1].toFixed(7)}&dir_action=navigate`;
  const gio = (t) => t ? new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "";
  function popupHtml(i, qh, khac) {
    const t = H.dl.thua[i], e = H.h.escapeHtml, f = H.h.fmt;
    const dong = H.dl.cot.map((c, j) => [H.dl.nhan[j] || c, t.a[j]]).filter(([, v]) => v !== "" && v != null)
      .map(([n, v]) => `<tr><th>${e(n)}</th><td>${e(typeof v === "number" && /Diện tích/.test(n) ? f(v, 2) : String(v))}</td></tr>`).join("");
    const kt = H.dl.kt ? `KTT ${e(String(H.dl.kt))}°` : "VN-2000";
    const nhom = nhomCua(t);
    return `<div class="td-pop ht-pop"><b>📐 ${e(tieuDe(t))}</b>` +
      (nhom ? ` <span class="ht-the" style="background:${e(nhom.mau)}">${e(nhom.gt)}</span>` : "") +
      `<div class="muted">${e([gt(t, "mucDichSuDung"), gt(t, "dienTich") !== "" ? f(gt(t, "dienTich"), 2) + " m²" : ""].filter(Boolean).join(" · "))}</div>` +
      `<table>${dong}` +
      `<tr><th>Tâm thửa VN-2000 (${kt})</th><td>X = ${f(t.x[0], 2)}<br>Y = ${f(t.x[1], 2)}</td></tr>` +
      `<tr><th>Tâm thửa WGS84</th><td>${t.t[0].toFixed(7)}, ${t.t[1].toFixed(7)}</td></tr>` +
      (qh ? `<tr><th>Quy hoạch tại điểm bấm</th><td>${e(qh)}</td></tr>` : "") + bangHtml(i) + `</table>` +
      (khac && khac.length ? `<div class="gd-canh">⚠ Chồng lấn: điểm bấm còn nằm trong ${khac.map((k) =>
        `<button type="button" class="ht-mo" data-ht-mo="${k}">${e(tieuDe(H.dl.thua[k]))}</button>`).join(", ")} — dữ liệu VBDLIS cần rà soát.</div>` : "") +
      `<small class="muted">Nguồn: ${e(H.dl.nguon || "file hình thửa")} — file nạp trên máy này lúc ${e(gio(H.luc))}. Tâm thửa: điểm trong thửa xa ranh nhất.` +
      (H.bang ? ` Bảng Excel: ${e(H.bang.tieuDe || H.bang.ten)}${H.bang.xa ? " — " + e(H.bang.xa) : ""} (tệp “${e(H.bang.ten)}”, nhập lúc ${e(gio(H.bang.luc))}).` : "") + `</small>` +
      `<div class="td-pop-nut"><a href="${e(chiDuong(t))}" target="_blank" rel="noopener" title="Mở Google Maps chỉ đường tới tâm thửa">🚗 Chỉ đường</a>` +
      (VN.chiaSeViTri ? `<button type="button" data-ht-share="${i}" title="Gửi vị trí thửa (Zalo, tin nhắn…) — người nhận bấm là Google Maps chỉ đường">🔗 Chia sẻ</button>` : "") +
      `</div></div>`;
  }
  // các cột của bảng Excel cho thửa i (cột đánh dấu "X" cùng nhóm tiêu chí gộp thành một dòng ✓)
  function bangHtml(i) {
    if (!H.bang || !H.gh) return "";
    const e = H.h.escapeHtml, l = H.gh.bp[i];
    if (!l) return `<tr><th colspan="2" class="hb-dau">📑 Không có trong bảng Excel đã nhập</th></tr>`;
    const b = H.bang, k = b.k, gtc = (j) => [...new Set(l.map((r) => b.dong[r][j]).filter(Boolean))].join("; ");
    let html = `<tr><th colspan="2" class="hb-dau">📑 Bảng Excel${l.length > 1 ? ` — ${l.length} dòng trùng tờ/thửa` : ""}</th></tr>`, cha = null, dau = [];
    const xa = () => { if (dau.length) html += `<tr><th>${e(cha)}</th><td>${dau.map((x) => "✓ " + e(x)).join("<br>")}</td></tr>`; dau = []; };
    b.cot.forEach((c, j) => {
      if (j === k.to || j === k.thua || j === k.stt || (j === k.xa && b.xa)) return;   // xã đã ghi ở phần nguồn
      const v = gtc(j);
      if (c.dau && c.cha) { if (c.cha !== cha) { xa(); cha = c.cha; } if (v) dau.push(c.ten); return; }
      xa(); cha = null;
      if (v) html += `<tr><th>${e(c.ten)}</th><td>${e(c.dau ? "✓" : v)}</td></tr>`;
    });
    xa();
    return html;
  }
  function moThua(i, bay, lngLat, qh, khac) {
    const t = H.dl && H.dl.thua[i]; if (!t || !H.map) return;
    if (bay) {
      const b = t.bb;
      H.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, maxZoom: 19, duration: 700 });
    }
    if (H.popup) H.popup.remove();
    H.popup = new root.maplibregl.Popup({ offset: 6, maxWidth: "360px" }).setLngLat(lngLat || [t.t[1], t.t[0]]).setHTML(popupHtml(i, qh, khac)).addTo(H.map);
    const el = H.popup.getElement && H.popup.getElement();
    if (el) el.addEventListener("click", (ev) => {
      const m = ev.target.closest("[data-ht-mo]");
      if (m) { const k = Number(m.dataset.htMo); moThua(k, false, lngLat, qh, [i, ...(khac || [])].filter((x) => x !== k)); return; }
      const c = ev.target.closest("[data-ht-share]");
      if (c && VN.chiaSeViTri) VN.chiaSeViTri(`Thửa đất: ${tieuDe(t)}`, t.t[0], t.t[1],
        [gt(t, "mucDichSuDung"), gt(t, "dienTich") !== "" ? H.h.fmt(gt(t, "dienTich"), 2) + " m²" : ""].filter(Boolean).join(" · "));
    });
  }
  // điểm bấm có trúng thửa không (app.js dùng để không mở thêm ô quy hoạch chồng lên ô thửa)
  function taiDiem(point) {
    const map = H.map;
    if (!map || !map.getLayer || !map.getLayer("ht-fill")) return false;
    try { return map.queryRenderedFeatures(point, { layers: ["ht-fill"] }).length > 0; } catch (_) { return false; }
  }
  function quyHoachTai(point) {
    const map = H.map;
    if (!map.getLayer("qh-fill") || map.getLayoutProperty("qh-fill", "visibility") === "none") return "";
    let fs = [];
    try { fs = map.queryRenderedFeatures(point, { layers: ["qh-fill"] }); } catch (_) { return ""; }
    const f = fs.sort((a, b) => (a.properties.dien_tich ?? Infinity) - (b.properties.dien_tich ?? Infinity))[0];
    if (!f) return "";
    const p = f.properties;
    return [p.ten_dat || "Chưa xác định loại đất", p.ma_dat ? `(${p.ma_dat})` : ""].filter(Boolean).join(" ") + " — QHSDĐ đến 2030 Hướng Hóa";
  }

  // ---- ô "Thửa đất gần đây": mỗi điểm vừa chuyển nằm trong thửa nào
  function ganHtml(rows) {
    if (!H.dl || !H.hien || !rows || !rows.length) return "";
    const e = H.h.escapeHtml, out = [];
    rows.slice(0, 12).forEach((r) => {
      const ds = chuaDiemTatCa(H.dl.thua, r.lon, r.lat);
      ds.forEach((i) => out.push(`<li data-ht="${i}"><span class="sw ht-sw"></span><div><b>${e(r.name)}</b> → ${e(tieuDe(H.dl.thua[i]))}` +
        (ds.length > 1 ? ` <small class="gd-canh">⚠ chồng lấn ${ds.length} thửa</small>` : "") +
        `<div class="muted">${e([tenNhom(H.dl.thua[i]), gt(H.dl.thua[i], "mucDichSuDung"), gt(H.dl.thua[i], "tenChu")].filter(Boolean).join(" · "))}</div></div></li>`));
    });
    if (!out.length) return `<div class="ht-gan muted">📐 Các điểm không nằm trong thửa nào của file hình thửa đã nạp.</div>`;
    return `<div class="ht-gan"><strong>📐 Điểm nằm trong thửa</strong> <small class="muted">(hình thửa VBDLIS)</small><ul class="gd-list td-list">${out.join("")}</ul>` +
      (rows.length > 12 ? `<small class="muted">Chỉ xét 12 điểm đầu.</small>` : "") + `</div>`;
  }

  // ---- tìm (gọi từ ô tìm của chế độ Thửa đất, docs/js/thuadat.js)
  const SO_DS = 30;
  function tim(q, bayNeuRieng) {
    if (!H.dl || String(q).trim().length < 2) { if (H.loc) { H.loc = null; veLoc(); } return ""; }
    const ds = timThua(H.dl.thua, q);
    H.loc = ds; veLoc();
    if (bayNeuRieng && ds.length) {
      if (ds.length === 1) moThua(ds[0], true);
      else {
        let w = 180, s = 90, ea = -180, n = -90;
        for (const i of ds) { const b = H.dl.thua[i].bb; w = Math.min(w, b[0]); s = Math.min(s, b[1]); ea = Math.max(ea, b[2]); n = Math.max(n, b[3]); }
        H.map.fitBounds([[w, s], [ea, n]], { padding: 60, maxZoom: 18, duration: 800 });
      }
    }
    if (!ds.length) return "";
    const e = H.h.escapeHtml;
    return `<div class="td-kq-dau"><span>📐 Hình thửa: <b>${ds.length.toLocaleString("vi-VN")}</b> thửa khớp (viền đỏ)</span></div>` +
      `<ul class="td-list">${ds.slice(0, SO_DS).map((i) => { const t = H.dl.thua[i];
        return `<li data-ht="${i}"><b>${e(tieuDe(t))}</b><small>${e([tenNhom(t), gt(t, "tenChu"), gt(t, "mucDichSuDung")].filter(Boolean).join(" · "))}</small></li>`; }).join("")}</ul>` +
      (ds.length > SO_DS ? `<small class="muted">và ${(ds.length - SO_DS).toLocaleString("vi-VN")} thửa khác (viền đỏ trên bản đồ).</small>` : "");
  }

  // ---- giao diện trong ô dưới nút "Thửa đất"
  function giaoDien(dang) {
    const tt = $("ht-tt"); if (!tt) return;
    if (dang) tt.textContent = dang;
    else if (so()) { tt.textContent = `📐 ${so().toLocaleString("vi-VN")} hình thửa`; tt.title = `${H.dl.nguon} · file “${H.ten}” nạp lúc ${gio(H.luc)}`; }
    else { tt.textContent = "📐 Chưa nạp hình thửa"; tt.title = "Bấm 📂 chọn file .json.gz (hinh_thua.py tạo từ Shapefile VBDLIS)"; }
    $("ht-xoa").hidden = !so();
    veNhom(); giaoDienBang();
  }
  // dòng 📑 bảng Excel + chi tiết ghép
  function giaoDienBang(dang) {
    const tt = $("hb-tt"), ct = $("hb-ct"); if (!tt) return;
    const b = H.bang, e = H.h.escapeHtml;
    $("hb-xoa").hidden = !b;
    if (dang) { tt.textContent = dang; return; }
    if (!b) {
      tt.textContent = "📑 Chưa nhập bảng Excel";
      tt.title = "Bấm 📑 chọn 1 hoặc nhiều tệp .xlsx (vd các trang bảng phân loại thửa đất KH 515) — ứng dụng tự gộp, tự nhận cột Tờ/Thửa, cột Nhóm; chọn xã trước khi nhập";
      ct.hidden = true; ct.innerHTML = ""; return;
    }
    const khacXa = H.dl && H.dl.xa && H.dl.xa.ten && b.xa && tenXa(b.xa) !== tenXa(H.dl.xa.ten);
    tt.textContent = `📑 ${soVi(b.dong.length)} dòng Excel` + (b.xa ? ` · ${b.xa}` : "") + (khacXa ? " ⚠" : "");
    tt.title = `${b.tieuDe || ""}\nTệp: ${(b.tep || [b.ten]).join(", ")} — nhập lúc ${gio(b.luc)}`;
    const c = (j) => (j >= 0 && b.cot[j] ? `cột ${b.cot[j].chu} “${b.cot[j].ten}”` : "—");
    const chon = b.cot.map((x, j) => [x, j]).filter(([x, j]) => j === b.k.nhom || (j !== b.k.to && j !== b.k.thua && j !== b.k.xa && !x.dau && x.khac >= 2 && x.khac <= 12))
      .map(([x, j]) => `<option value="${j}"${j === b.k.nhom ? " selected" : ""}>${e(x.chu + " · " + x.ten)} (${x.khac})</option>`).join("");
    const gh = H.gh;
    let html = `<summary>Chi tiết ghép bảng</summary>` +
      (khacXa ? `<div class="gd-canh">⚠ Bảng là ${e(b.xa)}, hình thửa đang nạp là xã ${e(H.dl.xa.ten)} — màu tô sẽ sai vị trí. Nhập lại bảng của đúng xã.</div>` : "") +
      `<div>Khoá: tờ = ${e(c(b.k.to))}, thửa = ${e(c(b.k.thua))}</div>` +
      `<label class="hb-chon">Tô màu theo <select id="hb-mau"><option value="-1"${b.k.nhom < 0 ? " selected" : ""}>(không tô theo bảng)</option>${chon}</select></label>`;
    if (!H.dl) html += `<div class="muted">Chưa nạp hình thửa (📂) để ghép.</div>`;
    else if (gh) {
      const khongCo = H.dl.thua.length - gh.khop;
      html += `<div>Khớp <b>${soVi(gh.khop)}</b> / ${soVi(H.dl.thua.length)} hình thửa` + (khongCo ? ` · ${soVi(khongCo)} thửa không có trong bảng (xám)` : "") + `</div>`;
      if (gh.thieu.length) html += `<div class="gd-canh">⚠ ${soVi(gh.thieu.length)} tờ/thửa trong bảng không có hình thửa: ` +
        e(gh.thieu.slice(0, 12).map((x) => x.khoa + (x.nhom ? ` (${x.nhom})` : "")).join(", ")) + (gh.thieu.length > 12 ? ", …" : "") +
        ` <button type="button" id="hb-chep" class="ht-mo" title="Chép danh sách tờ/thửa (dán vào Excel)">Chép</button></div>`;
    }
    html += `<small class="muted">Nguồn: ${e(b.tieuDe || "bảng Excel")} — ${e((b.tep || [b.ten]).join(", "))}, nhập trên máy này lúc ${e(gio(b.luc))}.</small>`;
    const mo = ct.open;
    ct.innerHTML = html; ct.open = mo; ct.hidden = false;
  }
  function apDung(rec) {
    return (async () => {
      if (!rec || !rec.file) { H.dl = null; H.ten = ""; H.luc = 0; }
      else {
        giaoDien("📐 Đang đọc hình thửa…");
        H.dl = await docFile(await rec.file.arrayBuffer()); H.ten = rec.ten || ""; H.luc = rec.luc || 0;
      }
      H.hien = VN.thuaDatHien ? VN.thuaDatHien() : true;
      apGhep(); veLop(true); giaoDien();
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
    })();
  }
  async function nap(file) {
    try {
      giaoDien("📐 Đang đọc file…");
      const buf = await file.arrayBuffer();
      const dl = await docFile(buf);                    // kiểm tra đúng định dạng trước khi lưu
      const rec = { ten: file.name, luc: Date.now(), file: new Blob([buf]) };
      try { await dbLam("readwrite", (s) => s.put(rec, "file")); } catch (_) { H.h.toast("Không lưu được vào máy (trình duyệt hết chỗ / chế độ ẩn danh) — chỉ dùng trong lần mở này"); }
      H.dl = dl; H.ten = rec.ten; H.luc = rec.luc;
      H.hien = true; if (VN.thuaDatBat) VN.thuaDatBat();   // bật nút "Thửa đất" để thấy ngay
      apGhep(); veLop(true); giaoDien();
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const t of dl.thua) { b[0] = Math.min(b[0], t.bb[0]); b[1] = Math.min(b[1], t.bb[1]); b[2] = Math.max(b[2], t.bb[2]); b[3] = Math.max(b[3], t.bb[3]); }
      if (isFinite(b[0])) H.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 40, duration: 800 });
      H.h.toast(`Đã nạp ${so().toLocaleString("vi-VN")} hình thửa — chỉ lưu trên máy này`);
    } catch (err) {
      giaoDien();
      H.h.toast(err && err.message ? err.message : String(err), 7000);
    }
  }

  // ---- bảng Excel: đọc → gộp → CHỌN XÃ (có gợi ý) → nhập
  async function docBang(files) {
    if (!VN.docBangTinh) throw new Error("Thiếu bộ đọc bảng tính (js/bangtinh.js)");
    const ds = [];
    for (const f of files) {
      const trang = await VN.docBangTinh(await f.arrayBuffer(), f.name);
      let bang = null, loi = null;
      for (const tr of trang) { try { bang = nhanDienBang(tr); break; } catch (err) { loi = loi || err; } }
      if (!bang) throw new Error(`${f.name}: ${loi ? loi.message : "không có trang tính nào"}`);
      ds.push({ tep: f.name, bang });
    }
    ds.sort((a, b) => a.tep.localeCompare(b.tep, "vi", { numeric: true }));   // Trang_1, Trang_2, …, Trang_10
    return gopBang(ds);
  }
  async function napBang(files) {
    try {
      giaoDienBang(`📑 Đang đọc ${files.length > 1 ? files.length + " tệp " : ""}Excel…`);
      H.cho = await docBang(files);
      giaoDienBang();
      moChonXa();
    } catch (err) {
      H.cho = null; giaoDienBang();
      H.h.toast(err && err.message ? err.message : String(err), 8000);
    }
  }
  function moChonXa() {
    const b = H.cho, dlg = $("hb-dlg"), e = H.h.escapeHtml; if (!b || !dlg) return;
    const xaHt = H.dl && H.dl.xa, ds = goiYXa(b, H.dl && H.dl.thua, H.dl && H.dl.cot, xaHt);
    H.cho.xaDs = ds;
    const c = (j) => (j >= 0 && b.cot[j] ? `cột ${b.cot[j].chu} “${b.cot[j].ten}”` : "");
    const nhomGt = b.k.nhom >= 0 ? [...new Set(b.dong.map((d) => d[b.k.nhom]).filter(Boolean))].sort((x, y) => x.localeCompare(y, "vi", { numeric: true })) : [];
    $("hb-dlg-nd").innerHTML =
      `<p class="muted small">Tệp: ${e(b.tep.join(", "))}${b.tep.length > 1 ? ` — đã gộp ${b.tep.length} tệp` : ""}, ${soVi(b.dong.length)} dòng.` +
        (b.tieuDe ? `<br>${e(b.tieuDe)}` : "") + `</p>` +
      (H.dl ? `<p>Hình thửa đang nạp: <b>${e(xaHt && xaHt.ten ? "xã " + xaHt.ten : "(không rõ tên xã)")}</b>${xaHt && xaHt.ma ? ` (mã ${e(xaHt.ma)})` : ""} · ${soVi(H.dl.thua.length)} thửa</p>`
        : `<p class="gd-canh">⚠ Chưa nạp hình thửa — nên nạp hình thửa của xã (📂) trước để ứng dụng kiểm tra tờ/thửa khớp và gợi ý đúng xã.</p>`) +
      `<fieldset class="hb-xa"><legend>${b.k.xa >= 0 ? "Chọn xã của bảng sẽ nhập" : "Bảng không có cột tên xã"}</legend>` +
      ds.map((o, i) => `<label class="hb-xa-dong"><input type="radio" name="hb-xa" value="${i}"${o.goiY ? " checked" : ""}>` +
        `<span><b>${e(o.gt || "(toàn bộ bảng)")}</b>${o.goiY && (o.trungTen || o.thua) ? ` <span class="hb-goiy">${o.trungTen ? "Gợi ý — trùng xã hình thửa" : "Gợi ý — khớp nhiều nhất"}</span>` : ""}` +
        `<small>${soVi(o.dong)} dòng${H.dl ? ` · khớp ${soVi(o.thua)} / ${soVi(H.dl.thua.length)} hình thửa (${Math.round((100 * o.khop) / o.dong)}% dòng có hình)` : ""}</small></span></label>`).join("") +
      `</fieldset>` +
      `<p class="muted small">Tự nhận: khoá tờ = ${e(c(b.k.to))}, thửa = ${e(c(b.k.thua))}` +
        (b.k.nhom >= 0 ? `; tô màu theo ${e(c(b.k.nhom))}: ${e(nhomGt.join(", "))}` : "; không thấy cột Nhóm để tô màu (chọn sau trong “Chi tiết ghép bảng”)") +
        (b.k.xa >= 0 ? `; tên xã ở ${e(c(b.k.xa))}` : "") + `. Chỉ dòng của xã đã chọn được lưu, trên máy này.</p>` +
      `<p id="hb-canh" class="gd-canh" hidden></p>`;
    canhXa();
    if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); }
  }
  function xaDangChon() { const r = document.querySelector('#hb-dlg input[name="hb-xa"]:checked'); return r && H.cho ? H.cho.xaDs[Number(r.value)] : null; }
  function canhXa() {
    const o = xaDangChon(), p = $("hb-canh"); if (!p) return;
    const xaHt = H.dl && H.dl.xa, ly = [];
    if (o && H.dl && xaHt && xaHt.ten && o.gt && !o.trungTen) ly.push(`“${o.gt}” khác xã của hình thửa đang nạp (${xaHt.ten}) — thửa sẽ tô màu sai vị trí.`);
    if (o && H.dl && o.dong && o.khop / o.dong < 0.5) ly.push(`Chỉ ${Math.round((100 * o.khop) / o.dong)}% dòng của xã này có hình thửa — kiểm tra lại xã / file hình thửa.`);
    p.textContent = ly.length ? "⚠ " + ly.join(" ") : ""; p.hidden = !ly.length;
  }
  async function nhapBang() {
    const o = xaDangChon(), dlg = $("hb-dlg");
    if (!o || !H.cho) return;
    const b = locXa(H.cho, o.gt), tep = H.cho.tep;
    const rec = { ...b, ten: tep.length > 1 ? `${tep[0]} + ${tep.length - 1} tệp` : tep[0], luc: Date.now(), xaHt: H.dl && H.dl.xa ? H.dl.xa.ten : "" };
    if (dlg.open) dlg.close();
    H.cho = null;
    try { await dbLam("readwrite", (s) => s.put(rec, "bang")); } catch (_) { H.h.toast("Không lưu được vào máy (trình duyệt hết chỗ / chế độ ẩn danh) — chỉ dùng trong lần mở này"); }
    H.bang = rec; H.an.clear();
    try { localStorage.removeItem("vn_ht_an"); } catch (_) { /* bỏ qua */ }
    apGhep(); veLop(true); giaoDien();
    if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
    $("hb-ct").open = true;
    H.h.toast(`Đã nhập ${soVi(rec.dong.length)} dòng Excel${rec.xa ? " của " + rec.xa : ""}` +
      (H.gh ? ` — khớp ${soVi(H.gh.khop)} hình thửa${H.gh.thieu.length ? `, ${soVi(H.gh.thieu.length)} tờ/thửa không có hình` : ""}` : "") + ". Chỉ lưu trên máy này", 6000);
  }
  async function luuBang() { try { await dbLam("readwrite", (s) => s.put(H.bang, "bang")); } catch (_) { /* bỏ qua */ } }

  function init(map, helpers) {
    H.map = map; H.h = helpers;
    if (!laQuanTri() || !$("ht-nap")) return;            // người dùng thường: không hiện, không đọc gì
    $("ht-nap").addEventListener("click", () => $("ht-input").click());
    $("ht-input").addEventListener("change", (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (f) nap(f); });
    $("ht-xoa").addEventListener("click", async () => {
      try { await dbLam("readwrite", (s) => s.delete("file")); } catch (_) { await dbXoa(); }
      H.loc = null; if (H.popup) { H.popup.remove(); H.popup = null; }
      await apDung(null);
      H.h.toast("Đã xoá hình thửa khỏi máy này");
    });
    $("hb-nap").addEventListener("click", () => $("hb-input").click());
    $("hb-input").addEventListener("change", (ev) => { const fs = [...(ev.target.files || [])]; ev.target.value = ""; if (fs.length) napBang(fs); });
    $("hb-dlg").addEventListener("change", (ev) => { if (ev.target.name === "hb-xa") canhXa(); });
    $("hb-nhap").addEventListener("click", nhapBang);
    $("hb-huy").addEventListener("click", () => { H.cho = null; $("hb-dlg").close(); });
    $("hb-dlg").addEventListener("close", () => { H.cho = null; });
    $("hb-xoa").addEventListener("click", async () => {
      try { await dbLam("readwrite", (s) => s.delete("bang")); } catch (_) { /* bỏ qua */ }
      H.bang = null; H.an.clear();
      try { localStorage.removeItem("vn_ht_an"); } catch (_) { /* bỏ qua */ }
      if (H.popup) { H.popup.remove(); H.popup = null; }
      apGhep(); veLop(true); giaoDien();
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
      H.h.toast("Đã xoá bảng Excel khỏi máy này");
    });
    $("hb-ct").addEventListener("change", (ev) => {
      if (ev.target.id !== "hb-mau" || !H.bang) return;
      H.bang.k.nhom = Number(ev.target.value); H.an.clear();
      try { localStorage.removeItem("vn_ht_an"); } catch (_) { /* bỏ qua */ }
      luuBang(); apGhep(); veLop(true); giaoDien();
    });
    $("hb-ct").addEventListener("click", (ev) => {
      if (!ev.target.closest("#hb-chep") || !H.gh) return;
      const txt = "Tờ\tThửa\tNhóm\n" + H.gh.thieu.map((x) => x.khoa.replace("/", "\t") + "\t" + x.nhom).join("\n");
      const xong = () => H.h.toast(`Đã chép ${soVi(H.gh.thieu.length)} tờ/thửa — dán vào Excel`);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(xong, () => H.h.toast("Không chép được — trình duyệt chặn"));
    });
    $("ht-nhom").addEventListener("change", (ev) => {
      const c = ev.target.closest("[data-nh]"); if (!c) return;
      const nh = Number(c.dataset.nh);
      if (c.checked) H.an.delete(nh); else H.an.add(nh);
      try { localStorage.setItem("vn_ht_an", JSON.stringify([...H.an])); } catch (_) { /* bỏ qua */ }
      locNhom(); setTimeout(veNhan, 50);
    });
    map.on("click", "ht-fill", (ev) => {
      if (VN.dangGhim) return;                            // đang đặt ghim thửa mới
      // chấm thửa AppSheet và đường giá đất nằm trên → để lớp đó mở thông tin
      const tren = ["td-diem", "td-cum", "td-loc", "gd-line", "gd-line-nghi", "gd-diem"].filter((l) => map.getLayer(l));
      try { if (tren.length && map.queryRenderedFeatures(ev.point, { layers: tren }).length) return; } catch (_) { /* bỏ qua */ }
      const ds = [...new Set((ev.features || []).map((f) => f.properties.i))];
      // thửa nhỏ nhất trước (thửa nhỏ nằm trên / trong thửa lớn chồng lấn)
      const dt = (k) => Number(gt(H.dl.thua[k], "dienTich")) || Infinity;
      ds.sort((a, b) => dt(a) - dt(b));
      if (ds.length) moThua(ds[0], false, ev.lngLat, quyHoachTai(ev.point), ds.slice(1));
    });
    for (const l of ["ht-fill"]) {
      map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
    }
    map.on("moveend", veNhan);
    map.on("sourcedata", (ev) => { if (ev.sourceId === "ht" && ev.isSourceLoaded) veNhan(); });
    giaoDien();
    dbLam("readonly", (s) => s.get("bang")).catch(() => null)
      .then((b) => { if (b && Array.isArray(b.dong)) H.bang = b; giaoDienBang(); return dbLam("readonly", (s) => s.get("file")); })
      .then((rec) => apDung(rec)).catch(() => { /* chưa có / trình duyệt không cho → bỏ qua */ });
  }

  Object.assign(VN, {
    hinhThuaInit: init,
    hinhThuaSo: so,
    hinhThuaHien: (v) => { H.hien = !!v; veLop(); veNhom(); },
    hinhThuaTaiDiem: taiDiem,
    hinhThuaGan: ganHtml,
    hinhThuaTim: tim,
    hinhThuaMo: (i) => moThua(i, true),
  });
})(typeof window !== "undefined" ? window : globalThis);
