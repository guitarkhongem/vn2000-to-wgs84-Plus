/*
 * tulieu.js — Tư liệu lịch sử phủ lên bản đồ (KMZ công khai trong docs/data/tulieu/).
 *
 * Đọc nguyên file KMZ như Google Earth: mỗi thư mục (Folder) bật / tắt riêng, vùng và điểm theo kiểu KML
 * (màu viền, màu nền, biểu tượng trong KMZ, nhãn), ảnh bản đồ cũ (GroundOverlay, khung LatLonBox) vẽ thành
 * ô raster qua giao thức tulieu:// — xem được cả khi bật địa hình 3D; ô thông tin có mô tả (HTML đã lọc) và
 * toạ độ VN-2000 tính bằng VN.wgs84ToVn2000 (thuật toán của ứng dụng). Toạ độ trong KMZ đã là WGS 84.
 *
 * Dữ liệu: xem docs/data/tulieu/NGUON.md. Hàm thuần VN.tlsDocKml, tlsSachHtml, tlsKmlMau, tlsZoomNhin có test trong tests.html.
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});

  // danh sách tư liệu công khai — thêm tư liệu mới: đặt KMZ vào docs/data/tulieu/, ghi nguồn ở NGUON.md, thêm một dòng ở đây
  const DS = [{
    id: "hh837362", nut: "Tư liệu Hướng Hóa 1970", ten: "Hướng Hóa • Đối chiếu hồ sơ XD837362",
    tep: "data/tulieu/Huong_Hoa_XD837362.kmz",
    nguon: "Tư liệu đối chiếu hồ sơ XD837362 (chủ ứng dụng cung cấp, chưa xác minh trên thực địa)",
    nguonAnh: "Bản đồ địa hình L7014, tờ 6342 III Hướng Hóa, 1:50.000, năm 1971 — nắn theo lưới km, chuyển WGS 84",
    // chữ ngắn ở góc bản đồ (điện thoại) — bản đầy đủ ở khung Lớp bản đồ, chân bảng điều khiển, HUONG_DAN.md
    gocDd: "Tư liệu XD837362 (chưa xác minh)", gocAnh: "Bản đồ L7014 tờ 6342 III, 1971",
  }];

  // ===================================================================== hàm thuần
  // màu KML aabbggrr → {mau "#rrggbb", op 0…1}
  function kmlMau(s) {
    const m = /^\s*([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\s*$/i.exec(s || "");
    return m ? { mau: "#" + m[4] + m[3] + m[2], op: parseInt(m[1], 16) / 255 } : null;
  }

  // mô tả KML (HTML) → HTML chỉ giữ chữ đậm / nghiêng, xuống dòng, đoạn, danh sách, liên kết http(s) (mở thẻ mới)
  const GIU = { B: "b", STRONG: "b", I: "i", EM: "i", U: "u", BR: "br", P: "p", UL: "ul", OL: "ol", LI: "li", SMALL: "small" };
  function sachHtml(html, DP) {
    const D = DP || root.DOMParser;
    const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    if (!html) return "";
    if (!D) return esc(html.replace(/<[^>]+>/g, " "));
    const doc = new D().parseFromString(`<div>${html}</div>`, "text/html");
    const di = (n) => {
      if (n.nodeType === 3) return esc(n.nodeValue);
      if (n.nodeType !== 1) return "";
      const t = n.tagName.toUpperCase(), con = Array.from(n.childNodes).map(di).join("");
      if (t === "A") {
        const h = (n.getAttribute("href") || "").trim();
        return /^https?:\/\//i.test(h) ? `<a href="${esc(h)}" target="_blank" rel="noopener">${con}</a>` : con;
      }
      if (t === "SCRIPT" || t === "STYLE" || t === "IFRAME" || t === "OBJECT") return "";
      const g = GIU[t];
      if (!g) return con;
      return g === "br" ? "<br>" : `<${g}>${con}</${g}>`;
    };
    const goc = doc.body ? doc.body.firstChild : null;
    return goc ? Array.from(goc.childNodes).map(di).join("").trim() : "";
  }

  // KML → {ten, mota, nhin, kieu, thuMuc: [{ten, mota, hien, nhin, dd: [{ten, mota, nhin, kieu, hinh}], anh: [{ten, mota, href, n, s, e, w, xoay, op, thuTu, hien}]}]}
  function docKml(text, DP) {
    const D = DP || root.DOMParser;
    const doc = new D().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("File KML không đúng định dạng XML");
    const ten = (n) => n.localName || n.nodeName.replace(/^.*:/, "");
    const con = (el, t) => Array.from(el.childNodes).filter((n) => n.nodeType === 1 && ten(n) === t);
    const tat = (el, t) => Array.from(el.getElementsByTagNameNS ? el.getElementsByTagNameNS("*", t) : el.getElementsByTagName(t));
    const chu = (el, t) => { const c = el && con(el, t)[0]; return c ? c.textContent.trim() : ""; };
    const so = (el, t, md) => { const v = parseFloat(chu(el, t)); return isFinite(v) ? v : md; };
    const nhinCua = (el) => {
      const l = con(el, "LookAt")[0]; if (!l) return null;
      const lon = so(l, "longitude", NaN), lat = so(l, "latitude", NaN);
      return isFinite(lon) && isFinite(lat) ? { lon, lat, range: so(l, "range", 2000) } : null;
    };
    // kiểu
    const kieu = {};
    for (const s of tat(doc, "Style")) {
      const id = s.getAttribute("id"); if (!id) continue;
      const is = tat(s, "IconStyle")[0], la = tat(s, "LabelStyle")[0], ls = tat(s, "LineStyle")[0], ps = tat(s, "PolyStyle")[0];
      const ic = is && tat(is, "Icon")[0];
      kieu[id] = {
        icon: ic ? chu(ic, "href") : "", iconCo: is ? so(is, "scale", 1) : 1, iconMau: is && kmlMau(chu(is, "color")),
        nhanMau: la && kmlMau(chu(la, "color")), nhanCo: la ? so(la, "scale", 1) : 1,
        vien: ls && kmlMau(chu(ls, "color")), vienRong: ls ? so(ls, "width", 1) : 1,
        nen: ps && kmlMau(chu(ps, "color")), to: !ps || chu(ps, "fill") !== "0", coVien: !ps || chu(ps, "outline") !== "0",
      };
    }
    for (const m of tat(doc, "StyleMap")) {
      const id = m.getAttribute("id"); if (!id) continue;
      for (const p of tat(m, "Pair")) if (chu(p, "key") === "normal") kieu[id] = kieu[chu(p, "styleUrl").replace(/^.*#/, "")];
    }
    const toaDo = (el) => chu(el, "coordinates").split(/\s+/).filter(Boolean).map((t) => t.split(",").map(Number))
      .filter((c) => c.length >= 2 && isFinite(c[0]) && isFinite(c[1])).map((c) => [c[0], c[1]]);
    const hinh = (el) => {
      const out = [];
      for (const c of Array.from(el.childNodes)) {
        if (c.nodeType !== 1) continue;
        const t = ten(c);
        if (t === "Point") { const p = toaDo(c)[0]; if (p) out.push({ type: "Point", coordinates: p }); }
        else if (t === "LineString") { const l = toaDo(c); if (l.length > 1) out.push({ type: "LineString", coordinates: l }); }
        else if (t === "Polygon") {
          const vong = [];
          for (const b of con(c, "outerBoundaryIs").concat(con(c, "innerBoundaryIs"))) { const r = tat(b, "LinearRing")[0]; if (r) { const l = toaDo(r); if (l.length > 2) vong.push(l); } }
          if (vong.length) out.push({ type: "Polygon", coordinates: vong });
        } else if (t === "MultiGeometry") out.push(...hinh(c));
      }
      return out;
    };
    const kieuCua = (el) => {
      const su = chu(el, "styleUrl").replace(/^.*#/, ""), k = Object.assign({}, kieu[su] || {});
      const inl = con(el, "Style")[0];
      if (inl) {
        const ls = tat(inl, "LineStyle")[0], ps = tat(inl, "PolyStyle")[0];
        if (ls) { k.vien = kmlMau(chu(ls, "color")) || k.vien; k.vienRong = so(ls, "width", k.vienRong || 1); }
        if (ps) { k.nen = kmlMau(chu(ps, "color")) || k.nen; k.to = chu(ps, "fill") !== "0"; }
      }
      return k;
    };
    const hienCua = (el) => chu(el, "visibility") !== "0";
    const dd = (pm, an) => ({ ten: chu(pm, "name"), mota: chu(pm, "description"), nhin: nhinCua(pm), kieu: kieuCua(pm), hinh: hinh(pm), hien: !an && hienCua(pm) });
    const anh = (g, an) => {
      const b = tat(g, "LatLonBox")[0], ic = tat(g, "Icon")[0], m = kmlMau(chu(g, "color"));
      if (!b || !ic) return null;
      const a = { ten: chu(g, "name"), mota: chu(g, "description"), href: chu(ic, "href"), n: so(b, "north", NaN), s: so(b, "south", NaN),
        e: so(b, "east", NaN), w: so(b, "west", NaN), xoay: so(b, "rotation", 0), op: m ? m.op : 1, thuTu: so(g, "drawOrder", 0), hien: !an && hienCua(g) };
      return [a.n, a.s, a.e, a.w].every(isFinite) && a.n > a.s && a.e > a.w ? a : null;
    };
    const goc = tat(doc, "Document")[0] || doc.documentElement;
    const thuMuc = [];
    // mỗi thư mục cấp nào cũng thành một mục bật / tắt (tên ghép theo cây thư mục); placemark / ảnh nằm thẳng dưới Document → mục "Chung"
    const duyet = (el, tenCha, anCha) => {
      for (const f of con(el, "Folder")) {
        const t = (tenCha ? tenCha + " › " : "") + (chu(f, "name") || "Thư mục"), an = anCha || !hienCua(f);
        const tm = { ten: t, mota: chu(f, "description"), hien: hienCua(f) && !anCha, nhin: nhinCua(f),
          dd: con(f, "Placemark").map((p) => dd(p, false)), anh: con(f, "GroundOverlay").map((g) => anh(g, false)).filter(Boolean) };
        if (tm.dd.length || tm.anh.length) thuMuc.push(tm);
        duyet(f, t, an);
      }
    };
    const rieng = { ten: "Chung", mota: "", hien: true, nhin: null, dd: con(goc, "Placemark").map((p) => dd(p, false)), anh: con(goc, "GroundOverlay").map((g) => anh(g, false)).filter(Boolean) };
    if (rieng.dd.length || rieng.anh.length) thuMuc.push(rieng);
    duyet(goc, "", false);
    return { ten: chu(goc, "name"), mota: chu(goc, "description"), nhin: nhinCua(goc), kieu, thuMuc };
  }

  // tầm nhìn LookAt (range m, ~ khoảng cách camera) → mức phóng MapLibre (ô 512 px: 78 271,517·cos φ / 2^z m/điểm ảnh), cao khung h điểm ảnh
  function zoomNhin(range, lat, h) {
    const cao = Math.max(50, range) * 1.15;
    return Math.max(2, Math.min(19, Math.log2((78271.517 * Math.cos((lat * Math.PI) / 180) * Math.max(200, h || 700)) / cao)));
  }

  Object.assign(VN, { tlsDocKml: docKml, tlsSachHtml: sachHtml, tlsKmlMau: kmlMau, tlsZoomNhin: zoomNhin, tlsDs: DS });

  if (typeof document === "undefined") return;

  // ===================================================================== bản đồ
  const S = { map: null, h: null, lop: new Map(), anh: new Map(), dk: false, rong: null };
  const e = (t) => (S.h && S.h.escapeHtml ? S.h.escapeHtml(t) : String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]));
  const store = { get: (k, d) => (S.h && S.h.store ? S.h.store.get(k, d) : d), set: (k, v) => S.h && S.h.store && S.h.store.set(k, v) };

  // ô raster của ảnh GroundOverlay: chia ô thành 8 dải ngang, mỗi dải lấy đúng phần ảnh theo vĩ độ (ảnh KML là lưới kinh – vĩ đều,
  // bản đồ là Mercator) → không lệch ở mức phóng nhỏ
  const T = 256, LAT = (yy, n) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * yy) / n))) * 180) / Math.PI;
  async function pngRong() {
    if (S.rong) return S.rong.slice(0);
    const c = taoCv(T, T); S.rong = await raPng(c);
    return S.rong.slice(0);
  }
  const taoCv = (w, h) => (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h }));
  async function raPng(c) {
    const b = c.convertToBlob ? await c.convertToBlob({ type: "image/png" }) : await new Promise((r) => c.toBlob(r, "image/png"));
    return b.arrayBuffer();
  }
  async function veO(a, z, x, y) {
    const n = 2 ** z, lo0 = (x / n) * 360 - 180, lo1 = ((x + 1) / n) * 360 - 180;
    const lA = Math.max(a.w, lo0), lB = Math.min(a.e, lo1);
    if (!(lB > lA) || LAT(y, n) < a.s || LAT(y + 1, n) > a.n) return pngRong();
    const c = taoCv(T, T), g = c.getContext("2d");
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    const W = a.bmp.width, H = a.bmp.height, dx = ((lA - lo0) / (lo1 - lo0)) * T, dw = ((lB - lA) / (lo1 - lo0)) * T, sx = ((lA - a.w) / (a.e - a.w)) * W, sw = ((lB - lA) / (a.e - a.w)) * W;
    const DAI = 8;
    let ve = false;
    for (let k = 0; k < DAI; k++) {
      const p0 = (k * T) / DAI, p1 = ((k + 1) * T) / DAI, t0 = LAT(y + p0 / T, n), t1 = LAT(y + p1 / T, n);   // t0 > t1 (đi xuống)
      const tA = Math.min(a.n, t0), tB = Math.max(a.s, t1);
      if (!(tA > tB)) continue;
      const q0 = p0 + ((t0 - tA) / (t0 - t1)) * (p1 - p0), q1 = p0 + ((t0 - tB) / (t0 - t1)) * (p1 - p0);
      const sy = ((a.n - tA) / (a.n - a.s)) * H, sh = ((tA - tB) / (a.n - a.s)) * H;
      g.drawImage(a.bmp, sx, sy, sw, sh, dx, q0, dw, q1 - q0); ve = true;
    }
    return ve ? raPng(c) : pngRong();
  }
  function dangKy() {
    if (S.dk || !root.maplibregl || !root.maplibregl.addProtocol) return;
    S.dk = true;
    root.maplibregl.addProtocol("tulieu", async (p) => {
      const k = /^tulieu:\/\/([^/]+)\/(\d+)\/(\d+)\/(\d+)/.exec(p.url), a = k && S.anh.get(k[1]);
      return { data: a ? await veO(a, +k[2], +k[3], +k[4]) : await pngRong() };
    });
  }

  // KMZ → {kml, tep(tên) → Blob}
  async function docKmz(buf) {
    const ds = await VN.mocZipDoc(buf), ten = [...ds.keys()];
    const k = ten.find((t) => /(^|\/)doc\.kml$/i.test(t)) || ten.find((t) => /\.kml$/i.test(t));
    if (!k) throw new Error("Trong KMZ không có file .kml");
    const goc = k.includes("/") ? k.replace(/[^/]*$/, "") : "";
    const tep = (h) => {
      if (!h || /^https?:/i.test(h)) return null;
      const t = h.replace(/^\.\//, ""), u8 = ds.get(goc + t) || ds.get(t);
      return u8 ? new Blob([u8], { type: /\.png$/i.test(t) ? "image/png" : /\.jpe?g$/i.test(t) ? "image/jpeg" : "application/octet-stream" }) : null;
    };
    return { kml: new TextDecoder().decode(ds.get(k)), tep };
  }

  const dienTich = (vong) => { let s = 0; for (let i = 0, j = vong.length - 1; i < vong.length; j = i++) s += (vong[j][0] - vong[i][0]) * (vong[j][1] + vong[i][1]); return Math.abs(s / 2); };
  const truoc = () => ["nen-ranh-tinh"].find((x) => S.map.getLayer(x));

  async function nap(d) {
    S.h.toast(`Đang tải ${d.ten}…`);
    const r = await fetch(d.tep);
    if (!r.ok) throw new Error(`Không tải được ${d.tep} (${r.status})`);
    const { kml, tep } = await docKmz(await r.arrayBuffer());
    const k = docKml(kml), m = S.map, id = "tls-" + d.id;
    const L = { d, k, id, bat: true, an: new Set(JSON.parse(store.get("tlsAn_" + d.id, "null")) || k.thuMuc.map((t, i) => (t.hien ? -1 : i)).filter((i) => i >= 0)),
      op: Number(store.get("tlsOp_" + d.id, "")) || 0, diem: [], anhIds: [] };
    // ảnh bản đồ cũ
    dangKy();
    const dsAnh = [];
    k.thuMuc.forEach((tm, i) => tm.anh.forEach((a, j) => dsAnh.push({ a, i, j })));
    dsAnh.sort((p, q) => p.a.thuTu - q.a.thuTu);
    for (const { a, i, j } of dsAnh) {
      const b = tep(a.href);
      if (!b) continue;
      a.bmp = await createImageBitmap(b);
      const aid = `${id}-a${i}-${j}`;
      S.anh.set(aid, a);
      const lat = ((a.n + a.s) / 2) * Math.PI / 180, mpp = ((a.e - a.w) * 111320 * Math.cos(lat)) / a.bmp.width;
      const zMax = Math.max(10, Math.min(19, Math.ceil(Math.log2((156543.03 * Math.cos(lat)) / mpp)) + 1));
      m.addSource(aid, { type: "raster", tiles: [`tulieu://${aid}/{z}/{x}/{y}`], tileSize: T, minzoom: 0, maxzoom: zMax, bounds: [a.w, a.s, a.e, a.n],
        attribution: e(d.gocAnh || d.nguonAnh) });
      m.addLayer({ id: aid, type: "raster", source: aid, minzoom: 8, paint: { "raster-fade-duration": 0, "raster-opacity": a.op } }, truoc());
      L.anhIds.push({ aid, i, op: a.op });
    }
    // vùng, đường
    const ft = [], diem = [];
    k.thuMuc.forEach((tm, i) => tm.dd.forEach((p, j) => p.hinh.forEach((g) => {
      if (g.type === "Point") { diem.push({ p, g, i, j }); return; }
      const ks = p.kieu, pr = { i, j, vien: ks.vien ? ks.vien.mau : "#e65100", vienOp: ks.vien ? ks.vien.op : 1, rong: ks.coVien === false ? 0 : ks.vienRong || 1.5,
        nen: ks.nen ? ks.nen.mau : "#ff9800", nenOp: ks.to === false || !ks.nen ? 0 : ks.nen.op, dt: g.type === "Polygon" ? dienTich(g.coordinates[0]) : 0 };
      ft.push({ type: "Feature", properties: pr, geometry: g });
    })));
    m.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: ft }, attribution: e(d.gocDd || d.nguon) });
    m.addLayer({ id: id + "-nen", type: "fill", source: id, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": ["get", "nen"], "fill-opacity": ["get", "nenOp"] } });
    m.addLayer({ id: id + "-vien", type: "line", source: id, paint: { "line-color": ["get", "vien"], "line-opacity": ["get", "vienOp"], "line-width": ["interpolate", ["linear"], ["zoom"], 10, ["*", 0.6, ["get", "rong"]], 16, ["get", "rong"]] } });
    m.on("click", id + "-nen", (ev) => {
      if (VN.dangVe || VN.dangGhim || !L.bat) return;
      const fs = m.queryRenderedFeatures(ev.point, { layers: [id + "-nen"] }).sort((p, q) => p.properties.dt - q.properties.dt);
      if (!fs.length) return;
      const { i, j } = fs[0].properties;
      setTimeout(() => moO(L, i, j, [ev.lngLat.lng, ev.lngLat.lat]), 0);   // sau ô của lớp khác cùng chỗ (quy hoạch…)
    });
    // điểm: biểu tượng trong KMZ + nhãn (HTML — nền bản đồ không có bộ chữ)
    for (const { p, g, i, j } of diem) {
      const el = document.createElement("div");
      el.className = "tls-diem";
      const b = tep(p.kieu.icon), co = Math.round(32 * (p.kieu.iconCo || 1));
      el.innerHTML = (b ? `<img src="${URL.createObjectURL(b)}" alt="" width="${co}" height="${co}">` : `<i class="tls-cham"></i>`) +
        (p.ten ? `<span style="color:${p.kieu.nhanMau ? p.kieu.nhanMau.mau : "#fff"}">${e(p.ten)}</span>` : "");
      el.title = p.ten;
      el.addEventListener("click", (ev) => { ev.stopPropagation(); if (VN.dangVe || VN.dangGhim) return; moO(L, i, j, g.coordinates); });
      const mk = new root.maplibregl.Marker({ element: el, anchor: "left", offset: [-co / 2, 0] }).setLngLat(g.coordinates).addTo(m);
      L.diem.push({ mk, i });
    }
    S.lop.set(d.id, L);
    apDung(L);
    if (k.nhin) bayToi(k.nhin);
    S.h.toast(`Đã mở ${d.ten} — tư liệu đối chiếu, chưa xác minh`, 5000);
    return L;
  }

  function apDung(L) {
    const m = S.map, hien = (i) => L.bat && !L.an.has(i);
    const loc = ["in", ["get", "i"], ["literal", L.k.thuMuc.map((_, i) => i).filter(hien)]];
    for (const x of [L.id + "-nen", L.id + "-vien"]) if (m.getLayer(x)) { m.setFilter(x, loc); m.setLayoutProperty(x, "visibility", L.bat ? "visible" : "none"); }
    for (const { aid, i, op } of L.anhIds) if (m.getLayer(aid)) {
      m.setLayoutProperty(aid, "visibility", hien(i) ? "visible" : "none");
      m.setPaintProperty(aid, "raster-opacity", L.op ? L.op / 100 : op);
    }
    for (const { mk, i } of L.diem) mk.getElement().style.display = hien(i) ? "" : "none";
  }

  // điện thoại (bản đồ nằm trên cột trái): phóng tới thư mục thì cuộn lên cho thấy bản đồ
  function cuonBanDo() {
    const w = S.map.getContainer().closest(".map-wrap") || S.map.getContainer();
    if (root.matchMedia && root.matchMedia("(max-width: 820px)").matches && w.getBoundingClientRect().top < -40) w.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function bayToi(nhin) {
    const h = S.map.getContainer().clientHeight;
    S.map.flyTo({ center: [nhin.lon, nhin.lat], zoom: zoomNhin(nhin.range, nhin.lat, h), duration: 900 });
  }

  // ô thông tin: tên, thư mục, mô tả, toạ độ WGS 84 + VN-2000 (KTT đang chọn) của điểm / điểm bấm
  function moO(L, i, j, lonlat) {
    const tm = L.k.thuMuc[i], p = tm.dd[j], g = p.hinh[0];
    const [lon, lat] = g && g.type === "Point" ? g.coordinates : lonlat;
    const lon0 = S.h.getLon0 ? S.h.getLon0() : 106.25;
    let vn = "";
    try { const r = VN.wgs84ToVn2000(lat, lon, 0, lon0); vn = `X ${r[0].toFixed(3)} · Y ${r[1].toFixed(3)} <small class="muted">(VN-2000, KTT ${String(lon0).replace(".", ",")}°)</small>`; } catch (_) { vn = ""; }
    const html = `<div class="tls-pop"><b>${e(p.ten || "(không tên)")}</b><div class="muted small">📜 ${e(L.d.ten)} › ${e(tm.ten)}</div>
      <p class="tls-canh">⚠ Tư liệu đối chiếu, chưa xác minh trên thực địa.</p>
      ${p.mota ? `<div class="tls-mota">${sachHtml(p.mota)}</div>` : ""}
      <table class="tls-td"><tr><th>${g && g.type === "Point" ? "Điểm" : "Điểm bấm"}</th><td>${lat.toFixed(6)}, ${lon.toFixed(6)} <small class="muted">(WGS 84)</small></td></tr>
      ${vn ? `<tr><th></th><td>${vn}</td></tr>` : ""}</table>
      ${p.nhin ? `<button type="button" class="btn small" data-tls-bay>⤢ Xem vùng</button>` : ""}</div>`;
    const pop = new root.maplibregl.Popup({ maxWidth: "360px" }).setLngLat([lon, lat]).setHTML(html).addTo(S.map);
    const nut = pop.getElement() && pop.getElement().querySelector("[data-tls-bay]");
    if (nut) nut.addEventListener("click", () => bayToi(p.nhin));
  }

  // khung điều khiển dưới nút trong mục 🗺 Lớp bản đồ
  function veHop(d) {
    const hop = document.getElementById("tls-hop"), L = S.lop.get(d.id);
    if (!hop) return;
    hop.hidden = !(L && L.bat);
    if (!L) return;
    const coAnh = L.anhIds.length, op = L.op || Math.round((L.anhIds[0] ? L.anhIds[0].op : 1) * 100);
    hop.innerHTML = `<p class="tls-canh">⚠ Tư liệu đối chiếu, <b>chưa xác minh</b> — các ô là tham chiếu lưới trong tư liệu, không phải vị trí đã xác định.</p>
      ${L.k.mota ? `<details class="tls-gt"><summary>Giới thiệu</summary><div>${sachHtml(L.k.mota)}</div></details>` : ""}
      <ul class="tls-tm">${L.k.thuMuc.map((tm, i) => `<li><label title="${e(tm.mota ? tm.mota.replace(/<[^>]+>/g, " ") : tm.ten)}"><input type="checkbox" data-tm="${i}" ${L.an.has(i) ? "" : "checked"}> ${e(tm.ten)}</label>
        ${tm.nhin ? `<button type="button" class="td-nut" data-bay="${i}" title="Phóng tới thư mục này" aria-label="Phóng tới">⤢</button>` : ""}</li>`).join("")}</ul>
      ${coAnh ? `<label class="tls-op" title="Độ rõ ảnh bản đồ cũ (giảm để thấy ảnh vệ tinh bên dưới)">Độ rõ bản đồ cũ <input type="range" min="0" max="100" step="5" value="${op}" data-op> <b>${op}%</b></label>` : ""}
      <div class="tls-nguon">Nguồn: ${e(d.nguon)}.${coAnh ? ` Nền: ${e(d.nguonAnh)}.` : ""} <a href="${e(d.tep)}" download>⬇ Tải KMZ</a> (mở bằng Google Earth)</div>`;
  }

  function batTat(d, bat) {
    const L = S.lop.get(d.id), nut = document.getElementById("tls-toggle");
    if (nut) nut.setAttribute("aria-pressed", bat ? "true" : "false");
    store.set("tlsBat_" + d.id, bat ? "1" : "0");
    if (L) { L.bat = bat; apDung(L); veHop(d); if (bat && L.k.nhin) bayToi(L.k.nhin); return; }
    if (!bat) return;
    if (nut) nut.classList.add("dang");
    nap(d).then(() => veHop(d)).catch((err) => { S.h.toast("⚠ " + (err.message || err), 6000); if (nut) nut.setAttribute("aria-pressed", "false"); store.set("tlsBat_" + d.id, "0"); })
      .finally(() => { if (nut) nut.classList.remove("dang"); });
  }

  VN.tuLieuInit = function (map, helpers) {
    S.map = map; S.h = helpers || {};
    const d = DS[0], nut = document.getElementById("tls-toggle"), hop = document.getElementById("tls-hop");
    if (!nut || !hop) return;
    nut.hidden = false;
    nut.addEventListener("click", () => batTat(d, nut.getAttribute("aria-pressed") !== "true"));
    hop.addEventListener("change", (ev) => {
      const L = S.lop.get(d.id); if (!L) return;
      const c = ev.target.closest("[data-tm]");
      if (c) { const i = +c.dataset.tm; if (c.checked) L.an.delete(i); else L.an.add(i); store.set("tlsAn_" + d.id, JSON.stringify([...L.an])); apDung(L); }
      if (ev.target.matches("[data-op]")) store.set("tlsOp_" + d.id, String(L.op));
    });
    hop.addEventListener("input", (ev) => {
      const L = S.lop.get(d.id); if (!L || !ev.target.matches("[data-op]")) return;
      L.op = Math.max(1, +ev.target.value); ev.target.nextElementSibling.textContent = ev.target.value + "%"; apDung(L);
    });
    hop.addEventListener("click", (ev) => {
      const L = S.lop.get(d.id), b = ev.target.closest("[data-bay]"); if (!L || !b) return;
      const tm = L.k.thuMuc[+b.dataset.bay];
      if (L.an.has(+b.dataset.bay)) { L.an.delete(+b.dataset.bay); store.set("tlsAn_" + d.id, JSON.stringify([...L.an])); apDung(L); veHop(d); }
      if (tm.nhin) bayToi(tm.nhin);
      cuonBanDo();
    });
    // mở bằng ?tulieu (hoặc đã bật lần trước) → tự tải
    const q = new URLSearchParams(location.search);
    if (q.has("tulieu") || store.get("tlsBat_" + d.id, "0") === "1") batTat(d, true);
  };
})(typeof window !== "undefined" ? window : globalThis);
