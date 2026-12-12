/*
 * Hoạt động Strava — đọc các hoạt động của CHÍNH chủ tài khoản Strava qua Strava API v3 (OAuth 2, quyền chỉ đọc
 * read + activity:read_all) và hiện lên bản đồ: đường đi, quãng đường, thời gian, leo dốc và DIỆN TÍCH khi nối điểm
 * cuối về điểm đầu (mặt phẳng VN-2000 theo kinh tuyến trục đang chọn — VN.ltThongKe của lotrinh.js, đổi toạ độ bằng
 * VN.wgs84ToVn2000 của ứng dụng). Dùng để đo quanh thửa bằng Strava (Strava ghi được cả khi tắt màn hình).
 *
 *  · Chế độ ẩn: chỉ hiện khi có cờ quản trị (localStorage vn_tk_admin = "1", như Thửa đất) — ứng dụng Strava API mới tạo
 *    ở chế độ "single player": chỉ chính chủ ứng dụng kết nối được.
 *  · Đăng nhập: trình duyệt → https://www.strava.com/oauth/authorize → quay lại trang với ?code=…&state=… → đổi mã ở máy
 *    chủ của ứng dụng (Cloudflare Worker, cloudflare/worker.js: /strava/token, /strava/refresh, /strava/revoke — giữ
 *    Client Secret, KHÔNG lưu mã, không đọc hoạt động). Mã truy cập + mã làm mới lưu localStorage "vn_strava" trên máy này.
 *  · Danh sách + chi tiết: trình duyệt gọi thẳng https://www.strava.com/api/v3 (Strava cho phép CORS):
 *      GET /athlete/activities?per_page=200&page=n   (đường đi giản lược: map.summary_polyline)
 *      GET /activities/{id}/streams?keys=latlng,time,altitude&key_by_type=true   (điểm GPS chi tiết, khi mở 1 hoạt động)
 *  · Theo Strava API Agreement / API Policy (2026): dữ liệu chỉ hiển thị cho chính người đã kết nối (Policy §2.3); không
 *    lưu / tích luỹ toạ độ (§5.7); không giữ dữ liệu Strava quá 7 ngày (§6.2) → dữ liệu hoạt động CHỈ nằm trong bộ nhớ
 *    trang (tải lại trang là đọc lại từ Strava), không ghi IndexedDB, không gửi đi đâu khác. Muốn lưu / xuất file: dùng
 *    "Export GPX" của chính Strava rồi nhập vào Ghi lộ trình (lotrinh.js — file của người dùng). Liên kết về Strava ghi
 *    đúng chữ "View on Strava" (Strava API Brand Guidelines). Ngắt kết nối = thu hồi quyền trên Strava + xoá mã trên máy.
 * Nguồn: https://developers.strava.com/docs/authentication/ · https://developers.strava.com/docs/reference/ ·
 *        https://www.strava.com/legal/api_policy · https://developers.strava.com/guidelines/
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  const API = "https://www.strava.com/api/v3";

  // ===================================================================== hàm thuần (kiểm thử trong tests.html)
  // Giải chuỗi Encoded Polyline (Google) → [[vĩ độ, kinh độ], …]
  function giaiPolyline(s, chuSo) {
    const he = Math.pow(10, chuSo || 5), out = [];
    let i = 0, lat = 0, lon = 0;
    s = String(s || "");
    const docSo = () => {
      let kq = 0, dich = 0, b;
      do { b = s.charCodeAt(i++) - 63; kq |= (b & 0x1f) << dich; dich += 5; } while (b >= 0x20);   // hết chuỗi: NaN → dừng
      return kq & 1 ? ~(kq >> 1) : kq >> 1;
    };
    while (i < s.length) { lat += docSo(); lon += docSo(); out.push([lat / he, lon / he]); }
    return out;
  }
  // Loại hoạt động (sport_type / type của Strava) → nhóm + tên tiếng Việt + biểu tượng
  const LOAI = {
    Walk: ["dibo", "Đi bộ", "🚶"], Hike: ["dibo", "Leo núi", "🥾"],
    Run: ["chay", "Chạy", "🏃"], TrailRun: ["chay", "Chạy địa hình", "🏃"], VirtualRun: ["chay", "Chạy ảo", "🏃"],
    Ride: ["dapxe", "Đạp xe", "🚴"], MountainBikeRide: ["dapxe", "Xe đạp địa hình", "🚵"], GravelRide: ["dapxe", "Đạp xe đường sỏi", "🚴"],
    EBikeRide: ["dapxe", "Xe đạp điện", "🚴"], EMountainBikeRide: ["dapxe", "Xe đạp điện địa hình", "🚵"], VirtualRide: ["dapxe", "Đạp xe ảo", "🚴"],
    Velomobile: ["dapxe", "Xe đạp mui", "🚴"], Handcycle: ["dapxe", "Xe đạp tay", "🚴"],
  };
  function loaiCua(t) {
    const x = LOAI[t];
    return x ? { k: x[0], ten: x[1], bt: x[2] } : { k: "khac", ten: String(t || "Khác"), bt: "📍" };
  }
  // start_date_local của Strava ("2026-12-01T06:30:00Z" — chữ Z nhưng là giờ địa phương nơi tập) → chữ ngày giờ
  const p2 = (n) => String(n).padStart(2, "0");
  function ngayGioLocal(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(s || ""));
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "—";
  }
  // Rút gọn 1 hoạt động (SummaryActivity) về các trường ứng dụng dùng
  function rutGon(a) {
    return { id: String(a.id), ten: String(a.name || "Hoạt động"), loai: a.sport_type || a.type || "", bd: Date.parse(a.start_date),
      bdLocal: a.start_date_local || "", dai: Number(a.distance) || 0, tgDi: Number(a.moving_time) || 0, tgTong: Number(a.elapsed_time) || 0,
      leo: Number(a.total_elevation_gain) || 0, vtb: Number(a.average_speed) || 0, rieng: !!a.private,
      poly: (a.map && (a.map.summary_polyline || a.map.polyline)) || "" };
  }
  // Điểm theo định dạng lộ trình (lotrinh.js): [kinh độ, vĩ độ, cao | null, sai số | null, thời điểm ms, đầu đoạn mới]
  function diemTuPolyline(poly, bd) {
    return giaiPolyline(poly).map(([la, lo]) => [lo, la, null, null, bd, 0]);
  }
  function diemTuStreams(st, bd) {
    const ll = st && st.latlng && st.latlng.data, tg = st && st.time && st.time.data, cao = st && st.altitude && st.altitude.data;
    if (!Array.isArray(ll)) return [];
    const out = [];
    ll.forEach((q, i) => {
      if (!q || !isFinite(q[0]) || !isFinite(q[1])) return;
      out.push([q[1], q[0], cao && isFinite(cao[i]) ? cao[i] : null, null, bd + (tg && isFinite(tg[i]) ? tg[i] * 1000 : 0), 0]);
    });
    return out;
  }
  // Lọc: o = { loai: "" | "dibo" | "chay" | "dapxe" | "khac", tu: ms (bắt đầu từ), q: chữ tìm trong tên }
  const boDau = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  function loc(ds, o) {
    o = o || {};
    const q = boDau(o.q).trim();
    return ds.filter((a) => (!o.loai || loaiCua(a.loai).k === o.loai) && (!o.tu || a.bd >= o.tu) && (!q || boDau(a.ten).includes(q)))
      .sort((a, b) => b.bd - a.bd);
  }
  // Đường dẫn đăng nhập Strava (OAuth authorize)
  function urlDangNhap(clientId, redirect, state) {
    return `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(clientId)}&response_type=code` +
      `&redirect_uri=${encodeURIComponent(redirect)}&approval_prompt=auto&scope=read,activity:read_all&state=${encodeURIComponent(state)}`;
  }
  // Đọc chuỗi ?… khi Strava chuyển về: { code, scope } | { loi } | null (không phải lượt đăng nhập Strava)
  function docCallback(search, stateMong) {
    const q = new URLSearchParams(search || "");
    if (!q.has("state") || !(q.has("code") || q.has("error"))) return null;
    if (!stateMong || q.get("state") !== stateMong) return { loi: "state" };
    if (q.get("error")) return { loi: q.get("error") };
    const scope = q.get("scope") || "";
    if (!/activity:read/.test(scope)) return { loi: "scope", code: q.get("code") };
    return { code: q.get("code"), scope };
  }
  // Bỏ các tham số của lượt đăng nhập khỏi địa chỉ trang (giữ ?thongke… và #…)
  function boThamSo(search) {
    const q = new URLSearchParams(search || "");
    ["code", "state", "scope", "error"].forEach((k) => q.delete(k));
    const s = q.toString();
    return s ? "?" + s : "";
  }
  const so = (v, n) => (isFinite(v) ? Number(v).toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n }) : "—");
  const quangDuong = (m) => (m >= 1000 ? `${so(m / 1000, 2)} km` : `${so(m, 0)} m`);
  function dongHo(s) {
    s = Math.max(0, Math.round(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), g = s % 60;
    return h ? `${h}:${p2(m)}:${p2(g)}` : `${m}:${p2(g)}`;
  }
  // Tốc độ trung bình: chạy / đi bộ → phút/km; còn lại → km/h
  function tocDo(a) {
    if (!(a.dai > 0 && a.tgDi > 0)) return "—";
    const k = loaiCua(a.loai).k;
    if (k === "chay" || k === "dibo") { const s = Math.round(a.tgDi / (a.dai / 1000)); return `${Math.floor(s / 60)}:${p2(s % 60)} /km`; }
    return `${so((a.dai / a.tgDi) * 3.6, 1)} km/h`;
  }

  Object.assign(VN, { svGiaiPolyline: giaiPolyline, svLoai: loaiCua, svRutGon: rutGon, svDiemTuStreams: diemTuStreams, svDiemTuPolyline: diemTuPolyline,
    svLoc: loc, svUrlDangNhap: urlDangNhap, svDocCallback: docCallback, svBoThamSo: boThamSo, svNgayGio: ngayGioLocal, svTocDo: tocDo });

  if (typeof document === "undefined") return;

  // ===================================================================== giao diện
  const KHOA_TK = "vn_strava", KHOA_STATE = "vn_sv_state";
  const S = { map: null, h: null, cid: "", ds: [], ct: {}, ctThu: [], mo: null, popup: null, dangTai: false, lamMoi: null, khongBD: false, hien: true };
  const $ = (id) => document.getElementById(id);
  const e = (s) => S.h.escapeHtml(s);
  const may = () => String(root.VN_THONGKE_API || "").replace(/\/+$/, "");
  const laQuanTri = () => { try { return localStorage.getItem("vn_tk_admin") === "1"; } catch (_) { return false; } };
  const lon0Nay = () => { try { return S.h.getLon0(); } catch (_) { return 105.5; } };
  const tim = (id) => S.ds.find((a) => a.id === String(id));
  const docTk = () => { try { return JSON.parse(localStorage.getItem(KHOA_TK) || "null"); } catch (_) { return null; } };
  const ghiTk = (t) => { try { if (t) localStorage.setItem(KHOA_TK, JSON.stringify(t)); else localStorage.removeItem(KHOA_TK); } catch (_) { /* bỏ qua */ } };
  const tt = (s) => { const x = $("sv-tt"); if (x) { x.textContent = s || ""; x.hidden = !s; } };

  // ---- máy chủ của ứng dụng (Cloudflare Worker)
  async function guiMay(duong, than) {
    const r = await fetch(may() + duong, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(than), cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    return { r, j };
  }
  async function layClientId() {
    if (!may()) return "";
    try {
      const r = await fetch(may() + "/strava", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      return r.ok && j.client_id ? String(j.client_id) : "";
    } catch (_) { return ""; }
  }
  const tuMa = (j, cu) => ({ a: j.access_token, r: j.refresh_token || (cu && cu.r), e: Number(j.expires_at) || 0,
    ath: j.athlete ? { id: j.athlete.id, ten: [j.athlete.firstname, j.athlete.lastname].filter(Boolean).join(" ") } : (cu && cu.ath) || null });
  // mã truy cập còn hạn (hết hạn sau 6 giờ → làm mới qua máy chủ; mã làm mới có thể đổi mỗi lần, luôn giữ mã mới nhất)
  async function maTruyCap(epMoi) {
    const t = docTk(); if (!t || !t.a) throw new Error("chua-ket-noi");
    if (!epMoi && t.e - Date.now() / 1000 > 300) return t.a;
    if (!S.lamMoi) {
      S.lamMoi = (async () => {
        const { r, j } = await guiMay("/strava/refresh", { refresh_token: t.r });
        if (!r.ok || !j.access_token) {
          if (r.status === 400) { ghiTk(null); throw new Error("het-quyen"); }
          throw new Error(r.status === 429 ? "gioi-han" : "lam-moi");
        }
        const m = tuMa(j, t); ghiTk(m); return m.a;
      })().finally(() => { S.lamMoi = null; });
    }
    return S.lamMoi;
  }
  async function api(duong, lanHai) {
    const a = await maTruyCap();
    let r;
    try { r = await fetch(API + duong, { headers: { Authorization: "Bearer " + a } }); }
    catch (_) { throw new Error("mang"); }
    if (r.status === 401 && !lanHai) { await maTruyCap(true); return api(duong, true); }
    if (r.status === 401) { ghiTk(null); throw new Error("het-quyen"); }
    if (r.status === 429) throw new Error("gioi-han");
    if (!r.ok) throw new Error("http-" + r.status);
    return r.json();
  }
  function loiChu(err) {
    const m = String((err && err.message) || err);
    if (m === "gioi-han") return "Strava giới hạn số lần đọc (100 lần / 15 phút, 1.000 lần / ngày) — thử lại sau ít phút.";
    if (m === "het-quyen") return "Quyền đọc Strava đã hết hoặc bị thu hồi — bấm Kết nối với Strava lại.";
    if (m === "mang") return "Không gọi được Strava (mất mạng?).";
    if (m === "chua-ket-noi") return "Chưa kết nối Strava.";
    if (m === "lam-moi") return "Không làm mới được mã truy cập Strava (máy chủ của ứng dụng không trả lời).";
    return "Lỗi khi đọc Strava: " + m;
  }

  // ---- đăng nhập
  function ketNoi() {
    if (!S.cid) return;
    const st = Array.from(root.crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    // localStorage (không phải sessionStorage): trên điện thoại Strava có thể mở trang quay về ở thẻ khác
    try { localStorage.setItem(KHOA_STATE, JSON.stringify({ s: st, t: Date.now() })); } catch (_) { /* bỏ qua */ }
    root.location.assign(urlDangNhap(S.cid, root.location.origin + root.location.pathname, st));
  }
  function stateMong() {
    try {
      const o = JSON.parse(localStorage.getItem(KHOA_STATE) || "null");
      return o && Date.now() - o.t < 30 * 60e3 ? o.s : "";
    } catch (_) { return ""; }
  }
  async function xuLyCallback(cb) {
    try { localStorage.removeItem(KHOA_STATE); } catch (_) { /* bỏ qua */ }
    try { root.history.replaceState(null, "", root.location.pathname + boThamSo(root.location.search) + root.location.hash); } catch (_) { /* bỏ qua */ }
    if (cb.loi === "access_denied") { S.h.toast("Bạn đã không cho phép — chưa kết nối Strava"); return; }
    if (cb.loi === "scope") { S.h.toast("Cần giữ ô cho phép xem hoạt động khi đăng nhập Strava — bấm Kết nối với Strava lại"); return; }
    if (cb.loi) { S.h.toast("Lượt đăng nhập Strava không hợp lệ (" + cb.loi + ") — bấm Kết nối với Strava lại"); return; }
    tt("Đang hoàn tất kết nối Strava…");
    try {
      const { r, j } = await guiMay("/strava/token", { code: cb.code });
      if (!r.ok || !j.access_token) throw new Error(j.message || j.loi || "http-" + r.status);
      ghiTk(tuMa(j, null));
      S.h.toast("Đã kết nối Strava" + (j.athlete && j.athlete.firstname ? ": " + j.athlete.firstname : ""));
    } catch (err) { tt(""); S.h.toast("Không kết nối được Strava: " + (err.message || err)); }
  }
  async function ngat() {
    if (!confirm("Ngắt kết nối Strava?\n\nỨng dụng thu hồi quyền đọc trên Strava, xoá mã truy cập và mọi dữ liệu Strava đang có trên máy này.")) return;
    let ok = false;
    try { const a = await maTruyCap(); const { r } = await guiMay("/strava/revoke", { token: a }); ok = r.ok; } catch (_) { /* bỏ qua */ }
    ghiTk(null); S.ds = []; S.ct = {}; S.ctThu = [];
    if (S.popup) S.popup.remove();
    veBD(); veDs(); hienTrangThai(); tt("");
    S.h.toast(ok ? "Đã ngắt kết nối: đã thu hồi quyền trên Strava và xoá dữ liệu Strava trên máy này"
      : "Đã xoá mã truy cập và dữ liệu Strava trên máy này. Chưa thu hồi được trên Strava — vào strava.com → Cài đặt → Ứng dụng của tôi để thu hồi.");
  }

  // ---- đọc dữ liệu (chỉ giữ trong bộ nhớ trang)
  async function taiDs() {
    if (S.dangTai || !docTk()) return;
    S.dangTai = true; $("sv-tai").disabled = true;
    tt("Đang đọc danh sách hoạt động từ Strava…");
    try {
      const ds = [];
      for (let trang = 1; trang <= 10; trang++) {            // tối đa 2.000 hoạt động gần nhất (10 lần đọc)
        const a = await api(`/athlete/activities?per_page=200&page=${trang}`);
        if (!Array.isArray(a)) break;
        ds.push(...a.map(rutGon));
        tt(`Đã đọc ${ds.length} hoạt động…`);
        if (a.length < 200) break;
      }
      S.ds = ds; S.ct = {}; S.ctThu = [];
      const gio = new Date();
      tt(`${ds.length} hoạt động · đọc lúc ${p2(gio.getHours())}:${p2(gio.getMinutes())}`);
    } catch (err) { tt(loiChu(err)); if (!docTk()) hienTrangThai(); }
    finally { S.dangTai = false; $("sv-tai").disabled = false; }
    veDs(); veBD();
  }
  async function taiChiTiet(a) {
    if (!a.poly || S.ct[a.id]) return;
    S.ct[a.id] = { dang: true };
    try {
      const st = await api(`/activities/${encodeURIComponent(a.id)}/streams?keys=latlng,time,altitude&key_by_type=true`);
      const pts = diemTuStreams(st, a.bd);
      S.ct[a.id] = pts.length >= 2 ? { pts } : { loi: "không có điểm GPS chi tiết" };
    } catch (err) { S.ct[a.id] = { loi: loiChu(err) }; }
    // giữ chi tiết tối đa 20 hoạt động trong bộ nhớ
    S.ctThu = S.ctThu.filter((x) => x !== a.id).concat(a.id);
    while (S.ctThu.length > 20) delete S.ct[S.ctThu.shift()];
    if (S.mo === a.id && S.popup) S.popup.setDOMContent(noiDung(a));
    veBD();
  }

  // ---- bộ lọc
  function boLoc() {
    const kh = $("sv-khoang").value, ngay = Number(kh);
    return { loai: $("sv-loai").value, tu: ngay ? Date.now() - ngay * 86400e3 : 0, q: $("sv-tim").value };
  }

  // ---- bản đồ
  function fc() {
    const F = [], ds = S.hien ? loc(S.ds, boLoc()) : [], dangMo = tim(S.mo);
    if (dangMo && !ds.includes(dangMo)) ds.push(dangMo);          // hoạt động đang mở mà bộ lọc / nút ẩn đang giấu: vẫn vẽ
    for (const a of ds) {
      if (!a.poly) continue;
      const ct = S.ct[a.id], pts = ct && ct.pts ? ct.pts : diemTuPolyline(a.poly, a.bd);
      if (pts.length < 2) continue;
      const mo = a.id === S.mo ? 1 : 0;
      F.push({ type: "Feature", properties: { id: a.id, mo }, geometry: { type: "LineString", coordinates: pts.map((p) => [p[0], p[1]]) } });
      if (mo && pts.length >= 3) F.push({ type: "Feature", properties: { id: a.id, mo }, geometry: { type: "Polygon", coordinates: [pts.concat([pts[0]]).map((p) => [p[0], p[1]])] } });
    }
    return { type: "FeatureCollection", features: F };
  }
  function veBD() { if (S.khongBD) return; const s = S.map.getSource("sv"); if (s) s.setData(fc()); }
  function diemCua(a) { const ct = S.ct[a.id]; return ct && ct.pts ? ct.pts : a.poly ? diemTuPolyline(a.poly, a.bd) : []; }
  function khung(pts) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    return [[x0, y0], [x1, y1]];
  }
  function phongToi(pts) {
    if (S.khongBD || !pts.length) return;
    S.map.fitBounds(khung(pts), { padding: 60, maxZoom: 18, duration: 500 });
  }

  // ---- ô thông tin (cột trái, khungtrai.js)
  function moO(id, bay) {
    const a = tim(id); if (!a) return;
    if (S.popup) S.popup.remove();
    S.mo = a.id;
    const pts = diemCua(a), b = pts.length ? khung(pts) : null;
    const tam = b ? [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2] : S.map.getCenter().toArray();
    const p = new root.maplibregl.Popup({ offset: 10, maxWidth: "340px" }).setLngLat(tam).setDOMContent(noiDung(a));
    p.on("close", () => { if (S.popup === p) { S.popup = null; S.mo = null; veBD(); veDs(); } });
    S.popup = p; p.addTo(S.map);
    veBD(); veDs();
    if (bay) phongToi(pts);
    taiChiTiet(a);
  }
  function noiDung(a) {
    const k = lon0Nay(), L = loaiCua(a.loai), ct = S.ct[a.id] || {}, pts = diemCua(a), chiTiet = !!ct.pts;
    const t = pts.length >= 3 && VN.ltThongKe ? VN.ltThongKe(pts, k) : null;
    const kttChu = VN.mocKttChu ? VN.mocKttChu(k) : `${k}°`;
    const nguonDiem = chiTiet ? `${so(pts.length, 0)} điểm GPS chi tiết` : ct.dang ? "đường giản lược — đang tải điểm GPS chi tiết…"
      : ct.loi ? `đường giản lược (${ct.loi})` : "đường giản lược";
    const el = document.createElement("div");
    el.className = "lt-pop sv-pop";
    el.innerHTML = `<div class="lt-pop-dau"><span aria-hidden="true">${L.bt}</span> <b class="sv-ten">${e(a.ten)}</b></div>` +
      `<table class="lt-bang">` +
        `<tr><th>Loại</th><td>${e(L.ten)}${a.rieng ? ` · <span class="muted">🔒 chỉ mình tôi</span>` : ""}</td></tr>` +
        `<tr><th>Bắt đầu</th><td>${ngayGioLocal(a.bdLocal)}</td></tr>` +
        `<tr><th>Quãng đường</th><td><b>${quangDuong(a.dai)}</b></td></tr>` +
        `<tr><th>Thời gian</th><td>${dongHo(a.tgDi)} di chuyển · ${dongHo(a.tgTong)} tổng</td></tr>` +
        (a.leo ? `<tr><th>Leo dốc</th><td>${so(a.leo, 0)} m</td></tr>` : "") +
        `<tr><th>Tốc độ TB</th><td>${tocDo(a)}</td></tr>` +
      `</table>` +
      (!a.poly ? `<div class="lt-dong">Hoạt động không có đường đi GPS (tập trong nhà / nhập tay).</div>`
        : t ? `<div class="lt-dt">Diện tích <b>${so(t.dt, 1)} m²</b> <span>${so(t.dt / 10000, 4)} ha</span></div>` +
          `<div class="lt-dong">Nối điểm cuối về điểm đầu · mặt phẳng VN-2000 KTT ${e(kttChu)} (đang chọn) · trên elipxoit WGS84 ${so(t.dtW, 1)} m² · chu vi ${so(t.chuVi, 1)} m · ${e(nguonDiem)}</div>` +
          (t.hoKin > 10 ? `<div class="lt-canh">⚠ Điểm cuối cách điểm đầu ${so(t.hoKin, 1)} m — diện tích tính như đã nối thẳng điểm cuối về điểm đầu; tuyến không khép kín thì số này không có ý nghĩa.</div>` : "")
        : `<div class="lt-dong">Chưa đủ điểm để tính diện tích (${e(nguonDiem)}).</div>`) +
      `<div class="lt-dong">GPS điện thoại sai số vài mét — số đo chỉ để tham khảo, không thay đo đạc địa chính.</div>` +
      `<div class="sv-lienket"><a class="sv-xem" href="https://www.strava.com/activities/${encodeURIComponent(a.id)}" target="_blank" rel="noopener">View on Strava</a>` +
        (a.poly ? `<a class="btn small" href="https://www.strava.com/activities/${encodeURIComponent(a.id)}/export_gpx" target="_blank" rel="noopener" title="Tải file GPX của hoạt động này từ chính Strava (cần đăng nhập strava.com trên trình duyệt này)">⬇ Tải GPX từ Strava</a>` : "") +
      `</div>` +
      (a.poly ? `<div class="lt-pop-phu">Muốn lưu, xuất KML / CSV / ảnh sơ đồ, gửi Gmail, Zalo: tải GPX từ Strava rồi bấm <b>📂 Nhập GPX, KML</b> ở mục <i>Ghi lộ trình</i>. Theo điều khoản Strava API, ứng dụng không tự lưu đường đi lấy từ Strava.</div>` : "");
    return el;
  }

  // ---- khung trong bảng điều khiển
  function hienTrangThai() {
    const tk = docTk();
    $("sv-chua").hidden = !!S.cid;
    $("sv-ket").hidden = !S.cid || !!tk;
    $("sv-da").hidden = !S.cid || !tk;
    if (tk) $("sv-ai").textContent = tk.ath && tk.ath.ten ? tk.ath.ten : "tài khoản Strava";
    if (!tk) $("sv-dem").textContent = "";
  }
  function veDs() {
    const ul = $("sv-ds"); if (!ul) return;
    const ds = loc(S.ds, boLoc()), toiDa = 100;
    $("sv-dem").textContent = S.ds.length ? `(${ds.length}/${S.ds.length})` : "";
    ul.hidden = !ds.length;
    ul.innerHTML = ds.slice(0, toiDa).map((a) => {
      const L = loaiCua(a.loai);
      return `<li class="lt-hang sv-hang${a.id === S.mo ? " lt-dang-mo" : ""}" data-sv-id="${e(a.id)}">` +
        `<button type="button" class="lt-hang-chinh" data-sv-mo title="Xem trên bản đồ: quãng đường, thời gian, diện tích"><b><span aria-hidden="true">${L.bt}</span> ${e(a.ten)}</b>` +
        `<small>${ngayGioLocal(a.bdLocal)} · ${quangDuong(a.dai)} · ${dongHo(a.tgDi)}${a.poly ? "" : " · không có GPS"}</small></button></li>`;
    }).join("") + (ds.length > toiDa ? `<li class="muted small sv-them">… và ${ds.length - toiDa} hoạt động khác — lọc hẹp hơn để xem.</li>` : "");
    $("sv-phong").disabled = !ds.some((a) => a.poly);
  }

  // ---- khởi tạo
  async function init(map, helpers) {
    S.map = map; S.h = helpers;
    const card = $("sv-card"); if (!card) return;
    const cb = docCallback(root.location.search, stateMong());
    if (!laQuanTri() && !cb) return;                     // chế độ ẩn: người dùng thường không thấy, không gọi gì
    card.hidden = false;
    S.hien = helpers.store.get("svHien", "1") === "1";
    $("sv-hien").checked = S.hien;
    $("sv-khoang").value = helpers.store.get("svKhoang", "365");
    $("sv-loai").value = helpers.store.get("svLoai", "");
    try {
      map.addSource("sv", { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "Hoạt động: Strava" });
      map.addLayer({ id: "sv-nen", type: "fill", source: "sv", filter: ["==", "$type", "Polygon"], paint: { "fill-color": "#fc5200", "fill-opacity": 0.14 } });
      map.addLayer({ id: "sv-duong", type: "line", source: "sv", filter: ["==", "$type", "LineString"], layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": ["case", ["==", ["get", "mo"], 1], "#d9480f", "#fc5200"], "line-width": ["case", ["==", ["get", "mo"], 1], 4.5, 2.5], "line-opacity": ["case", ["==", ["get", "mo"], 1], 1, 0.75] } });
      map.on("click", "sv-duong", (ev) => {
        if (VN.dangGhim || VN.dangVe) return;
        const f = ev.features && ev.features[0]; if (f) setTimeout(() => moO(f.properties.id, false), 0);
      });
      map.on("mouseenter", "sv-duong", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "sv-duong", () => { map.getCanvas().style.cursor = ""; });
    } catch (_) { S.khongBD = true; }

    $("sv-noi").addEventListener("click", ketNoi);
    $("sv-ngat").addEventListener("click", ngat);
    $("sv-tai").addEventListener("click", taiDs);
    $("sv-hien").addEventListener("change", () => { S.hien = $("sv-hien").checked; helpers.store.set("svHien", S.hien ? "1" : "0"); veBD(); });
    const doiLoc = () => { helpers.store.set("svKhoang", $("sv-khoang").value); helpers.store.set("svLoai", $("sv-loai").value); veDs(); veBD(); };
    $("sv-khoang").addEventListener("change", doiLoc);
    $("sv-loai").addEventListener("change", doiLoc);
    $("sv-tim").addEventListener("input", () => { veDs(); veBD(); });
    $("sv-phong").addEventListener("click", () => {
      const pts = []; loc(S.ds, boLoc()).forEach((a) => { if (a.poly) pts.push(...diemCua(a)); });
      phongToi(pts);
    });
    $("sv-ds").addEventListener("click", (ev) => {
      const li = ev.target.closest("[data-sv-id]"); if (!li || !ev.target.closest("[data-sv-mo]")) return;
      moO(li.dataset.svId, true);
    });
    // đổi kinh tuyến trục → diện tích VN-2000 đổi theo
    const lon0 = $("lon0"); if (lon0) lon0.addEventListener("input", () => { const a = tim(S.mo); if (a && S.popup) S.popup.setDOMContent(noiDung(a)); });

    S.cid = await layClientId();
    hienTrangThai();
    if (!S.cid) return;
    if (cb) await xuLyCallback(cb);
    hienTrangThai();
    if (docTk()) taiDs();
  }
  Object.assign(VN, { stravaInit: init, stravaDs: () => S.ds });
})(typeof window !== "undefined" ? window : globalThis);
