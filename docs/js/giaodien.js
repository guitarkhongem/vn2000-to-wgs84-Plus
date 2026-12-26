/*
 * Giao diện: Tự động / Sáng / Tối / HUD, và độ trong của bảng bên trái — bản đồ (ảnh vệ tinh) trải xuống dưới bảng.
 *  · Nạp trong <head> để đặt màu trước khi trang vẽ (không chớp). Nhớ trên máy: vn2000:giaoDien ("" / light / dark / hud),
 *    vn2000:doTrong (0 = đặc như cũ … 100 = trong veo).
 *  · Độ trong > 0 → <html data-trong>: CSS cho #map rộng thêm phần dưới bảng (máy tính: bên trái; điện thoại: cả màn hình,
 *    bảng trượt lên trên), còn .map-wrap giữ chỗ cũ nên các thanh, nút trên bản đồ không đổi vị trí. map.setPadding để tâm
 *    và "phóng vừa khung" vẫn tính theo phần bản đồ không bị bảng che.
 *  · VN.khungNhin(map): khung toạ độ của phần không bị che — dùng cho "chỉ xuất điểm trong khung", "nối điểm theo view".
 * Chỉ đổi màu và bố cục hiển thị, không đụng tới tính toán.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN, KIEU = ["", "light", "dark", "hud", "mono", "luc"];
  const kep = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  // độ trong 0–100 → độ đặc (%) của: bảng, thẻ, ô nhập / nút, phần dính (tiêu đề bảng số, ô thông tin)
  const doDac = (t) => { const d = 100 - kep(t); return { bang: d, the: Math.round(d * 0.75), nhap: Math.max(45, d), dinh: Math.max(82, d) }; };
  // hệ số cỡ chữ theo độ rộng bảng (px): 400 = 1; hẹp hơn → nhỏ đúng tỉ lệ (bố cục giữ nguyên), rộng hơn → to dần bằng nửa tỉ lệ để
  // bảng số vẫn hiện thêm được cột
  const coTheoRong = (w) => { const t = (Number(w) || 400) / 400; return Math.round(100 * Math.max(0.6, Math.min(1.4, t < 1 ? t : 1 + (t - 1) / 2))) / 100; };
  Object.assign(VN, { gdnKep: kep, gdnDoDac: doDac, gdnCoChu: coTheoRong });
  if (typeof document === "undefined") return;

  const doc = document.documentElement, $ = (id) => document.getElementById(id);
  const lay = (k, md) => { try { const v = localStorage.getItem("vn2000:" + k); return v === null ? md : v; } catch (_) { return md; } };
  const luu = (k, v) => { try { localStorage.setItem("vn2000:" + k, v); } catch (_) { /* bỏ qua */ } };
  // chưa từng chọn giao diện, độ trong → kiểu mặc định: Điều hành (đen – xanh lục), bảng trong 20 %, nền vệ tinh (đi cùng bảng điều hành, bangdieuhanh.js)
  if (lay("giaoDien", null) === null && lay("doTrong", null) === null) { luu("giaoDien", "luc"); luu("doTrong", "20"); luu("base", "sat"); }
  const G = { kieu: KIEU.includes(lay("giaoDien", "")) ? lay("giaoDien", "") : "", trong: kep(lay("doTrong", "0")), map: null };
  const hep = () => root.matchMedia("(max-width: 820px)").matches;

  function apMau() {
    if (G.kieu) doc.dataset.theme = G.kieu; else delete doc.dataset.theme;
    if (G.trong) doc.dataset.trong = "1"; else delete doc.dataset.trong;
    const d = doDac(G.trong);
    for (const k of Object.keys(d)) doc.style.setProperty("--dac-" + k, d[k] + "%");
  }
  // trang chỉ có bản đồ chính mới có bảng để làm trong; trang Hướng dẫn, … chỉ theo màu Sáng / Tối
  apMau();
  // sắp dựng bảng điều hành / menu vòng → giấu thanh biểu tượng gốc tới khi bocuc.js chạy xong (tối đa 6 giây)
  try {
    const o = (JSON.parse(localStorage.getItem("vn2000:boCuc") || "{}") || {})[hep() ? "hep" : "rong"] || {};
    if (!o.ray || o.ray === "vong" || o.ray === "bdh") { doc.classList.add("bc-cho"); setTimeout(() => doc.classList.remove("bc-cho"), 6000); }
  } catch (_) { /* bỏ qua */ }

  // phần #map bị bảng che (px): trái (máy tính) / dưới (điện thoại)
  function biChe() {
    const w = document.querySelector(".map-wrap"), m = $("map");
    const noi = !!doc.dataset.noi, O = { left: 0, right: 0, top: 0, bottom: 0 };
    if ((!G.trong && !noi) || !w || !m) return O;
    const a = w.getBoundingClientRect(), b = m.getBoundingClientRect(), d = (v) => Math.max(0, Math.round(v));
    if (noi) return { left: d(a.left - b.left), right: d(b.right - a.right), top: d(a.top - b.top), bottom: d(b.bottom - a.bottom) };   // bảng nổi (bocuc.js)
    // điện thoại: #map đứng yên, .map-wrap cuộn theo trang → tính theo vị trí lúc chưa cuộn
    if (hep()) return { ...O, bottom: d(b.height - a.height) };
    return { ...O, left: d(a.left - b.left) };
  }
  let truoc = "";
  function apLe() {
    const map = G.map; if (!map || !map.setPadding) return;
    const c = biChe(), k = [c.left, c.right, c.top, c.bottom].join();
    doc.style.setProperty("--che-trai", c.left + "px"); doc.style.setProperty("--che-duoi", c.bottom + "px");
    doc.style.setProperty("--che-phai", c.right + "px"); doc.style.setProperty("--che-tren", c.top + "px"); apCuon();
    try { map.resize(); if (k !== truoc) { truoc = k; map.setPadding(c); } } catch (_) { /* bản đồ giả lập */ }
  }
  // điện thoại: bảng trượt lên bản đồ → giấu nút, chữ nguồn của bản đồ nằm dưới bảng (CSS [data-cuon])
  function apCuon() { if (G.trong && !doc.dataset.noi && hep() && root.scrollY > 60) doc.dataset.cuon = "1"; else delete doc.dataset.cuon; }
  function khungNhin(map) {
    const c = biChe();
    if (!c.left && !c.bottom && !c.right && !c.top) return map.getBounds();
    const el = map.getContainer(), w = el.clientWidth - c.right, h = el.clientHeight - c.bottom, b = new root.maplibregl.LngLatBounds();
    for (const p of [[c.left, c.top], [w, c.top], [w, h], [c.left, h]]) b.extend(map.unproject(p));
    return b;
  }

  function ve() {
    for (const b of document.querySelectorAll("#gdn-hop [data-gdn]")) b.setAttribute("aria-pressed", String(b.dataset.gdn === G.kieu));
    $("gdn-trong").value = G.trong; $("gdn-trong-so").textContent = G.trong + "%";
  }
  // làm trong mà nền đang là bản đồ đường → chuyển sang ảnh vệ tinh (đổi lại được ở mục Bản đồ)
  function sangVeTinh() {
    const b = document.querySelector('.basemap button[data-base="osm"][aria-pressed="true"]'), s = document.querySelector('.basemap button[data-base="sat"]');
    if (b && s) s.click();
  }
  function datTrong(v) {
    const cu = G.trong; G.trong = kep(v); luu("doTrong", String(G.trong));
    apMau(); ve();
    if (!cu !== !G.trong) { if (G.trong) sangVeTinh(); apLe(); }
  }
  function datKieu(k) {
    G.kieu = k; luu("giaoDien", k);
    if (["hud", "mono", "luc"].includes(k) && lay("doTrong", null) === null) datTrong(35);      // lần đầu chọn HUD: thấy ảnh vệ tinh phía sau
    apMau(); ve();
  }
  function init(map) {
    G.map = map;
    const hop = $("gdn-hop"), nut = $("gdn-nut"); if (!hop || !nut) return;
    nut.addEventListener("click", () => { hop.hidden = !hop.hidden; nut.setAttribute("aria-expanded", String(!hop.hidden)); });
    hop.addEventListener("click", (e) => { const b = e.target.closest("[data-gdn]"); if (b) datKieu(b.dataset.gdn); });
    $("gdn-trong").addEventListener("input", (e) => datTrong(e.target.value));
    const co = $("gdn-co"); co.checked = lay("coTheo", "1") === "1";
    co.addEventListener("change", () => { luu("coTheo", co.checked ? "1" : "0"); root.dispatchEvent(new Event("resize")); });   // app.js đặt lại --co
    ve(); apLe();
    root.addEventListener("scroll", apCuon, { passive: true });
    if (root.ResizeObserver) { const ro = new ResizeObserver(apLe); ro.observe(document.querySelector(".map-wrap")); ro.observe($("map")); }
  }
  Object.assign(VN, { giaoDienInit: init, khungNhin, gdnApLe: apLe,
    // đặt giao diện + độ trong từ nơi khác (bocuc.js: Kiểu xem)
    gdnDat: (k, trong) => { datKieu(k); datTrong(trong); } });
})(typeof window !== "undefined" ? window : globalThis);
