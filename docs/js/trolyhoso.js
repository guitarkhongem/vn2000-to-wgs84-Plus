/*
 * Trợ lý hồ sơ (kho riêng TROLY_HOSO) → tên chủ sử dụng cho chế độ ẩn "Thửa đất" (chỉ máy đã bật cờ quản trị ?thuadat).
 *
 * Nguồn, theo thứ tự:
 *  1. Trợ lý đang chạy trên cùng máy: GET http://127.0.0.1:8765/api/bando (troly/lienket.py của TROLY_HOSO) — chỉ các trường
 *     bản đồ cần (số biên nhận, người nộp / chủ SDĐ, vợ/chồng, xã, mã xã, tờ/thửa, thủ tục, ngày tiếp nhận, tiến độ);
 *     KHÔNG có CCCD, SĐT, năm sinh, địa chỉ. Trợ lý chỉ cho trang guitarkhongem.github.io đọc đúng đường này.
 *     Chrome hỏi quyền "truy cập thiết bị trên mạng cục bộ" lần đầu. Cổng khác 8765: localStorage "vn_tl_cong".
 *  2. File QuanLyHoSo.xlsx của Trợ lý (sheet HOSO), liên kết bằng nút 📂: chỉ lưu ĐƯỜNG LIÊN KẾT tới file (FileSystemFileHandle)
 *     trong IndexedDB "vn_troly"; mỗi lần mở trang / bấm ⟳ đọc lại file (Chrome có thể hỏi lại quyền đọc → bấm 📂).
 *     Trình duyệt không liên kết được file (điện thoại…): chọn file, chỉ đọc trong phiên đó.
 * Tên, hồ sơ KHÔNG lưu vào máy, không gửi đi đâu — chỉ nằm trong bộ nhớ trang.
 *
 * Ghép vào thửa: MÃ XÃ + SỐ TỜ + SỐ THỬA. Mã xã = 5 số đầu số biên nhận VBDLIS (19441… = Hướng Phùng); hồ sơ không có số
 * biên nhận 16 số → theo tên xã (so với tên xã trong file hình thửa). Tách tờ/thửa GIỐNG HỆT troly/lienket.py (thua_cua):
 * Số tờ + Số thửa (1 ô nhiều thửa "122.130.165", "69+74"), Số tờ mới + Số thửa mới, "Thửa khác (cùng HS)" dạng "366(29)"
 * = thửa(tờ); bỏ số 0 đầu; ô Số tờ có nhiều số → bỏ (tránh ghép nhầm). Một thửa nhiều hồ sơ: hồ sơ tiếp nhận mới nhất đứng đầu.
 * Tên trong Trợ lý ĐƯỢC ƯU TIÊN (cập nhật cuối cùng) hơn tên VBDLIS của hình thửa, bảng Excel KH 515 và AppSheet;
 * tên ở nguồn khác vẫn hiện, khác nhau thì có ⚠ để rà soát.
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  const boDau = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const tenXa = (s) => boDau(s).replace(/[^a-z0-9]+/g, " ").trim().replace(/^(xa|phuong|thi tran|dac khu)\s+/, "");

  // ======================================================================= phần thuần (kiểm thử: docs/tests.html)
  const boDuoi0 = (v) => { const s = String(v == null ? "" : v).trim(); return /^\d+\.0+$/.test(s) ? s.replace(/\.0+$/, "") : s; };
  const soNguyen = (s) => String(parseInt(s, 10));
  // các cặp [tờ, thửa] của 1 hồ sơ { so_to, so_thua, so_to_moi, so_thua_moi, thua_khac } — như thua_cua() của troly/lienket.py
  function thuaCua(r) {
    const out = [], co = new Set();
    const them = (to, ths) => {
      const tos = boDuoi0(to).match(/\d+/g) || [];
      if (tos.length !== 1) return;                      // không rõ tờ nào → bỏ
      const t = soNguyen(tos[0]);
      for (const th of boDuoi0(ths).match(/\d+/g) || []) {
        const k = [t, soNguyen(th)];
        if (!co.has(k.join("/"))) { co.add(k.join("/")); out.push(k); }
      }
    };
    them(r.so_to, r.so_thua);
    them(r.so_to_moi, r.so_thua_moi);
    for (const m of String(r.thua_khac || "").matchAll(/(\d+)\s*\(\s*(\d+)\s*\)/g)) them(m[2], m[1]);
    return out;
  }
  const p2 = (n) => String(n).padStart(2, "0");
  // ngày trong .xlsx là số ngày kiểu Excel (46100.66…) → "dd/mm/yyyy HH:MM" như Trợ lý trả qua /api/bando
  function ngay(v) {
    const s = String(v == null ? "" : v).trim();
    if (/^\d{5}(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) {
      const d = new Date(Math.round((+s - 25569) * 1440) * 60000);
      return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
    }
    return s;
  }
  const moc = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2}):(\d{2}))?/.exec(String(s || "")); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)) : 0; };
  // tên cột sheet HOSO của QuanLyHoSo.xlsx (COLUMNS trong troly/store.py)
  const COT = { sbn: "Số biên nhận", chu: "Người nộp / Chủ SDĐ", vo_chong: "Vợ/chồng", xa: "Xã", so_to: "Số tờ", so_thua: "Số thửa",
    so_to_moi: "Số tờ mới", so_thua_moi: "Số thửa mới", thua_khac: "Thửa khác (cùng HS)", thu_tuc: "Thủ tục", tiep_nhan: "Tiếp nhận",
    tien_do: "Tiến độ", buoc: "Bước xử lý", trong_ds: "Còn trong DS VBDLIS", them_luc: "Ngày thêm",
    lat_long: "Vĩ độ, kinh độ", han_tra: "Hẹn trả" };
  // các trang tính (VN.docBangTinh) của QuanLyHoSo.xlsx → { tong, ho_so } cùng dạng /api/bando
  function tuBang(ds) {
    const tr = (ds || []).find((t) => t.ten === "HOSO") || (ds || []).find((t) => (t.hang[0] || []).some((v) => String(v).trim() === COT.sbn));
    if (!tr) throw new Error("Không thấy sheet HOSO — hãy chọn file QuanLyHoSo.xlsx của Trợ lý hồ sơ");
    const h = (tr.hang[0] || []).map((v) => String(v == null ? "" : v).trim()), ix = {};
    for (const [k, ten] of Object.entries(COT)) ix[k] = h.indexOf(ten);
    if (ix.sbn < 0 || ix.so_to < 0 || ix.so_thua < 0) throw new Error("Sheet HOSO thiếu cột Số biên nhận / Số tờ / Số thửa");
    let tong = 0;
    const hoSo = [];
    for (const r of tr.hang.slice(1)) {
      const g = (k) => (ix[k] >= 0 && r && r[ix[k]] != null ? String(r[ix[k]]).trim() : "");
      const sbn = g("sbn");
      if (!sbn) continue;                                 // Trợ lý cũng bỏ dòng không có số biên nhận
      tong++;
      const thua = thuaCua({ so_to: g("so_to"), so_thua: g("so_thua"), so_to_moi: g("so_to_moi"), so_thua_moi: g("so_thua_moi"), thua_khac: g("thua_khac") });
      if (!thua.length && !viTri(g("lat_long"))) continue;
      hoSo.push({ lat_long: g("lat_long"), han_tra: g("han_tra"), sbn, chu: g("chu"), vo_chong: g("vo_chong"), xa: g("xa"), ma_xa: /^\d{16}$/.test(sbn) ? sbn.slice(0, 5) : "", thua,
        thu_tuc: g("thu_tuc"), tiep_nhan: ngay(g("tiep_nhan")), tien_do: g("tien_do"), buoc: g("buoc"), trong_ds: g("trong_ds"), them_luc: ngay(g("them_luc")) });
    }
    return { tong, ho_so: hoSo };
  }
  // "16.69, 106.51" / "16,69 106,51" / link Google Maps → [lat, lon] (như bando.doc_lat_long của TROLY_HOSO)
  function viTri(v) {
    const s = String(v == null ? "" : v).trim();
    if (!s) return null;
    let la, lo;
    const m = /(?:@|[?&](?:q|query|destination|ll)=)(-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(s);
    if (m) { la = +m[1]; lo = +m[2]; } else {
      let so = s.match(/-?\d+(?:[.,]\d+)?/g) || [];
      if (so.length === 4 && so.every((x) => !/[.,]/.test(x))) so = [so[0] + "." + so[1], so[2] + "." + so[3]];
      if (so.length !== 2) return null;
      [la, lo] = so.map((x) => +x.replace(",", "."));
    }
    if (la >= 100 && la <= 120 && lo >= 5 && lo <= 25) [la, lo] = [lo, la];
    return Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? [la, lo] : null;
  }
  // chỉ mục "mã xã|tờ|thửa" → [hồ sơ] (mới nhất đầu). dsXa: danh sách xã của hình thửa (để đổi tên xã → mã khi không có số biên nhận)
  function chiMuc(hoSo, dsXa) {
    const theoTen = new Map((dsXa || []).filter((x) => x.ten).map((x) => [tenXa(x.ten), String(x.ma)]));
    const idx = new Map();
    let koXa = 0, lech = 0;
    for (const r of hoSo || []) {
      const maTen = r.xa ? theoTen.get(tenXa(r.xa)) : undefined;
      const ma = String(r.ma_xa || maTen || "");
      if (r.ma_xa && maTen && maTen !== String(r.ma_xa)) lech++;
      if (!ma) { koXa++; continue; }
      for (const [to, th] of r.thua || []) {
        const k = `${ma}|${to}|${th}`;
        if (!idx.has(k)) idx.set(k, []);
        if (!idx.get(k).includes(r)) idx.get(k).push(r);
      }
    }
    const t = (r) => moc(r.tiep_nhan) || moc(r.them_luc);
    for (const ds of idx.values()) ds.sort((a, b) => t(b) - t(a));
    return { idx, koXa, lech };
  }
  // cùng một người? (bỏ dấu, bỏ "ông / bà / hộ ông…" ở đầu; tên này nằm trong tên kia — VBDLIS hay ghi nhiều chủ một ô)
  const goc = (s) => boDau(s).replace(/[^a-z0-9]+/g, " ").trim().replace(/^(ho gia dinh( ong| ba)?|ho ong|ho ba|ong|ba)\s+/, "");
  function cungTen(a, b) { const x = goc(a), y = goc(b); return !x || !y || x === y || x.includes(y) || y.includes(x); }
  const soK = (v) => { const m = boDuoi0(v).match(/^\d+$/); return m ? soNguyen(m[0]) : ""; };

  Object.assign(VN, { tlViTri: viTri, tlThuaCua: thuaCua, tlTuBang: tuBang, tlChiMuc: chiMuc, tlCungTen: cungTen, tlNgay: ngay });

  if (typeof document === "undefined") return;

  // ======================================================================= giao diện (dòng 👤 trong ô dưới nút "Thửa đất")
  const T = { bat: false, hoSo: [], tong: 0, nguon: "", may: "", tep: "", sua: "", luc: 0, idx: new Map(), koXa: 0, lech: 0, khop: 0,
    dang: "", loi: "", canQuyen: false, h: null, tay: null, cong: 8765, he: null, map: null, ghim: [] };
  const $ = (id) => document.getElementById(id);
  const laQuanTri = () => { try { return localStorage.getItem("vn_tk_admin") === "1"; } catch (_) { return false; } };
  const soVi = (n) => Number(n || 0).toLocaleString("vi-VN");
  const gio = (t) => (t ? new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "");
  const e = (s) => (T.he ? T.he.escapeHtml(s) : String(s == null ? "" : s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`));
  const luuBat = () => { try { localStorage.setItem("vn_tl_bat", T.bat ? "1" : "0"); } catch (_) { /* bỏ qua */ } };

  function moDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("vn_troly", 1);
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

  async function docApi() {
    const ctl = new AbortController(), hen = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(`http://127.0.0.1:${T.cong}/api/bando`, { cache: "no-store", signal: ctl.signal });
      if (r.status === 404) throw new Error("Trợ lý hồ sơ trên máy này là bản cũ (chưa có /api/bando) — đồng bộ GitHub rồi mở lại Trợ lý");
      if (r.status === 403) throw new Error("Trợ lý hồ sơ từ chối trang này (403)");
      if (!r.ok) throw new Error(`Trợ lý hồ sơ trả lỗi ${r.status}`);
      const j = await r.json();
      if (!j || !Array.isArray(j.ho_so)) throw new Error("Dữ liệu Trợ lý hồ sơ không đúng dạng");
      return j;
    } finally { clearTimeout(hen); }
  }
  async function docTep(file) {
    if (!VN.docBangTinh) throw new Error("Thiếu bộ đọc Excel (bangtinh.js)");
    const k = tuBang(await VN.docBangTinh(await file.arrayBuffer(), file.name));
    return { ...k, tep: file.name, sua_luc: file.lastModified ? gio(file.lastModified) : "" };
  }
  function dung(j, nguon) {
    T.hoSo = j.ho_so || []; T.tong = j.tong || T.hoSo.length; T.nguon = nguon; T.may = j.may || ""; T.tep = j.tep || "";
    T.sua = j.sua_luc || ""; T.luc = Date.now(); T.loi = ""; T.canQuyen = false;
    lamChiMuc(); veGhim();
  }
  // dựng lại chỉ mục (gọi cả khi hình thửa vừa nạp / xoá vì tên xã → mã xã theo danh sách xã của hình thửa)
  function lamChiMuc() {
    const truoc = T.idx.size, k = chiMuc(T.bat ? T.hoSo : [], VN.hinhThuaDsXa ? VN.hinhThuaDsXa() : []);
    T.idx = k.idx; T.koXa = k.koXa; T.lech = k.lech;
    if (T.idx.size || truoc) {                           // chưa liên kết và chưa từng có dữ liệu: không phải gắn / gỡ gì
      T.khop = VN.hinhThuaTroLy ? VN.hinhThuaTroLy() : 0; // gắn vào hình thửa (tìm theo tên, danh sách, ô thông tin)
      if (VN.tdTroLy) VN.tdTroLy();                      // chấm Google Sheets
    }
    giaoDien();
  }
  const loiMang = (err) => (err && err.name === "AbortError" ? "Trợ lý hồ sơ không trả lời"
    : err instanceof TypeError ? "Trợ lý hồ sơ không chạy trên máy này (hoặc chưa cho phép truy cập mạng cục bộ)" : (err && err.message) || String(err));
  // đọc lại: Trợ lý đang chạy → file đã liên kết → file chọn tay trong phiên. nguoiBam: được hỏi quyền đọc file (cần thao tác người dùng)
  async function napLai(nguoiBam) {
    if (T.dang) return;
    T.dang = "👤 Đang đọc Trợ lý hồ sơ…"; giaoDien();
    let loiApi = "";
    try { dung(await docApi(), "api"); T.dang = ""; giaoDien(); return; } catch (err) { loiApi = loiMang(err); }
    try {
      const h = T.h || (await dbLam("readonly", (s) => s.get("tep")).catch(() => null));
      if (h && h.getFile) {
        T.h = h;
        let q = h.queryPermission ? await h.queryPermission({ mode: "read" }) : "granted";
        if (q !== "granted" && nguoiBam && h.requestPermission) q = await h.requestPermission({ mode: "read" });
        if (q === "granted") dung(await docTep(await h.getFile()), "tep");
        else { T.loi = `${loiApi}. Bấm 📂 để cho phép đọc lại file ${h.name}`; T.canQuyen = true; }
      } else if (T.tay) dung(T.tay, "tep");
      else T.loi = `${loiApi}. Bấm 📂 để liên kết file QuanLyHoSo.xlsx`;
    } catch (err) { T.loi = `${loiApi}; đọc file lỗi: ${(err && err.message) || err}`; }
    T.dang = ""; giaoDien();
  }
  async function bamTep() {
    if (T.dang) return;
    if (T.h && T.canQuyen && T.h.requestPermission) {    // file đã liên kết, Chrome cần hỏi lại quyền đọc: hỏi ngay trong lần bấm này
      const q = await T.h.requestPermission({ mode: "read" }).catch(() => "denied");
      if (q === "granted") { T.bat = true; luuBat(); await napLai(false); return; }
    }
    if (root.showOpenFilePicker) {
      let h;
      try {
        [h] = await root.showOpenFilePicker({ multiple: false, types: [{ description: "QuanLyHoSo.xlsx (Trợ lý hồ sơ)",
          accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } }] });
      } catch (err) { if (err && err.name !== "AbortError") T.he.toast("Không mở được hộp chọn file: " + (err.message || err)); return; }
      try {
        T.dang = "👤 Đang đọc file…"; giaoDien();
        const kq = await docTep(await h.getFile());       // đọc thử trước khi lưu liên kết: chọn nhầm file thì báo ngay
        T.h = h; try { await dbLam("readwrite", (s) => s.put(h, "tep")); } catch (_) { /* trình duyệt không lưu được liên kết: dùng trong phiên */ }
        T.bat = true; luuBat(); T.dang = ""; dung(kq, "tep");
        T.he.toast(`Đã liên kết ${h.name}: ${soVi(kq.ho_so.length)} hồ sơ có tờ/thửa. Khi Trợ lý hồ sơ đang chạy, bản đồ đọc thẳng từ Trợ lý`, 6000);
      } catch (err) { T.dang = ""; giaoDien(); T.he.toast((err && err.message) || String(err), 6000); }
      return;
    }
    $("tl-input").click();                               // trình duyệt không liên kết được file: chọn file, đọc trong phiên
  }
  async function chonTay(file) {
    try {
      T.dang = "👤 Đang đọc file…"; giaoDien();
      const kq = await docTep(file);
      T.tay = kq; T.bat = true; luuBat(); T.dang = ""; dung(kq, "tep");
      T.he.toast(`Đã đọc ${file.name}: ${soVi(kq.ho_so.length)} hồ sơ (chỉ trong lần mở trang này)`, 5000);
    } catch (err) { T.dang = ""; giaoDien(); T.he.toast((err && err.message) || String(err), 6000); }
  }
  async function goLienKet() {
    try { await dbLam("readwrite", (s) => s.delete("tep")); } catch (_) { /* bỏ qua */ }
    Object.assign(T, { bat: false, hoSo: [], tong: 0, nguon: "", may: "", tep: "", sua: "", luc: 0, loi: "", canQuyen: false, h: null, tay: null });
    luuBat(); lamChiMuc(); veGhim();
    T.he.toast("Đã gỡ liên kết Trợ lý hồ sơ (bản đồ không còn dùng tên chủ từ Trợ lý)");
  }

  // ---- dấu ghim: hồ sơ có "Vĩ độ, kinh độ" trong Trợ lý → ghim (đỏ: còn < 3 ngày tới hẹn trả / quá hạn; vàng: đang làm; xám: đã xong)
  const XONG = ["Hoàn thành", "Đã chuyển / trả", "Trả hồ sơ"];
  const SVG_GHIM = (mau) => `<svg width="30" height="42" viewBox="0 0 40 54" aria-hidden="true">
    <line x1="20" y1="22" x2="20" y2="53" stroke="#4a4f57" stroke-width="3" stroke-linecap="round"/>
    <circle cx="20" cy="13" r="11.5" fill="${mau}" stroke="#5f4b00" stroke-width="1.6"/><circle cx="16" cy="9" r="3.6" fill="#fff" fill-opacity=".6"/></svg>`;
  function veGhim() {
    for (const m of T.ghim) m.remove();
    T.ghim = [];
    if (!T.map || !T.bat || !root.maplibregl) return;
    for (const r of T.hoSo) {
      const p = viTri(r.lat_long); if (!p) continue;
      const xong = XONG.includes(r.tien_do) || ["Không", "Lịch sử"].includes(r.trong_ds), han = moc(r.han_tra);
      const mau = xong ? "#9e9e9e" : han && han - Date.now() < 3 * 864e5 ? "#e53939" : "#fdd835";
      const el = document.createElement("div");
      el.className = "td-pin"; el.style.cursor = "pointer"; el.innerHTML = SVG_GHIM(mau); el.title = r.chu || r.sbn;
      const u = `https://www.google.com/maps/dir/?api=1&destination=${p[0].toFixed(7)},${p[1].toFixed(7)}&dir_action=navigate`;
      const pop = new root.maplibregl.Popup({ maxWidth: "320px", offset: [0, -38] }).setHTML(`<div class="lf-pop"><b>📍 ${e(r.chu || "(chưa có tên)")}</b>
        <table><tr><th>Số biên nhận</th><td>${e(r.sbn)}</td></tr>${(r.thua || []).length ? `<tr><th>Tờ / thửa</th><td>${e(r.thua.map(([to, th]) => to + " / " + th).join("; "))}</td></tr>` : ""}
        ${r.xa ? `<tr><th>Xã</th><td>${e(r.xa)}</td></tr>` : ""}${r.thu_tuc ? `<tr><th>Thủ tục</th><td>${e(r.thu_tuc)}</td></tr>` : ""}
        ${r.han_tra ? `<tr><th>Hẹn trả</th><td>${e(r.han_tra)}</td></tr>` : ""}${r.tien_do || r.buoc ? `<tr><th>Tiến độ</th><td>${e([r.tien_do, r.buoc].filter(Boolean).join(" · "))}</td></tr>` : ""}</table>
        <div style="margin-top:6px"><a class="btn small" href="${u}" target="_blank" rel="noopener">🚗 Chỉ đường</a> <small class="muted">${p[0].toFixed(6)}, ${p[1].toFixed(6)}</small></div></div>`);
      el.addEventListener("click", (ev) => ev.stopPropagation());   // không mở ô thông tin thửa phía dưới ghim
      T.ghim.push(new root.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([p[1], p[0]]).setPopup(pop).addTo(T.map));
    }
    giaoDien();
  }

  function nguonTxt() {
    if (!T.luc) return "";
    return "Trợ lý hồ sơ VBDLIS — " + (T.nguon === "api" ? `đọc thẳng từ Trợ lý đang chạy (localhost:${T.cong}${T.may ? ", máy " + T.may : ""})${T.tep ? ", " + T.tep : ""}`
      : `file ${T.tep}${T.tay ? " (chọn tay)" : ""}`) + `, sheet HOSO${T.sua ? `, file sửa lúc ${T.sua}` : ""}; đọc lúc ${gio(T.luc)}`;
  }
  function giaoDien() {
    const tt = $("tl-tt"); if (!tt) return;
    $("tl-xoa").hidden = !T.bat;
    if (T.dang) { tt.textContent = T.dang; return; }
    if (!T.bat) {
      tt.textContent = "👤 Chưa liên kết Trợ lý hồ sơ";
      tt.title = "⟳ đọc từ Trợ lý hồ sơ đang chạy trên máy này (localhost:" + T.cong + "); 📂 liên kết file QuanLyHoSo.xlsx (khi Trợ lý không chạy).\n" +
        "Tên chủ trong Trợ lý được ưu tiên khi khớp mã xã + số tờ + số thửa. Không lưu tên vào máy.";
      return;
    }
    if (!T.luc) { tt.textContent = "👤 " + (T.loi || "Chưa đọc được Trợ lý hồ sơ"); tt.title = T.loi; return; }
    const coHt = VN.hinhThuaSo && VN.hinhThuaSo() > 0;
    tt.textContent = `👤 ${soVi(T.hoSo.length)} hồ sơ Trợ lý` + (coHt ? ` · ${soVi(T.khop)} thửa khớp` : "") + (T.ghim.length ? ` · 📍${soVi(T.ghim.length)}` : "") + (T.nguon === "tep" ? " (file)" : "") + (T.loi ? " ⚠" : "");
    tt.title = nguonTxt() + `\n${soVi(T.hoSo.length)}/${soVi(T.tong)} hồ sơ có tờ/thửa; ghép theo mã xã + tờ + thửa` +
      (coHt ? ` — ${soVi(T.khop)} hình thửa có tên chủ từ Trợ lý` : " (nạp hình thửa 📂 để gắn vào thửa)") +
      (T.koXa ? `\n${soVi(T.koXa)} hồ sơ không xác định được xã — bỏ qua` : "") +
      (T.lech ? `\n${soVi(T.lech)} hồ sơ có tên xã khác mã xã trong số biên nhận — dùng mã trong số biên nhận` : "") +
      (T.loi ? `\n⚠ Lần đọc lại gần nhất lỗi: ${T.loi} — đang dùng dữ liệu đọc lúc ${gio(T.luc)}` : "");
  }

  // ---- dùng ở hinhthua.js / thuadat.js
  const cua = (mx, to, th) => (T.bat && T.idx.size && mx ? T.idx.get(`${mx}|${to}|${th}`) || null : null);
  // chấm Google Sheets: { to, thua, xa } của dòng + vị trí → hồ sơ (xã theo cột xã của bảng, không có thì theo hình thửa tại điểm)
  function choDiem(o, lat, lon) {
    if (!T.bat || !T.idx.size || !o) return null;
    const to = soK(o.to), th = soK(o.thua);
    if (!to || !th) return null;
    let ma = "";
    if (o.xa) { const x = (VN.hinhThuaDsXa ? VN.hinhThuaDsXa() : []).find((y) => y.ten && tenXa(y.ten) === tenXa(o.xa)); if (x) ma = String(x.ma); }
    if (!ma && VN.hinhThuaMaXaTai) ma = VN.hinhThuaMaXaTai(lat, lon) || "";
    return ma ? cua(ma, to, th) : null;
  }
  // các dòng <tr> chèn đầu bảng của ô thông tin thửa. ds: hồ sơ khớp (mới nhất đầu); khac: [[nguồn, tên]] tên ở nguồn khác
  function khoi(ds, khac) {
    if (!ds || !ds.length) return "";
    const r = ds[0], SO = 3;
    let h = `<tr><th colspan="2" class="hb-dau tl-dau">👤 Trợ lý hồ sơ${ds.length > 1 ? ` — ${ds.length} hồ sơ, mới nhất trước` : ""}</th></tr>` +
      `<tr><th>Chủ sử dụng</th><td><b>${e(r.chu || "(trống)")}</b>${r.vo_chong ? `<br><small>Vợ/chồng: ${e(r.vo_chong)}</small>` : ""}</td></tr>` +
      `<tr><th>Hồ sơ</th><td>${ds.slice(0, SO).map((x, i) => (i ? "<hr class='tl-hr'>" : "") + `${e(x.sbn)}` +
        (x.tiep_nhan ? ` · tiếp nhận ${e(String(x.tiep_nhan).slice(0, 10))}` : "") +
        (i && x.chu && !cungTen(x.chu, r.chu) ? `<br><small>Người nộp: ${e(x.chu)}</small>` : "") +
        (x.thu_tuc ? `<br><small>${e(x.thu_tuc)}</small>` : "") +
        ([x.tien_do, x.buoc].some(Boolean) ? `<br><small>${e([x.tien_do, x.buoc].filter(Boolean).join(" · "))}</small>` : "")).join("") +
        (ds.length > SO ? `<br><small>và ${ds.length - SO} hồ sơ khác</small>` : "")}</td></tr>`;
    for (const [nguon, ten] of khac || []) {
      if (ten && !cungTen(r.chu, ten)) h += `<tr><th class="gd-canh">⚠ Khác tên</th><td>${e(nguon)} ghi: ${e(ten)}</td></tr>`;
    }
    return h;
  }

  function init(map, helpers) {
    T.he = helpers; T.map = map;
    if (!$("tl-tt") || !laQuanTri()) return;              // người dùng thường: không hiện gì, không đọc gì
    try { T.bat = localStorage.getItem("vn_tl_bat") === "1"; T.cong = Number(localStorage.getItem("vn_tl_cong")) || 8765; } catch (_) { /* bỏ qua */ }
    $("tl-capnhat").addEventListener("click", () => { T.bat = true; luuBat(); napLai(true); });
    $("tl-tep").addEventListener("click", bamTep);
    $("tl-input").addEventListener("change", (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (f) chonTay(f); });
    $("tl-xoa").addEventListener("click", goLienKet);
    giaoDien();
    if (T.bat) napLai(false);
  }

  Object.assign(VN, { troLyInit: init, tlCua: cua, tlChoDiem: choDiem, tlKhoi: khoi, tlNguon: nguonTxt, tlLamChiMuc: lamChiMuc,
    tlBat: () => T.bat && T.idx.size > 0 });
})(typeof window !== "undefined" ? window : globalThis);
