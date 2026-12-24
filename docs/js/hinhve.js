/*
 * Vẽ vùng, đường trên bản đồ — như "Add Polygon" / "Add Path" của Google Earth Pro.
 * Chạm / bấm lên bản đồ để thêm đỉnh (tự bắt vào điểm kết quả và đỉnh hình khác), bấm đúp hoặc ✓ Xong để kết thúc;
 * đặt tên, mô tả, màu, độ dày; sửa đỉnh (kéo, thêm, xoá). Hình lưu trên máy này (localStorage), không gửi đi đâu.
 * Xuất các hình đang bật: KML (WGS84, mở bằng Google Earth), DXF (AutoCAD) và DGN (MicroStation, qua xuatdgn.js) —
 * DXF, DGN theo VN-2000, đổi bằng VN.wgs84ToVn2000 (thuật toán của ứng dụng) với kinh tuyến trục đang chọn.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;

  // ===================================================================== hàm thuần (kiểm thử trong tests.html)
  // hình: { id, loai: "vung" | "duong", ten, mota, mau: "#rrggbb" (đường viền), day (px), nen: "#rrggbb", dam (0–1),
  //         pts: [[kinh độ, vĩ độ], …] (vùng: không lặp đỉnh đầu ở cuối), an: true = đang tắt }
  const xmlEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  const hex6 = (h, du) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || "")); return (m ? m[1] : du).toLowerCase(); };
  // màu KML: aabbggrr
  function kmlMau(h, dam) {
    const x = hex6(h, "ff0000"), a = Math.round(Math.max(0, Math.min(1, dam == null ? 1 : +dam)) * 255);
    return a.toString(16).padStart(2, "0") + x.slice(4, 6) + x.slice(2, 4) + x.slice(0, 2);
  }
  const vongKin = (pts) => {
    if (pts.length < 3) return pts.slice();
    const a = pts[0], z = pts[pts.length - 1];
    return a[0] === z[0] && a[1] === z[1] ? pts.slice() : pts.concat([a]);
  };
  // toạ độ VN-2000 của hình: toVn(vĩ độ, kinh độ) → [x Bắc, y Đông, …] — trả [[Đông, Bắc], …] (như CAD: X = Đông)
  function vnHinh(h, toVn) {
    const out = [];
    for (const p of h.pts || []) {
      const r = toVn(+p[1], +p[0]);
      if (r && isFinite(r[0]) && isFinite(r[1])) out.push([+r[1], +r[0]]);
    }
    return out;
  }
  function dienTichPhang(P) {
    let s = 0; const n = P.length; if (n < 3) return 0;
    const x0 = P[0][0], y0 = P[0][1];
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += (a[0] - x0) * (b[1] - y0) - (b[0] - x0) * (a[1] - y0); }
    return Math.abs(s) / 2;
  }
  // đo trên mặt phẳng VN-2000: { dai (chu vi với vùng), dienTich (m²) }
  function doHinh(h, toVn) {
    const P = vnHinh(h, toVn), kin = h.loai === "vung" && P.length >= 3;
    let dai = 0;
    for (let i = 1; i < P.length; i++) dai += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (kin) dai += Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]);
    return { dai, dienTich: kin ? dienTichPhang(P) : 0, soDinh: P.length };
  }
  // vị trí ghi tên: vùng → trọng tâm diện tích; đường → điểm giữa theo chiều dài. P: [[Đông, Bắc], …]
  function diemNhan(P, kin) {
    if (!P.length) return [0, 0];
    if (kin && P.length >= 3) {
      let A = 0, cx = 0, cy = 0; const x0 = P[0][0], y0 = P[0][1];
      for (let i = 0; i < P.length; i++) {
        const ax = P[i][0] - x0, ay = P[i][1] - y0, b = P[(i + 1) % P.length], bx = b[0] - x0, by = b[1] - y0, f = ax * by - bx * ay;
        A += f; cx += (ax + bx) * f; cy += (ay + by) * f;
      }
      if (Math.abs(A) > 1e-9) return [cx / (3 * A) + x0, cy / (3 * A) + y0];
    }
    let L = 0;
    for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    let s = L / 2;
    for (let i = 1; i < P.length; i++) {
      const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (d > 0 && s <= d) { const t = s / d; return [P[i - 1][0] + t * (P[i][0] - P[i - 1][0]), P[i - 1][1] + t * (P[i][1] - P[i - 1][1])]; }
      s -= d;
    }
    return P[0].slice();
  }

  // KML 2.2 (Google Earth): mỗi hình một Placemark có kiểu riêng (màu, độ dày, nền)
  function hinhKml(ds, tenTl) {
    const c = (pts) => pts.map((p) => `${(+p[0]).toFixed(9)},${(+p[1]).toFixed(9)},0`).join(" ");
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2">', "<Document>",
      `  <name>${xmlEsc(tenTl || "Hình vẽ")}</name>`];
    for (const h of ds) {
      const vung = h.loai === "vung";
      if ((h.pts || []).length < (vung ? 3 : 2)) continue;
      out.push("  <Placemark>", `    <name>${xmlEsc(h.ten)}</name>`);
      if (h.mota) out.push(`    <description>${xmlEsc(h.mota)}</description>`);
      out.push("    <Style>", `      <LineStyle><color>${kmlMau(h.mau, 1)}</color><width>${Math.max(1, +h.day || 2)}</width></LineStyle>`);
      if (vung) out.push(`      <PolyStyle><color>${kmlMau(h.nen || h.mau, h.dam == null ? 0.25 : h.dam)}</color></PolyStyle>`);
      out.push("    </Style>");
      if (vung) out.push(`    <Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${c(vongKin(h.pts))}</coordinates></LinearRing></outerBoundaryIs></Polygon>`);
      else out.push(`    <LineString><tessellate>1</tessellate><coordinates>${c(h.pts)}</coordinates></LineString>`);
      out.push("  </Placemark>");
    }
    out.push("</Document>", "</kml>");
    return out.join("\n");
  }

  // DXF R12 (như nút DXF của Kết quả): vùng → POLYLINE khép kín (lớp VUNG), đường → POLYLINE (lớp DUONG), tên hình →
  // TEXT căn giữa (lớp TEN_HINH); màu từng hình = màu AutoCAD (ACI) gần nhất. CAD: X = Đông, Y = Bắc.
  const ACI = [[1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255], [5, 0, 0, 255], [6, 255, 0, 255], [7, 255, 255, 255], [8, 128, 128, 128], [9, 192, 192, 192]];
  function aciGanNhat(h) {
    const x = hex6(h, "ff0000"), r = parseInt(x.slice(0, 2), 16), g = parseInt(x.slice(2, 4), 16), b = parseInt(x.slice(4, 6), 16);
    let best = 7, d = Infinity;
    for (const [i, R, G, B] of ACI) { const e = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2; if (e < d) { d = e; best = i; } }
    return best;
  }
  function hinhDxf(ds, toVn, opt) {
    const o = { ten: true, co: 2, ...opt }, g = [], p = (c, v) => g.push(String(c), String(v)), f = (v) => (+v).toFixed(4);
    // DXF R12 không có UTF-8: ký tự tiếng Việt ghi dạng \U+XXXX (AutoCAD hiểu được)
    const chu = (s) => String(s).replace(/[^\x20-\x7e]/g, (c) => "\\U+" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));
    const LOP = [["VUNG", 1], ["DUONG", 5], ["TEN_HINH", 3]];
    p(0, "SECTION"); p(2, "TABLES"); p(0, "TABLE"); p(2, "LAYER"); p(70, LOP.length);
    for (const [n, c] of LOP) { p(0, "LAYER"); p(2, n); p(70, 0); p(62, c); p(6, "CONTINUOUS"); }
    p(0, "ENDTAB"); p(0, "ENDSEC");
    p(0, "SECTION"); p(2, "ENTITIES");
    for (const h of ds) {
      const P = vnHinh(h, toVn); if (P.length < 2) continue;
      const kin = h.loai === "vung" && P.length >= 3, lop = kin ? "VUNG" : "DUONG", mau = aciGanNhat(h.mau);
      p(0, "POLYLINE"); p(8, lop); p(62, mau); p(66, 1); p(10, 0); p(20, 0); p(30, 0); p(70, kin ? 1 : 0);
      for (const q of P) { p(0, "VERTEX"); p(8, lop); p(10, f(q[0])); p(20, f(q[1])); p(30, 0); }
      p(0, "SEQEND"); p(8, lop);
      if (o.ten && String(h.ten || "").trim()) {
        const c = diemNhan(P, kin);
        p(0, "TEXT"); p(8, "TEN_HINH"); p(62, mau); p(10, f(c[0])); p(20, f(c[1])); p(30, 0); p(40, o.co); p(1, chu(h.ten));
        p(72, 1); p(11, f(c[0])); p(21, f(c[1])); p(31, 0); p(73, 2);
      }
    }
    p(0, "ENDSEC"); p(0, "EOF");
    return g.join("\r\n") + "\r\n";
  }

  // DGN (xuatdgn.js ghiDgnV8): vùng → Shape, đường → LineString, tên hình → Text căn giữa; màu, độ dày theo từng hình
  function dgnHinhVe(ds, toVn, opt) {
    const o = { lvVung: 1, lvDuong: 2, lvTen: 3, ten: true, co: 2, ...opt }, vung = [], duong = [], ten = [];
    for (const h of ds) {
      const P = vnHinh(h, toVn); if (P.length < 2) continue;
      const kin = h.loai === "vung" && P.length >= 3, w = Math.max(0, Math.min(31, Math.round(+h.day || 2) - 1));
      (kin ? vung : duong).push({ t: "line", closed: kin, pts: P, mau: h.mau, weight: w });
      if (o.ten && String(h.ten || "").trim()) ten.push({ t: "text", text: String(h.ten), h: Math.max(0.05, +o.co || 2), anchor: "center", pts: [diemNhan(P, kin)], mau: h.mau });
    }
    return [
      { ten: "Vùng", mau: "#ff0000", level: o.lvVung, ents: vung },
      { ten: "Đường", mau: "#0000ff", level: o.lvDuong, ents: duong },
      { ten: "Tên hình", mau: "#00ff00", level: o.lvTen, ents: ten },
    ].filter((L) => L.ents.length);
  }

  Object.assign(VN, { hvKml: hinhKml, hvDxf: hinhDxf, hvDo: doHinh, hvDiemNhan: diemNhan, hvKmlMau: kmlMau, hvAci: aciGanNhat, dgnHinhVe });

  if (typeof document === "undefined") return;

  // ===================================================================== giao diện
  const KHOA = "vn_hinhve";
  const MD = { vung: { mau: "#ff3b30", day: 2, nen: "#ff3b30", dam: 0.2 }, duong: { mau: "#1e66f5", day: 3 } };
  const TOI_THIEU = { vung: 3, duong: 2 };
  const BAT_PX = 12;                                   // bắt điểm trong bán kính (px)
  const S = { map: null, h: null, ds: [], seq: 0, ve: null, sua: null, dlg: null, hen: 0 };
  const $ = (id) => document.getElementById(id);
  const FC0 = () => ({ type: "FeatureCollection", features: [] });
  const tim = (id) => S.ds.find((h) => h.id === id);

  function luu() {
    try { localStorage.setItem(KHOA, JSON.stringify({ seq: S.seq, ds: S.ds })); }
    catch (_) { S.h.toast("Không lưu được hình vẽ trên máy này (bộ nhớ trình duyệt đầy?)"); }
    try { document.dispatchEvent(new Event("vn-hinhve")); } catch (_) { /* bỏ qua */ }   // tracdia.js cập nhật danh sách vùng
  }
  function docMay() {
    try {
      const v = JSON.parse(localStorage.getItem(KHOA) || "null");
      if (v && Array.isArray(v.ds)) {
        S.ds = v.ds.filter((h) => h && (h.loai === "vung" || h.loai === "duong") && Array.isArray(h.pts));
        S.seq = Math.max(v.seq | 0, 0, ...S.ds.map((h) => h.id | 0));
      }
    } catch (_) { /* dữ liệu hỏng: bỏ qua */ }
  }
  function toVnNay() {
    const k = S.h.getLon0();                           // lỗi nếu kinh tuyến trục không hợp lệ
    return { k, f: (lat, lon) => VN.wgs84ToVn2000(lat, lon, 0, k) };
  }
  function chuDo(h) {
    let t; try { t = toVnNay(); } catch (_) { return ""; }
    const d = doHinh(h, t.f), f = S.h.fmt;
    if (h.loai === "vung") {
      if (d.soDinh < 3) return "";
      return `Diện tích <b>${f(d.dienTich, 1)} m²</b>${d.dienTich >= 10000 ? ` (${f(d.dienTich / 10000, 4)} ha)` : ""} · chu vi ${f(d.dai, 2)} m`;
    }
    return d.soDinh >= 2 ? `Dài <b>${f(d.dai, 2)} m</b>` : "";
  }

  // ---- bản đồ
  function hinhGeo(h) {
    return h.loai === "vung" ? { type: "Polygon", coordinates: [vongKin(h.pts)] } : { type: "LineString", coordinates: h.pts };
  }
  function veLai(nhanh) {
    const fc = FC0();
    for (const h of S.ds) {
      if (h.an || h.pts.length < TOI_THIEU[h.loai]) continue;
      fc.features.push({ type: "Feature", id: h.id, geometry: hinhGeo(h),
        properties: { id: h.id, mau: h.mau || "#ff0000", day: Math.max(1, +h.day || 2), nen: h.nen || h.mau || "#ff0000", dam: h.loai === "vung" ? (h.dam == null ? 0.2 : +h.dam) : 0 } });
    }
    const src = S.map.getSource("hv"); if (src) src.setData(fc);
    if (!nhanh) veDs();
  }
  function veTam() {
    const src = S.map.getSource("hv-ve"); if (!src) return;
    const fc = FC0(), v = S.ve;
    if (v) {
      const mau = MD[v.loai].mau, line = v.pts.concat(v.chuot ? [v.chuot] : []);
      if (v.loai === "vung" && line.length >= 3) fc.features.push({ type: "Feature", properties: { mau }, geometry: { type: "Polygon", coordinates: [vongKin(line)] } });
      if (line.length >= 2) fc.features.push({ type: "Feature", properties: { mau }, geometry: { type: "LineString", coordinates: v.loai === "vung" && line.length >= 3 ? vongKin(line) : line } });
      for (const p of v.pts) fc.features.push({ type: "Feature", properties: { mau }, geometry: { type: "Point", coordinates: p } });
      $("hv-thanh-do").innerHTML = chuDo({ loai: v.loai, pts: line }) || `<small class="muted">${v.pts.length} đỉnh</small>`;
      $("hv-bo").disabled = !v.pts.length;
    }
    src.setData(fc);
  }
  // bắt điểm: điểm kết quả, đỉnh các hình đang bật (trừ hình đang sửa) trong bán kính BAT_PX
  function bat(lngLat, pt, boQua) {
    const ung = [];
    for (const r of (S.h.getRows ? S.h.getRows() : []) || []) if (isFinite(r.lon) && isFinite(r.lat)) ung.push([r.lon, r.lat]);
    for (const h of S.ds) if (!h.an && h.id !== boQua) for (const p of h.pts) ung.push(p);
    let best = null, d = BAT_PX * BAT_PX;
    for (const c of ung) {
      const q = S.map.project(c), e = (q.x - pt.x) ** 2 + (q.y - pt.y) ** 2;
      if (e < d) { d = e; best = c; }
    }
    return best ? [best[0], best[1]] : [lngLat.lng, lngLat.lat];
  }
  const kc = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // ---- chế độ vẽ / sửa
  function vaoCheDo() {
    VN.dangVe = true;                                  // app.js, giadat.js, lopfile.js, hinhthua.js, thuadat.js: không mở ô thông tin
    S.map.getContainer().classList.add("hv-dang-ve");
    try { S.map.doubleClickZoom.disable(); } catch (_) { /* bản đồ giả lập */ }
    $("hv-thanh").hidden = false;
    capNhatNut();
  }
  function raCheDo() {
    VN.dangVe = false;
    S.map.getContainer().classList.remove("hv-dang-ve");
    setTimeout(() => { if (!S.ve && !S.sua) try { S.map.doubleClickZoom.enable(); } catch (_) { /* bản đồ giả lập */ } }, 350);
    $("hv-thanh").hidden = true;
    const src = S.map.getSource("hv-ve"); if (src) src.setData(FC0());
    capNhatNut();
  }
  function capNhatNut() {
    document.querySelectorAll("[data-hv-ve]").forEach((b) => {
      const on = !!S.ve && S.ve.loai === b.dataset.hvVe;
      b.classList.toggle("hv-bat", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  const banViec = () => { const b = VN.dangVe && !S.ve && !S.sua; if (b) S.h.toast("Đang đặt fence / Modify element ở mục Kết quả. Xong việc đó trước"); return b; };
  // thêm hình từ module khác (noidiem.js: lưu ranh nối)
  function them(o) {
    const h = { id: ++S.seq, mota: "", ...MD[o.loai], ...o, pts: o.pts.map((p) => [+(+p[0]).toFixed(9), +(+p[1]).toFixed(9)]), luc: Date.now() };
    S.ds.push(h); luu(); veLai(); return h.id;
  }
  function batDau(loai) {
    if (banViec()) return;
    if (VN.dangGhim) { S.h.toast("Đang đặt vị trí thửa mới — chốt hoặc huỷ trước"); return; }
    if (S.sua) xongSua();
    if (S.ve) { const cu = S.ve.loai; huyVe(); if (cu === loai) return; }   // bấm lại nút đang bật → thoát
    S.ve = { loai, pts: [], chuot: null };
    vaoCheDo();
    $("hv-thanh-tieu").textContent = loai === "vung" ? "⬠ Vẽ vùng" : "〰 Vẽ đường";
    $("hv-thanh-goi").textContent = "Chạm / bấm để thêm đỉnh (tự bắt vào điểm kết quả, đỉnh hình khác) · bấm đúp" +
      (loai === "vung" ? ", chạm lại đỉnh đầu" : "") + " hoặc ✓ Xong để kết thúc · Esc: huỷ";
    $("hv-bo").textContent = "↶ Bỏ đỉnh cuối"; $("hv-huy").hidden = false; $("hv-xong").textContent = "✓ Xong";
    veTam();
  }
  function themDinh(e) {
    const v = S.ve, p = bat(e.lngLat, e.point), q = S.map.project(p);
    if (v.loai === "vung" && v.pts.length >= 3 && kc(S.map.project(v.pts[0]), e.point) < BAT_PX) { xongVe(); return; }
    if (v.pts.length && kc(S.map.project(v.pts[v.pts.length - 1]), q) < 4) return;   // lần chạm thứ 2 của cú bấm đúp
    v.pts.push(p); veTam();
  }
  function huyVe() { S.ve = null; raCheDo(); }
  function xongVe() {
    const v = S.ve; if (!v) return;
    if (v.pts.length < TOI_THIEU[v.loai]) { S.h.toast(`Cần ít nhất ${TOI_THIEU[v.loai]} đỉnh — chạm thêm lên bản đồ`); return; }
    const so = S.ds.filter((h) => h.loai === v.loai).length + 1;
    const h = { id: ++S.seq, loai: v.loai, ten: (v.loai === "vung" ? "Vùng " : "Đường ") + so, mota: "", ...MD[v.loai],
      pts: v.pts.map((p) => [+(+p[0]).toFixed(9), +(+p[1]).toFixed(9)]), luc: Date.now() };
    S.ds.push(h); S.ve = null; raCheDo(); luu(); veLai(); moDlg(h.id, true);
  }
  function batDauSua(id) {
    const h = tim(id); if (!h || banViec()) return;
    if (S.ve) huyVe(); if (S.sua) xongSua();
    if (h.an) h.an = false;
    S.sua = { id, goc: JSON.stringify(h.pts), undo: [], mk: [] };
    vaoCheDo();
    $("hv-thanh-tieu").textContent = "✎ Sửa đỉnh: " + h.ten;
    $("hv-thanh-goi").textContent = "Kéo đỉnh để di chuyển · kéo chấm nhỏ giữa cạnh để thêm đỉnh · bấm đúp vào đỉnh để xoá";
    $("hv-bo").textContent = "↶ Hoàn tác"; $("hv-huy").hidden = false; $("hv-xong").textContent = "✓ Xong";
    veLai(); dungMoc();
  }
  function doSua() {
    const h = S.sua && tim(S.sua.id); if (!h) return;
    $("hv-thanh-do").innerHTML = chuDo(h);
    $("hv-bo").disabled = !S.sua.undo.length;
  }
  function ghiUndo() { const h = tim(S.sua.id); S.sua.undo.push(JSON.stringify(h.pts)); if (S.sua.undo.length > 100) S.sua.undo.shift(); }
  function dungMoc() {
    const s = S.sua; if (!s) return;
    for (const m of s.mk) m.remove();
    s.mk = [];
    const h = tim(s.id); if (!h) return;
    const n = h.pts.length, kin = h.loai === "vung";
    h.pts.forEach((p, i) => {
      const el = document.createElement("div");
      el.className = "hv-dinh"; el.style.borderColor = h.mau; el.title = "Kéo để di chuyển · bấm đúp để xoá đỉnh";
      const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(p).addTo(S.map);
      m.on("dragstart", ghiUndo);
      m.on("drag", () => { const ll = m.getLngLat(); h.pts[i] = [ll.lng, ll.lat]; veLai(true); doSua(); });
      m.on("dragend", () => {
        const ll = m.getLngLat(), b = bat(ll, S.map.project([ll.lng, ll.lat]), h.id);
        h.pts[i] = [+b[0].toFixed(9), +b[1].toFixed(9)]; luu(); veLai(); dungMoc(); doSua();
      });
      el.addEventListener("dblclick", (ev) => { ev.preventDefault(); ev.stopPropagation(); xoaDinh(i); });
      s.mk.push(m);
    });
    for (let i = 0; i < (kin ? n : n - 1); i++) {
      const a = h.pts[i], b = h.pts[(i + 1) % n], el = document.createElement("div");
      el.className = "hv-giua"; el.style.borderColor = h.mau; el.title = "Kéo để thêm đỉnh";
      const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]).addTo(S.map);
      m.on("dragstart", () => { ghiUndo(); const ll = m.getLngLat(); h.pts.splice(i + 1, 0, [ll.lng, ll.lat]); });
      m.on("drag", () => { const ll = m.getLngLat(); h.pts[i + 1] = [ll.lng, ll.lat]; veLai(true); doSua(); });
      m.on("dragend", () => {
        const ll = m.getLngLat(), c = bat(ll, S.map.project([ll.lng, ll.lat]), h.id);
        h.pts[i + 1] = [+c[0].toFixed(9), +c[1].toFixed(9)]; luu(); veLai(); dungMoc(); doSua();
      });
      s.mk.push(m);
    }
    doSua();
  }
  function xoaDinh(i) {
    const h = tim(S.sua.id);
    if (h.pts.length <= TOI_THIEU[h.loai]) { S.h.toast(`${h.loai === "vung" ? "Vùng" : "Đường"} cần ít nhất ${TOI_THIEU[h.loai]} đỉnh`); return; }
    ghiUndo(); h.pts.splice(i, 1); luu(); veLai(); dungMoc();
  }
  function xongSua(huy) {
    const s = S.sua; if (!s) return;
    const h = tim(s.id);
    if (huy && h) { h.pts = JSON.parse(s.goc); luu(); }
    for (const m of s.mk) m.remove();
    S.sua = null; raCheDo(); veLai();
  }
  function nutBo() {
    if (S.ve) { S.ve.pts.pop(); veTam(); return; }
    if (S.sua && S.sua.undo.length) { const h = tim(S.sua.id); h.pts = JSON.parse(S.sua.undo.pop()); luu(); veLai(); dungMoc(); }
  }

  // ---- hộp thuộc tính
  function moDlg(id, moi) {
    const h = tim(id); if (!h) return;
    S.dlg = id;
    const vung = h.loai === "vung";
    $("hv-tieude").textContent = (vung ? "⬠ " : "〰 ") + (moi ? (vung ? "Vùng mới" : "Đường mới") : "Thuộc tính " + (vung ? "vùng" : "đường"));
    $("hv-ten").value = h.ten || ""; $("hv-mota").value = h.mota || "";
    $("hv-mau").value = "#" + hex6(h.mau, "ff0000"); $("hv-day").value = Math.max(1, +h.day || 2);
    document.querySelectorAll(".hv-nen-o").forEach((x) => { x.hidden = !vung; });
    $("hv-nen").value = "#" + hex6(h.nen || h.mau, "ff0000");
    $("hv-dam").value = Math.round((h.dam == null ? 0.2 : +h.dam) * 100); $("hv-dam-gt").textContent = $("hv-dam").value + "%";
    doDlg();
    const dlg = $("hv-dlg"); if (!dlg.open) dlg.showModal();
    setTimeout(() => { $("hv-ten").focus(); if (moi) $("hv-ten").select(); }, 30);
  }
  function doDlg() {
    const h = tim(S.dlg); if (!h) return;
    let k = ""; try { k = toVnNay().k; } catch (_) { /* KTT lỗi */ }
    const d = chuDo(h);
    $("hv-do").innerHTML = (d ? d + ` <small class="muted">— mặt phẳng VN-2000${k !== "" ? ", KTT " + S.h.escapeHtml(String(k)) + "°" : ""}</small> · ` : "") + `${h.pts.length} đỉnh`;
  }
  function suaDlg() {
    const h = tim(S.dlg); if (!h) return;
    h.ten = $("hv-ten").value.trim() || h.ten; h.mota = $("hv-mota").value;
    h.mau = $("hv-mau").value; h.day = Math.max(1, Math.min(12, Math.round(+$("hv-day").value || 2)));
    if (h.loai === "vung") { h.nen = $("hv-nen").value; h.dam = Math.max(0, Math.min(1, (+$("hv-dam").value || 0) / 100)); $("hv-dam-gt").textContent = $("hv-dam").value + "%"; }
    luu(); veLai();
  }

  // ---- danh sách trong bảng điều khiển
  function veDs() {
    const ul = $("hv-ds"), e = S.h.escapeHtml;
    ul.hidden = !S.ds.length; $("hv-xuat").hidden = !S.ds.length;
    ul.innerHTML = S.ds.map((h) => {
      const vung = h.loai === "vung", d = chuDo(h);
      const sw = vung ? `background:${e(h.nen || h.mau)}${Math.round((h.dam == null ? 0.2 : h.dam) * 255).toString(16).padStart(2, "0")};border:2px solid ${e(h.mau)}`
        : `background:linear-gradient(135deg,transparent 42%,${e(h.mau)} 42%,${e(h.mau)} 58%,transparent 58%)`;
      return `<li class="hv-hang${h.an ? " hv-tat" : ""}" data-hv-id="${h.id}">` +
        `<input type="checkbox" data-hv-bat ${h.an ? "" : "checked"} title="Hiện trên bản đồ và xuất file" aria-label="Bật / tắt ${e(h.ten)}">` +
        `<span class="hv-sw" style="${sw}"></span>` +
        `<span class="hv-ten"><b>${e(h.ten)}</b><small>${vung ? "Vùng" : "Đường"}${d ? " · " + d : ""}</small></span>` +
        `<button type="button" class="hv-nut" data-hv-toi title="Phóng tới hình" aria-label="Phóng tới ${e(h.ten)}">⌖</button>` +
        `<button type="button" class="hv-nut" data-hv-sua title="Tên, màu, sửa đỉnh, xoá" aria-label="Sửa ${e(h.ten)}">✎</button></li>`;
    }).join("");
    const bat = S.ds.filter((h) => !h.an).length;
    $("hv-xuat-so").textContent = S.ds.length ? `(${bat}/${S.ds.length})` : "";
  }
  function phongToi(h) {
    if (!h || !h.pts.length) return;
    const b = new maplibregl.LngLatBounds();
    for (const p of h.pts) b.extend(p);
    S.map.fitBounds(b, { padding: 60, maxZoom: 19, duration: 600 });
  }

  // ---- xuất
  function dsXuat() {
    const ds = S.ds.filter((h) => !h.an && h.pts.length >= TOI_THIEU[h.loai]);
    if (!ds.length) S.h.toast("Chưa có hình nào đang bật để xuất");
    return ds;
  }
  const sach = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "hinh";
  const tenTep = (ds, duoi) => (ds.length === 1 ? sach(ds[0].ten) : `hinh_ve_${ds.length}hinh`) + duoi;
  function xuatKml() {
    const ds = dsXuat(); if (!ds.length) return;
    VN.download(tenTep(ds, ".kml"), hinhKml(ds, "Hình vẽ — VN2000 ⇄ WGS84"), "application/vnd.google-earth.kml+xml");
    S.h.toast(`Đã xuất ${ds.length} hình ra KML (WGS84) — mở bằng Google Earth`);
  }
  function xuatDxf() {
    const ds = dsXuat(); if (!ds.length) return;
    let t; try { t = toVnNay(); } catch (err) { S.h.toast("Kinh tuyến trục không hợp lệ: " + ((err && err.message) || err)); return; }
    VN.download(tenTep(ds, "_vn2000.dxf"), hinhDxf(ds, t.f), "application/dxf");
    S.h.toast(`Đã xuất ${ds.length} hình ra DXF — toạ độ VN-2000, KTT ${t.k}°`);
  }
  function xuatDgn() {
    const ds = dsXuat(); if (!ds.length) return;
    let t; try { t = toVnNay(); } catch (err) { S.h.toast("Kinh tuyến trục không hợp lệ: " + ((err && err.message) || err)); return; }
    if (!VN.xuatDgnHinh) { S.h.toast("Trình duyệt chưa nạp được công cụ xuất DGN"); return; }
    VN.xuatDgnHinh({ ds, lon0: t.k, ten: tenTep(ds, "_V8.dgn") });
  }

  // ---- khởi tạo
  function init(map, helpers) {
    S.map = map; S.h = helpers;
    if (!$("hv-card")) return;
    docMay();
    map.addSource("hv", { type: "geojson", data: FC0() });
    map.addSource("hv-ve", { type: "geojson", data: FC0() });
    map.addLayer({ id: "hv-fill", type: "fill", source: "hv", filter: ["==", "$type", "Polygon"],
      paint: { "fill-color": ["get", "nen"], "fill-opacity": ["get", "dam"] } });
    map.addLayer({ id: "hv-line", type: "line", source: "hv", layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": ["get", "mau"], "line-width": ["get", "day"] } });
    map.addLayer({ id: "hv-ve-fill", type: "fill", source: "hv-ve", filter: ["==", "$type", "Polygon"],
      paint: { "fill-color": ["get", "mau"], "fill-opacity": 0.15 } });
    map.addLayer({ id: "hv-ve-line", type: "line", source: "hv-ve", filter: ["==", "$type", "LineString"],
      paint: { "line-color": ["get", "mau"], "line-width": 2, "line-dasharray": [2, 1.5] } });
    map.addLayer({ id: "hv-ve-dinh", type: "circle", source: "hv-ve", filter: ["==", "$type", "Point"],
      paint: { "circle-radius": 4.5, "circle-color": "#ffffff", "circle-stroke-color": ["get", "mau"], "circle-stroke-width": 2 } });

    // nút trên bản đồ (như thanh công cụ Google Earth Pro)
    class NutVe {
      onAdd() {
        const d = document.createElement("div");
        d.className = "maplibregl-ctrl maplibregl-ctrl-group hv-ctl";
        d.innerHTML = `<button type="button" data-hv-ve="vung" title="Vẽ vùng (như Add Polygon của Google Earth Pro)" aria-label="Vẽ vùng" aria-pressed="false">` +
          `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M5 9 12 3.5 19.5 9 17 18.5H7.5Z"/></svg></button>` +
          `<button type="button" data-hv-ve="duong" title="Vẽ đường (như Add Path của Google Earth Pro)" aria-label="Vẽ đường" aria-pressed="false">` +
          `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3.5 18 9 9.5l5 5 6.5-10"/><circle cx="3.5" cy="18" r="1.8" fill="currentColor"/><circle cx="20.5" cy="4.5" r="1.8" fill="currentColor"/></svg></button>`;
        d.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => batDau(b.dataset.hvVe)));
        return d;
      }
      onRemove() {}
    }
    map.addControl(new NutVe(), "top-right");
    $("hv-vung").addEventListener("click", () => batDau("vung"));
    $("hv-duong").addEventListener("click", () => batDau("duong"));

    map.on("click", (e) => { if (S.ve) themDinh(e); });
    map.on("dblclick", (e) => { if (S.ve) { if (e.preventDefault) e.preventDefault(); xongVe(); } });
    map.on("mousemove", (e) => {
      if (!S.ve) return;
      S.ve.chuot = bat(e.lngLat, e.point);
      if (!S.hen) S.hen = requestAnimationFrame(() => { S.hen = 0; veTam(); });
    });
    // chuột phải vào hình → hộp thuộc tính
    const moTuBanDo = (e) => { if (S.ve || S.sua) return; const f = e.features && e.features[0]; if (f) moDlg(+f.properties.id, false); };
    map.on("contextmenu", "hv-line", moTuBanDo);
    map.on("contextmenu", "hv-fill", moTuBanDo);

    $("hv-bo").addEventListener("click", nutBo);
    $("hv-huy").addEventListener("click", () => { if (S.ve) huyVe(); else if (S.sua) xongSua(true); });
    $("hv-xong").addEventListener("click", () => { if (S.ve) xongVe(); else if (S.sua) xongSua(); });
    document.addEventListener("keydown", (ev) => {
      if (!S.ve && !S.sua) return;
      const go = ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName);
      if (ev.key === "Escape") { ev.preventDefault(); if (S.ve) huyVe(); else xongSua(true); }
      else if (ev.key === "Enter" && !go) { ev.preventDefault(); if (S.ve) xongVe(); else xongSua(); }
      else if ((ev.key === "Backspace" || (ev.key === "z" && (ev.ctrlKey || ev.metaKey))) && !go) { ev.preventDefault(); nutBo(); }
    });

    // hộp thuộc tính
    for (const id of ["hv-ten", "hv-mota", "hv-mau", "hv-day", "hv-nen", "hv-dam"]) $(id).addEventListener("input", suaDlg);
    $("hv-ten").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); $("hv-dlg").close(); } });
    $("hv-dong").addEventListener("click", () => $("hv-dlg").close());
    $("hv-dlg").addEventListener("close", () => { const h = tim(S.dlg); if (h && !$("hv-ten").value.trim()) $("hv-ten").value = h.ten; S.dlg = null; veDs(); });
    $("hv-xoa").addEventListener("click", () => {
      const h = tim(S.dlg); if (!h) return;
      if (!confirm(`Xoá hình “${h.ten}” khỏi máy này?`)) return;
      S.ds = S.ds.filter((x) => x.id !== h.id); luu(); $("hv-dlg").close(); veLai();
      S.h.toast(`Đã xoá ${h.ten}`);
    });
    $("hv-suadinh").addEventListener("click", () => { const id = S.dlg; $("hv-dlg").close(); batDauSua(id); });

    // danh sách
    $("hv-ds").addEventListener("change", (ev) => {
      const li = ev.target.closest("[data-hv-id]"); if (!li || !ev.target.matches("[data-hv-bat]")) return;
      const h = tim(+li.dataset.hvId); if (!h) return;
      h.an = !ev.target.checked; luu(); veLai();
    });
    $("hv-ds").addEventListener("click", (ev) => {
      const li = ev.target.closest("[data-hv-id]"); if (!li) return;
      const h = tim(+li.dataset.hvId); if (!h) return;
      if (ev.target.closest("[data-hv-toi]")) phongToi(h);
      else if (ev.target.closest("[data-hv-sua]")) moDlg(h.id, false);
    });
    $("hv-kml").addEventListener("click", xuatKml);
    $("hv-dxf").addEventListener("click", xuatDxf);
    $("hv-dgn").addEventListener("click", xuatDgn);
    // đổi kinh tuyến trục → số đo VN-2000 đổi theo
    const lon0 = $("lon0"); if (lon0) lon0.addEventListener("input", () => veDs());
    const tinh = $("province"); if (tinh) tinh.addEventListener("change", () => veDs());

    veLai();
  }
  Object.assign(VN, { hinhVeInit: init, hinhVeDs: () => S.ds, hinhVeThem: them, hinhVeBatDau: (loai) => batDau(loai || "vung") });
})(typeof window !== "undefined" ? window : globalThis);
