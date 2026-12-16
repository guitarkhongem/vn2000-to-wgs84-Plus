/*
 * Ảnh vệ tinh Esri theo phiên bản — Esri World Imagery Wayback (kho lưu mọi lần cập nhật ảnh World Imagery).
 *   Ứng dụng của Esri: https://livingatlas.arcgis.com/wayback/
 *   Danh sách phiên bản: https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json
 *   Ô ảnh:     https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/<bản>/{z}/{y}/{x}
 *   Tilemap:   …/World_Imagery/MapServer/tilemap/<bản>/<z>/<hàng>/<cột> → {data:[1|0], select:[bản thật sự chứa ô]}
 *   Ngày chụp: lớp siêu dữ liệu (metadataLayerUrl) của từng bản, truy vấn điểm → SRC_DATE, NICE_DESC (hãng ảnh),
 *              SRC_DESC (vệ tinh), SRC_RES (độ phân giải gốc, m), SRC_ACC (độ chính xác vị trí, m).
 * Không cần khoá, gọi thẳng từ trình duyệt. Chỉ hiện ảnh, không tải trước / không lưu ảnh.
 *
 * Giao diện (trong khung Lớp bản đồ, chỉ khi nền "Vệ tinh"): ô chọn phiên bản #wb-chon (mới nhất = lớp "sat" hiện hành;
 * nhóm "có ảnh khác nhau tại tâm bản đồ" — dò như ứng dụng Wayback; nhóm tất cả phiên bản), ◀ / ▶ đi qua các bản khác nhau,
 * ↻ dò lại, dòng #wb-tt (ngày chụp, hãng, vệ tinh, độ phân giải, độ chính xác tại tâm bản đồ) và chữ ngày chụp ở góc
 * dưới trái bản đồ. app.js: setBase → VN.waybackBat(b === "sat").
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  const CFG = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json";
  const WB = "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery";
  const TRANG = "https://livingatlas.arcgis.com/wayback/";
  const CREDIT = "Esri, Maxar, Earthstar Geographics, and the GIS User Community";

  // ---------------------------------------------------------------- hàm thuần (có test)
  // waybackconfig.json → [{n, ngay "YYYY-MM-DD", ma "WB_2023_R08", url ô {z}/{y}/{x}, md}] mới nhất trước
  function danhSach(cfg) {
    const ds = [];
    for (const [k, v] of Object.entries(cfg || {})) {
      const n = Number(k), m = /(\d{4}-\d{2}-\d{2})/.exec((v && v.itemTitle) || "");
      if (!Number.isFinite(n) || !m || !v.itemURL) continue;
      ds.push({ n, ngay: m[1], ma: v.layerIdentifier || "", md: v.metadataLayerUrl || "",
        url: String(v.itemURL).replace("{level}", "{z}").replace("{row}", "{y}").replace("{col}", "{x}") });
    }
    return ds.sort((a, b) => (b.ngay > a.ngay ? 1 : b.ngay < a.ngay ? -1 : b.n - a.n));
  }
  // ô (x, y) chứa điểm ở mức z (Web Mercator, ô 256 px)
  function oTai(lat, lon, z) {
    const n = 2 ** z, la = Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180;
    const x = Math.floor((lon + 180) / 360 * n), y = Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n);
    return [Math.min(n - 1, Math.max(0, x)), Math.min(n - 1, Math.max(0, y))];
  }
  // lớp siêu dữ liệu theo mức ô: 0 = 1,9 cm (z23) … 13 = 150 m (z ≤ 10)
  const lopMeta = (tz) => Math.max(0, Math.min(13, 23 - Math.round(tz)));
  // mức ô ứng với zoom MapLibre (ô 512 px) khi nguồn raster 256 px
  const mucO = (zoom) => Math.max(1, Math.min(23, Math.floor(zoom + 1)));
  const VE_TINH = { WV01: "WorldView-1", WV02: "WorldView-2", WV03: "WorldView-3", WV04: "WorldView-4", GE01: "GeoEye-1",
    QB02: "QuickBird-2", IK01: "IKONOS", PHR1A: "Pléiades 1A", PHR1B: "Pléiades 1B", SPOT6: "SPOT 6", SPOT7: "SPOT 7" };
  // thuộc tính của lớp siêu dữ liệu → {chup "DD/MM/YYYY", hang, veTinh, dpg (m), saiSo (m)}
  function docMeta(a) {
    if (!a) return null;
    let chup = "";
    const s = String(a.SRC_DATE || "");
    if (/^\d{8}$/.test(s)) chup = `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`;
    else if (Number.isFinite(a.SRC_DATE2) && a.SRC_DATE2 > 0) {
      const d = new Date(a.SRC_DATE2);
      chup = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
    }
    const ma = String(a.SRC_DESC || "").trim(), lg = /^LG0?(\d+)$/i.exec(ma);
    const veTinh = lg ? `Legion-${Number(lg[1])}` : (VE_TINH[ma.toUpperCase()] || ma);
    const so = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
    return { chup, hang: String(a.NICE_DESC || "").trim(), veTinh, dpg: so(a.SRC_RES) ?? so(a.SAMP_RES), saiSo: so(a.SRC_ACC) };
  }
  const ngayVn = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);
  const soVn = (v) => String(v).replace(".", ",");
  function metaChu(m) {
    if (!m) return "";
    return [m.chup ? `chụp ${m.chup}` : "", [m.hang, m.veTinh && `vệ tinh ${m.veTinh}`].filter(Boolean).join(", "),
      m.dpg ? `độ phân giải ${soVn(m.dpg)} m` : "", m.saiSo ? `độ chính xác vị trí ~${soVn(m.saiSo)} m` : ""].filter(Boolean).join(" · ");
  }
  // Các bản có ảnh khác nhau tại một ô (cách của ứng dụng Wayback): bắt đầu từ bản mới nhất, tilemap cho biết bản
  // thật sự chứa ô (select) → ghi lại, nhảy tới bản cũ hơn bản đó, lặp tới khi hết ảnh. layTilemap(n) → JSON tilemap.
  async function thayDoi(ds, layTilemap, toiDa = 40) {
    const kq = [];
    let i = 0;
    for (let buoc = 0; i < ds.length && buoc < toiDa; buoc++) {
      const r = await layTilemap(ds[i].n);
      if (!r || !Array.isArray(r.data) || r.data[0] !== 1) break;
      const s = Array.isArray(r.select) && r.select[0] ? r.select[0] : ds[i].n;
      const j = ds.findIndex((d) => d.n === s);
      if (j < 0) { kq.push(ds[i].n); i++; continue; }
      if (!kq.includes(s)) kq.push(s);
      i = Math.max(j, i) + 1;
    }
    return kq;
  }

  // ---------------------------------------------------------------- trạng thái
  const S = { map: null, h: null, ds: null, dangTai: null, bat: false, ban: "", doi: [], tz: 17, khoaQuet: "",
    meta: new Map(), maxZ: 17, nhan: null, hen: 0, quetSo: 0 };
  const $ = (id) => document.getElementById(id);
  const e = (s) => (S.h && S.h.escapeHtml ? S.h.escapeHtml(String(s)) : String(s));
  const banCua = (n) => (S.ds || []).find((d) => d.n === Number(n));

  async function json(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  async function taiDs() {
    if (S.ds) return S.ds;
    if (!S.dangTai) S.dangTai = json(CFG).then((cfg) => (S.ds = danhSach(cfg))).finally(() => { S.dangTai = null; });
    return S.dangTai;
  }
  const tilemap = (n, z, x, y) => json(`${WB}/MapServer/tilemap/${n}/${z}/${y}/${x}`);
  // ngày chụp tại (lat, lon) của bản d, mức ô tz — nhớ theo bản + lớp + ô z17
  async function metaTai(d, lat, lon, tz) {
    if (!d || !d.md) return null;
    const [x, y] = oTai(lat, lon, 17), k = `${d.n}|${lopMeta(tz)}|${x}|${y}`;
    if (S.meta.has(k)) return S.meta.get(k);
    const q = new URLSearchParams({ f: "json", where: "1=1", returnGeometry: "false", spatialRel: "esriSpatialRelIntersects",
      geometryType: "esriGeometryPoint", outFields: "SRC_DATE,SRC_DATE2,NICE_DESC,SRC_DESC,SRC_RES,SAMP_RES,SRC_ACC",
      geometry: JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } }) });
    let m = null;
    try {
      const j = await json(`${d.md}/${lopMeta(tz)}/query?${q}`);
      m = docMeta(j && j.features && j.features[0] && j.features[0].attributes);
    } catch (_) { m = null; }
    S.meta.set(k, m);
    return m;
  }

  // ---------------------------------------------------------------- lớp bản đồ
  function truocLop() {
    const ls = S.map.getStyle().layers, i = ls.findIndex((l) => l.id === "sat");
    for (let j = i + 1; j < ls.length; j++) if (ls[j].id !== "wb") return ls[j].id;
    return undefined;
  }
  function taoNguon(d, maxZ) {
    const m = S.map;
    if (m.getLayer("wb")) m.removeLayer("wb");
    if (m.getSource("wb")) m.removeSource("wb");
    if (!d) return;
    m.addSource("wb", { type: "raster", tileSize: 256, maxzoom: maxZ, tiles: [d.url],
      attribution: `Ảnh vệ tinh: <a href="${TRANG}" target="_blank" rel="noopener">Esri World Imagery Wayback</a>, bản ${ngayVn(d.ngay)} (${e(d.ma)}) — ${CREDIT}` });
    const sat = m.getLayer("sat"), lop = { id: "wb", type: "raster", source: "wb", layout: { visibility: "none" } };
    if (sat && sat.minzoom) lop.minzoom = sat.minzoom;
    const op = m.getPaintProperty("sat", "raster-opacity");
    if (op !== undefined) lop.paint = { "raster-opacity": op };
    m.addLayer(lop, truocLop());
    S.nguon = d.n; S.maxZ = maxZ;
  }
  // mức zoom cao nhất có ô của bản d tại tâm bản đồ (17 … 19)
  async function maxZTai(d) {
    const c = S.map.getCenter();
    for (const z of [19, 18]) {
      const [x, y] = oTai(c.lat, c.lng, z);
      try { const r = await tilemap(d.n, z, x, y); if (r && r.data && r.data[0] === 1) return z; } catch (_) { /* bỏ qua */ }
    }
    return 17;
  }
  async function apDung() {
    const m = S.map; if (!m || !m.getLayer("sat")) return;
    const d = S.bat && S.ban ? banCua(S.ban) : null;
    if (d) {
      const z = await maxZTai(d);
      if (!(S.bat && String(S.ban) === String(d.n))) return;            // đã đổi trong lúc chờ
      if (S.nguon !== d.n || S.maxZ !== z || !m.getSource("wb")) taoNguon(d, z);
      m.setLayoutProperty("wb", "visibility", "visible");
      m.setLayoutProperty("sat", "visibility", "none");
    } else {
      if (m.getLayer("wb")) m.setLayoutProperty("wb", "visibility", "none");
      if (S.bat) m.setLayoutProperty("sat", "visibility", "visible");
    }
    veNut();
    capNhatTt();
  }

  // ---------------------------------------------------------------- giao diện
  function veChon() {
    const sel = $("wb-chon"); if (!sel || !S.ds) return;
    const ds = S.ds, doi = S.doi.map(banCua).filter(Boolean);
    const nhan = (d, i) => { const mt = S.metaDoi && S.metaDoi.get(d.n);
      return (mt && mt.chup ? `Chụp ${mt.chup}${mt.hang ? " · " + mt.hang : ""} — bản ${ngayVn(d.ngay)}` : `Bản ${ngayVn(d.ngay)}`) + (i === 0 ? " (cùng ảnh hiện hành)" : ""); };
    let h = `<option value="">Mới nhất — Esri World Imagery hiện hành</option>`;
    if (doi.length) h += `<optgroup label="Ảnh khác nhau tại tâm bản đồ (${doi.length})">${doi.map((d, i) => `<option value="${d.n}">${e(nhan(d, i))}</option>`).join("")}</optgroup>`;
    h += `<optgroup label="Tất cả ${ds.length} phiên bản (ngày phát hành)">${ds.map((d) => `<option value="${d.n}">Bản ${ngayVn(d.ngay)} (${e(d.ma)})</option>`).join("")}</optgroup>`;
    sel.innerHTML = h;
    sel.value = S.ban ? String(S.ban) : "";
    if (S.ban && sel.value !== String(S.ban)) sel.value = "";
  }
  // vị trí bản đang chọn trong danh sách bản khác nhau tại chỗ; "mới nhất" ≈ bản đầu danh sách (cùng ảnh hiện hành)
  const viTri = () => (S.ban ? S.doi.indexOf(Number(S.ban)) : 0);
  function veNut() {
    const i = viTri();
    if ($("wb-truoc")) $("wb-truoc").disabled = !S.doi.length || (i >= 0 && i >= S.doi.length - 1);
    if ($("wb-sau")) $("wb-sau").disabled = !S.ban;
  }
  function chon(n, luu = true) {
    S.ban = n ? Number(n) : "";
    if (luu && S.h.store) S.h.store.set("wbBan", S.ban ? String(S.ban) : "");
    const sel = $("wb-chon"); if (sel) sel.value = S.ban ? String(S.ban) : "";
    apDung();
  }
  // ◀ cũ hơn / ▶ mới hơn trong danh sách bản khác nhau tại chỗ (mới nhất = ô trống)
  function buoc(huong) {
    const ds = S.doi;
    if (!ds.length) return;
    const i = viTri();
    if (huong < 0) {                                              // cũ hơn
      if (i < 0) { const d = banCua(S.ban); const j = ds.findIndex((n) => banCua(n).ngay < d.ngay); if (j >= 0) chon(ds[j]); return; }
      if (i + 1 < ds.length) chon(ds[i + 1]);
    } else if (i < 0) {                                           // mới hơn (bản đang chọn không nằm trong danh sách)
      const d = banCua(S.ban), moi = ds.filter((n) => banCua(n).ngay > d.ngay);
      chon(moi.length > 1 ? moi[moi.length - 1] : "");
    } else chon(i <= 1 ? "" : ds[i - 1]);
  }

  async function capNhatTt() {
    const tt = $("wb-tt"); if (!tt || !S.bat) { veNhan(null, null); return; }
    let ds;
    try { ds = await taiDs(); } catch (_) { tt.textContent = "⚠ Không tải được danh sách phiên bản ảnh Esri Wayback (kiểm tra mạng)."; return; }
    const c = S.map.getCenter(), tz = Math.min(mucO(S.map.getZoom()), S.ban ? S.maxZ : 17);
    const d = S.ban ? banCua(S.ban) : ds[0];
    const so = ++S.ttSo;
    tt.textContent = "Đang đọc ngày chụp…";
    const m = await metaTai(d, c.lat, c.lng, tz);
    if (so !== S.ttSo) return;
    const ban = S.ban ? `Bản ${ngayVn(d.ngay)} (${d.ma})` : `Mới nhất (theo bản Wayback ${ngayVn(d.ngay)})`;
    tt.innerHTML = `<b>${e(ban)}</b><br>Tại tâm bản đồ: ${m ? e(metaChu(m)) : "Esri chưa có thông tin ngày chụp ở mức zoom này"}`;
    veNhan(m, d);
  }
  function veNhan(m, d) {
    if (!S.nhan) return;
    S.nhan.hidden = !S.bat || !m || !m.chup;
    if (S.nhan.hidden) return;
    S.nhan.querySelector(".wb-nhan-chu").textContent = `📅 Ảnh Esri chụp ${m.chup}${m.hang ? " · " + m.hang : ""}${S.ban ? ` · bản ${ngayVn(d.ngay)}` : ""}`;
    S.nhan.title = `${metaChu(m)}\nNguồn: Esri World Imagery${S.ban ? " Wayback, bản " + ngayVn(d.ngay) + " (" + d.ma + ")" : ""} — ${CREDIT}. Bấm để chọn phiên bản ảnh khác.`;
    tranhChuNguon();
  }
  // dòng nguồn dữ liệu (góc dưới phải) dài thì tràn sang trái, đè lên chữ ngày chụp → đẩy chữ lên trên dòng đó
  function tranhChuNguon() {
    const n = S.nhan; if (!n || n.hidden) return;
    n.style.marginBottom = "";
    const a = S.map.getContainer().querySelector(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib");
    if (!a) return;
    const ra = a.getBoundingClientRect(), rn = n.getBoundingClientRect();
    const goc = parseFloat(root.getComputedStyle(n).marginBottom) || 0;          // lề sẵn của ô điều khiển MapLibre
    if (ra.width && ra.left < rn.right && ra.top < rn.bottom) n.style.marginBottom = `${Math.ceil(goc + rn.bottom - ra.top + 4)}px`;
  }
  class NhanWb {
    onAdd() {
      const d = document.createElement("div");
      d.className = "maplibregl-ctrl wb-nhan"; d.hidden = true;
      d.innerHTML = `<span class="wb-nhan-chu"></span>`;
      d.addEventListener("click", () => { if (VN.moMuc) VN.moMuc("bando"); const s = $("wb-chon"); if (s) s.focus(); });
      S.nhan = d; return d;
    }
    onRemove() { if (S.nhan) S.nhan.remove(); }
  }

  // dò các bản có ảnh khác nhau tại tâm bản đồ (+ ngày chụp từng bản)
  async function quet(ep) {
    if (!S.bat) return;
    let ds;
    try { ds = await taiDs(); } catch (_) { capNhatTt(); return; }
    const c = S.map.getCenter();
    let tz = Math.min(18, Math.max(10, mucO(S.map.getZoom())));
    const [kx, ky] = oTai(c.lat, c.lng, tz), khoa = `${tz}/${kx}/${ky}`;
    if (!ep && khoa === S.khoaQuet) return;
    S.khoaQuet = khoa;
    const so = ++S.quetSo, tt = $("wb-quet-tt");
    if (tt) tt.textContent = "Đang dò các phiên bản ảnh tại tâm bản đồ…";
    let doi = [];
    try {
      for (; tz >= 10 && !doi.length; tz--) {
        const [x, y] = oTai(c.lat, c.lng, tz);
        doi = await thayDoi(ds, (n) => tilemap(n, tz, x, y));
        if (doi.length) break;
      }
    } catch (_) { doi = []; }
    if (so !== S.quetSo) return;
    S.doi = doi; S.tz = Math.max(10, tz);
    S.metaDoi = new Map();
    veChon(); veNut();
    if (tt) tt.textContent = doi.length ? `${doi.length} phiên bản có ảnh khác nhau tại tâm bản đồ — ◀ ▶ để so các năm.` : "Không dò được phiên bản tại chỗ này.";
    // ngày chụp của từng bản (3 truy vấn một lúc)
    const hang = [...doi];
    const lam = async () => { for (let n; (n = hang.shift()) !== undefined;) {
      const m = await metaTai(banCua(n), c.lat, c.lng, S.tz);
      if (so !== S.quetSo) return;
      S.metaDoi.set(n, m);
    } };
    await Promise.all([lam(), lam(), lam()]);
    if (so === S.quetSo) veChon();
  }

  function henCapNhat() {
    clearTimeout(S.hen);
    if (!S.bat) return;
    S.hen = setTimeout(() => { quet(false); capNhatTt(); if (S.ban) apDungZ(); }, 900);
  }
  // đổi chỗ xem → mức zoom có ảnh của bản đang chọn có thể khác
  async function apDungZ() {
    const d = banCua(S.ban); if (!d) return;
    const z = await maxZTai(d);
    if (z !== S.maxZ && S.bat && S.ban === d.n) { taoNguon(d, z); S.map.setLayoutProperty("wb", "visibility", "visible"); }
  }

  // app.js gọi khi đổi nền: on = nền "Vệ tinh"
  async function bat(on) {
    S.bat = !!on;
    const hop = $("wb-hop"); if (hop) hop.hidden = !on;
    if (!S.map) return;
    if (!on) { if (S.map.getLayer("wb")) S.map.setLayoutProperty("wb", "visibility", "none"); veNhan(null, null); return; }
    try { await taiDs(); } catch (_) { capNhatTt(); return; }
    if (S.ban && !banCua(S.ban)) S.ban = "";
    veChon();
    await apDung();
    quet(true);
  }

  function init(map, helpers) {
    S.map = map; S.h = helpers || {}; S.ttSo = 0;
    const nho = (S.h.store && S.h.store.get("wbBan", "")) || "";
    S.ban = nho ? Number(nho) : "";
    map.addControl(new NhanWb(), "bottom-left");
    const sel = $("wb-chon");
    if (sel) sel.addEventListener("change", () => chon(sel.value));
    if ($("wb-truoc")) $("wb-truoc").addEventListener("click", () => buoc(-1));
    if ($("wb-sau")) $("wb-sau").addEventListener("click", () => buoc(1));
    if ($("wb-quet")) $("wb-quet").addEventListener("click", () => quet(true));
    map.on("moveend", henCapNhat);
    map.on("resize", tranhChuNguon);
    const a = map.getContainer().querySelector(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib");
    if (a && root.ResizeObserver) new root.ResizeObserver(() => tranhChuNguon()).observe(a);
  }

  Object.assign(VN, { waybackInit: init, waybackBat: bat,
    wbDanhSach: danhSach, wbOTai: oTai, wbLopMeta: lopMeta, wbMucO: mucO, wbDocMeta: docMeta, wbMetaChu: metaChu,
    wbThayDoi: thayDoi, wbNgayVn: ngayVn });
})(typeof window !== "undefined" ? window : globalThis);
