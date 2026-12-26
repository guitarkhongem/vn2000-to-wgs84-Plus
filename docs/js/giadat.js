/*
 * Lớp "Giá đất" — Bảng giá đất tỉnh Quảng Trị theo Nghị quyết 41/2026/NQ-HĐND (hiệu lực 01/01/2027, sửa đổi NQ 12/2025/NQ-HĐND).
 * Dữ liệu: docs/data/giadat_nq41.json (scripts/build_giadat_nq41.py tạo; mục "nguon" ghi nguồn).
 *
 * - Vẽ đoạn đường có hình tuyến, tô màu theo giá đất ở Vị trí 1; nét đứt = vị trí cần xem lại; nét chấm xám = chỉ biết tên đường
 *   (mô tả đoạn đã đổi) → ô thông tin liệt kê các đoạn của đường đó.
 * - Sau khi chuyển đổi: liệt kê các đoạn đường gần thửa và giá đất nông nghiệp của xã.
 * - Form dò giá, tính giá thửa: docs/js/giadat-form.js (hàm thuần: giadat-tinh.js).
 * Hàm tính toán thuần (không phụ thuộc bản đồ) để kiểm thử trong docs/tests.html.
 */
(function (root) {
  "use strict";

  // Thang màu theo giá đất ở Vị trí 1 (đồng/m²)
  const BAC_GIA = [
    [0, "#fff3b0", "< 1 triệu"],
    [1e6, "#ffd166", "1 – 3 triệu"],
    [3e6, "#f8961e", "3 – 6 triệu"],
    [6e6, "#e63946", "6 – 10 triệu"],
    [1e7, "#9d0208", "10 – 20 triệu"],
    [2e7, "#5a189a", "≥ 20 triệu"],
  ];
  function mauGia(v) {
    let c = BAC_GIA[0][1];
    for (const [nguong, mau] of BAC_GIA) if (v >= nguong) c = mau;
    return c;
  }

  // Khoảng cách (m) từ điểm (lon, lat) tới đường gấp khúc [[lon, lat], …] — phép chiếu phẳng cục bộ,
  // sai số không đáng kể ở cự li vài km.
  function khoangCachToiDuong(lon, lat, line) {
    const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574;
    let best = Infinity;
    if (line.length === 1) return Math.hypot((line[0][0] - lon) * kx, (line[0][1] - lat) * ky);
    for (let i = 0; i < line.length - 1; i++) {
      const ax = (line[i][0] - lon) * kx, ay = (line[i][1] - lat) * ky;
      const bx = (line[i + 1][0] - lon) * kx, by = (line[i + 1][1] - lat) * ky;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
      const d = Math.hypot(ax + t * dx, ay + t * dy);
      if (d < best) best = d;
    }
    return best;
  }

  // n đoạn gần nhất trong bán kính r (m); mỗi đoạn phải có "hinh"
  function doanGanNhat(lon, lat, doan, r = 300, n = 5) {
    const dLat = r / 110574, dLon = r / (111320 * Math.cos((lat * Math.PI) / 180));
    const out = [];
    for (const d of doan) {
      if (!d.hinh) continue;
      const b = d._bb || (d._bb = khung(d.hinh));
      if (lon < b[0] - dLon || lon > b[2] + dLon || lat < b[1] - dLat || lat > b[3] + dLat) continue;
      const k = khoangCachToiDuong(lon, lat, d.hinh);
      if (k <= r) out.push({ d, k });
    }
    return out.sort((a, b) => a.k - b.k).slice(0, n);
  }
  function khung(line) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of line) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    return b;
  }

  // Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu
  const boDau = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

  // Nguồn ghi kèm giá tham khảo (ô "Vị trí của tôi", ảnh chụp có toạ độ, chia sẻ) — theo mục "nguon.van_ban" của dữ liệu
  const NGUON_NGAN = "NQ 41/2026/NQ-HĐND tỉnh Quảng Trị ngày 09/12/2026, áp dụng từ 01/01/2027";

  // Đoạn đường gần nhất (kết quả doanGanNhat) → các dòng chữ thuần: trục đường, giá đất ở VT1–VT4, nguồn.
  // Dùng cho ảnh chụp có toạ độ và nội dung sao chép / chia sẻ.
  // now: thời điểm (ms) — trước 01/01/2027 ghi rõ giá mới chưa áp dụng, kèm giá VT1 theo NQ 12 đang áp dụng nếu có.
  function dongGiaDat(g, nguon, now) {
    if (!g) return [];
    const d = g.d, so = (v) => (v == null ? "—" : Number(v).toLocaleString("vi-VN", { maximumFractionDigits: 0 }));
    const doan = [d.tu, d.den].filter(Boolean).join(" → ");
    if (d.ds) {   // chỉ biết tên đường: nêu khoảng giá VT1 của các đoạn, không gán một đoạn
      const v = d.ds.map((x) => x.o[0]), a = Math.min(...v), b = Math.max(...v);
      return [`Gần trục đường: ${d.duong} · cách ${Math.round(g.k)} m (chưa xác định đoạn)`,
        `Giá đất ở VT1 tham khảo (đ/m²): ${so(a)}${b > a ? ` – ${so(b)} tuỳ đoạn` : ""}`, `Nguồn: ${nguon || NGUON_NGAN}`];
    }
    const o = d.o || [], truoc = root.VN.gtDaHieuLuc && !root.VN.gtDaHieuLuc(now);
    return [
      `Gần trục đường: ${d.duong || "?"}${doan ? ` (đoạn ${doan})` : ""} · cách ${Math.round(g.k)} m`,
      `Giá đất ở tham khảo (đ/m²): VT1\u00a0${so(o[0])} · VT2\u00a0${so(o[1])} · VT3\u00a0${so(o[2])} · VT4\u00a0${so(o[3])}`,   // \u00a0: không tách "VTn" khỏi số khi xuống dòng
      ...(truoc && d.g12 != null ? [`Đang áp dụng đến 31/12/2026 (NQ 12/2025): VT1\u00a0${so(d.g12)}`] : []),
      `Nguồn: ${nguon || NGUON_NGAN}${d.cl && d.cl !== "tot" ? " · vị trí đoạn đường cần xem lại" : ""}`,
    ];
  }

  // giá ghi trên đường: 13 300 000 → "13,3 tr", 520 000 → "0,52 tr"
  const nhanGia = (v) => `${Number((v / 1e6).toPrecision(3)).toLocaleString("vi-VN", { maximumFractionDigits: 3 })} tr`;
  // khúc dài nhất của tuyến (điểm ảnh [[x, y], …]) nằm trong khung w × h → {x, y điểm giữa khúc, dai, nx, ny pháp tuyến bên phải}
  function giuaTrongKhung(pts, w, h) {
    let tot = null, k = [], L = 0;
    const chot = () => {
      if (k.length && (!tot || L > tot.dai)) {
        let c = L / 2, i = 0; while (i < k.length - 1 && c > k[i][4]) c -= k[i++][4];
        const [x0, y0, x1, y1, d] = k[i], u = d ? Math.min(1, c / d) : 0;
        tot = { x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u, dai: L, nx: d ? -(y1 - y0) / d : 0, ny: d ? (x1 - x0) / d : 0 };
      }
      k = []; L = 0;
    };
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; let t0 = 0, t1 = 1, co = true;   // cắt theo khung (Liang–Barsky)
      for (const [p, q] of [[ax - bx, ax], [bx - ax, w - ax], [ay - by, ay], [by - ay, h - ay]]) {
        if (!p) { if (q < 0) co = false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
      }
      if (!co || t0 > t1) { chot(); continue; }
      if (t0 > 0) chot();
      const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1, d = Math.hypot(x1 - x0, y1 - y0);
      k.push([x0, y0, x1, y1, d]); L += d;
      if (t1 < 1) chot();
    }
    chot();
    return tot;
  }

  // chỉ số các đối tượng bản đồ (đoạn i → i, tuyến chung c → doan.length + c) cần hiện khi chỉ xem một đoạn / cả tuyến đường
  function doanLienQuan(doan, chung, d, caTuyen) {
    const cung = (x) => x.duong === d.duong && x.xa_id === d.xa_id, out = [];
    doan.forEach((x, i) => { if (x.hinh && (x === d || (caTuyen && cung(x)))) out.push(i); });
    chung.forEach((t, c) => { if (t === d || (caTuyen ? cung(t) : !d.hinh && t.ds.includes(d))) out.push(doan.length + c); });
    return out;
  }

  root.VN = root.VN || {};
  Object.assign(root.VN, { gdDoanLienQuan: doanLienQuan, gdNhanGia: nhanGia, gdGiuaTrongKhung: giuaTrongKhung, BAC_GIA, mauGia, khoangCachToiDuong, doanGanNhat, boDau, dongGiaDat });

  if (typeof document === "undefined") return;   // chạy trong Node (kiểm thử) → chỉ xuất hàm

  // ===================================================================== giao diện
  const CL = {
    tot: "",
    xem_lai: "Vị trí đoạn đường cần xem lại (điểm đầu/cuối xa đường, tuyến dò vòng, tên đường trên OpenStreetMap khác tên trong bảng giá, hoặc địa giới xã cũ chỉ suy ra gần đúng)",
    thang: "Không dò được theo đường — nối thẳng các điểm của liên kết Google Maps",
  };
  const G = { chung: [], data: null, doan: [], map: null, h: null, visible: true, ready: false };

  function init(map, helpers) {
    G.map = map;
    G.h = helpers;
    G.visible = helpers.store.get("gd", "1") === "1";
    load();
  }

  async function load() {
    try {
      const res = await fetch(new URL("data/giadat_nq41.json", location.href));
      if (!res.ok) return;
      G.data = await res.json();
    } catch (_) { return; }   // file:// hoặc chưa có dữ liệu → bỏ qua lớp giá đất
    G.doan = G.data.doan;
    G.doan.forEach((d) => { d.xa = G.data.nong_nghiep[d.xa_id].ten; });
    // tuyến chỉ trùng tên đường: {duong, xa, hinh, ds: [đoạn]} — cl "ten"
    G.chung = (G.data.tuyen_chung || []).map((t) => ({ duong: t.duong, xa: G.doan[t.i[0]].xa, xa_id: G.doan[t.i[0]].xa_id, hinh: t.hinh, ds: t.i.map((i) => G.doan[i]), cl: "ten" }));
    const fc = { type: "FeatureCollection", features: [] };
    G.doan.forEach((d, i) => {
      if (!d.hinh) return;
      fc.features.push({
        type: "Feature", id: i,
        properties: { i, v1: d.o[0] || 0, cl: d.cl, ben: d.ben || 0 },
        geometry: d.hinh.length > 1 ? { type: "LineString", coordinates: d.hinh } : { type: "Point", coordinates: d.hinh[0] },
      });
    });
    G.chung.forEach((t, c) => fc.features.push({ type: "Feature", id: G.doan.length + c, properties: { c, v1: 0, cl: "ten" }, geometry: { type: "LineString", coordinates: t.hinh } }));
    const map = G.map;
    map.addSource("gd", { type: "geojson", data: fc, attribution: G.h.attribution });
    const mau = ["step", ["get", "v1"], BAC_GIA[0][1], ...BAC_GIA.slice(1).flatMap(([n, c]) => [n, c])];
    const rong = ["interpolate", ["linear"], ["zoom"], 11, 2, 15, 5.5, 18, 10];
    // hai bên đường là hai đoạn giá khác nhau (ben = 1 phải, -1 trái) → hai vệt màu song song, mỗi vệt một bên
    const lech = (a, b, c) => ["interpolate", ["linear"], ["zoom"], 11, ["*", ["get", "ben"], a], 15, ["*", ["get", "ben"], b], 18, ["*", ["get", "ben"], c]];
    map.addLayer({ id: "gd-vien", type: "line", source: "gd", minzoom: 11, filter: ["==", ["geometry-type"], "LineString"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 3.5, 15, 8.5, 18, 14], "line-opacity": 0.8, "line-offset": lech(1, 3.2, 6) } }, "parcel-fill");
    map.addLayer({ id: "gd-line", type: "line", source: "gd", minzoom: 11,
      filter: ["all", ["==", ["geometry-type"], "LineString"], ["==", ["get", "cl"], "tot"]],
      layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": mau, "line-width": rong, "line-offset": lech(1, 3.2, 6) } }, "parcel-fill");
    map.addLayer({ id: "gd-line-nghi", type: "line", source: "gd", minzoom: 11,
      filter: ["all", ["==", ["geometry-type"], "LineString"], ["!", ["in", ["get", "cl"], ["literal", ["tot", "ten"]]]]],
      paint: { "line-color": mau, "line-width": rong, "line-dasharray": [1.5, 1.2] } }, "parcel-fill");
    map.addLayer({ id: "gd-line-ten", type: "line", source: "gd", minzoom: 11, filter: ["==", ["get", "cl"], "ten"],
      paint: { "line-color": "#475569", "line-width": rong, "line-dasharray": [0.6, 1.1] } }, "gd-line");
    map.addLayer({ id: "gd-diem", type: "circle", source: "gd", minzoom: 11, filter: ["==", ["geometry-type"], "Point"],
      paint: { "circle-color": mau, "circle-radius": 5, "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } }, "parcel-fill");

    for (const id of ["gd-line", "gd-line-nghi", "gd-line-ten", "gd-diem"]) {
      map.on("click", id, (e) => {
        if (root.VN.dangGhim || root.VN.dangVe) return;   // đang đặt ghim thửa mới (thuadat.js) / đang vẽ hình (hinhve.js)
        const f = e.features[0];
        G.pop = new maplibregl.Popup({ offset: 8, maxWidth: "340px" }).setLngLat(e.lngLat).setHTML(f.properties.c != null ? popupChung(G.chung[f.properties.c]) : popupHtml(G.doan[f.properties.i])).addTo(map);
      });
      map.on("mouseenter", id, () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", id, () => { map.getCanvas().style.cursor = ""; });
    }

    // Nút bật/tắt + chú giải
    const btn = document.getElementById("gd-toggle");
    btn.hidden = false;
    btn.addEventListener("click", () => setVisible(!G.visible));
    document.getElementById("gd-legend").querySelector("ul").innerHTML = BAC_GIA.map(([, c, t]) =>
      `<li><span class="sw line" style="background:${c}"></span><span>${t}</span></li>`).join("") +
      `<li><span class="sw line dash"></span><span>Vị trí cần xem lại</span></li><li><span class="sw line cham"></span><span>Chỉ biết tên đường, chọn đoạn</span></li>`;
    setVisible(G.visible);
    setOpacity(G.h.opacity ? G.h.opacity() : 1);

    document.getElementById("gd-card").hidden = false;
    document.getElementById("gd-gan").addEventListener("click", (e) => {
      const li = e.target.closest("[data-i]");
      if (li && !e.target.closest("button")) bayToi(G.doan[Number(li.dataset.i)]);
    });
    G.ready = true;
    if (root.VN.bdh) root.VN.bdh.ve();                                   // dải thông tin thửa đang mở → điền giá
    khoiTaoChi();
    khoiTaoNhan();
    if (root.VN.giaDatFormInit) root.VN.giaDatFormInit(G, { tieuDe, tien, bayToi, bayChung, chiHien, mauGia, doanGanNhat, NGUON: nguonHtml });
    capNhatGan(G.lastRows || []);
  }

  // ---- chỉ hiện đoạn đang chọn (bấm một dòng trong danh sách), ẩn các đường khác
  const CHI = { d: null, ca: false, ids: null, loc: {} };
  const LOP = ["gd-vien", "gd-line", "gd-line-nghi", "gd-line-ten", "gd-diem"];
  function khoiTaoChi() {
    for (const id of LOP) CHI.loc[id] = G.map.getFilter(id);
    document.getElementById("gd-chi-ca").addEventListener("click", () => chiHien(CHI.d, { ca: !CHI.ca, bay: true }));
    document.getElementById("gd-chi-bo").addEventListener("click", () => chiHien(null));
  }
  // d = null → hiện lại tất cả. bay: phóng tới các đường đang hiện. Trả về false nếu đoạn chưa có trên bản đồ (hiện tất cả)
  function chiHien(d, { ca = false, bay = false } = {}) {
    const ids = d ? doanLienQuan(G.doan, G.chung, d, ca) : [];
    if (!ids.length && !CHI.ids) return false;
    if (ids.length && !G.visible) setVisible(true);
    CHI.d = ids.length ? d : null; CHI.ca = ca; CHI.ids = ids.length ? new Set(ids) : null;
    for (const id of LOP) {
      G.map.setFilter(id, CHI.ids ? ["all", CHI.loc[id], ["in", ["id"], ["literal", ids]]] : CHI.loc[id]);
      G.map.setLayerZoomRange(id, CHI.ids ? 0 : 11, 24);   // tuyến dài: thu nhỏ vẫn thấy
    }
    if (G.pop) G.pop.remove();   // ô thông tin của đoạn khác
    document.getElementById("gd-chi").hidden = !CHI.ids;
    if (CHI.ids) {
      const doan = [d.tu, d.den].filter(Boolean).join(" → "), nut = document.getElementById("gd-chi-ca");
      document.getElementById("gd-chi-ten").textContent = d.duong;
      document.getElementById("gd-chi-mo").textContent = ca ? `cả tuyến trong ${d.xa}` : doan;
      nut.hidden = !ca && doanLienQuan(G.doan, G.chung, d, true).length <= ids.length;
      nut.textContent = ca ? "Chỉ đoạn này" : "Cả tuyến";
      if (bay) phongToi(ids.flatMap((i) => (i < G.doan.length ? G.doan[i] : G.chung[i - G.doan.length]).hinh));
    }
    veNhan();
    return !!CHI.ids;
  }
  function phongToi(ds) {
    const b = new maplibregl.LngLatBounds();
    ds.forEach((c) => b.extend(c));
    G.map.fitBounds(b, { padding: G.map.getContainer().clientWidth < 500 ? { top: 40, left: 30, right: 60, bottom: 105 } : { top: 80, left: 80, right: 80, bottom: 110 }, maxZoom: 17, duration: 600 });
  }

  function setVisible(v) {
    if (!v) chiHien(null);
    G.visible = v;
    G.h.store.set("gd", v ? "1" : "0");
    document.getElementById("gd-toggle").setAttribute("aria-pressed", String(v));
    for (const id of ["gd-vien", "gd-line", "gd-line-nghi", "gd-line-ten", "gd-diem"]) {
      if (G.map.getLayer(id)) G.map.setLayoutProperty(id, "visibility", v ? "visible" : "none");
    }
    document.getElementById("gd-legend").hidden = !v;
    veNhan();
  }

  // ---- giá đất ở VT1 ghi ngay trên đường (nhãn HTML vì nền không có glyphs): đoạn giá cao và khúc dài trong khung được ghi trước, không chồng nhau
  const NHAN = { bat: true, ds: [], bb: null };
  function khoiTaoNhan() {
    NHAN.bat = G.h.store.get("gdNhan", "1") === "1";
    const o = document.getElementById("gd-nhan-bat"); o.checked = NHAN.bat;
    o.addEventListener("change", () => { NHAN.bat = o.checked; G.h.store.set("gdNhan", o.checked ? "1" : "0"); veNhan(); });
    NHAN.bb = G.doan.map((d) => {
      if (!d.hinh || d.hinh.length < 2 || !d.o[0]) return null;
      const a = d.hinh.map((q) => q[0]), b = d.hinh.map((q) => q[1]); return [Math.min(...a), Math.min(...b), Math.max(...a), Math.max(...b)];
    });
    G.map.on("moveend", veNhan);
    veNhan();
  }
  function veNhan() {
    NHAN.ds.forEach((m) => m.remove()); NHAN.ds = [];
    if (!NHAN.bb || !NHAN.bat || !G.visible || (!CHI.ids && G.map.getZoom() < 13)) return;
    const map = G.map, b = map.getBounds(), el = map.getContainer(), w = el.clientWidth, h = el.clientHeight, uv = [];
    G.doan.forEach((d, i) => {
      const q = NHAN.bb[i];
      if (CHI.ids && !CHI.ids.has(i)) return;
      if (!q || q[2] < b.getWest() || q[0] > b.getEast() || q[3] < b.getSouth() || q[1] > b.getNorth()) return;
      const g = giuaTrongKhung(d.hinh.map((c) => { const p = map.project(c); return [p.x, p.y]; }), w, h);
      if (g && g.dai >= (CHI.ids ? 8 : 36)) uv.push({ d, g });
    });
    uv.sort((a, c) => c.d.o[0] - a.d.o[0] || c.g.dai - a.g.dai);
    const cho = [];
    for (const { d, g } of uv) {
      if (cho.length >= 70) break;
      const k = d.ben ? 17 * d.ben : 0, x = g.x + g.nx * k, y = g.y + g.ny * k;   // hai bên đường: nhãn đứng về đúng bên
      if (cho.some((c) => Math.abs(c[0] - x) < 58 && Math.abs(c[1] - y) < 21)) continue;
      cho.push([x, y]);
      const s = document.createElement("div"); s.className = "gd-nhan"; s.textContent = nhanGia(d.o[0]); s.style.setProperty("--m", mauGia(d.o[0]));
      NHAN.ds.push(new maplibregl.Marker({ element: s }).setLngLat(map.unproject([x, y])).addTo(map));
    }
  }

  const tien = (v) => (v == null ? "—" : G.h.fmt(v, 0));

  function bangGia(d) {
    const dong = (ten, arr) => `<tr><th>${ten}</th>${[0, 1, 2, 3].map((k) => `<td>${tien(arr && arr[k])}</td>`).join("")}</tr>`;
    return `<table class="gd-bang"><thead><tr><th>đ/m²</th><th>VT1</th><th>VT2</th><th>VT3</th><th>VT4</th></tr></thead><tbody>` +
      dong("Đất ở", d.o) + (d.tm ? dong("TMDV", d.tm) : "") + (d.sx ? dong("SXKD", d.sx) : "") + `</tbody></table>`;
  }

  function tieuDe(d) {
    const e = G.h.escapeHtml;
    const doan = [d.tu, d.den].filter(Boolean).join(" → ");
    return `<b>${e(d.duong || "")}</b>${doan ? `<br><span class="muted">${e(doan)}</span>` : ""}`;
  }

  function popupHtml(d) {
    const e = G.h.escapeHtml;
    const doi = d.g12 && d.o[0] ? ` · VT1 theo NQ 12: ${tien(d.g12)}${d.o[0] !== d.g12 ? ` (${d.o[0] > d.g12 ? "+" : ""}${G.h.fmt((d.o[0] / d.g12 - 1) * 100, 1)}%)` : " (không đổi)"}` : "";
    return `<div class="gd-pop">${tieuDe(d)}
      <div class="muted">${e(d.xa || "")}${d.xa_cu && d.xa_cu !== d.xa ? ` (cũ: ${e(d.xa_cu)})` : ""}${doi}</div>
      ${bangGia(d)}
      ${d.theo === "thua" && d.cl === "tot" ? `<div class="muted">📐 Đoạn chia theo số tờ, số thửa trong bảng giá</div>` : ""}
      ${d.ben ? `<div class="gd-canh">Giá này chỉ cho một bên đường, phía có các thửa nêu trên. Bên kia là đoạn giá khác.</div>` : ""}
      ${CL[d.cl] ? `<div class="gd-canh">⚠ ${CL[d.cl]}</div>` : ""}
      ${d.ten_osm ? `<div class="gd-canh">Trên OpenStreetMap, tuyến dò nằm trên: <b>${G.h.escapeHtml(d.ten_osm)}</b> (tên khác bảng giá — có thể là tên quốc lộ/tỉnh lộ của cùng con đường)</div>` : ""}
      ${nutHtml(d)}
      <div class="gd-src">${NGUON_NGAN}${chuaApDung()}. Vị trí (VT1–4) của thửa do cơ quan có thẩm quyền xác định.</div></div>`;
  }

  const chuaApDung = () => (root.VN.gtDaHieuLuc && !root.VN.gtDaHieuLuc() ? " (đến hết 31/12/2026 vẫn áp dụng NQ 12/2025)" : "");
  const nutHtml = (d) => `<div class="gt-nut"><button type="button" class="btn small" data-gt-tinh="${G.doan.indexOf(d)}">🧮 Tính giá thửa</button><button type="button" class="btn small" data-gt-mo="${G.doan.indexOf(d)}">🔎 Xem đủ loại đất</button></div>`;

  // tuyến chỉ trùng tên đường: liệt kê các đoạn để người dùng chọn
  function popupChung(t) {
    const e = G.h.escapeHtml;
    return `<div class="gd-pop"><b>${e(t.duong)}</b><div class="muted">${e(t.xa)}</div>
      <div class="gd-canh">⚠ Bản đồ chỉ biết tên đường, chưa xác định được chỗ này thuộc đoạn nào — chọn đúng đoạn bên dưới:</div>
      <ul class="gd-list">${t.ds.map((d) => `<li class="co-vi-tri" data-gt-mo="${G.doan.indexOf(d)}"><span class="sw line" style="background:${mauGia(d.o[0])}"></span><div>${e([d.tu, d.den].filter(Boolean).join(" → ") || "Cả tuyến")}<div class="gd-vt">Đất ở VT1 <b>${tien(d.o[0])}</b> đ/m²</div></div></li>`).join("")}</ul>
      <div class="gd-src">${NGUON_NGAN}${chuaApDung()}.</div></div>`;
  }

  function nguonHtml() {
    const n = G.data.nguon || {};
    return [n.van_ban, n.nong_nghiep, n.hinh_hoc].filter(Boolean).map((t) => `<li>${G.h.escapeHtml(t)}</li>`).join("");
  }

  // Sau khi chuyển đổi: đoạn đường gần thửa nhất + giá đất nông nghiệp của xã
  function capNhatGan(rows) {
    G.lastRows = rows;
    const box = document.getElementById("gd-gan");
    if (!G.ready || !rows.length) { box.hidden = true; return; }
    const lon = rows.reduce((s, r) => s + r.lon, 0) / rows.length;
    const lat = rows.reduce((s, r) => s + r.lat, 0) / rows.length;
    const gan = doanGanNhat(lon, lat, G.doan, 400, 4), ch = gan.length < 4 ? doanGanNhat(lon, lat, G.chung, 400, 2) : [];
    const e = G.h.escapeHtml;
    let html = `<div><strong>Giá đất (NQ 41/2026) quanh ${rows.length >= 3 ? "tâm thửa" : "điểm"}</strong> <small class="muted">(bán kính 400 m)</small></div>`;
    if (chuaApDung()) html += `<small class="gd-canh">Áp dụng từ 01/01/2027; đến hết 31/12/2026 vẫn theo NQ 12/2025.</small>`;
    if (gan.length || ch.length) {
      html += `<ul class="gd-list">${gan.map(({ d, k }) =>
        `<li data-i="${G.doan.indexOf(d)}"><span class="sw line" style="background:${mauGia(d.o[0] || 0)}"></span>` +
        `<div>${tieuDe(d)} <small class="muted">· cách ${G.h.fmt(k, 0)} m</small>` +
        `<div class="gd-vt">Đất ở: VT1 <b>${tien(d.o[0])}</b> · VT2 ${tien(d.o[1])} · VT3 ${tien(d.o[2])} · VT4 ${tien(d.o[3])} đ/m²</div>` +
        `${d.cl !== "tot" ? `<small class="gd-canh">⚠ vị trí đoạn đường cần xem lại</small>` : ""}${nutHtml(d)}</div></li>`).join("")}` +
        `${ch.map(({ d, k }) => `<li><span class="sw line cham"></span><div><b>${e(d.duong)}</b> <small class="muted">· cách ${G.h.fmt(k, 0)} m · chưa xác định đoạn, bấm chọn:</small>` +
          d.ds.map((x) => `<div class="gd-vt"><a href="#" data-gt-mo="${G.doan.indexOf(x)}">${e([x.tu, x.den].filter(Boolean).join(" → ") || "Cả tuyến")}</a> · VT1 <b>${tien(x.o[0])}</b></div>`).join("") + `</div></li>`).join("")}</ul>`;
      const nn = G.data.nong_nghiep[(gan[0] || ch[0]).d.xa_id];
      if (nn) {
        html += `<div class="gd-nn"><b>Đất nông nghiệp – ${e(nn.ten)}</b> (VT1/VT2, đ/m²): ` +
          `cây hằng năm ${nn.hnk.map(tien).join(" / ")}; cây lâu năm ${nn.cln.map(tien).join(" / ")}; ` +
          `nuôi trồng thủy sản ${nn.nts.map(tien).join(" / ")}; rừng sản xuất ${tien(nn.rsx)}</div>`;
      }
    } else {
      html += `<div class="muted">Không có đoạn đường nào trong bảng giá (có toạ độ) trong bán kính 400 m. Tra cứu theo xã ở mục <i>💰 Giá đất</i>.</div>`;
    }
    html += `<small class="muted" style="display:block;margin-top:4px">Đoạn đường gần nhất chưa chắc là đường thửa đất tiếp giáp; vị trí VT1–VT4 do cơ quan có thẩm quyền xác định. Chỉ để tham khảo.</small>`;
    box.innerHTML = html;
    box.hidden = false;
  }

  function bayToi(d) {
    if (!d.hinh) { const t = G.chung.find((x) => x.ds.includes(d)); if (t) return bayChung(t); G.h.toast("Đoạn này chưa có hình tuyến trên bản đồ"); return; }
    toiHinh(d, popupHtml(d));
  }
  const bayChung = (t) => toiHinh(t, popupChung(t));
  function toiHinh(d, html) {
    chiHien(d, { bay: true });
    const mid = d.hinh[Math.floor(d.hinh.length / 2)];
    G.pop = new maplibregl.Popup({ offset: 8, maxWidth: "340px" }).setLngLat(mid).setHTML(html).addTo(G.map);
  }

  // Độ đậm lớp giá đất (thanh "Độ đậm lớp phủ" trên bản đồ), f = 0…1
  function setOpacity(f) {
    if (!G.map || !G.map.getLayer("gd-line")) return;
    const m = Math.max(f, 0.25);
    G.map.setPaintProperty("gd-line", "line-opacity", m);
    G.map.setPaintProperty("gd-line-nghi", "line-opacity", m);
    G.map.setPaintProperty("gd-line-ten", "line-opacity", m);
    G.map.setPaintProperty("gd-vien", "line-opacity", 0.8 * f);
    G.map.setPaintProperty("gd-diem", "circle-opacity", m);
  }

  // Đoạn đường trong bảng giá gần một điểm nhất (ô "Vị trí của tôi", ảnh chụp có toạ độ): khoảng cách vuông góc từ toạ độ
  // tới TUYẾN ĐƯỜNG đã dò trong hệ thống (hinh của đoạn cl "tot" / "xem_lai" — dò theo mạng đường OSM / OSRM);
  // bỏ đoạn cl "thang" (không dò được, chỉ nối thẳng 2 điểm của liên kết Google Maps → khoảng cách không đáng tin).
  // null nếu bảng giá chưa tải xong hoặc không có tuyến nào trong bán kính r mét.
  function giaGan(lat, lon, r = 500) {
    if (!G.ready || !isFinite(lat) || !isFinite(lon)) return null;
    G.tuyen = G.tuyen || G.doan.filter((d) => d.hinh && d.hinh.length > 1 && d.cl !== "thang").concat(G.chung);
    return doanGanNhat(lon, lat, G.tuyen, r, 1)[0] || null;
  }

  root.VN.giadatInit = init;
  root.VN.giadatOpacity = setOpacity;
  root.VN.giadatRows = (rows) => { if (G.ready) chiHien(null); capNhatGan(rows); };
  root.VN.giaDatGan = giaGan;
  root.VN.giaDatSo = (d) => G.doan.indexOf(d);                          // số thứ tự đoạn cho nút data-gt-mo
  root.VN.giaDatDong = (lat, lon, r) => dongGiaDat(giaGan(lat, lon, r));
  // HTML cho ô "Vị trí của tôi": 1 dòng tóm tắt (đường, cách, giá VT1), bấm mở xem đoạn, VT2–VT4, lưu ý; dòng nguồn luôn hiện.
  // mo = giữ trạng thái đang mở (ô được vẽ lại mỗi lần định vị cập nhật).
  root.VN.giaDatHtml = (lat, lon, r, mo) => {
    const g = giaGan(lat, lon, r);
    if (!g) return "";
    const d = g.d, e = G.h.escapeHtml;
    if (d.ds) return `<div class="geo-gd"><div>🛣 ${dongGiaDat(g).slice(0, 2).map(e).join("<br>")}</div><div class="muted">${e(NGUON_NGAN)}</div></div>`;
    const doan = [d.tu, d.den].filter(Boolean).join(" → ");
    return `<div class="geo-gd"><details${mo ? " open" : ""}><summary>🛣 Gần trục đường <b>${e(d.duong || "?")}</b> · ${G.h.fmt(g.k, 0)} m · ` +
      `đất ở VT1 <b>${tien(d.o[0])}</b> đ/m²</summary>` +
      (doan ? `<div>Đoạn: ${e(doan)}</div>` : "") +
      `<div>VT2 ${tien(d.o[1])} · VT3 ${tien(d.o[2])} · VT4 ${tien(d.o[3])} đ/m²</div>` +
      (d.cl !== "tot" ? `<div class="gd-canh">⚠ vị trí đoạn đường cần xem lại</div>` : "") +
      `<div class="muted">Đường gần nhất chưa chắc là đường thửa tiếp giáp; vị trí VT1–VT4 do cơ quan có thẩm quyền xác định.</div></details>` +
      `<div class="muted">Giá tham khảo — ${e(NGUON_NGAN)}${chuaApDung()}</div></div>`;
  };
})(typeof window !== "undefined" ? window : globalThis);
