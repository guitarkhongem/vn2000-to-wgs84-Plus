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
 *
 * Trợ lý hồ sơ (docs/js/trolyhoso.js, dòng 👤): khớp mã xã + tờ + thửa → tên chủ trong Trợ lý được ưu tiên (đầu ô thông tin
 * thửa, danh sách tìm / lọc / điểm gần), tên VBDLIS vẫn hiện ("Chủ sử dụng (VBDLIS)", ⚠ nếu khác); ô tìm tìm được theo tên đó.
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
  const RE_XA = /x[ãa]\s+(.+?)\s*\((?:mã\s*)?(\d{4,6})\)/i;
  // danh sách xã ghi trong file (chưa giải mã ranh): trường xa [{ma, ten, nguon, ranh, tam}] (file gộp), xa {ma, ten},
  // hoặc đọc từ nguồn "… xã Hướng Phùng (mã 19441) …", hoặc cột maXa
  function dsXaCua(d) {
    if (Array.isArray(d.xa)) return d.xa.map((x) => ({ ma: String(x.ma == null ? "" : x.ma), ten: String(x.ten || ""), nguon: String(x.nguon || d.nguon || ""),
      ranh: Array.isArray(x.ranh) ? x.ranh : [], tam: Array.isArray(x.tam) ? x.tam : null }));
    if (d.xa && d.xa.ten) return [{ ma: String(d.xa.ma || ""), ten: String(d.xa.ten), nguon: d.nguon || "", ranh: [], tam: null }];
    const mx = RE_XA.exec(String(d.nguon || "").normalize("NFC")), jx = (d.cot || []).indexOf("maXa");
    if (mx) return [{ ma: mx[2], ten: mx[1].trim(), nguon: d.nguon || "", ranh: [], tam: null }];
    if (jx >= 0 && d.thua && d.thua[0]) return [{ ma: String(d.thua[0].a[jx]), ten: "", nguon: d.nguon || "", ranh: [], tam: null }];
    return [];
  }
  // nhiều file hình thửa (mỗi file 1 xã, hoặc file đã gộp) → 1 file: hợp các cột, mỗi thửa giữ mã xã (cột maXa);
  // cùng một mã xã có ở 2 file → lấy file sau
  function gopFile(ds) {
    for (const d of ds) if (!d || d.loai !== "vn_hinhthua" || !Array.isArray(d.thua)) throw new Error("Không phải file hình thửa của ứng dụng (file .json.gz do hinh_thua.py tạo)");
    if (ds.length === 1) return ds[0];
    const cotG = [], nhanG = [];
    for (const d of ds) d.cot.forEach((c, j) => { if (!cotG.includes(c)) { cotG.push(c); nhanG.push((d.nhan || d.cot)[j]); } });
    if (!cotG.includes("maXa")) { cotG.push("maXa"); nhanG.push("Mã xã"); }
    const jxG = cotG.indexOf("maXa");
    let thua = [], xa = [];
    for (const d of ds) {
      const map = cotG.map((c) => d.cot.indexOf(c)), xaD = dsXaCua(d), mot = xaD.length === 1 ? xaD[0].ma : "";
      const tt = d.thua.map((t) => { const a = map.map((j) => (j >= 0 && t.a[j] != null ? t.a[j] : "")); if (a[jxG] === "") a[jxG] = mot; return { ...t, a }; });
      const moi = new Set(tt.map((t) => String(t.a[jxG])));
      thua = thua.filter((t) => !moi.has(String(t.a[jxG]))).concat(tt);
      xa = xa.filter((x) => !moi.has(x.ma)).concat(xaD.filter((x) => moi.has(x.ma)));
    }
    const tm = ds.map((d) => d.toMau).find((t) => t && cotG.includes(t.cot)) || null;
    return { loai: "vn_hinhthua", pb: 2, kt: ds[0].kt, he: ds[0].he, nguon: [...new Set(ds.map((d) => d.nguon).filter(Boolean))].join(" · "),
      cot: cotG, nhan: nhanG, xa, thua, toMau: tm };
  }
  // file đã đọc (JSON) → { nguon, cot, nhan, thua: [{ a, t, x, g: [[[lon,lat]…]…], bb, tim }] }
  function giaiMa(dl) {
    if (!dl || dl.loai !== "vn_hinhthua" || !Array.isArray(dl.thua)) throw new Error("Không phải file hình thửa của ứng dụng (file .json.gz do hinh_thua.py tạo)");
    const iTo = cot(dl, "soHieuToBanDo"), iTh = cot(dl, "soThuTuThua");
    // tô màu theo một cột (vd phanLoai: Nhóm 1 / Nhóm 2 của bảng phân loại KH 515): nh = 1…n theo toMau.nhom, 0 = giá trị khác / trống
    const tm = dl.toMau && cot(dl, dl.toMau.cot) >= 0 && Array.isArray(dl.toMau.nhom) ? dl.toMau : null, jm = tm ? cot(dl, tm.cot) : -1;
    const jx = cot(dl, "maXa");
    const thua = dl.thua.map((t) => {
      const g = t.g.map((p) => p.map(giaiVong));
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of g) for (const [lon, lat] of p[0]) {
        if (lon < bb[0]) bb[0] = lon; if (lat < bb[1]) bb[1] = lat; if (lon > bb[2]) bb[2] = lon; if (lat > bb[3]) bb[3] = lat;
      }
      const to = iTo >= 0 ? t.a[iTo] : "", th = iTh >= 0 ? t.a[iTh] : "";
      const nh = tm ? tm.nhom.findIndex((n) => n.gt === String(t.a[jm] == null ? "" : t.a[jm]).trim()) + 1 : 0;
      const mx = jx >= 0 && t.a[jx] != null ? String(t.a[jx]) : "";   // mã xã của thửa — khoá ghép bảng = mã xã + tờ + thửa
      return { a: t.a, t: t.t, x: t.x, g, bb, nh, mx, sto: khoaGt(to), sth: khoaGt(th), tim: " " + boDau(`${to}/${th} to ${to} thua ${th} ${t.a.join(" ")}`) + " " };
    });
    // các xã: { ma, ten, nguon, ranh: [[[lon, lat]…]…] (đường bao dựng từ hình thửa, nếu file có), tam: [vĩ, kinh] (chỗ đặt tên xã), so, bb }
    const dsXa = dsXaCua(dl).map((x) => ({ ...x, ranh: x.ranh.map(giaiVong), so: 0, bb: [Infinity, Infinity, -Infinity, -Infinity] }));
    const theoMa = new Map(dsXa.map((x) => [x.ma, x]));
    for (const t of thua) {
      if (!t.mx && dsXa.length === 1) t.mx = dsXa[0].ma;
      let x = theoMa.get(t.mx);
      if (!x) { x = { ma: t.mx, ten: "", nguon: "", ranh: [], tam: null, so: 0, bb: [Infinity, Infinity, -Infinity, -Infinity] }; dsXa.push(x); theoMa.set(t.mx, x); }
      x.so++;
      x.bb = [Math.min(x.bb[0], t.bb[0]), Math.min(x.bb[1], t.bb[1]), Math.max(x.bb[2], t.bb[2]), Math.max(x.bb[3], t.bb[3])];
    }
    const ds = dsXa.filter((x) => x.so > 0);
    return { nguon: dl.nguon || "", kt: dl.kt, cot: dl.cot, nhan: dl.nhan || dl.cot, thua, toMau: tm, xa: ds[0] || null, dsXa: ds };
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
    thua.forEach((t, i) => { const s = t.timTL ? t.tim + t.timTL : t.tim; if (tu.every((w) => s.includes(w))) out.push(i); });   // timTL: tên chủ, số biên nhận từ Trợ lý hồ sơ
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

  // xã của hình thửa ứng với giá trị ở cột xã của bảng: trùng tên, hoặc ghi mã xã 5 số ("19441")
  function xaTheoGt(v, dsXa) {
    const s = String(v == null ? "" : v).trim(); if (!s) return null;
    return dsXa.find((x) => x.ten && tenXa(x.ten) === tenXa(s)) || (/^\d{5}$/.test(s) && dsXa.find((x) => String(x.ma) === s)) || null;
  }
  // ba kiểu bảng dùng song song: "kh" = bảng phân loại ban đầu (KH 515), "n1" = danh sách thửa nhóm 1 xuất từ VBDLIS (có GCN, đăng ký),
  // "tong" = bảng tổng gộp nhiều xã, đủ nhóm 1–2–3 (cùng mẫu cột KH 515 → phân biệt bằng laBangTong, người dùng đổi được trong hộp nhập)
  const loaiBang = (cot) => (cot.some((c) => /^(thua dat id|dang ky id|so phat hanh gcn)$/.test(chuan(c.ten))) ? "n1" : "kh");
  // bảng mẫu KH 515 là bảng tổng khi tên tệp ghi "Tổng" / "gộp" / "3 nhóm", hoặc có từ 3 xã trở lên
  const tenTong = (tep) => /(^| )(tong|gop|(3|ba) nhom)( |$)/.test(chuan(String(tep || "").replace(/[_\-.()]+/g, " ")));
  const laBangTong = (b) => loaiBang(b.cot) === "kh" && ([].concat(b.tep || []).some(tenTong) || (b.k.xa >= 0 && new Set(b.dong.map((d) => d[b.k.xa]).filter(Boolean)).size >= 3));
  const NHOM_DU = ["Nhóm 1", "Nhóm 2", "Nhóm 3"];
  // file nhóm 1 gốc để trống cột Phân loại → thêm cột Nhóm = "Nhóm N" theo tên tệp (mặc định 1) để tô màu
  function themNhom(bang, tep) {
    if (loaiBang(bang.cot) !== "n1") return bang;
    if (bang.cot.some((c, j) => /phan loai|(^| )nhom( |$)/.test(chuan(c.ten)) && !/ngay/.test(chuan(c.ten)) && bang.dong.some((d) => d[j]))) return bang;
    const m = chuan(tep).match(/(^| )nhom (\d)( |$)/), gt = "Nhóm " + (m ? m[2] : "1"), n = bang.cot.length;
    return { ...bang, cot: [...bang.cot, { chu: chuCot(n), ten: "Nhóm", cha: "" }], dong: bang.dong.map((d) => [...d, gt]) };
  }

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
  // gán từng xã của bảng Excel (giá trị cột tên xã; "" nếu bảng không có cột xã) với một xã của hình thửa (mã xã):
  // gợi ý = xã trùng tên. Xã của bảng có tên mà hình thửa không có xã trùng tên → KHÔNG gợi ý (để "không nhập"): số tờ/thửa
  // trùng giữa các xã rất nhiều nên khớp số không chứng minh đúng xã. Chỉ khi không so được tên (bảng không có cột xã, hình thửa
  // không rõ tên xã) mới gợi ý xã có nhiều tờ/thửa khớp nhất. khop = { mã xã: số dòng có hình ở xã đó }, doan = xã khớp nhiều nhất
  function goiYXa(b, thua, cotHt, dsXa) {
    const iTo = cotHt ? cotHt.indexOf("soHieuToBanDo") : -1, iTh = cotHt ? cotHt.indexOf("soThuTuThua") : -1, tap = new Map();
    if (thua && iTo >= 0 && iTh >= 0) for (const t of thua) { let s = tap.get(t.mx || ""); if (!s) tap.set(t.mx || "", (s = new Set())); s.add(khoaThua(t, iTo, iTh)); }
    const theo = new Map();
    for (const d of b.dong) {
      const x = b.k.xa >= 0 ? d[b.k.xa] : "";
      let o = theo.get(x);
      if (!o) theo.set(x, (o = { gt: x, dong: 0, khop: {} }));
      o.dong++;
      const kh = khoaGt(d[b.k.to]) + "/" + khoaGt(d[b.k.thua]);
      for (const [ma, s] of tap) if (s.has(kh)) o.khop[ma] = (o.khop[ma] || 0) + 1;
    }
    const ds = dsXa || [];
    return [...theo.values()].map((o) => {
      const tt = xaTheoGt(o.gt, ds);
      let doan = "", best = 0;
      for (const [m, n] of Object.entries(o.khop)) if (n > best) { best = n; doan = m; }
      let ma = tt ? tt.ma : "";
      if (!ma && (!o.gt || !ds.some((x) => x.ten))) ma = doan || (ds.length === 1 ? ds[0].ma : "");
      return { gt: o.gt, dong: o.dong, khop: o.khop, ma, trungTen: !!tt, doan };
    }).sort((x, y) => y.dong - x.dong || x.gt.localeCompare(y.gt, "vi"));
  }
  // chỉ giữ dòng của các xã đã chọn (gt: một giá trị hoặc mảng; "" = bảng không có cột xã → giữ hết)
  function locXa(b, gt) {
    const ds = [].concat(gt == null ? "" : gt), tap = new Set(ds);
    const dong = b.k.xa >= 0 && !tap.has("") ? b.dong.filter((d) => tap.has(d[b.k.xa])) : b.dong.slice();
    const nhan = ds.filter(Boolean);
    return thongKeBang({ tieuDe: b.tieuDe, cot: b.cot.map((c) => ({ chu: c.chu, ten: c.ten, cha: c.cha })), dong, k: { ...b.k }, tep: b.tep,
      xa: nhan.length === 1 ? nhan[0] : nhan.length ? `${nhan.length} xã` : "", dsXaBang: nhan });
  }
  // mã xã hình thửa của các dòng có giá trị tên xã v: theo b.gan (chọn khi nhập) → theo tên xã → hình thửa chỉ 1 xã.
  // null = không ghép (tránh nhận nhầm tờ/thửa của xã khác)
  function maXaDong(b, v, dsXa) {
    const g = b.gan;
    if (g && Object.prototype.hasOwnProperty.call(g, v)) return g[v] || null;
    const x = xaTheoGt(v, dsXa); if (x) return x.ma;
    // bảng nhập trước bản 2026.11.30 (chỉ 1 xã, chưa có gan / dsXaBang): xã đó ứng với hình thửa 1 xã đang nạp
    if (dsXa.length === 1 && (!v || !dsXa[0].ten || (!g && !b.dsXaBang && b.xa === v))) return dsXa[0].ma;
    return null;
  }
  // các điểm (rows: [{lat, lon}]) thuộc xã nào: điểm nằm trong thửa → mã xã của thửa (theo VBDLIS);
  // không nằm trong thửa nào → theo ranh xã (dựng gần đúng); → { dem: Map(mã xã → số điểm), ngoai, theoRanh, tong }
  // nho: WeakMap dòng → { ma, r } để khỏi dò lại điểm đã xét (ô này tính lại mỗi lần kéo bản đồ)
  function xaTaiDiem(dl, rows, nho) {
    const dem = new Map();
    let ngoai = 0, theoRanh = 0;
    for (const r of rows || []) {
      let k = nho && nho.get(r);
      if (!k) {
        const ds = chuaDiemTatCa(dl.thua, r.lon, r.lat);
        k = { ma: ds.length ? dl.thua[ds[0]].mx : null, r: false };
        if (k.ma == null) {
          const x = dl.dsXa.find((y) => y.ranh.some((v) => trongVong(r.lon, r.lat, v)));
          if (x) k = { ma: x.ma, r: true };
        }
        if (nho) nho.set(r, k);
      }
      const ma = k.ma; if (k.r) theoRanh++;
      if (ma == null) { ngoai++; continue; }
      dem.set(ma, (dem.get(ma) || 0) + 1);
    }
    return { dem, ngoai, theoRanh, tong: (rows || []).length };
  }
  // ô lọc tờ / thửa: "28, 30-32 12a" → ["28", "30", "31", "32", "12a"] (khoá đã chuẩn hoá; mỗi dải tối đa 5000 số)
  function docDs(s) {
    const out = [];
    for (const p of String(s || "").replace(/\s*[-–—]\s*/g, "-").split(/[,;\s]+/).filter(Boolean)) {
      const m = /^(\d+)-(\d+)$/.exec(p);
      if (m) { let a = +m[1], b = +m[2]; if (a > b) [a, b] = [b, a]; for (let k = a; k <= b && k - a < 5000; k++) out.push(String(k)); }
      else if (p !== "-") out.push(khoaGt(p));
    }
    return [...new Set(out)];
  }
  // các thửa có tờ trong dsTo và thửa trong dsTh (danh sách rỗng = không lọc theo đó); khớp ĐÚNG số: 28 ≠ 128, 046 = 46
  function locToThua(thua, dsTo, dsTh) {
    const a = dsTo && dsTo.length ? new Set(dsTo) : null, b = dsTh && dsTh.length ? new Set(dsTh) : null, out = [];
    thua.forEach((t, i) => { if ((!a || a.has(t.sto)) && (!b || b.has(t.sth))) out.push(i); });
    return out;
  }
  const MAU_NHOM = ["#2b9348", "#d00000", "#f48c06", "#3a86ff", "#8338ec", "#ff006e", "#6a994e", "#bc6c25", "#118ab2", "#b5179e", "#06d6a0", "#7f5539"];
  // ghép bảng vào hình thửa theo khoá MÃ XÃ + tờ + thửa (dsXa: danh sách xã của hình thửa; bỏ trống = bỏ qua xã, kiểu cũ)
  // → { bp: [chỉ số dòng bảng | null theo thửa], nh: [nhóm 1…n | 0], toMau, thieu: [tờ/thửa trong bảng không có hình], khop, theoXa, koXa }
  function ghepBang(thua, cotHt, b, dsXa) {
    const iTo = cotHt.indexOf("soHieuToBanDo"), iTh = cotHt.indexOf("soThuTuThua"), k = b.k, theo = new Map();
    const coXa = Array.isArray(dsXa) && dsXa.length > 0, nho = new Map(), theoXa = new Map();
    let koXa = 0;
    b.dong.forEach((d, r) => {
      const v = k.xa >= 0 ? d[k.xa] : "";
      let ma = coXa ? nho.get(v) : "";
      if (ma === undefined) { ma = maXaDong(b, v, dsXa); nho.set(v, ma); }
      let o = theoXa.get(v);
      if (!o) theoXa.set(v, (o = { gt: v, ma, dong: 0, khop: 0 }));
      o.dong++;
      if (ma == null) { koXa++; return; }
      const kh = ma + "|" + khoaGt(d[k.to]) + "/" + khoaGt(d[k.thua]), l = theo.get(kh);
      if (l) l.push(r); else theo.set(kh, [r]);
    });
    let toMau = null, gtN = [];
    if (k.nhom >= 0 && b.cot[k.nhom]) {
      const s = new Set();
      for (const d of b.dong) if (d[k.nhom]) s.add(d[k.nhom]);
      if (b.loai === "tong" && [...s].every((v) => /^nhom ?\d+$/.test(chuan(v)))) NHOM_DU.forEach((v) => s.add(v));   // chú giải luôn đủ 3 nhóm, màu cố định
      gtN = [...s].sort((x, y) => x.localeCompare(y, "vi", { numeric: true })).slice(0, MAU_NHOM.length);
      toMau = { cot: b.cot[k.nhom].chu, ten: b.cot[k.nhom].ten, nhom: gtN.map((gt, j) => ({ gt, mau: MAU_NHOM[j] })),
        khac: { ten: "Không có trong bảng Excel / ô trống", mau: "#9e9e9e" } };
    }
    const bp = new Array(thua.length).fill(null), nh = new Array(thua.length).fill(0), dung = new Set();
    let khop = 0;
    if (iTo >= 0 && iTh >= 0) thua.forEach((t, i) => {
      const kh = (coXa ? t.mx || "" : "") + "|" + khoaThua(t, iTo, iTh), l = theo.get(kh);
      if (!l) return;
      khop++; dung.add(kh); bp[i] = l;
      if (toMau) for (const r of l) nh[i] = Math.max(nh[i], gtN.indexOf(b.dong[r][k.nhom]) + 1);   // trùng tờ/thửa khác nhóm → nhóm sau (Nhóm 2)
    });
    const tenMa = new Map((dsXa || []).map((x) => [x.ma, x.ten]));
    for (const kh of dung) { const l = theo.get(kh), v = k.xa >= 0 ? b.dong[l[0]][k.xa] : ""; const o = theoXa.get(v); if (o) o.khop += l.length; }
    const thieu = [...theo.keys()].filter((kh) => !dung.has(kh)).sort((x, y) => x.localeCompare(y, "en", { numeric: true }))
      .map((kh) => { const [ma, khoa] = kh.split("|"); return { khoa, ma, xa: tenMa.get(ma) || "", nhom: k.nhom >= 0 ? [...new Set(theo.get(kh).map((r) => b.dong[r][k.nhom]).filter(Boolean))].join("; ") : "" }; });
    return { bp, nh, toMau, thieu, khop, soKhoa: theo.size, theoXa: [...theoXa.values()], koXa };
  }

  Object.assign(VN, { htGiaiVong: giaiVong, htGiaiMa: giaiMa, htChuaDiem: chuaDiem, htChuaTatCa: chuaDiemTatCa, htTim: timThua,
    htBangNhanDien: nhanDienBang, htBangGop: gopBang, htBangGoiYXa: goiYXa, htBangLocXa: locXa, htBangGhep: ghepBang, htBangLoai: loaiBang, htBangLaTong: laBangTong, htBangThemNhom: themNhom, htTenXa: tenXa, htGopFile: gopFile, htDocDs: docDs, htLocToThua: locToThua, htXaTaiDiem: xaTaiDiem });

  if (typeof document === "undefined") return;

  // ======================================================================= giao diện
  // dl: hình thửa; bang: bảng Excel đã nhập (một xã); gh: kết quả ghép; tm: cách tô màu đang dùng; cho: bảng vừa đọc, chờ chọn xã
  // anXa: mã các xã đang ẩn; ranh: hiện đường ranh + tên xã; nhanXa: nhãn tên xã trên bản đồ
  const H = { map: null, h: null, dl: null, ten: "", luc: 0, hien: true, nhan: new Map(), popup: null, loc: null, an: new Set(), bang: { kh: null, n1: null, tong: null }, gh: { kh: null, n1: null, tong: null }, to: "", tm: null, cho: null, hangCho: [],
    anXa: new Set(), ranh: true, nhanXa: new Map(), xaTheoMa: new Map(), lt: { to: [], th: [] } };
  try { H.an = new Set(JSON.parse(localStorage.getItem("vn_ht_an") || "[]")); } catch (_) { /* bỏ qua */ }
  try { H.anXa = new Set(JSON.parse(localStorage.getItem("vn_ht_anxa") || "[]")); H.ranh = localStorage.getItem("vn_ht_ranh") !== "0"; } catch (_) { /* bỏ qua */ }
  try { H.to = localStorage.getItem("vn_hb_to") || ""; } catch (_) { /* bỏ qua */ }
  // các bảng Excel: khoá IndexedDB, tên hiện trên giao diện; thứ tự = thứ tự ưu tiên tô màu và hiện trong ô thông tin
  const LB = { tong: { khoa: "bang_tong", ten: "Bảng tổng 3 nhóm", icon: "📚" }, kh: { khoa: "bang", ten: "Bảng phân loại", icon: "📑" }, n1: { khoa: "bang_n1", ten: "Excel nhóm 1", icon: "📕" } };
  const CAC_LOAI = Object.keys(LB);
  const cacBang = () => CAC_LOAI.filter((l) => H.bang[l]);
  const $ = (id) => document.getElementById(id);
  const laQuanTri = () => { try { return localStorage.getItem("vn_tk_admin") === "1"; } catch (_) { return false; } };
  const so = () => (H.dl ? H.dl.thua.length : 0);
  const gt = (t, ten) => { const j = H.dl.cot.indexOf(ten); return j >= 0 && t.a[j] != null ? t.a[j] : ""; };
  const nhieuXa = () => !!(H.dl && H.dl.dsXa.length > 1);
  const tenXaCua = (t) => { const x = H.xaTheoMa.get(t.mx); return x && x.ten ? "xã " + x.ten : t.mx ? "mã xã " + t.mx : ""; };
  const tieuDe = (t) => `Tờ ${gt(t, "soHieuToBanDo") || "?"} · Thửa ${gt(t, "soThuTuThua") || "?"}` + (nhieuXa() ? ` · ${tenXaCua(t)}` : "");
  const xaHien = (t) => !H.anXa.has(t.mx);
  // tên chủ hiện trong danh sách: Trợ lý hồ sơ (t.tl, hồ sơ mới nhất) ưu tiên hơn tên VBDLIS của hình thửa
  const chuCua = (t) => (t.tl && t.tl[0].chu ? "👤 " + t.tl[0].chu : gt(t, "tenChu"));
  // thửa đang được hiện theo ô chọn xã + bộ lọc tờ / thửa
  const hienLoc = (t) => xaHien(t) && (!H.lt.to.length || H.lt.to.includes(t.sto)) && (!H.lt.th.length || H.lt.th.includes(t.sth));
  const soVi = (n) => Number(n || 0).toLocaleString("vi-VN");
  // màu + độ đậm nền do người dùng chỉnh, nhớ trên máy theo TÊN nhóm ("Nhóm 1"…; "__khac" = không có trong bảng / ô trống)
  let MAU = {};
  try { MAU = JSON.parse(localStorage.getItem("vn_ht_mau") || "{}") || {}; } catch (_) { MAU = {}; }
  const DAM_MD = 0.4;                                   // độ đậm nền mặc định khi tô theo nhóm
  const luuMau = () => { try { if (Object.keys(MAU).length) localStorage.setItem("vn_ht_mau", JSON.stringify(MAU)); else localStorage.removeItem("vn_ht_mau"); } catch (_) { /* bỏ qua */ } };
  function apMau(tm) {
    if (!tm) return null;
    const o = (k, mau) => ({ mau: (MAU[k] && /^#[0-9a-f]{6}$/i.test(MAU[k].mau || "") && MAU[k].mau) || mau,
      dam: MAU[k] && typeof MAU[k].dam === "number" ? Math.min(1, Math.max(0, MAU[k].dam)) : DAM_MD });
    const kh = tm.khac || { ten: "Khác", mau: "#9e9e9e" };
    return { ...tm, nhom: tm.nhom.map((n) => ({ ...n, ...o(n.gt, n.mau) })), khac: { ...kh, ...o("__khac", kh.mau || "#9e9e9e") } };
  }
  const bieuMau = (tm) => ["match", ["get", "nh"], ...tm.nhom.flatMap((n, k) => [k + 1, n.mau]), tm.khac.mau];
  const bieuDam = (tm) => ["match", ["get", "nh"], ...tm.nhom.flatMap((n, k) => [k + 1, n.dam]), tm.khac.dam];
  // đổi màu / độ đậm không cần vẽ lại lớp
  function sonLai() {
    const map = H.map; if (!map || !map.getLayer || !map.getLayer("ht-fill") || !H.tm) return;
    if (!map.setPaintProperty) { veLop(true); return; }
    map.setPaintProperty("ht-fill", "fill-color", bieuMau(H.tm));
    map.setPaintProperty("ht-fill", "fill-opacity", bieuDam(H.tm));
    if (map.getLayer("ht-line")) map.setPaintProperty("ht-line", "line-color", bieuMau(H.tm));
  }
  const nhomCua = (t) => (H.tm ? (t.nhH ? H.tm.nhom[t.nhH - 1] : { gt: (H.tm.khac && H.tm.khac.ten) || "Khác", mau: (H.tm.khac && H.tm.khac.mau) || "#9e9e9e" }) : null);
  const tenNhom = (t) => (H.tm && t.nhH ? H.tm.nhom[t.nhH - 1].gt : "");

  // ghép bảng Excel (nếu có) vào hình thửa: nhóm tô màu, chuỗi tìm có thêm giá trị trong bảng
  function apGhep() {
    H.xaTheoMa = new Map(H.dl ? H.dl.dsXa.map((x) => [x.ma, x]) : []);
    for (const l of CAC_LOAI) H.gh[l] = H.dl && H.bang[l] ? ghepBang(H.dl.thua, H.dl.cot, H.bang[l], H.dl.dsXa) : null;
    const coTo = (l) => H.gh[l] && H.gh[l].toMau;                       // bảng dùng để tô: người dùng chọn, không thì bảng tổng → bảng phân loại → nhóm 1
    H.toNay = H.to === "tat" ? "" : coTo(H.to) ? H.to : CAC_LOAI.find(coTo) || "";
    H.tm0 = (H.toNay && H.gh[H.toNay].toMau) || (H.dl && H.dl.toMau) || null;   // màu gốc (file / bảng)
    H.tm = apMau(H.tm0);                                               // + màu, độ đậm người dùng chỉnh
    if (!H.dl) return;
    // cột đưa vào ô tìm; bảng nhóm 1 bỏ mã số, ngày, loại… (không ai tìm) cho nhẹ
    const tim = cacBang().map((l) => { const b = H.bang[l]; return { b, bp: H.gh[l].bp, cot: b.cot.map((c, j) => j).filter((j) => !b.cot[j].dau && j !== b.k.stt &&
      (l !== "n1" || !/ngay|thoi diem|loai|( |^)id$|nguon goc|muc dich|dien tich|^ma |^ten xa|^xa$|ty le/.test(chuan(b.cot[j].ten)))) }; });
    H.dl.thua.forEach((t, i) => {
      if (t.tim0 == null) t.tim0 = t.tim;
      t.nhH = H.toNay ? H.gh[H.toNay].nh[i] : t.nh;
      t.tim = t.tim0;
      for (const { b, bp, cot } of tim) if (bp[i]) t.tim += bp[i].map((r) => cot.map((j) => boDau(b.dong[r][j])).filter(Boolean).join(" ")).join(" ") + " ";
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

  async function docRaw(buf, ten) {
    const u8 = new Uint8Array(buf);
    let text;
    if (u8[0] === 0x1f && u8[1] === 0x8b) {
      const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
      text = await new Response(s).text();
    } else text = new TextDecoder().decode(u8);
    try { return JSON.parse(text); } catch (_) { throw new Error(`${ten ? ten + ": " : ""}file không đọc được (không phải JSON / JSON nén gzip)`); }
  }
  // một hoặc nhiều file (mỗi xã một file, hoặc file đã gộp) → hình thửa đã giải mã
  async function docFiles(ds) {
    const raw = [];
    for (const x of ds) raw.push(await docRaw(await x.file.arrayBuffer(), x.ten));
    return giaiMa(gopFile(raw));
  }

  // ---- bản đồ
  function geojson(ds) {
    return { type: "FeatureCollection", features: ds.map((i) => { const t = H.dl.thua[i];
      return { type: "Feature", properties: { i, nh: (t.nhH == null ? t.nh : t.nhH) || 0, xa: t.mx || "", to: t.sto, th: t.sth }, geometry: t.g.length === 1 ? { type: "Polygon", coordinates: t.g[0] } : { type: "MultiPolygon", coordinates: t.g } }; }) };
  }
  const tatCa = () => H.dl.thua.map((_, i) => i);
  function bo(id) { const m = H.map; if (m.getLayer(id)) m.removeLayer(id); }
  // lamMoi: cách tô màu đổi (vừa nhập / xoá bảng Excel, đổi cột tô màu) → vẽ lại lớp từ đầu
  function veLop(lamMoi) {
    const map = H.map; if (!map || !map.getSource) return;
    const co = H.hien && so() > 0;
    if (!co || lamMoi) {
      ["ht-ranh", "ht-loc-vien", "ht-loc", "ht-line", "ht-fill"].forEach(bo);
      for (const s of ["ht", "ht-loc", "ht-ranh"]) if (map.getSource(s)) map.removeSource(s);
    }
    if (!co) { veNhan(); veRanh(); return; }
    if (!map.getSource("ht")) {
      map.addSource("ht", { type: "geojson", data: geojson(tatCa()), attribution: "Hình thửa: VBDLIS (file nạp trên máy này)" });
      const truoc = map.getLayer("parcel-fill") ? "parcel-fill" : undefined;   // dưới thửa vừa chuyển đổi và chấm thửa AppSheet
      const tm = H.tm;
      // có cột tô màu: nền + viền theo nhóm; không có: nền gần trong suốt, viền hồng
      const mau = tm ? bieuMau(tm) : null;
      map.addLayer({ id: "ht-fill", type: "fill", source: "ht", minzoom: 12,
        paint: { "fill-color": mau || "#ffffff", "fill-opacity": tm ? bieuDam(tm) : ["interpolate", ["linear"], ["zoom"], 12, 0.02, 17, 0.08] } }, truoc);
      map.addLayer({ id: "ht-line", type: "line", source: "ht", minzoom: 12,
        paint: { "line-color": mau || "#ff006e", "line-opacity": 0.9, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.4, 16, 1.2, 19, 2.4] } }, truoc);
    } else map.getSource("ht").setData(geojson(tatCa()));
    veRanh(); locNhom(); veLoc(); veNhan();
  }
  // bộ lọc: ẩn các nhóm bỏ tích (nh trong H.an) và các xã bỏ tích (mã trong H.anXa)
  function locNhom() {
    const map = H.map; if (!map || !map.getLayer || !map.setFilter) return;
    const an = [...H.an], anXa = [...H.anXa], dk = [];
    if (H.dl && H.tm && an.length) dk.push(["!", ["in", ["get", "nh"], ["literal", an]]]);
    if (H.dl && anXa.length) dk.push(["!", ["in", ["get", "xa"], ["literal", anXa]]]);
    if (H.dl && H.lt.to.length) dk.push(["in", ["get", "to"], ["literal", H.lt.to]]);
    if (H.dl && H.lt.th.length) dk.push(["in", ["get", "th"], ["literal", H.lt.th]]);
    const f = !dk.length ? null : dk.length === 1 ? dk[0] : ["all", ...dk];
    for (const id of ["ht-fill", "ht-line"]) if (map.getLayer(id)) map.setFilter(id, f);
    if (map.getLayer("ht-ranh")) map.setFilter("ht-ranh", anXa.length ? ["!", ["in", ["get", "xa"], ["literal", anXa]]] : null);
  }
  // ranh xã (file gộp có trường xa[].ranh — dựng gần đúng từ hình thửa) + tên xã
  function veRanh() {
    const map = H.map; if (!map || !map.getSource) return;
    const ds = H.dl ? H.dl.dsXa.filter((x) => x.ranh.length) : [];
    if (!(H.hien && H.ranh && ds.length)) { bo("ht-ranh"); if (map.getSource("ht-ranh")) map.removeSource("ht-ranh"); veNhanXa(); return; }
    const data = { type: "FeatureCollection", features: ds.flatMap((x) => x.ranh.map((r) => ({ type: "Feature", properties: { xa: x.ma }, geometry: { type: "LineString", coordinates: r } }))) };
    if (map.getSource("ht-ranh")) map.getSource("ht-ranh").setData(data);
    else {
      map.addSource("ht-ranh", { type: "geojson", data, attribution: "Ranh xã: dựng gần đúng từ hình thửa VBDLIS (không phải địa giới hành chính chính thức)" });
      map.addLayer({ id: "ht-ranh", type: "line", source: "ht-ranh",
        paint: { "line-color": "#6a00f4", "line-opacity": 0.85, "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.4, 14, 2.6, 18, 3.5], "line-dasharray": [3, 1.5] } },
        map.getLayer("parcel-fill") ? "parcel-fill" : undefined);
    }
    veNhanXa();
  }
  function veNhanXa() {
    const map = H.map, moi = new Map();
    const co = map && H.dl && H.hien && H.ranh && map.getZoom && map.getZoom() < 15;
    if (co) for (const x of H.dl.dsXa) {
      if (!x.ten || H.anXa.has(x.ma) || !(x.tam || x.so)) continue;
      const ll = x.tam ? [x.tam[1], x.tam[0]] : [(x.bb[0] + x.bb[2]) / 2, (x.bb[1] + x.bb[3]) / 2];
      let mk = H.nhanXa.get(x.ma);
      if (!mk) {
        const el = document.createElement("div"); el.className = "ht-xa-nhan"; el.textContent = "Xã " + x.ten;
        mk = new root.maplibregl.Marker({ element: el }).setLngLat(ll).addTo(map);
      }
      moi.set(x.ma, mk);
    }
    for (const [m, mk] of H.nhanXa) if (!moi.has(m)) mk.remove();
    H.nhanXa = moi;
  }
  // ô chọn xã (khi hình thửa có từ 2 xã hoặc có ranh): ẩn / hiện từng xã, bật / tắt ranh, phóng tới xã
  function veXa() {
    const hop = $("ht-xa"); if (!hop) return;
    const ds = H.dl ? H.dl.dsXa : [];
    if (!H.hien || !(ds.length > 1 || ds.some((x) => x.ranh.length))) { hop.hidden = true; hop.innerHTML = ""; return; }
    const e = H.h.escapeHtml, coRanh = ds.some((x) => x.ranh.length);
    hop.innerHTML = `<div class="ht-nh-dau">Xã (${ds.length})${coRanh ? ` <label class="ht-xa-ranh" title="Đường ranh xã dựng gần đúng từ hình thửa — không phải địa giới hành chính chính thức"><input type="checkbox" data-ranh${H.ranh ? " checked" : ""}> ranh xã</label>` : ""}</div>` +
      ds.map((x) => `<div class="ht-xa-dong"><label class="ht-nh"><input type="checkbox" data-xa="${e(x.ma)}"${H.anXa.has(x.ma) ? "" : " checked"}>` +
        `${e(x.ten ? x.ten : "Mã " + x.ma)} <small class="muted">(${soVi(x.so)})</small></label>` +
        `<button type="button" class="ht-xa-bay" data-xa-bay="${e(x.ma)}" title="Phóng tới ${e(x.ten ? "xã " + x.ten : "mã xã " + x.ma)}">🔍</button></div>`).join("");
    hop.hidden = false;
  }
  function veNhom() {
    const hop = $("ht-nhom"); if (!hop) return;
    const tm = H.dl && H.tm;
    if (!tm || !H.hien) { hop.hidden = true; hop.innerHTML = ""; return; }
    const dem = new Map();
    for (const t of H.dl.thua) if (hienLoc(t)) dem.set(t.nhH, (dem.get(t.nhH) || 0) + 1);
    const e = H.h.escapeHtml;
    const dong = (nh, n) => {
      const k = nh === 0 ? "__khac" : n.gt, ten = nh === 0 ? n.ten || "Khác" : n.gt, pt = Math.round(n.dam * 100);
      return `<div class="ht-nh-dong"><input type="color" class="ht-mau" data-mau="${e(k)}" value="${e(n.mau)}" title="Đổi màu “${e(ten)}”" aria-label="Màu ${e(ten)}">` +
        `<label class="ht-nh"><input type="checkbox" data-nh="${nh}"${H.an.has(nh) ? "" : " checked"}>${e(ten)} <small class="muted">(${(dem.get(nh) || 0).toLocaleString("vi-VN")})</small></label></div>` +
        `<label class="ht-dam" title="Độ đậm nền “${e(ten)}” (0% = chỉ còn viền)"><input type="range" min="0" max="100" step="5" data-dam="${e(k)}" value="${pt}" aria-label="Độ đậm ${e(ten)}"><span>${pt}%</span></label>`;
    };
    hop.innerHTML = `<div class="ht-nh-dau" title="${e(tm.nguon || (H.toNay ? "Tệp: " + H.bang[H.toNay].ten : ""))}">Tô màu: ${e(tm.ten || tm.cot)}${H.toNay ? ` <small class="muted">(${e(LB[H.toNay].ten)})</small>` : ""}</div>` +
      tm.nhom.map((n, k) => dong(k + 1, n)).join("") +
      (dem.get(0) ? dong(0, tm.khac) : "") +
      (Object.keys(MAU).length ? `<button type="button" class="ht-mau-md" data-mau-md title="Bỏ các màu / độ đậm đã chỉnh">↺ Màu mặc định</button>` : "");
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
  // Ô thông tin gọn: vài dòng chính luôn thấy; số liệu đầy đủ của từng nguồn nằm trong mục thu gọn (nhớ mục nào đang mở)
  let MO = new Set();
  try { MO = new Set(JSON.parse(localStorage.getItem("vn_ht_mo") || "[]")); } catch (_) { MO = new Set(); }
  function popupHtml(i, qh, khac) {
    const t = H.dl.thua[i], e = H.h.escapeHtml, f = H.h.fmt, nhom = nhomCua(t);
    const muc = (id, ten, tom, than) => `<details class="ht-muc" data-muc="${id}"${MO.has(id) ? " open" : ""}><summary>${ten}${tom ? ` <small>${tom}</small>` : ""}</summary>${than}</details>`;
    const chinh = (icon, chu, nhan) => (chu ? `<div class="ht-dg"><span title="${e(nhan)}" aria-label="${e(nhan)}">${icon}</span><span>${chu}</span></div>` : "");
    const lay = (l, re) => giaTriBang(l, i, re);
    // --- dòng chính
    const chu = (t.tl && t.tl[0].chu) || gt(t, "tenChu") || chuBang("n1", i) || chuBang("tong", i) || chuBang("kh", i);
    const jDc = H.dl.nhan.findIndex((n) => /^dia chi/.test(chuan(n))), dc = (jDc >= 0 && t.a[jDc]) || lay("n1", /^dia chi thua/);
    const gcn = lay("n1", /^so phat hanh/) || lay("tong", /^thong tin giay chung nhan/), vs = lay("n1", /^so vao so/), nvs = lay("n1", /^ngay vao so/), thieu = lay("tong", /^thong tin thieu/) || lay("kh", /^thong tin thieu/);
    let h = `<div class="td-pop ht-pop"><b>📐 ${e(tieuDe(t))}${nhieuXa() ? "" : e(tenXaCua(t) ? " · " + tenXaCua(t) : "")}</b>` +
      (nhom ? ` <span class="ht-the" style="background:${e(nhom.mau)}">${e(nhom.gt)}</span>` : "") +
      `<div class="muted">${e([gt(t, "mucDichSuDung"), gt(t, "dienTich") !== "" ? f(gt(t, "dienTich"), 2) + " m²" : ""].filter(Boolean).join(" · "))}</div>` +
      chinh("👤", e(chu), "Chủ sử dụng") + chinh("📍", e(dc), "Địa chỉ thửa") +
      chinh("📕", e([gcn && "GCN " + gcn, vs && "vào sổ " + vs, nvs].filter(Boolean).join(" · ")), "Giấy chứng nhận (Excel nhóm 1, không có thì Bảng tổng)") +
      chinh("⚠", thieu ? `<span class="ht-thieu">${e(thieu)}</span>` : "", "Thông tin còn thiếu (bảng phân loại)") +
      chinh("🗺", qh ? e(qh) : "", "Quy hoạch tại điểm bấm") +
      (khac && khac.length ? `<div class="gd-canh">⚠ Chồng lấn: điểm bấm còn nằm trong ${khac.map((k) =>
        `<button type="button" class="ht-mo" data-ht-mo="${k}">${e(tieuDe(H.dl.thua[k]))}</button>`).join(", ")}. Dữ liệu VBDLIS cần rà soát.</div>` : "");
    // --- các mục thu gọn
    if (t.tl && VN.tlKhoi) {
      const k = VN.tlKhoi(t.tl, [["VBDLIS (hình thửa)", gt(t, "tenChu")], ...CAC_LOAI.map((l) => [LB[l].ten, chuBang(l, i)])]);
      h += muc("tl", "👤 Trợ lý hồ sơ", e(`${t.tl.length} hồ sơ`) + (/⚠/.test(k) ? ` <span class="gd-canh">⚠ khác tên</span>` : ""), `<table>${k}</table>`);
    }
    for (const l of cacBang()) {
      const r = H.gh[l] && H.gh[l].bp[i], ten = `${LB[l].icon} ${LB[l].ten}`;
      if (!r) { h += `<div class="ht-khong muted">${ten}: không có thửa này</div>`; continue; }
      const b = H.bang[l], tom = b.k.nhom >= 0 ? [...new Set(r.map((x) => b.dong[x][b.k.nhom]).filter(Boolean))].join("; ") : "";
      h += muc(l, ten, e([tom, r.length > 1 ? `${r.length} dòng trùng tờ/thửa` : ""].filter(Boolean).join(" · ")), `<table>${bangHtml(l, i)}</table>` +
        `<small class="muted">Nguồn: ${b.tieuDe ? e(b.tieuDe) + ", " : ""}tệp “${e(b.ten)}”, nhập lúc ${e(gio(b.luc))}; ghép theo mã xã + tờ + thửa.</small>`);
    }
    const dong = H.dl.cot.map((c, j) => [c === "tenChu" && t.tl ? "Chủ sử dụng (VBDLIS)" : H.dl.nhan[j] || c, t.a[j]]).filter(([, v]) => v !== "" && v != null)
      .map(([n, v]) => `<tr><th>${e(n)}</th><td>${e(typeof v === "number" && /Diện tích/.test(n) ? f(v, 2) : String(v))}</td></tr>`).join("");
    h += muc("ht", "📐 Số liệu VBDLIS, toạ độ tâm", "", `<table>${dong}` +
      `<tr><th>Tâm VN-2000 (${H.dl.kt ? `KTT ${e(String(H.dl.kt))}°` : "VN-2000"})</th><td>X = ${f(t.x[0], 2)}<br>Y = ${f(t.x[1], 2)}</td></tr>` +
      `<tr><th>Tâm WGS84</th><td>${t.t[0].toFixed(7)}, ${t.t[1].toFixed(7)}</td></tr></table>` +
      `<small class="muted">Nguồn: ${e(H.dl.nguon || "file hình thửa")}, file nạp trên máy này lúc ${e(gio(H.luc))}. Tâm thửa: điểm trong thửa xa ranh nhất.` +
      (t.tl && VN.tlNguon ? ` Tên chủ 👤: ${e(VN.tlNguon())}.` : "") + `</small>`);
    return h + `<div class="td-pop-nut"><a href="${e(chiDuong(t))}" target="_blank" rel="noopener" title="Mở Google Maps chỉ đường tới tâm thửa">🚗 Chỉ đường</a>` +
      (VN.chiaSeViTri ? `<button type="button" data-ht-share="${i}" title="Gửi vị trí thửa (Zalo, tin nhắn…) — người nhận bấm là Google Maps chỉ đường">🔗 Chia sẻ</button>` : "") +
      `</div></div>`;
  }
  // giá trị (các dòng trùng nối "; ") ở cột đầu tiên có tên khớp re của bảng l cho thửa i
  function giaTriBang(l, i, re) {
    const b = H.bang[l], r = b && H.gh[l] && H.gh[l].bp[i]; if (!r) return "";
    const j = b.cot.findIndex((c) => re.test(chuan(c.ten)));
    return j >= 0 ? [...new Set(r.map((x) => b.dong[x][j]).filter(Boolean))].join("; ") : "";
  }
  // tên chủ của thửa i trong bảng Excel (cột "Thông tin chủ" của bảng KH 515, "Chủ sử dụng" của bảng nhóm 1…) — để so với Trợ lý hồ sơ
  const chuBang = (l, i) => giaTriBang(l, i, /thong tin chu|chu su dung|ho va ten|ho ten/).replace(/ \| /g, ", ");
  // Trợ lý hồ sơ vừa đọc / gỡ (trolyhoso.js gọi): gắn hồ sơ khớp mã xã + tờ + thửa vào từng thửa → số thửa khớp
  function ganTroLy() {
    if (!H.dl) return 0;
    let n = 0;
    for (const t of H.dl.thua) {
      const ds = VN.tlCua ? VN.tlCua(t.mx, t.sto, t.sth) : null;
      if (ds) { n++; t.tl = ds; t.timTL = " " + boDau(ds.map((r) => `${r.chu} ${r.vo_chong} ${r.sbn}`).join(" ")) + " "; }
      else if (t.tl) { t.tl = null; t.timTL = ""; }
    }
    return n;
  }
  // mã xã tại điểm (chấm Google Sheets → ghép Trợ lý hồ sơ): ranh xã dựng từ hình thửa; vùng giáp ranh → xã của thửa chứa điểm
  function maXaTai(lat, lon) {
    if (!H.dl || !isFinite(lat) || !isFinite(lon)) return "";
    const cs = H.dl.dsXa.filter((x) => x.ranh.length && lon >= x.bb[0] && lon <= x.bb[2] && lat >= x.bb[1] && lat <= x.bb[3] && x.ranh.some((v) => trongVong(lon, lat, v)));
    if (cs.length === 1) return String(cs[0].ma);
    const ds = chuaDiemTatCa(H.dl.thua, lon, lat);
    return ds.length ? String(H.dl.thua[ds[0]].mx) : "";
  }
  // các cột của bảng Excel l cho thửa i (cột đánh dấu "X" cùng nhóm tiêu chí gộp thành một dòng ✓)
  function bangHtml(l, i) {
    const e = H.h.escapeHtml, r = H.gh[l].bp[i], b = H.bang[l], k = b.k, gtc = (j) => [...new Set(r.map((x) => b.dong[x][j]).filter(Boolean))].join("; ");
    let html = "", cha = null, dau = [];
    const xa = () => { if (dau.length) html += `<tr><th>${e(cha)}</th><td>${dau.map((x) => "✓ " + e(x)).join("<br>")}</td></tr>`; dau = []; };
    b.cot.forEach((c, j) => {
      if (j === k.to || j === k.thua || j === k.stt || j === k.xa || /^(ma xa|ten xa|xa)$/.test(chuan(c.ten))) return;   // đã ghi ở dòng đầu
      const v = gtc(j);
      if (c.dau && c.cha) { if (c.cha !== cha) { xa(); cha = c.cha; } if (v) dau.push(c.ten); return; }
      xa(); cha = null;
      if (v) html += `<tr><th>${e(c.ten)}</th><td>${e(c.dau ? "✓" : v)}</td></tr>`;
    });
    xa();
    return html;
  }
  // số liệu chính của thửa cho dải thông tin dưới bản đồ (bangdieuhanh.js); chuỗi chưa escape
  function tomTat(i, qh, khac) {
    const t = H.dl.thua[i], n1 = (re) => giaTriBang("n1", i, re), cv = (v) => v.reduce((s, p, j) => { const q = v[(j + 1) % v.length]; return s + VN.geodesicDistance(p[1], p[0], q[1], q[0]); }, 0);
    const jDc = H.dl.nhan.findIndex((n) => /^dia chi/.test(chuan(n))), tl = t.tl && t.tl[0];
    return { i, to: gt(t, "soHieuToBanDo"), so: gt(t, "soThuTuThua"), xa: tenXaCua(t), nhom: nhomCua(t), dt: Number(gt(t, "dienTich")) || null, mucDich: gt(t, "mucDichSuDung"),
      chuVi: t.g.reduce((s, pg) => s + cv(pg[0]), 0),
      chu: (tl && tl.chu) || gt(t, "tenChu") || chuBang("n1", i) || chuBang("tong", i) || chuBang("kh", i), loaiChu: n1(/^loai chu/),
      diaChi: String((jDc >= 0 && t.a[jDc]) || n1(/^dia chi thua/) || ""), tl: tl ? { n: t.tl.length, sbn: tl.sbn || "", thuTuc: tl.thu_tuc || "", tienDo: tl.tien_do || "" } : null,
      thieu: giaTriBang("tong", i, /^thong tin thieu/) || giaTriBang("kh", i, /^thong tin thieu/),
      gcn: n1(/^so phat hanh/) || giaTriBang("tong", i, /^thong tin giay chung nhan/), vaoSo: n1(/^so vao so/), ngayVaoSo: n1(/^ngay vao so/), dangKy: n1(/^thoi diem dang ky/),
      toGcn: n1(/^to .*gcn/), thuaGcn: n1(/^thua .*gcn/), dtGcn: n1(/^dien tich/), mucDichGcn: n1(/^muc dich/), nguonGoc: n1(/^nguon goc/), coN1: !!H.bang.n1,
      x: t.x, lat: t.t[0], lon: t.t[1], kt: H.dl.kt || "", qh: qh || "", khac: (khac || []).map((k) => ({ i: k, ten: tieuDe(H.dl.thua[k]) })), link: chiDuong(t) };
  }
  const chiaSe = (t) => VN.chiaSeViTri && VN.chiaSeViTri(`Thửa đất: ${tieuDe(t)}`, t.t[0], t.t[1],
    [gt(t, "mucDichSuDung"), gt(t, "dienTich") !== "" ? H.h.fmt(gt(t, "dienTich"), 2) + " m²" : ""].filter(Boolean).join(" · "));
  function moThua(i, bay, lngLat, qh, khac) {
    const t = H.dl && H.dl.thua[i]; if (!t || !H.map) return;
    if (H.popup) H.popup.remove();
    const ll = lngLat || [t.t[1], t.t[0]], dai = !!(VN.bdh && VN.bdh.dangBat());       // Bảng điều hành: thông tin nằm ở dải dưới bản đồ, ô đầy đủ chỉ mở khi bấm nút
    const pop = H.popup = new root.maplibregl.Popup({ offset: 6, maxWidth: "360px" }).setLngLat(ll).setHTML(popupHtml(i, qh, khac));
    pop.vnLang = dai; pop.addTo(H.map);
    if (dai) {
      VN.bdh.moThua(tomTat(i, qh, khac), ll, { dong: () => pop.remove(), chiaSe: () => chiaSe(t), mo: (k) => moThua(k, false, lngLat, qh, [i, ...(khac || [])].filter((x) => x !== k)) });
      pop.on("close", () => VN.bdh.dongThua(pop)); VN.bdh.gan(pop);
    }
    if (bay) {
      const b = t.bb;
      H.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, maxZoom: 19, duration: 700 });
    }
    const el = H.popup.getElement && H.popup.getElement();
    if (el) el.addEventListener("toggle", (ev) => {        // nhớ mục đang mở cho thửa sau
      const d = ev.target.closest && ev.target.closest("[data-muc]"); if (!d) return;
      if (d.open) MO.add(d.dataset.muc); else MO.delete(d.dataset.muc);
      try { localStorage.setItem("vn_ht_mo", JSON.stringify([...MO])); } catch (_) { /* bỏ qua */ }
    }, true);
    if (el) el.addEventListener("click", (ev) => {
      const m = ev.target.closest("[data-ht-mo]");
      if (m) { const k = Number(m.dataset.htMo); moThua(k, false, lngLat, qh, [i, ...(khac || [])].filter((x) => x !== k)); return; }
      const c = ev.target.closest("[data-ht-share]");
      if (c) chiaSe(t);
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

  // dòng "Thuộc xã: …" dưới "Thuộc tỉnh/thành phố" của kết quả chuyển đổi (chỉ khi đã nạp hình thửa)
  function xaDiemHtml(rows) {
    if (!H.dl || !rows || !rows.length) return "";
    if (H.nhoXaDl !== H.dl) { H.nhoXaDl = H.dl; H.nhoXa = new WeakMap(); }
    const k = xaTaiDiem(H.dl, rows, H.nhoXa), e = H.h.escapeHtml;
    const ten = (ma) => { const x = H.xaTheoMa.get(ma) || H.dl.dsXa.find((y) => y.ma === ma); return x && x.ten ? "xã " + x.ten : "mã xã " + ma; };
    const ds = [...k.dem].sort((a, b) => b[1] - a[1]), nhieu = ds.length > 1 || k.ngoai > 0;
    const daNap = H.dl.dsXa.map((x) => x.ten || x.ma).join(", ");
    return `<div class="tinh-xa">Thuộc: ` +
      (ds.length ? ds.map(([ma, n]) => `<strong>${e(ten(ma))}</strong>` + (nhieu ? ` (${n} điểm)` : "")).join(", ") : `không điểm nào nằm trong các xã đã nạp`) +
      (k.ngoai && ds.length ? ` · ${k.ngoai} điểm ngoài các xã đã nạp` : "") +
      `<br><small>Theo hình thửa VBDLIS đã nạp (${H.dl.dsXa.length} xã: ${e(daNap)}): điểm nằm trong thửa → xã của thửa` +
      (k.theoRanh ? `; ${k.theoRanh} điểm không nằm trong thửa nào → xét theo ranh xã dựng gần đúng từ hình thửa` : "") + `.</small></div>`;
  }
  // ---- bộ lọc tờ / thửa (ô #ht-lt-to, #ht-lt-th): bản đồ chỉ hiện các thửa khớp (cùng ô chọn xã, bộ lọc nhóm)
  function apLocTT(bay) {
    const oTo = $("ht-lt-to"), oTh = $("ht-lt-th"); if (!oTo) return;
    H.lt = { to: docDs(oTo.value), th: docDs(oTh.value) };
    const co = !!(H.lt.to.length || H.lt.th.length), kq = $("ht-lt-kq"), tom = $("ht-lt-tom");
    const xong = (cuon) => { if (VN.tdTheKq) VN.tdTheKq(cuon); };
    $("ht-lt-xoa").hidden = !co && !oTo.value && !oTh.value;
    locNhom(); veNhom(); setTimeout(veNhan, 50);
    if (!co || !H.dl) { kq.hidden = true; kq.innerHTML = ""; if (tom) tom.hidden = true; xong(); return; }
    const tat = locToThua(H.dl.thua, H.lt.to, H.lt.th), ds = tat.filter((i) => xaHien(H.dl.thua[i])), e = H.h.escapeHtml, an = tat.length - ds.length;
    const nhan = [oTo.value.trim() && `tờ ${oTo.value.trim()}`, oTh.value.trim() && `thửa ${oTh.value.trim()}`].filter(Boolean).join(" · ");
    const SO = 50;
    kq.innerHTML = `<div class="td-kq-dau"><span>📐 Lọc ${e(nhan)}: ${ds.length ? `<b>${soVi(ds.length)}</b> thửa — bản đồ chỉ hiện các thửa này` : "không có thửa nào khớp"}` +
        (an ? ` <small class="muted">(${soVi(an)} thửa ở xã đang ẩn)</small>` : "") + `</span></div>` +
      (ds.length ? `<ul class="td-list">${ds.slice(0, SO).map((i) => { const t = H.dl.thua[i];
        return `<li data-ht="${i}"><b>${e(tieuDe(t))}</b><small>${e([tenNhom(t), gt(t, "mucDichSuDung"), gt(t, "dienTich") !== "" ? H.h.fmt(gt(t, "dienTich"), 1) + " m²" : "", chuCua(t)].filter(Boolean).join(" · "))}</small></li>`; }).join("")}</ul>` +
        (ds.length > SO ? `<small class="muted">và ${soVi(ds.length - SO)} thửa khác (có trên bản đồ) — thu hẹp tờ / thửa để xem hết.</small>` : "") : "");
    kq.hidden = false;
    if (tom) {
      tom.textContent = ds.length ? `📐 ${soVi(ds.length)} thửa khớp — danh sách ở khung ${VN.tdNoiKq ? VN.tdNoiKq() : "bên trái"}` + (an ? ` (${soVi(an)} ở xã đang ẩn)` : "")
        : `Không có thửa nào khớp${an ? ` ở các xã đang hiện (${soVi(an)} thửa ở xã đang ẩn)` : ""}`;
      tom.hidden = false;
    }
    xong(bay);
    if (bay && ds.length) {
      if (ds.length === 1) moThua(ds[0], true);
      else {
        let w = 180, s = 90, ea = -180, n = -90;
        for (const i of ds) { const b = H.dl.thua[i].bb; w = Math.min(w, b[0]); s = Math.min(s, b[1]); ea = Math.max(ea, b[2]); n = Math.max(n, b[3]); }
        H.map.fitBounds([[w, s], [ea, n]], { padding: 50, maxZoom: 18, duration: 700 });
      }
    }
  }

  // ---- ô "Thửa đất gần đây": mỗi điểm vừa chuyển nằm trong thửa nào
  function ganHtml(rows) {
    if (!H.dl || !H.hien || !rows || !rows.length) return "";
    const e = H.h.escapeHtml, out = [];
    rows.slice(0, 12).forEach((r) => {
      const ds = chuaDiemTatCa(H.dl.thua, r.lon, r.lat).filter((i) => xaHien(H.dl.thua[i]));
      ds.forEach((i) => out.push(`<li data-ht="${i}"><span class="sw ht-sw"></span><div><b>${e(r.name)}</b> → ${e(tieuDe(H.dl.thua[i]))}` +
        (ds.length > 1 ? ` <small class="gd-canh">⚠ chồng lấn ${ds.length} thửa</small>` : "") +
        `<div class="muted">${e([tenNhom(H.dl.thua[i]), gt(H.dl.thua[i], "mucDichSuDung"), chuCua(H.dl.thua[i])].filter(Boolean).join(" · "))}</div></div></li>`));
    });
    if (!out.length) return `<div class="ht-gan muted">📐 Các điểm không nằm trong thửa nào của file hình thửa đã nạp.</div>`;
    return `<div class="ht-gan"><strong>📐 Điểm nằm trong thửa</strong> <small class="muted">(hình thửa VBDLIS)</small><ul class="gd-list td-list">${out.join("")}</ul>` +
      (rows.length > 12 ? `<small class="muted">Chỉ xét 12 điểm đầu.</small>` : "") + `</div>`;
  }

  // ---- tìm (gọi từ ô tìm của chế độ Thửa đất, docs/js/thuadat.js)
  const SO_DS = 30;
  function tim(q, bayNeuRieng) {
    if (!H.dl || String(q).trim().length < 2) { if (H.loc) { H.loc = null; veLoc(); } return ""; }
    const ds = timThua(H.dl.thua, q).filter((i) => xaHien(H.dl.thua[i]));   // xã đang ẩn: không tìm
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
        return `<li data-ht="${i}"><b>${e(tieuDe(t))}</b><small>${e([tenNhom(t), chuCua(t), gt(t, "mucDichSuDung")].filter(Boolean).join(" · "))}</small></li>`; }).join("")}</ul>` +
      (ds.length > SO_DS ? `<small class="muted">và ${(ds.length - SO_DS).toLocaleString("vi-VN")} thửa khác (viền đỏ trên bản đồ).</small>` : "");
  }

  // ---- giao diện trong ô dưới nút "Thửa đất"
  function giaoDien(dang) {
    const tt = $("ht-tt"); if (!tt) return;
    if (dang) tt.textContent = dang;
    else if (so()) {
      tt.textContent = `📐 ${so().toLocaleString("vi-VN")} hình thửa` + (nhieuXa() ? ` · ${H.dl.dsXa.length} xã` : "");
      tt.title = `${H.dl.nguon} · file “${H.ten}” nạp lúc ${gio(H.luc)}`;
    } else { tt.textContent = "📐 Chưa nạp hình thửa"; tt.title = "Bấm 📂 chọn 1 hoặc nhiều file .json.gz (mỗi xã một file, hoặc file đã gộp nhiều xã)"; }
    $("ht-xoa").hidden = !so();
    if ($("ht-lt")) $("ht-lt").hidden = !(so() && H.hien);
    veXa(); veNhom(); giaoDienBang();
  }
  // dòng 📑 bảng Excel + chi tiết ghép (ba kiểu bảng dùng song song)
  function giaoDienBang(dang) {
    const tt = $("hb-tt"), ct = $("hb-ct"); if (!tt) return;
    const e = H.h.escapeHtml, ds = cacBang();
    $("hb-xoa").hidden = !ds.length;
    if (dang) { tt.textContent = dang; return; }
    if (!ds.length) {
      tt.textContent = "📑 Chưa nhập bảng Excel";
      tt.title = "Bấm 📑 chọn tệp: bảng tổng đủ 3 nhóm, bảng phân loại thửa đất (KH 515), danh sách thửa nhóm 1 xuất từ VBDLIS (.xlsx, .csv). Chọn được nhiều tệp, nhiều kiểu cùng lúc";
      ct.hidden = true; ct.innerHTML = ""; return;
    }
    const loi = (l) => (H.gh[l] ? H.gh[l].theoXa.filter((o) => o.ma == null) : []);
    tt.textContent = "📑 " + ds.map((l) => `${LB[l].ten}: ${soVi(H.bang[l].dong.length)} dòng${loi(l).length ? " ⚠" : ""}`).join(" · ");
    tt.title = ds.map((l) => `${LB[l].ten} — ${(H.bang[l].tep || [H.bang[l].ten]).join(", ")}, nhập lúc ${gio(H.bang[l].luc)}`).join("\n");
    const chon = ds.map((l) => { const b = H.bang[l];
      return b.cot.map((x, j) => [x, j]).filter(([x, j]) => j === b.k.nhom || (j !== b.k.to && j !== b.k.thua && j !== b.k.xa && !x.dau && x.khac >= 2 && x.khac <= 12))
        .map(([x, j]) => `<option value="${l}:${j}"${l === H.toNay && j === b.k.nhom ? " selected" : ""}>${e(`${LB[l].ten} · ${x.ten}`)} (${x.khac})</option>`).join(""); }).join("");
    let html = `<summary>Chi tiết ghép bảng</summary>` +
      `<label class="hb-chon">Tô màu theo <select id="hb-mau"><option value="">(không tô theo bảng)</option>${chon}</select></label>`;
    if (!H.dl) html += `<div class="muted">Chưa nạp hình thửa (📂) để ghép.</div>`;
    for (const l of ds) {
      const b = H.bang[l], gh = H.gh[l], c = (j) => (j >= 0 && b.cot[j] ? `cột ${b.cot[j].chu} “${b.cot[j].ten}”` : "—");
      html += `<div class="hb-bang"><b>${e(LB[l].ten)}</b> <button type="button" class="ht-mo" data-hb-bo="${l}">Xoá bảng này</button>` +
        `<div>Khoá: mã xã + tờ (${e(c(b.k.to))}) + thửa (${e(c(b.k.thua))})${b.k.xa >= 0 ? `; xã ở ${e(c(b.k.xa))}` : ""}</div>`;
      if (gh) {
        const khongCo = H.dl.thua.length - gh.khop;
        html += `<div>Khớp <b>${soVi(gh.khop)}</b> / ${soVi(H.dl.thua.length)} hình thửa` + (khongCo ? ` · ${soVi(khongCo)} thửa không có trong bảng` : "") + `</div>`;
        if (gh.theoXa.length > 1 || nhieuXa()) html += `<ul class="hb-theo-xa">` + gh.theoXa.map((o) => { const x = H.xaTheoMa.get(o.ma);
          return `<li>${e(o.gt || "(bảng không có cột xã)")} → ${o.ma == null ? `<span class="gd-canh">không có xã hình thửa tương ứng, bỏ qua ${soVi(o.dong)} dòng</span>`
            : `${e(x && x.ten ? "xã " + x.ten : "mã " + o.ma)}: ${soVi(o.khop)}/${soVi(o.dong)} dòng có hình`}</li>`; }).join("") + `</ul>`;
        if (gh.thieu.length) html += `<div class="gd-canh">⚠ ${soVi(gh.thieu.length)} tờ/thửa trong bảng không có hình thửa: ` +
          e(gh.thieu.slice(0, 12).map((x) => (nhieuXa() && x.xa ? x.xa + " " : "") + x.khoa + (x.nhom ? ` (${x.nhom})` : "")).join(", ")) + (gh.thieu.length > 12 ? ", …" : "") +
          ` <button type="button" data-hb-chep="${l}" class="ht-mo" title="Chép danh sách tờ/thửa (dán vào Excel)">Chép</button></div>`;
      }
      html += `<small class="muted">Nguồn: ${e(b.tieuDe || LB[l].ten)}, tệp ${e((b.tep || [b.ten]).join(", "))}, nhập trên máy này lúc ${e(gio(b.luc))}.</small></div>`;
    }
    const mo = ct.open;
    ct.innerHTML = html; ct.open = mo; ct.hidden = false;
  }
  function apDung(rec) {
    return (async () => {
      const ds = rec && (rec.ds || (rec.file ? [{ ten: rec.ten, file: rec.file }] : null));   // rec.file: bản cũ 1 file
      if (!ds || !ds.length) { H.dl = null; H.ten = ""; H.luc = 0; }
      else {
        giaoDien("📐 Đang đọc hình thửa…");
        H.dl = await docFiles(ds); H.ten = rec.ten || ""; H.luc = rec.luc || 0;
      }
      H.hien = VN.thuaDatHien ? VN.thuaDatHien() : true;
      apGhep(); veLop(true); giaoDien(); apLocTT(false); if (VN.veTinhDiem) VN.veTinhDiem();
      if (VN.tlLamChiMuc) VN.tlLamChiMuc();               // Trợ lý hồ sơ: gắn lại tên chủ vào hình thửa mới
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
    })();
  }
  // nạp 1 hoặc nhiều file (mỗi xã một file, hoặc file đã gộp) — thay toàn bộ hình thửa đang có trên máy
  async function nap(files) {
    try {
      giaoDien(`📐 Đang đọc ${files.length > 1 ? files.length + " file" : "file"}…`);
      const ds = files.map((f) => ({ ten: f.name, file: f }));
      const dl = await docFiles(ds);                    // kiểm tra đúng định dạng trước khi lưu
      const rec = { ten: files.map((f) => f.name).join(", "), luc: Date.now(), ds: ds.map((x) => ({ ten: x.ten, file: new Blob([x.file]) })) };
      try { await dbLam("readwrite", (s) => s.put(rec, "file")); } catch (_) { H.h.toast("Không lưu được vào máy (trình duyệt hết chỗ / chế độ ẩn danh) — chỉ dùng trong lần mở này"); }
      H.dl = dl; H.ten = rec.ten; H.luc = rec.luc;
      H.hien = true; if (VN.thuaDatBat) VN.thuaDatBat();   // bật nút "Thửa đất" để thấy ngay
      apGhep(); veLop(true); giaoDien(); apLocTT(false); if (VN.veTinhDiem) VN.veTinhDiem();
      if (VN.tlLamChiMuc) VN.tlLamChiMuc();               // Trợ lý hồ sơ: gắn lại tên chủ vào hình thửa mới
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const t of dl.thua) { b[0] = Math.min(b[0], t.bb[0]); b[1] = Math.min(b[1], t.bb[1]); b[2] = Math.max(b[2], t.bb[2]); b[3] = Math.max(b[3], t.bb[3]); }
      if (isFinite(b[0])) H.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 40, duration: 800 });
      H.h.toast(`Đã nạp ${so().toLocaleString("vi-VN")} hình thửa` + (nhieuXa() ? ` của ${dl.dsXa.length} xã (${dl.dsXa.map((x) => x.ten || x.ma).join(", ")})` : "") + " — chỉ lưu trên máy này", 6000);
    } catch (err) {
      giaoDien();
      H.h.toast(err && err.message ? err.message : String(err), 7000);
    }
  }

  // ---- bảng Excel: đọc → tách theo kiểu bảng (tổng / phân loại / nhóm 1) → gộp → CHỌN XÃ (có gợi ý) → nhập
  async function docBang(files) {
    if (!VN.docBangTinh) throw new Error("Thiếu bộ đọc bảng tính (js/bangtinh.js)");
    const ds = { tong: [], kh: [], n1: [] };
    for (const f of files) {
      const trang = await VN.docBangTinh(await f.arrayBuffer(), f.name);
      let bang = null, loi = null;
      for (const tr of trang) { try { bang = nhanDienBang(tr); break; } catch (err) { loi = loi || err; } }
      if (!bang) throw new Error(`${f.name}: ${loi ? loi.message : "không có trang tính nào"}`);
      const l = loaiBang(bang.cot);
      ds[l === "kh" && tenTong(f.name) ? "tong" : l].push({ tep: f.name, bang: themNhom(bang, f.name) });
    }
    return CAC_LOAI.filter((l) => ds[l].length).map((l) => {
      ds[l].sort((a, b) => a.tep.localeCompare(b.tep, "vi", { numeric: true }));   // Trang_1, Trang_2, …, Trang_10
      const b = gopBang(ds[l]);
      return { ...b, loai: l === "kh" && !ds.tong.length && laBangTong(b) ? "tong" : l };
    });
  }
  async function napBang(files) {
    try {
      giaoDienBang(`📑 Đang đọc ${files.length > 1 ? files.length + " tệp " : ""}Excel…`);
      H.hangCho = await docBang(files);
      giaoDienBang();
      bangTiep();
    } catch (err) {
      H.cho = null; H.hangCho = []; giaoDienBang();
      H.h.toast(err && err.message ? err.message : String(err), 8000);
    }
  }
  function bangTiep() { H.cho = H.hangCho.shift() || null; if (H.cho) moChonXa(); }   // chọn nhiều kiểu cùng lúc → hỏi lần lượt
  function moChonXa() {
    const b = H.cho, dlg = $("hb-dlg"), e = H.h.escapeHtml; if (!b || !dlg) return;
    const dsXa = H.dl ? H.dl.dsXa : [], ds = goiYXa(b, H.dl && H.dl.thua, H.dl && H.dl.cot, dsXa);
    H.cho.xaDs = ds;
    const c = (j) => (j >= 0 && b.cot[j] ? `cột ${b.cot[j].chu} “${b.cot[j].ten}”` : "");
    const nhomGt = b.k.nhom >= 0 ? [...new Set(b.dong.map((d) => d[b.k.nhom]).filter(Boolean))].sort((x, y) => x.localeCompare(y, "vi", { numeric: true })) : [];
    const chon = (o, i) => `<select data-gan="${i}"><option value="">— không nhập —</option>` +
      dsXa.map((x) => `<option value="${e(x.ma)}"${x.ma === o.ma ? " selected" : ""}>${e(x.ten ? "Xã " + x.ten : "Mã " + x.ma)} (${e(x.ma)})</option>`).join("") + `</select>`;
    $("hb-dlg-nd").innerHTML =
      (b.loai === "n1" ? "" : `<label class="hb-chon">Nhập vào <select id="hb-loai">${["tong", "kh"].map((l) => `<option value="${l}"${l === b.loai ? " selected" : ""}>${e(LB[l].ten)}</option>`).join("")}</select></label>`) +
      `<p id="hb-loai-tt"></p>` +
      `<p class="muted small">Tệp: ${e(b.tep.join(", "))}${b.tep.length > 1 ? ` — đã gộp ${b.tep.length} tệp` : ""}, ${soVi(b.dong.length)} dòng.` +
        (b.tieuDe ? `<br>${e(b.tieuDe)}` : "") + `</p>` +
      (H.dl ? `<p>Hình thửa đang nạp: ${dsXa.map((x) => `<b>${e(x.ten ? "xã " + x.ten : "mã " + x.ma)}</b>${x.ten ? ` (${e(x.ma)})` : ""}`).join(", ")} · ${soVi(H.dl.thua.length)} thửa</p>`
        : `<p class="gd-canh">⚠ Chưa nạp hình thửa — nên nạp hình thửa (📂) trước để ứng dụng kiểm tra tờ/thửa khớp và gán đúng xã. Không có hình thửa thì ứng dụng gán theo tên xã khi nạp sau.</p>`) +
      `<fieldset class="hb-xa"><legend>${b.k.xa >= 0 ? (ds.length > 1 ? `Bảng có ${ds.length} xã — gán mỗi xã với xã của hình thửa` : "Gán xã của bảng với xã của hình thửa") : "Bảng không có cột tên xã — chọn xã của hình thửa"}</legend>` +
      ds.map((o, i) => `<div class="hb-xa-dong"><div class="hb-xa-ten"><b>${e(o.gt || "(toàn bộ bảng)")}</b> <small>${soVi(o.dong)} dòng</small>` +
        (o.ma && (o.trungTen || o.khop[o.ma]) ? ` <span class="hb-goiy">${o.trungTen ? "Gợi ý — đúng xã" : "Gợi ý — khớp nhiều nhất"}</span>` : "") + `</div>` +
        (H.dl ? `<label class="hb-xa-gan">→ ${chon(o, i)}</label><small class="hb-xa-kq" data-kq="${i}"></small>`
          : `<label class="hb-xa-gan"><input type="checkbox" data-nhap="${i}" checked> nhập xã này</label>`) + `</div>`).join("") +
      `</fieldset>` +
      `<p class="muted small">Ghép theo khoá <b>mã xã + tờ + thửa</b> — tờ/thửa trùng số ở xã khác không bị nhận nhầm. Tự nhận: tờ = ${e(c(b.k.to))}, thửa = ${e(c(b.k.thua))}` +
        (b.k.nhom >= 0 ? `; tô màu theo ${e(c(b.k.nhom))}: ${e(nhomGt.map((v) => `${v} (${soVi(b.dong.filter((d) => d[b.k.nhom] === v).length)})`).join(", "))}` : "; không thấy cột Nhóm để tô màu (chọn sau trong “Chi tiết ghép bảng”)") +
        (b.k.xa >= 0 ? `; xã ở ${e(c(b.k.xa))}` : "") + `. Chỉ dòng của các xã được chọn nhập mới được lưu, trên máy này.</p>` +
      `<p id="hb-canh" class="gd-canh" hidden></p>`;
    veLoaiCho(); canhXa();
    if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); }
  }
  // dòng "nhận ra: … / thay bảng cùng loại / giữ nguyên bảng khác" của hộp nhập
  function veLoaiCho() {
    const l = H.cho.loai, cu = H.bang[l], e = H.h.escapeHtml, giu = cacBang().filter((x) => x !== l).map((x) => LB[x].ten);
    $("hb-tieude").textContent = `${LB[l].icon} Nhập ${LB[l].ten} — chọn xã`;
    $("hb-loai-tt").innerHTML = `Kiểu bảng: <b>${e(LB[l].ten)}</b>. ` + (cu ? `Thay bảng cùng kiểu đang có (${soVi(cu.dong.length)} dòng)` : "Thêm mới") + (giu.length ? `, giữ nguyên ${e(giu.join(", "))}` : "") + ".";
  }
  // lựa chọn hiện tại trong hộp: [{ o, ma }] (ma = "" → không nhập; chưa có hình thửa → ma = null, gán theo tên xã sau)
  function ganDangChon() {
    if (!H.cho) return [];
    return H.cho.xaDs.map((o, i) => {
      const s = document.querySelector(`#hb-dlg [data-gan="${i}"]`), cb = document.querySelector(`#hb-dlg [data-nhap="${i}"]`);
      return { o, ma: s ? s.value : cb ? (cb.checked ? null : "") : o.ma };
    });
  }
  function canhXa() {
    const p = $("hb-canh"); if (!p || !H.cho) return;
    const e = H.h.escapeHtml, ds = ganDangChon(), ly = [], dem = new Map();
    for (const { o, ma } of ds) {
      const kq = document.querySelector(`#hb-dlg [data-kq="${H.cho.xaDs.indexOf(o)}"]`);
      if (ma) dem.set(ma, (dem.get(ma) || 0) + 1);
      if (!kq) continue;
      if (!ma) {
        const d = o.doan && H.dl && H.dl.dsXa.find((y) => y.ma === o.doan);
        kq.textContent = "không nhập" + (o.gt && !o.trungTen ? " — hình thửa đang nạp không có xã trùng tên" +
          (d ? ` (số tờ/thửa trùng nhiều nhất với ${d.ten ? "xã " + d.ten : "mã " + d.ma}: ${soVi(o.khop[o.doan])} dòng — có thể chỉ là trùng số)` : "") : "");
        kq.className = "hb-xa-kq muted"; continue;
      }
      const x = H.xaTheoMa.get(ma) || (H.dl && H.dl.dsXa.find((y) => y.ma === ma)), n = o.khop[ma] || 0, pt = Math.round((100 * n) / o.dong);
      const khacTen = o.gt && x && x.ten && xaTheoGt(o.gt, [x]) !== x;
      kq.innerHTML = `khớp ${soVi(n)}/${soVi(o.dong)} dòng (${pt}%)` + (khacTen ? ` <span class="gd-canh">⚠ khác tên xã</span>` : "") + (pt < 50 ? ` <span class="gd-canh">⚠ ít dòng có hình</span>` : "");
      kq.className = "hb-xa-kq";
      if (khacTen) ly.push(`“${o.gt}” đang gán vào xã ${x.ten}.`);
    }
    for (const [ma, n] of dem) if (n > 1) { const x = H.dl && H.dl.dsXa.find((y) => y.ma === ma); ly.push(`${n} xã của bảng cùng gán vào ${x && x.ten ? "xã " + x.ten : "mã " + ma} — tờ/thửa có thể bị trộn.`); }
    if (!ds.some(({ ma }) => ma !== "")) ly.push("Chưa chọn xã nào để nhập.");
    p.innerHTML = ly.length ? "⚠ " + ly.map(e).join(" ") : ""; p.hidden = !ly.length;
    $("hb-nhap").disabled = !ds.some(({ ma }) => ma !== "");
  }
  async function nhapBang() {
    const dlg = $("hb-dlg");
    if (!H.cho) return;
    const ds = ganDangChon().filter(({ ma }) => ma !== "");
    if (!ds.length) { H.h.toast("Chưa chọn xã nào để nhập"); return; }
    const gan = {};
    for (const { o, ma } of ds) if (ma) gan[o.gt] = ma;
    const b = locXa(H.cho, ds.map(({ o }) => o.gt)), tep = H.cho.tep, l = H.cho.loai;
    const rec = { ...b, loai: l, gan: Object.keys(gan).length ? gan : undefined, ten: tep.length > 1 ? `${tep[0]} + ${tep.length - 1} tệp` : tep[0], luc: Date.now() };
    H.cho = null; H.dangNhap = true;
    if (dlg.open) dlg.close();
    try { await dbLam("readwrite", (s) => s.put(rec, LB[l].khoa)); } catch (_) { H.h.toast("Không lưu được vào máy (trình duyệt hết chỗ / chế độ ẩn danh) — chỉ dùng trong lần mở này"); }
    H.bang[l] = rec; H.an.clear();
    if (H.to === "tat" || l === "tong") doiTo("");          // bảng tổng vừa nhập → tô theo bảng tổng
    try { localStorage.removeItem("vn_ht_an"); } catch (_) { /* bỏ qua */ }
    if (H.popup) { H.popup.remove(); H.popup = null; }
    apGhep(); veLop(true); giaoDien();
    if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
    $("hb-ct").open = true;
    const gh = H.gh[l];
    H.h.toast(`Đã nhập ${LB[l].ten}: ${soVi(rec.dong.length)} dòng${rec.xa ? " của " + rec.xa : ""}` +
      (gh ? `, khớp ${soVi(gh.khop)} hình thửa${gh.thieu.length ? `, ${soVi(gh.thieu.length)} tờ/thửa không có hình` : ""}` : "") + ". Chỉ lưu trên máy này", 6000);
    bangTiep();
  }
  async function luuBang(l) { try { await dbLam("readwrite", (s) => s.put(H.bang[l], LB[l].khoa)); } catch (_) { /* bỏ qua */ } }
  function doiTo(v) { H.to = v; try { if (v) localStorage.setItem("vn_hb_to", v); else localStorage.removeItem("vn_hb_to"); } catch (_) { /* bỏ qua */ } }
  async function xoaBang(ds) {
    for (const l of ds) { try { await dbLam("readwrite", (s) => s.delete(LB[l].khoa)); } catch (_) { /* bỏ qua */ } H.bang[l] = null; }
    H.an.clear();
    try { localStorage.removeItem("vn_ht_an"); } catch (_) { /* bỏ qua */ }
    if (H.popup) { H.popup.remove(); H.popup = null; }
    apGhep(); veLop(true); giaoDien();
    if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
    H.h.toast(`Đã xoá ${ds.map((l) => LB[l].ten).join(", ")} khỏi máy này`);
  }

  function init(map, helpers) {
    H.map = map; H.h = helpers;
    if (!laQuanTri() || !$("ht-nap")) return;            // người dùng thường: không hiện, không đọc gì
    $("ht-nap").addEventListener("click", () => $("ht-input").click());
    $("ht-input").addEventListener("change", (ev) => { const fs = [...(ev.target.files || [])]; ev.target.value = ""; if (fs.length) nap(fs); });
    $("ht-xa").addEventListener("change", (ev) => {
      const r = ev.target.closest("[data-ranh]");
      if (r) { H.ranh = r.checked; try { localStorage.setItem("vn_ht_ranh", H.ranh ? "1" : "0"); } catch (_) { /* bỏ qua */ } veRanh(); locNhom(); return; }
      const c = ev.target.closest("[data-xa]"); if (!c) return;
      if (c.checked) H.anXa.delete(c.dataset.xa); else H.anXa.add(c.dataset.xa);
      try { localStorage.setItem("vn_ht_anxa", JSON.stringify([...H.anXa])); } catch (_) { /* bỏ qua */ }
      if (H.popup) { H.popup.remove(); H.popup = null; }
      locNhom(); veNhanXa(); veNhom(); setTimeout(veNhan, 50);
      if (H.lt.to.length || H.lt.th.length) apLocTT(false);
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
    });
    $("ht-xa").addEventListener("click", (ev) => {
      const nut = ev.target.closest("[data-xa-bay]"); if (!nut || !H.dl) return;
      const x = H.dl.dsXa.find((y) => y.ma === nut.dataset.xaBay);
      if (x && isFinite(x.bb[0])) H.map.fitBounds([[x.bb[0], x.bb[1]], [x.bb[2], x.bb[3]]], { padding: 40, duration: 800 });
    });
    $("ht-xoa").addEventListener("click", async () => {
      try { await dbLam("readwrite", (s) => s.delete("file")); } catch (_) { await dbXoa(); }
      H.loc = null; if (H.popup) { H.popup.remove(); H.popup = null; }
      await apDung(null);
      H.h.toast("Đã xoá hình thửa khỏi máy này");
    });
    let henLt = 0;
    for (const id of ["ht-lt-to", "ht-lt-th"]) {
      $(id).addEventListener("input", () => { clearTimeout(henLt); henLt = setTimeout(() => apLocTT(true), 400); });
      $(id).addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); clearTimeout(henLt); apLocTT(true); } });
    }
    $("ht-lt-xoa").addEventListener("click", () => { $("ht-lt-to").value = ""; $("ht-lt-th").value = ""; clearTimeout(henLt); apLocTT(false); });
    $("ht-lt-kq").addEventListener("click", (ev) => { const li = ev.target.closest("li[data-ht]"); if (li) moThua(Number(li.dataset.ht), true); });
    $("hb-nap").addEventListener("click", () => $("hb-input").click());
    $("hb-input").addEventListener("change", (ev) => { const fs = [...(ev.target.files || [])]; ev.target.value = ""; if (fs.length) napBang(fs); });
    $("hb-dlg").addEventListener("change", (ev) => { if (ev.target.matches("[data-gan], [data-nhap]")) canhXa(); else if (ev.target.id === "hb-loai" && H.cho) { H.cho.loai = ev.target.value; veLoaiCho(); } });
    $("hb-nhap").addEventListener("click", nhapBang);
    $("hb-huy").addEventListener("click", () => $("hb-dlg").close());
    $("hb-dlg").addEventListener("close", () => { if (H.dangNhap) { H.dangNhap = false; return; } H.cho = null; setTimeout(bangTiep, 0); });   // huỷ một bảng → hỏi bảng kế (nếu có)
    $("hb-xoa").addEventListener("click", () => xoaBang(cacBang()));
    $("hb-ct").addEventListener("change", (ev) => {
      if (ev.target.id !== "hb-mau") return;
      const [l, j] = ev.target.value.split(":");
      if (l) { H.bang[l].k.nhom = Number(j); luuBang(l); }
      doiTo(l || "tat"); H.an.clear();
      try { localStorage.removeItem("vn_ht_an"); } catch (_) { /* bỏ qua */ }
      apGhep(); veLop(true); giaoDien();
    });
    $("hb-ct").addEventListener("click", (ev) => {
      const bo = ev.target.closest("[data-hb-bo]"), ch = ev.target.closest("[data-hb-chep]");
      if (bo) { const l = bo.dataset.hbBo; if (confirm(`Xoá ${LB[l].ten} khỏi máy này?`)) xoaBang([l]); return; }
      const gh = ch && H.gh[ch.dataset.hbChep]; if (!gh) return;
      const txt = "Xã\tTờ\tThửa\tNhóm\n" + gh.thieu.map((x) => (x.xa || x.ma || "") + "\t" + x.khoa.replace("/", "\t") + "\t" + x.nhom).join("\n");
      const xong = () => H.h.toast(`Đã chép ${soVi(gh.thieu.length)} tờ/thửa — dán vào Excel`);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(xong, () => H.h.toast("Không chép được — trình duyệt chặn"));
    });
    // chỉnh màu / độ đậm: kéo / chọn là thấy ngay, thả mới lưu
    const chinh = (ev, luu) => {
      const m = ev.target.closest("[data-mau]"), d = ev.target.closest("[data-dam]");
      if (!m && !d) return false;
      const k = (m || d).dataset[m ? "mau" : "dam"];
      MAU[k] = { ...(MAU[k] || {}) };
      if (m) MAU[k].mau = m.value;
      else { MAU[k].dam = Number(d.value) / 100; const sp = d.parentElement.querySelector("span"); if (sp) sp.textContent = d.value + "%"; }
      H.tm = apMau(H.tm0); sonLai();
      if (luu) { luuMau(); if (!$("ht-nhom").querySelector("[data-mau-md]")) veNhom(); }
      return true;
    };
    $("ht-nhom").addEventListener("input", (ev) => { chinh(ev, false); });
    $("ht-nhom").addEventListener("click", (ev) => {
      if (!ev.target.closest("[data-mau-md]")) return;
      MAU = {}; luuMau(); H.tm = apMau(H.tm0); sonLai(); veNhom();
    });
    $("ht-nhom").addEventListener("change", (ev) => {
      if (chinh(ev, true)) return;
      const c = ev.target.closest("[data-nh]"); if (!c) return;
      const nh = Number(c.dataset.nh);
      if (c.checked) H.an.delete(nh); else H.an.add(nh);
      try { localStorage.setItem("vn_ht_an", JSON.stringify([...H.an])); } catch (_) { /* bỏ qua */ }
      locNhom(); setTimeout(veNhan, 50);
    });
    map.on("click", "ht-fill", (ev) => {
      if (VN.dangGhim || VN.dangVe) return;               // đang đặt ghim thửa mới / đang vẽ hình (hinhve.js)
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
    map.on("moveend", () => { veNhan(); veNhanXa(); });
    map.on("sourcedata", (ev) => { if (ev.sourceId === "ht" && ev.isSourceLoaded) veNhan(); });
    giaoDien();
    (async () => {
      for (const l of CAC_LOAI) { const b = await dbLam("readonly", (s) => s.get(LB[l].khoa)).catch(() => null); if (b && Array.isArray(b.dong)) H.bang[l] = b; }
      const b = H.bang.kh;                                 // bản trước 24/12/2026 chỉ có một chỗ chứa: bảng nhóm 1 nằm ở khoá "bang" → dời sang chỗ của nó
      if (b && loaiBang(b.cot) === "n1") {
        H.bang.kh = null;
        if (!H.bang.n1) { H.bang.n1 = { ...b, loai: "n1" }; await luuBang("n1"); }
        await dbLam("readwrite", (s) => s.delete("bang")).catch(() => null);
      }
    })().catch(() => null)
      .then(() => { giaoDienBang(); return dbLam("readonly", (s) => s.get("file")); })
      .then((rec) => apDung(rec)).catch(() => { /* chưa có / trình duyệt không cho → bỏ qua */ });
  }

  Object.assign(VN, {
    hinhThuaInit: init,
    hinhThuaSo: so,
    hinhThuaSoLoc: () => (H.loc ? H.loc.length : 0),
    hinhThuaXaDiem: xaDiemHtml,
    hinhThuaBoLoc: () => { if ($("ht-lt-to")) { $("ht-lt-to").value = ""; $("ht-lt-th").value = ""; apLocTT(false); } },
    hinhThuaHien: (v) => { H.hien = !!v; veLop(); veXa(); veNhom(); if ($("ht-lt")) $("ht-lt").hidden = !(so() && H.hien); },
    hinhThuaTaiDiem: taiDiem,
    hinhThuaGan: ganHtml,
    hinhThuaTim: tim,
    hinhThuaMo: (i) => moThua(i, true),
    // liên kết MicroStation (microstation.js): thửa chứa điểm (nhỏ nhất trước), số liệu chính, mở thông tin tại điểm
    hinhThuaChua: (lon, lat) => {
      if (!H.dl) return { coDl: false, ds: [], xa: "" };
      const dt = (k) => Number(gt(H.dl.thua[k], "dienTich")) || Infinity, ma = maXaTai(lat, lon), x = ma && H.dl.dsXa.find((y) => String(y.ma) === ma);
      return { coDl: true, ds: chuaDiemTatCa(H.dl.thua, lon, lat).filter((i) => xaHien(H.dl.thua[i])).sort((p, q) => dt(p) - dt(q)), xa: x && x.ten ? "xã " + x.ten : "" };
    },
    hinhThuaTomTat: (i, khac) => tomTat(i, "", khac),
    hinhThuaMoTai: (ds, ll) => moThua(ds[0], false, ll, quyHoachTai(H.map.project(ll)), ds.slice(1)),
    hinhThuaDong: () => { if (H.popup) { H.popup.remove(); H.popup = null; } },
    hinhThuaDsXa: () => (H.dl ? H.dl.dsXa : []),
    hinhThuaMaXaTai: maXaTai,
    // góc của các thửa ĐANG HIỆN trong khung [tây, nam, đông, bắc] → [{lon, lat, ten}] (noidiem.js bắt điểm); mỗi vị trí một lần
    hinhThuaGoc: (w, s, e, n) => {
      const co = new Map(); if (!H.dl || !H.hien || !H.map || H.map.getZoom() < 12) return [];
      for (const t of H.dl.thua) {
        const b = t.bb; if (b[0] > e || b[2] < w || b[1] > n || b[3] < s || !hienLoc(t) || (H.tm && H.an.has(t.nhH || 0))) continue;
        for (const pg of t.g) for (const v of pg) for (const c of v) {
          if (c[0] < w || c[0] > e || c[1] < s || c[1] > n) continue;
          const k = c[0].toFixed(7) + "," + c[1].toFixed(7), o = co.get(k), so = `${gt(t, "soHieuToBanDo")}/${gt(t, "soThuTuThua")}`;
          if (!o) co.set(k, { lon: c[0], lat: c[1], ds: [so] }); else if (!o.ds.includes(so)) o.ds.push(so);
        }
      }
      return [...co.values()].map((o) => ({ lon: o.lon, lat: o.lat, ten: "Góc thửa " + o.ds.slice(0, 3).join(", ") + (o.ds.length > 3 ? "…" : "") }));
    },
    hinhThuaTroLy: ganTroLy,
  });
})(typeof window !== "undefined" ? window : globalThis);
