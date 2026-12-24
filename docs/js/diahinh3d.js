/*
 * Địa hình 3D — xem ảnh bay phủ lên DEM như Global Mapper (3D View).
 *
 *  · DEM mở ở khung "Lớp từ file" (GeoTIFF một kênh số thực / số nguyên — anhbay.js đọc, đổi toạ độ bằng thuật toán của
 *    ứng dụng VN.wgs84ToVn2000) đăng ký vào đây (VN.dh3dThem). Nguồn địa hình "vn-dh" (raster-dem, mã hoá Terrarium)
 *    vẽ qua giao thức "diahinh://": mỗi ô 256 điểm = nền địa hình thế giới (tuỳ chọn) rồi chồng độ cao các DEM đang bật.
 *  · Nền địa hình thế giới: Terrain Tiles (Mapzen, Linux Foundation — Registry of Open Data on AWS),
 *    https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png, tới mức 15 (SRTM, GMTED2010, ETOPO1… —
 *    độ phân giải ~30 m ở Việt Nam). Tự dịch nền lên / xuống cho khớp DEM (trung vị chênh lệch ở ~150 điểm) để mép DEM
 *    không thành vách. Không tải trước, không lưu.
 *  · Bật 3D: map.setTerrain (MapLibre), nghiêng 60°, cho nghiêng tới 85°, bầu trời; phóng đại độ cao ×1 – ×5.
 *    Ảnh trực giao, màu DEM, mọi lớp khác tự phủ lên mặt địa hình.
 *  · Chữ góc dưới trái: độ cao dưới con trỏ (máy tính) / ở tâm bản đồ (điện thoại) theo DEM, ngoài DEM theo nền thế giới.
 * app.js gọi VN.diaHinh3dInit(map, {store, toast, escapeHtml, getLon0}).
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  const NEN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", NEN_Z = 15;
  const NEN_NGUON = 'Địa hình nền: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> (Mapzen; SRTM, GMTED2010 — U.S. Geological Survey; ETOPO1 — NOAA)';
  const N = 256;
  const S = { map: null, h: null, ds: [], bat: false, phong: 1, nen: true, lech: 0, lechTu: "", ver: 0, cache: new Map(), doc: null, henDoc: 0 };
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- hàm thuần (có test)
  // độ cao (m) → 3 byte Terrarium: (R·256 + G + B/256) − 32768
  function maTerrarium(h, out, o) {
    const v = Math.max(0, Math.min(65535.996, (h === h ? h : 0) + 32768));
    const nguyen = Math.floor(v);
    out[o] = nguyen >> 8; out[o + 1] = nguyen & 255; out[o + 2] = Math.min(255, Math.round((v - nguyen) * 256)); out[o + 3] = 255;
  }
  const giaiTerrarium = (r, g, b) => r * 256 + g + b / 256 - 32768;
  const lonO = (x, n) => (x / n) * 360 - 180;
  const latO = (y, n) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  const khungO = (z, x, y) => { const n = 2 ** z; return [lonO(x, n), latO(y + 1, n), lonO(x + 1, n), latO(y, n)]; };
  const giao = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
  // trung vị (bỏ NaN)
  function trungVi(a) {
    const b = a.filter((v) => v === v).sort((p, q) => p - q);
    if (!b.length) return NaN;
    const m = b.length >> 1;
    return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
  }

  // ---------------------------------------------------------------- nền địa hình thế giới (Terrain Tiles)
  async function nenGoc(z, x, y, signal) {
    const k = `${z}/${x}/${y}`;
    if (S.cache.has(k)) { const v = S.cache.get(k); S.cache.delete(k); S.cache.set(k, v); return v; }
    const p = (async () => {
      const r = await fetch(NEN.replace("{z}", z).replace("{x}", x).replace("{y}", y), { signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
      const cv = new OffscreenCanvas(bmp.width, bmp.height), cx = cv.getContext("2d", { willReadFrequently: true });
      cx.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
      const d = cx.getImageData(0, 0, cv.width, cv.height).data, h = new Float32Array(cv.width * cv.height);
      for (let i = 0, j = 0; i < h.length; i++, j += 4) h[i] = giaiTerrarium(d[j], d[j + 1], d[j + 2]);
      return { w: cv.width, h: cv.height, v: h };
    })();
    S.cache.set(k, p);
    while (S.cache.size > 64) S.cache.delete(S.cache.keys().next().value);
    try { return await p; } catch (e) { S.cache.delete(k); throw e; }
  }
  // lưới 256×256 của ô z/x/y theo nền (ô mức > 15 cắt từ ô cha mức 15, nội suy song tuyến) + độ lệch cho khớp DEM
  async function nenLuoi(z, x, y, signal) {
    const zb = Math.min(z, NEN_Z), s = 2 ** (z - zb), px = Math.floor(x / s), py = Math.floor(y / s);
    let g;
    try { g = await nenGoc(zb, px, py, signal); } catch (e) { if (e && e.name === "AbortError") throw e; return null; }
    const out = new Float32Array(N * N), ox = (x - px * s) / s, oy = (y - py * s) / s, k = 1 / s;
    for (let j = 0; j < N; j++) {
      const fy = (oy + ((j + 0.5) / N) * k) * g.h - 0.5, iy = Math.max(0, Math.min(g.h - 1, Math.floor(fy))), iy2 = Math.min(g.h - 1, iy + 1), ay = Math.max(0, Math.min(1, fy - iy));
      for (let i = 0; i < N; i++) {
        const fx = (ox + ((i + 0.5) / N) * k) * g.w - 0.5, ix = Math.max(0, Math.min(g.w - 1, Math.floor(fx))), ix2 = Math.min(g.w - 1, ix + 1), ax = Math.max(0, Math.min(1, fx - ix));
        const v = g.v;
        out[j * N + i] = (v[iy * g.w + ix] * (1 - ax) + v[iy * g.w + ix2] * ax) * (1 - ay) + (v[iy2 * g.w + ix] * (1 - ax) + v[iy2 * g.w + ix2] * ax) * ay + S.lech;
      }
    }
    return out;
  }
  async function nenDiem(lon, lat) {
    const z = 14, n = 2 ** z, fx = ((lon + 180) / 360) * n, la = (lat * Math.PI) / 180;
    const fy = ((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n;
    const x = Math.floor(fx), y = Math.floor(fy);
    try {
      const g = await nenGoc(z, x, y);
      const i = Math.min(g.w - 1, Math.floor((fx - x) * g.w)), j = Math.min(g.h - 1, Math.floor((fy - y) * g.h));
      return g.v[j * g.w + i] + S.lech;
    } catch (_) { return NaN; }
  }

  // ---------------------------------------------------------------- ô địa hình ghép (giao thức diahinh://)
  let phang = null;
  async function pngTu(rgba) {
    const cv = new OffscreenCanvas(N, N);
    cv.getContext("2d").putImageData(new ImageData(rgba, N, N), 0, 0);
    return (await cv.convertToBlob({ type: "image/png" })).arrayBuffer();
  }
  async function oPhang() {
    if (!phang) { const a = new Uint8ClampedArray(N * N * 4); for (let i = 0; i < N * N; i++) maTerrarium(0, a, i * 4); phang = await pngTu(a); }
    return phang.slice(0);
  }
  async function oDiaHinh(z, x, y, signal) {
    const kh = khungO(z, x, y);
    let h = S.nen ? await nenLuoi(z, x, y, signal) : null;
    for (const d of S.ds) {
      if (!d.dangHien || !giao(d.bb, kh)) continue;
      let g = null;
      try { g = await d.luoi(z, x, y, signal); } catch (e) { if (e && e.name === "AbortError") throw e; }
      if (!g) continue;
      if (!h) { h = new Float32Array(N * N); h.fill(NaN); }
      for (let i = 0; i < g.length; i++) if (g[i] === g[i]) h[i] = g[i];
    }
    if (!h) return oPhang();
    const a = new Uint8ClampedArray(N * N * 4);
    for (let i = 0; i < N * N; i++) maTerrarium(h[i], a, i * 4);
    return pngTu(a);
  }
  let daDangKy = false;
  function dangKy() {
    if (daDangKy || !root.maplibregl || !root.maplibregl.addProtocol) return;
    daDangKy = true;
    root.maplibregl.addProtocol("diahinh", async (params, ac) => {
      const m = /^diahinh:\/\/(\d+)\/(\d+)\/(\d+)/.exec(params.url);
      if (!m) return { data: await oPhang() };
      return { data: await oDiaHinh(+m[1], +m[2], +m[3], ac && ac.signal) };
    });
  }

  // ---------------------------------------------------------------- bật / tắt 3D
  // mức zoom cao nhất của nguồn địa hình: theo DEM (≤ 17 — đủ mịn cho mặt 3D), không có DEM thì theo nền (15)
  function maxZ() {
    const dz = S.ds.filter((d) => d.dangHien).map((d) => d.zMax || 17);
    return dz.length ? Math.max(12, Math.min(17, Math.max(...dz))) : NEN_Z;
  }
  function taoNguon() {
    const m = S.map, z = maxZ();
    const coTerrain = !!m.getTerrain();
    if (coTerrain) m.setTerrain(null);
    if (m.getSource("vn-dh")) m.removeSource("vn-dh");
    m.addSource("vn-dh", { type: "raster-dem", tiles: [`diahinh://{z}/{x}/{y}?v=${++S.ver}`], tileSize: N, encoding: "terrarium", maxzoom: z,
      attribution: S.nen ? NEN_NGUON : undefined });
    S.nguonZ = z; S.nguonNen = S.nen;
    if (coTerrain || S.bat) m.setTerrain({ source: "vn-dh", exaggeration: S.phong });
  }
  // đổi dữ liệu (DEM bật/tắt, nền, độ lệch) → vẽ lại ô địa hình
  function lamMoi() {
    const m = S.map; if (!m || !m.getSource("vn-dh")) return;
    if (maxZ() !== S.nguonZ || S.nen !== S.nguonNen) { taoNguon(); return; }
    const s = m.getSource("vn-dh");
    if (s.setTiles) s.setTiles([`diahinh://{z}/{x}/{y}?v=${++S.ver}`]); else taoNguon();
  }
  function bat3d(on, bay) {
    const m = S.map; if (!m) return;
    S.bat = !!on;
    if (S.h.store) S.h.store.set("dh3d", on ? "1" : "0");
    if (on) {
      dangKy();
      if (!m.getSource("vn-dh")) taoNguon();
      m.setTerrain({ source: "vn-dh", exaggeration: S.phong });
      try { m.setMaxPitch(85); } catch (_) { /* bỏ qua */ }
      try {
        m.setSky({ "sky-color": "#79b8f0", "horizon-color": "#e3f0fb", "fog-color": "#f2f6fa", "sky-horizon-blend": 0.6,
          "horizon-fog-blend": 0.7, "fog-ground-blend": 0.75, "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 10, 1, 12, 0] });
      } catch (_) { /* bỏ qua */ }
      const d = bay && S.ds.find((x) => x.dangHien);
      const cam = d && m.cameraForBounds([[d.bb[0], d.bb[1]], [d.bb[2], d.bb[3]]], { padding: 40 });
      if (cam) m.easeTo({ center: cam.center, zoom: cam.zoom - 0.3, pitch: 60, bearing: m.getBearing() || -20, duration: 1200 });
      else if (m.getPitch() < 30) m.easeTo({ pitch: 60, duration: 800 });
      if (S.nen && S.ds.length && !S.lechTu) canhLech();
      // điện thoại: bản đồ nằm trên bảng điều khiển → cuộn lên cho thấy cảnh 3D
      if (root.matchMedia && root.matchMedia("(max-width: 820px)").matches) {
        const w = m.getContainer().closest(".map-wrap") || m.getContainer();
        if (w.getBoundingClientRect().top < -40) w.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } else {
      m.setTerrain(null);
      m.easeTo({ pitch: 0, duration: 600 });
      setTimeout(() => { try { m.setMaxPitch(60); } catch (_) { /* bỏ qua */ } }, 650);
    }
    veNut();
    capNhatDoc();
  }
  function datPhong(v) {
    S.phong = Math.max(1, Math.min(5, Number(v) || 1));
    if (S.h.store) S.h.store.set("dh3dPhong", String(S.phong));
    if (S.bat && S.map.getTerrain()) S.map.setTerrain({ source: "vn-dh", exaggeration: S.phong });
    if ($("dh-phong-so")) $("dh-phong-so").textContent = "×" + String(S.phong).replace(".", ",");
  }
  // độ lệch nền thế giới so với DEM: trung vị (DEM − nền) ở ~150 điểm trong DEM (mức thô nhất)
  async function canhLech() {
    const d = S.ds.find((x) => x.dangHien && x.doCaoTho); if (!d) return;
    S.lechTu = "dang"; veTt();
    const ch = [], [x0, y0, x1, y1] = d.bb;
    const cu = S.lech; S.lech = 0;
    try {
      for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) {
        const lon = x0 + ((i + 0.5) / 12) * (x1 - x0), lat = y0 + ((j + 0.5) / 12) * (y1 - y0);
        const a = await d.doCaoTho(lon, lat); if (a !== a) continue;
        const b = await nenDiem(lon, lat); if (b !== b) continue;
        ch.push(a - b);
      }
    } catch (_) { /* bỏ qua */ }
    const t = trungVi(ch);
    S.lech = t === t && Math.abs(t) >= 0.5 && Math.abs(t) < 300 ? Math.round(t * 10) / 10 : t === t ? 0 : cu;
    S.lechTu = t === t ? d.ten : "";
    veTt(); lamMoi();
  }

  // ---------------------------------------------------------------- giao diện
  function veNut() {
    const b = $("dh-bat"); if (b) { b.setAttribute("aria-pressed", String(S.bat)); b.textContent = S.bat ? "⛰ Tắt 3D" : "⛰ Xem 3D"; }
    if (S.nut) { S.nut.setAttribute("aria-pressed", String(S.bat)); S.nut.classList.toggle("dang-bat", S.bat); }
    const p = $("dh-thiet"); if (p) p.hidden = !S.bat;
    document.querySelectorAll(".lf-dem-3d").forEach((x) => { x.textContent = S.bat ? "⛰ Tắt 3D" : "⛰ Xem 3D"; });
    veTt();
  }
  function veTt() {
    const t = $("dh-tt"); if (!t) return;
    const dem = S.ds.filter((d) => d.dangHien);
    const lech = S.nen && S.lechTu && S.lechTu !== "dang" && S.lech ? ` · nền thế giới dịch ${S.lech > 0 ? "+" : ""}${String(S.lech).replace(".", ",")} m cho khớp DEM` : "";
    t.textContent = (dem.length ? `Địa hình theo ${dem.length} DEM${S.nen ? " + nền thế giới ngoài DEM" : ""}` : S.nen ? "Địa hình theo nền thế giới (~30 m) — mở DEM ở mục Lớp file để xem chi tiết" : "Chưa có DEM — mở file DEM (.tif) ở mục Lớp file") +
      (S.lechTu === "dang" ? " · đang so DEM với nền…" : lech);
  }
  class Nut3d {
    onAdd() {
      const d = document.createElement("div");
      d.className = "maplibregl-ctrl maplibregl-ctrl-group dh-ctl";
      d.innerHTML = '<button type="button" class="dh-ctl-nut" title="Xem 3D (địa hình theo DEM đã mở / nền thế giới) — giữ chuột phải hoặc Ctrl + kéo để nghiêng, xoay" aria-label="Xem 3D" aria-pressed="false">3D</button>';
      S.nut = d.querySelector("button");
      S.nut.addEventListener("click", () => bat3d(!S.bat, true));
      return d;
    }
    onRemove() { /* không gỡ */ }
  }
  class ChuDoCao {
    onAdd() {
      const d = document.createElement("div");
      d.className = "maplibregl-ctrl dh-doc"; d.hidden = true;
      S.doc = d; return d;
    }
    onRemove() { /* không gỡ */ }
  }
  const soVn = (v, k = 2) => v.toLocaleString("vi-VN", { minimumFractionDigits: k, maximumFractionDigits: k });
  async function docDoCao(lon, lat) {
    for (let i = S.ds.length - 1; i >= 0; i--) {
      const d = S.ds[i];
      if (!d.dangHien || lon < d.bb[0] || lon > d.bb[2] || lat < d.bb[1] || lat > d.bb[3]) continue;
      const h = await d.doCao(lon, lat);
      if (h === h) return { h, nguon: d.ten };
    }
    if (S.nen && S.bat) { const h = await nenDiem(lon, lat); if (h === h) return { h, nguon: "nền thế giới ~30 m", tho: true }; }
    return null;
  }
  let soDoc = 0;
  async function capNhatDoc(lngLat) {
    const el = S.doc; if (!el) return;
    const co = S.bat || S.ds.some((d) => d.dangHien);
    if (!co) { el.hidden = true; return; }
    const p = lngLat || S.map.getCenter(), so = ++soDoc;
    let r = null;
    try { r = await docDoCao(p.lng, p.lat); } catch (_) { r = null; }
    if (so !== soDoc) return;
    if (!r) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = `⛰ H = ${soVn(r.h, r.tho ? 0 : 2)} m${lngLat ? "" : " (tâm bản đồ)"} · ${r.nguon}`;
    el.title = `Độ cao ${lngLat ? "dưới con trỏ" : "ở tâm bản đồ"} theo ${r.nguon}${r.tho ? " (đã dịch cho khớp DEM)" : " — giá trị trong file DEM (hệ độ cao của file)"}`;
    tranhChuNguon();
  }
  // dòng nguồn dữ liệu (góc dưới phải) dài tràn sang trái đè lên chữ độ cao → đẩy chữ lên (chữ ngày chụp ảnh Esri đã tự đẩy thì thôi)
  function tranhChuNguon() {
    const n = S.doc; if (!n || n.hidden) return;
    n.style.marginBottom = "";
    const wb = S.map.getContainer().querySelector(".wb-nhan");
    if (wb && !wb.hidden) return;
    const a = S.map.getContainer().querySelector(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib");
    if (!a) return;
    const ra = a.getBoundingClientRect(), rn = n.getBoundingClientRect(), goc = parseFloat(root.getComputedStyle(n).marginBottom) || 0;
    if (ra.width && ra.left < rn.right && ra.top < rn.bottom) n.style.marginBottom = `${Math.ceil(goc + rn.bottom - ra.top + 4)}px`;
  }

  // ---------------------------------------------------------------- đăng ký DEM (anhbay.js gọi)
  function them(d) {
    S.ds = S.ds.filter((x) => x.id !== d.id).concat(d);
    S.lechTu = "";
    if (S.map && S.map.getSource("vn-dh")) lamMoi();
    if (S.bat && S.nen) canhLech();
    veTt(); capNhatDoc();
  }
  function bo(id) {
    S.ds = S.ds.filter((x) => x.id !== id);
    if (!S.ds.length) { S.lech = 0; S.lechTu = ""; }
    lamMoi(); veTt(); capNhatDoc();
  }

  function init(map, helpers) {
    S.map = map; S.h = helpers || {};
    const st = S.h.store;
    S.phong = Math.max(1, Math.min(5, Number(st && st.get("dh3dPhong", "1")) || 1));
    S.nen = !st || st.get("dh3dNen", "1") !== "0";
    map.addControl(new Nut3d(), "top-right");
    map.addControl(new ChuDoCao(), "bottom-left");
    const at = map.getContainer().querySelector(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib");
    if (at && root.ResizeObserver) new root.ResizeObserver(() => tranhChuNguon()).observe(at);
    if ($("dh-bat")) $("dh-bat").addEventListener("click", () => bat3d(!S.bat, true));
    if ($("dh-phong")) { $("dh-phong").value = String(S.phong); $("dh-phong").addEventListener("input", (e) => datPhong(e.target.value)); }
    datPhong(S.phong);
    if ($("dh-nen")) {
      $("dh-nen").checked = S.nen;
      $("dh-nen").addEventListener("change", (e) => {
        S.nen = e.target.checked; if (st) st.set("dh3dNen", S.nen ? "1" : "0");
        if (S.nen && S.ds.length && !S.lechTu) canhLech();
        lamMoi(); veTt();
      });
    }
    // độ cao dưới con trỏ (chuột) / ở tâm bản đồ (cảm ứng)
    const coChuot = root.matchMedia && root.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (coChuot) map.on("mousemove", (e) => { clearTimeout(S.henDoc); S.henDoc = setTimeout(() => capNhatDoc(e.lngLat), 120); });
    map.on("moveend", () => { if (!coChuot) capNhatDoc(); });
    veNut();
    // MapLibre 4.7.1: easeTo / flyTo khi có địa hình khoá độ cao tâm (_elevationFreeze) rồi không mở lại; ô địa hình tải xong
    // sau đó thì camera vẫn tính theo độ cao cũ (0) → nằm dưới mặt đất, bản đồ đen. Hết chuyển động thì mở khoá, vẽ lại.
    map.on("moveend", () => { if (S.bat && map._elevationFreeze && !map.isMoving()) { map._elevationFreeze = false; map.triggerRepaint(); } });
    if (st && st.get("dh3d", "0") === "1") map.once("idle", () => bat3d(true, false));
  }

  Object.assign(VN, { diaHinh3dInit: init, dh3dThem: them, dh3dBo: bo, dh3dCapNhat: () => { lamMoi(); veTt(); capNhatDoc(); },
    dh3dBat: (on, bay) => bat3d(on !== false, bay !== false), dh3dDangBat: () => S.bat, dh3dDs: () => S.ds.slice(),
    dhMaTerrarium: maTerrarium, dhGiaiTerrarium: giaiTerrarium, dhTrungVi: trungVi, dhKhungO: khungO });
})(typeof window !== "undefined" ? window : globalThis);
