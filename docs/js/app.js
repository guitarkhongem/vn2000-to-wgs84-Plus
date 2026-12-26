/*
 * Giao diện WebGIS: nhập liệu → chuyển đổi → bảng/xuất file → bản đồ MapLibre.
 * Toàn bộ tính toán nằm trong converter.js / parse.js / geo.js / export.js.
 */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const fmt = (v, d) => Number(v).toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

  // ---------------- Lưu tạm trên trình duyệt (tiện lợi, không bắt buộc) ----------------
  const store = {
    get(k, def) { try { const v = localStorage.getItem("vn2000:" + k); return v === null ? def : v; } catch (_) { return def; } },
    set(k, v) { try { localStorage.setItem("vn2000:" + k, v); } catch (_) { /* bỏ qua */ } },
  };

  const SAMPLES = {
    vn2000: "1 1842173.70 546243.50 10\n2 1842131.17 546252.31 10\n3 1842104.21 546211.86 10\n4 1842151.63 546197.68 10",
    // = 4 điểm VN-2000 ở trên đổi sang WGS84 (lon0 106.25)
    wgs84: "1 16.65562529 106.68535922 -3.617\n2 16.65524078 106.68544094 -3.616\n3 16.65499794 106.68506119 -3.616\n4 16.65542675 106.68492923 -3.618",
  };

  const state = {
    dir: store.get("dir", "vn2wgs"),
    rows: [],            // { name, x, y, h, lat, lon, hw }
    markers: [],
    edgeMarkers: [],
    circles: [],         // { id, name, lat, lon, r } — vòng tròn bán kính quanh điểm
    circleMarkers: [],
  };
  let circleSeq = 0;

  // ---------------- Kinh tuyến trục ----------------
  const provinceSel = $("province");
  const lon0Input = $("lon0");
  Object.keys(VN.LON0_BY_PROVINCE).sort((a, b) => a.localeCompare(b, "vi")).forEach((name) => {
    const o = document.createElement("option");
    o.value = name;
    o.textContent = `${name} (${VN.LON0_BY_PROVINCE[name]}°)`;
    provinceSel.appendChild(o);
  });
  provinceSel.value = store.get("province", "");
  lon0Input.value = store.get("lon0", "106.25");
  provinceSel.addEventListener("change", () => {
    if (provinceSel.value) lon0Input.value = VN.LON0_BY_PROVINCE[provinceSel.value];
    store.set("province", provinceSel.value);
    store.set("lon0", lon0Input.value);
  });
  lon0Input.addEventListener("input", () => {
    const p = provinceSel.value;
    if (p && Number(lon0Input.value) !== VN.LON0_BY_PROVINCE[p]) provinceSel.value = "";
    store.set("province", provinceSel.value);
    store.set("lon0", lon0Input.value);
  });
  function getLon0() {
    const v = Number(lon0Input.value);
    if (!(v >= 102 && v <= 110)) throw new Error("Kinh tuyến trục phải trong khoảng 102°–110°");
    return v;
  }

  // ---------------- Chiều chuyển đổi ----------------
  const coords = $("coords");
  coords.value = store.get("input", "");
  coords.addEventListener("input", () => store.set("input", coords.value));

  function setDir(dir) {
    state.dir = dir;
    store.set("dir", dir);
    document.querySelectorAll(".segmented button[data-dir]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.dir === dir)));
    const vn = dir === "vn2wgs";
    $("input-label").textContent = vn ? "Toạ độ VN-2000 (Tên X Y H — X hướng Bắc)" : "Toạ độ WGS84 (Tên Vĩ-độ Kinh-độ H, hoặc độ-phút-giây 16°43'18.2\"N 106°46'00.1\"E)";
    coords.placeholder = vn ? SAMPLES.vn2000 : SAMPLES.wgs84;
  }
  document.querySelectorAll(".segmented button[data-dir]").forEach((b) => b.addEventListener("click", () => setDir(b.dataset.dir)));
  setDir(state.dir);

  $("sample").addEventListener("click", () => {
    coords.value = state.dir === "vn2wgs" ? SAMPLES.vn2000 : SAMPLES.wgs84;
    store.set("input", coords.value);
  });
  $("clear").addEventListener("click", () => {
    coords.value = "";
    store.set("input", "");
    state.rows = [];
    render();
  });
  $("file").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    coords.value = await f.text();
    store.set("input", coords.value);
    e.target.value = "";
    toast(`Đã mở ${f.name}`);
  });

  // Nhận dạng toạ độ in trên ảnh (docs/js/ocrtoado.js): người dùng kiểm tra trong hộp thoại rồi đưa vào khung,
  // chuyển đổi bằng thuật toán của ứng dụng
  if (VN.ocrInit) VN.ocrInit({ toast, dua: (dir, txt) => {
    setDir(dir);
    coords.value = txt;
    store.set("input", coords.value);
    $("convert").click();
    toast("Đã đưa toạ độ nhận dạng từ ảnh vào khung");
  } });

  // ---------------- Chuyển đổi ----------------
  function showErrors(errors) {
    const box = $("errors");
    if (!errors.length) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = `<strong>Bỏ qua ${errors.length} dòng không hợp lệ:</strong><ul>` +
      errors.map(([line, why]) => `<li><code>${escapeHtml(line)}</code> — ${escapeHtml(why)}</li>`).join("") + "</ul>";
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  $("convert").addEventListener("click", () => {
    let lon0;
    try { lon0 = getLon0(); } catch (e) { showErrors([["Kinh tuyến trục", e.message]]); return; }

    // dán toạ độ độ-phút-giây (copy từ Google Maps: 16°43'18.2"N 106°46'00.1"E) khi đang ở chiều VN-2000 → WGS84:
    // đó là toạ độ WGS84 → tự chuyển chiều
    if (state.dir === "vn2wgs" && /[°º˚]/.test(coords.value) && VN.parseWgs84(coords.value).points.length) {
      setDir("wgs2vn");
      toast("Toạ độ độ-phút-giây là WGS84 — đã chuyển sang chiều WGS84 → VN-2000");
    }

    if (state.dir === "vn2wgs") {
      const { points, errors, daoXY } = VN.parseCoordinates(coords.value);
      showErrors(errors);
      state.rows = points.map(([name, x, y, h]) => {
        const [lat, lon, hw] = VN.vn2000ToWgs84(x, y, h, lon0);
        return { name, x, y, h, lat, lon, hw };
      });
      // file .dat máy đo ghi Đông (Y) trước Bắc (X): parse.js đã tự đảo
      if (daoXY) toast(`Đã tự đảo X ↔ Y cho ${daoXY} điểm (file ghi Y – Đông trước X – Bắc, như file .dat của máy đo)`);
    } else {
      const { points, errors } = VN.parseWgs84(coords.value);
      showErrors(errors);
      state.rows = points.map(([name, lat, lon, hw]) => {
        const [x, y, h] = VN.wgs84ToVn2000(lat, lon, hw, lon0);
        return { name, x, y, h, lat, lon, hw };
      });
    }
    state.lon0 = lon0;          // KTT của toạ độ VN-2000 trong bảng (nút xuất DGN ghi kèm)
    state.dirKq = state.dir;    // chiều đã chuyển của bảng Kết quả (Quản lý mốc: toạ độ gốc là VN-2000 hay WGS84)
    if (!state.rows.length) toast("Không có toạ độ hợp lệ");
    if (VN.noiDiem) VN.noiDiem.datLai(state.rows);
    render(true);
  });

  // ---------------- Kết quả ----------------
  function sortedRows() {
    return state.rows.slice().sort((a, b) => VN.comparePointNames(a.name, b.name));
  }

  function textOut(rows = state.rows) {
    return state.dir === "vn2wgs"
      ? rows.map((r) => `${r.name} ${r.lat} ${r.lon} ${r.hw}`).join("\n")
      : rows.map((r) => `${r.name} ${r.x} ${r.y} ${r.h}`).join("\n");
  }

  function renderTable() {
    const card = $("results-card");
    card.hidden = state.rows.length === 0;
    $("count").textContent = state.rows.length ? `(${state.rows.length} điểm)` : "";
    capNhatKhung();
    const vn = state.dir === "vn2wgs";
    $("table").querySelector("tbody").innerHTML = state.rows.map((r, i) => `
      <tr data-i="${i}">
        <td>${escapeHtml(r.name)}</td>
        <td>${r.x.toFixed(3)}</td><td>${r.y.toFixed(3)}</td>
        <td>${r.lat.toFixed(8)}</td><td>${r.lon.toFixed(8)}</td>
        <td>${(vn ? r.hw : r.h).toFixed(3)}</td>
      </tr>`).join("");
  }

  $("table").addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-i]");
    if (!tr) return;
    const r = state.rows[Number(tr.dataset.i)];
    map.flyTo({ center: [r.lon, r.lat], zoom: Math.max(map.getZoom(), 18) });
    popupFor(r).addTo(map);
  });

  // ---- Xuất tất cả, hoặc chỉ các điểm đang nằm trong khung bản đồ (phóng / kéo bản đồ tới vùng cần xuất, như khung đang xem)
  const khungBox = $("xuat-khung");
  function trongKhung() {
    let b;
    try { b = VN.khungNhin ? VN.khungNhin(map) : map.getBounds(); } catch (_) { return state.rows; }      // bản đồ chưa dựng xong
    return state.rows.filter((r) => b.contains([r.lon, r.lat]));
  }
  VN.diemTrongKhung = trongKhung;                          // thuadat.js, hinhthua.js: chỉ các điểm trong khung đang xem
  const khoaTrongKhung = () => { const t = new Set(trongKhung()); return state.rows.map((r, i) => (t.has(r) ? i : "")).filter((x) => x !== "").join(); };
  function rowsXuat() {
    const rs = khungBox.checked ? trongKhung() : state.rows;
    if (!rs.length) toast("Không có điểm nào trong khung bản đồ — phóng / kéo bản đồ tới vùng cần xuất");
    return rs;
  }
  function capNhatKhung() {
    $("xuat-khung-so").textContent = khungBox.checked && state.rows.length ? `${trongKhung().length}/${state.rows.length} điểm` : "";
  }
  // tên file: points.csv; xuất theo khung → points_Pt1249-Pt1262.csv (tên điểm đầu – cuối)
  function tenFile(goc, duoi, rs) {
    if (!khungBox.checked) return goc + duoi;
    const ds = rs.map((r) => String(r.name)).sort(VN.comparePointNames);
    const sach = (s) => s.replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 40);
    return `${goc}_${sach(ds[0])}${ds.length > 1 ? "-" + sach(ds[ds.length - 1]) : ""}${duoi}`;
  }
  khungBox.checked = store.get("xuatKhung", "0") === "1";
  khungBox.addEventListener("change", () => { store.set("xuatKhung", khungBox.checked ? "1" : "0"); capNhatKhung(); });

  $("copy").addEventListener("click", async () => {
    const rs = rowsXuat(); if (!rs.length) return;
    try { await navigator.clipboard.writeText(textOut(rs)); toast(`Đã sao chép ${rs.length} điểm`); }
    catch (_) { toast("Trình duyệt chặn sao chép"); }
  });
  $("dl-csv").addEventListener("click", () => { const rs = rowsXuat(); if (rs.length) VN.download(tenFile("points", ".csv", rs), VN.toCsv(rs), "text/csv;charset=utf-8"); });
  $("dl-kml").addEventListener("click", () => { const rs = rowsXuat(); if (rs.length) VN.download(tenFile("points", ".kml", rs), VN.toKml(rs), "application/vnd.google-earth.kml+xml"); });
  $("dl-dxf").addEventListener("click", () => { const rs = rowsXuat(); if (rs.length) VN.download(tenFile("toado_vn2000", ".dxf", rs), VN.toDxf(rs), "application/dxf"); });
  // DGN MicroStation V8 theo file seed (docs/js/xuatdgn.js): điểm theo thứ tự tên như khi nối thửa trên bản đồ
  $("dl-dgn").addEventListener("click", () => {
    const rs = rowsXuat(); if (!rs.length) return;
    if (!VN.xuatDgnKetQua) { toast("Trình duyệt chưa nạp được công cụ xuất DGN"); return; }
    VN.xuatDgnKetQua({ rows: rs.slice().sort((a, b) => VN.comparePointNames(a.name, b.name)), ten: tenFile("toado_vn2000", ".dgn", rs),
      lon0: state.lon0, noi: joinBox.checked, canh: lengthsBox.checked, vong: vongRieng() });
  });

  // ---------------- Thửa đất: nối điểm, cạnh, diện tích ----------------
  const joinBox = $("join"), lengthsBox = $("lengths");
  joinBox.checked = store.get("join", "1") === "1";
  lengthsBox.checked = store.get("lengths", "0") === "1";
  joinBox.addEventListener("change", () => { store.set("join", joinBox.checked ? "1" : "0"); if (VN.noiDiem) VN.noiDiem.doiJoin(); render(); });
  lengthsBox.addEventListener("change", () => { store.set("lengths", lengthsBox.checked ? "1" : "0"); render(); });
  // Ranh đang nối: { rows theo thứ tự nối, kin, rieng } — theo view / fence / đã sửa bằng Modify element (docs/js/noidiem.js)
  let noi = { rows: [], kin: true, rieng: false };
  const vongRieng = () => (joinBox.checked && noi.rieng ? noi : null);
  // Đưa lên Google My Maps: tải KML soạn cho My Maps + mở My Maps + hướng dẫn lấy đường liên kết (docs/js/mymaps.js)
  if (VN.myMapsInit) VN.myMapsInit({ toast, store, getRows: rowsXuat, getLon0: () => state.lon0, getJoin: () => joinBox.checked, getVong: vongRieng, khung: () => khungBox.checked });

  function renderArea(rows) {
    const box = $("area");
    if (rows.length < (noi.kin ? 3 : 2) || !joinBox.checked) { box.hidden = true; return; }
    if (!noi.kin) {
      let d = 0, p = 0;
      for (let i = 1; i < rows.length; i++) {
        d += VN.geodesicDistance(rows[i - 1].lat, rows[i - 1].lon, rows[i].lat, rows[i].lon);
        p += Math.hypot(rows[i].x - rows[i - 1].x, rows[i].y - rows[i - 1].y);
      }
      box.hidden = false;
      box.innerHTML = `<div>Chiều dài đường nối: <strong>${fmt(d, 2)} m</strong> <small>(mặt phẳng VN-2000: ${fmt(p, 2)} m · ${rows.length} điểm, không khép kín)</small></div>`;
      return;
    }
    const a1 = VN.shoelaceArea(rows.map((r) => [r.x, r.y]));
    const a2 = VN.geodesicArea(rows.map((r) => [r.lat, r.lon]));
    let perim = 0;
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i], q = rows[(i + 1) % rows.length];
      perim += VN.geodesicDistance(p.lat, p.lon, q.lat, q.lon);
    }
    box.hidden = false;
    box.innerHTML = `
      <div>Diện tích VN-2000: <strong>${fmt(a1, 1)} m²</strong> <small>(${fmt(a1 / 10000, 4)} ha)</small></div>
      <div>Diện tích WGS84: <strong>${fmt(a2, 1)} m²</strong> <small>(${fmt(a2 / 10000, 4)} ha)</small></div>
      <div><small>Chu vi: ${fmt(perim, 2)} m · ${noi.rieng ? `${rows.length} đỉnh` : "nối theo thứ tự tên điểm"}</small></div>`;
  }

  // ---- Khoảng cách theo tuyến: chọn 2 điểm → cộng các cạnh nối tiếp theo thứ tự tên điểm
  const tuyenBox = $("tuyen"), TUYEN = { rows: [], tu: null, den: null, mk: null };
  tuyenBox.checked = store.get("tuyen", "0") === "1";
  tuyenBox.addEventListener("change", () => { store.set("tuyen", tuyenBox.checked ? "1" : "0"); whenStyleReady(() => renderTuyen(joinBox.checked ? noi.rows : sortedRows())); });
  for (const [id, k] of [["tuyen-tu", "tu"], ["tuyen-den", "den"]]) {
    $(id).addEventListener("change", (e) => { TUYEN[k] = TUYEN.rows[+e.target.value].name; veTuyen(); });
  }
  $("tuyen-xem").addEventListener("click", () => {
    const b = new maplibregl.LngLatBounds();
    doanTuyen().forEach((r) => b.extend([r.lon, r.lat]));
    map.fitBounds(b, { padding: { top: 70, left: 60, right: 60, bottom: 95 }, maxZoom: 19, duration: 600 });
    if (window.matchMedia("(max-width: 820px)").matches) $("map").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  function doanTuyen() {
    const i = +$("tuyen-tu").value, j = +$("tuyen-den").value;
    return TUYEN.rows.slice(Math.min(i, j), Math.max(i, j) + 1);
  }
  // Dựng lại hai ô chọn theo bảng Kết quả; giữ điểm đang chọn nếu còn, không thì điểm đầu → điểm cuối
  function renderTuyen(rows) {
    TUYEN.rows = rows;
    const mo = tuyenBox.checked && rows.length >= 2;
    $("tuyen-hop").hidden = !mo;
    if (mo) {
      const op = rows.map((r, i) => `<option value="${i}">${escapeHtml(r.name)}</option>`).join("");
      const tim = (ten, def) => { const i = rows.findIndex((r) => r.name === ten); return i < 0 ? def : i; };
      let i = tim(TUYEN.tu, 0), j = tim(TUYEN.den, rows.length - 1);
      $("tuyen-tu").innerHTML = op; $("tuyen-den").innerHTML = op;
      $("tuyen-tu").value = i; $("tuyen-den").value = j;
    }
    veTuyen();
  }
  function veTuyen() {
    if (TUYEN.mk) { TUYEN.mk.remove(); TUYEN.mk = null; }
    const src = map.getSource("tuyen"), i = +$("tuyen-tu").value, j = +$("tuyen-den").value;
    const co = !$("tuyen-hop").hidden && i !== j;
    if (src) src.setData({ type: "FeatureCollection", features: co ? [{ type: "Feature", properties: {},
      geometry: { type: "LineString", coordinates: doanTuyen().map((r) => [r.lon, r.lat]) } }] : [] });
    $("tuyen-xem").hidden = !co;
    if (!co) { $("tuyen-kq").innerHTML = `<small>Chọn hai điểm khác nhau.</small>`; return; }
    const k = VN.khoangCachTuyen(TUYEN.rows, i, j), e = escapeHtml, a = TUYEN.rows[i], b = TUYEN.rows[j];
    const n = k.canh.length, ten = [a, ...k.canh.map((c) => c.den)].map((r) => e(r.name));
    const duong = ten.length > 6 ? [...ten.slice(0, 3), "…", ...ten.slice(-2)] : ten;
    $("tuyen-kq").innerHTML = `
      <div>Theo tuyến: <strong>${fmt(k.d, 2)} m</strong> <small>(${n} cạnh: ${duong.join(" → ")})</small></div>
      <div><small>Trên mặt phẳng VN-2000: ${fmt(k.p, 2)} m · đường chim bay ${e(a.name)} – ${e(b.name)}: ${fmt(k.thang, 2)} m</small></div>
      <details><summary>Từng cạnh</summary><div class="tuyen-bang"><table><thead><tr><th>Cạnh</th><th>Dài (m)</th><th>Cộng dồn (m)</th></tr></thead><tbody>${
        k.canh.map((c) => `<tr><td>${e(c.tu.name)} → ${e(c.den.name)}</td><td>${fmt(c.d, 2)}</td><td>${fmt(c.cong, 2)}</td></tr>`).join("")}</tbody></table></div></details>`;
    const el = document.createElement("div");
    el.className = "edge tuyen-nhan";
    el.textContent = `${a.name} → ${b.name}: ${fmt(k.d, 2)} m`;
    TUYEN.mk = new maplibregl.Marker({ element: el, anchor: "bottom", offset: [0, -16] }).setLngLat([b.lon, b.lat]).addTo(map);
  }

  // ---------------- Bản đồ ----------------
  const map = new maplibregl.Map({
    container: "map",
    center: [106.68, 16.63],    // Khe Sanh, Hướng Hóa
    zoom: 11,
    minZoom: 3,
    attributionControl: false,   // không vẽ khung chữ nguồn trên bản đồ; nguồn ghi ở mục Nguồn dữ liệu bản đồ cuối bảng
    locale: {
      "GeolocateControl.FindMyLocation": "Định vị vị trí của tôi",
      "GeolocateControl.LocationNotAvailable": "Không lấy được vị trí",
      "NavigationControl.ZoomIn": "Phóng to", "NavigationControl.ZoomOut": "Thu nhỏ",
      "NavigationControl.ResetBearing": "Xoay về hướng Bắc",
    },
    style: {
      version: 8,
      sources: {
        osm: {
          type: "raster", tileSize: 256, maxzoom: 19,
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          attribution: "© OpenStreetMap contributors",
        },
        sat: {
          // Esri chưa có ảnh độ phân giải cao ở nhiều vùng nông thôn → dừng ở z17, zoom sâu hơn thì phóng to ảnh z17
          type: "raster", tileSize: 256, maxzoom: 17,
          tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
          attribution: "Ảnh vệ tinh © Esri, Maxar, Earthstar Geographics",
        },
        // Nền hành chính (zoom nhỏ) — dữ liệu nạp sau bằng loadBasemap()
        nen: {
          type: "geojson", data: { type: "FeatureCollection", features: [] },
          attribution: '<a href="huong-dan.html#nguon-du-lieu" target="_blank">Nền hành chính: Cục ĐĐ, BĐ &amp; TTĐL Việt Nam, 1:1.000.000 (02/2025); biên tập: đề tài NV25-44, ĐH Mỏ - Địa chất</a>',
        },
        parcel: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        tuyen: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        circles: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      },
      layers: [
        // Nền hành chính NV25-44: hiện ở zoom nhỏ, mờ dần từ zoom 9 → 10 để nhường cho OSM / vệ tinh
        { id: "nen-bien", type: "background", paint: { "background-color": "#a9d6f5" } },
        { id: "nen-lancan", type: "fill", source: "nen", maxzoom: 10, filter: ["==", ["get", "lop"], "lan_can"],
          paint: { "fill-color": "#fbe3e3" } },
        { id: "nen-tinh", type: "fill", source: "nen", maxzoom: 10, filter: ["==", ["get", "lop"], "tinh"],
          paint: { "fill-color": "#a3e6b4" } },
        { id: "nen-tinh-chon", type: "fill", source: "nen", maxzoom: 10,
          filter: ["all", ["==", ["get", "lop"], "tinh"], ["in", ["get", "ma"], ["literal", []]]],
          paint: { "fill-color": "#c2188f", "fill-opacity": 0.85 } },
        { id: "osm", type: "raster", source: "osm" },
        { id: "sat", type: "raster", source: "sat", layout: { visibility: "none" } },
        { id: "nen-ranh-tinh", type: "line", source: "nen", maxzoom: 12, filter: ["==", ["get", "lop"], "tinh"],
          paint: { "line-color": "#6b5b4b", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.4, 9, 1.2, 11, 1.6],
                   "line-dasharray": [4, 2], "line-opacity": 0.8 } },
        { id: "nen-bien-gioi-lc", type: "line", source: "nen", maxzoom: 10, filter: ["==", ["get", "lop"], "bien_gioi_lc"],
          paint: { "line-color": "#555", "line-width": 0.8, "line-dasharray": [3, 2] } },
        { id: "nen-bien-gioi", type: "line", source: "nen", maxzoom: 12, filter: ["==", ["get", "lop"], "bien_gioi"],
          paint: { "line-color": "#c43bc4", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.5, 10, 2.5] } },
        // Quần đảo Hoàng Sa, Trường Sa: tô đỏ, viền dày để vẫn thấy ở zoom nhỏ
        { id: "nen-quandao", type: "fill", source: "nen", maxzoom: 10, filter: ["==", ["get", "lop"], "quan_dao"],
          paint: { "fill-color": "#e0201b" } },
        { id: "nen-quandao-vien", type: "line", source: "nen", maxzoom: 10, filter: ["==", ["get", "lop"], "quan_dao"],
          paint: { "line-color": "#e0201b", "line-width": 1.5 } },
        { id: "parcel-fill", type: "fill", source: "parcel", filter: ["==", "$type", "Polygon"],
          paint: { "fill-color": "#1e66f5", "fill-opacity": 0.12 } },
        { id: "parcel-line", type: "line", source: "parcel",
          paint: { "line-color": "#1e66f5", "line-width": 3 } },
        // tuyến đang đo khoảng cách (Khoảng cách theo tuyến)
        { id: "tuyen-line", type: "line", source: "tuyen", layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#f97316", "line-width": 5, "line-opacity": 0.9 } },
        { id: "circle-fill", type: "fill", source: "circles",
          paint: { "fill-color": "#d81b60", "fill-opacity": 0.08 } },
        { id: "circle-line", type: "line", source: "circles",
          paint: { "line-color": "#d81b60", "line-width": 2.5, "line-dasharray": [3, 2] } },
      ],
    },
  });
  VN.map = map;   // để gỡ lỗi từ console
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
  let khoaKhung = "", henKhung;
  // ô "Thuộc thửa, xã, tỉnh" theo khung đang xem: chỉ tính lại khi tập điểm trong khung thay đổi
  map.on("moveend", () => { clearTimeout(henKhung); henKhung = setTimeout(() => {
    if (!state.rows.length) return;
    const k = khoaTrongKhung(); if (k === khoaKhung) return;
    khoaKhung = k; renderProvinces(); if (VN.thuaDatRows) VN.thuaDatRows(state.rows); schedulePlanningHits();
  }, 200); });
  map.on("moveend", capNhatKhung);                         // số điểm trong khung (Xuất: chỉ điểm trong khung bản đồ)
  // Ảnh vệ tinh Google chính thức (Map Tiles API) — docs/js/google.js; lỗi / hết hạn mức thì về ảnh Esri
  if (VN.googleInit) VN.googleInit(map, { toast, veEsri: () => setBase("sat") });

  // ---------------- Định vị vị trí của tôi (như Google Maps) ----------------
  // Chấm xanh + vòng độ chính xác + hướng nhìn; bấm lần nữa để bám theo khi di chuyển.
  // Toạ độ do thiết bị (GPS / Wi-Fi) cung cấp ở WGS84; đổi sang VN-2000 bằng đúng hàm của ứng dụng.
  const geo = new maplibregl.GeolocateControl({
    positionOptions: { enableHighAccuracy: true, timeout: 15000 },
    trackUserLocation: true, showUserHeading: true, showAccuracyCircle: true,
    fitBoundsOptions: { maxZoom: 17 },
  });
  map.addControl(geo, "top-right");
  let geoPos = null;
  function geoText() {
    if (!geoPos) return "";
    let s = `${geoPos.lat.toFixed(7)}, ${geoPos.lon.toFixed(7)}`;
    try {
      const lon0 = getLon0();
      const [x, y] = VN.wgs84ToVn2000(geoPos.lat, geoPos.lon, 0, lon0);
      s += `\nVN-2000 (KTT ${lon0}°): X = ${x.toFixed(2)}  Y = ${y.toFixed(2)}`;
    } catch (_) { /* chưa có kinh tuyến trục hợp lệ */ }
    const gd = VN.giaDatDong ? VN.giaDatDong(geoPos.lat, geoPos.lon) : [];
    return gd.length ? s + "\n" + gd.join("\n") : s;
  }
  geo.on("geolocate", (e) => {
    const c = e.coords;
    geoPos = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude == null ? NaN : c.altitude };
    const box = $("geo-info");
    box.hidden = false;
    let vn = "";
    try {
      const lon0 = getLon0();
      const [x, y] = VN.wgs84ToVn2000(geoPos.lat, geoPos.lon, 0, lon0);
      vn = `<div>VN-2000 (KTT ${escapeHtml(String(lon0))}°): X = <b>${fmt(x, 2)}</b> · Y = <b>${fmt(y, 2)}</b></div>`;
    } catch (_) { vn = `<div class="muted">Chọn kinh tuyến trục để xem toạ độ VN-2000</div>`; }
    const moGd = !!$("geo-body").querySelector(".geo-gd details[open]");   // giữ mục giá đất đang mở khi vị trí cập nhật
    $("geo-body").innerHTML =
      `<div>WGS84: <b>${geoPos.lat.toFixed(7)}</b>, <b>${geoPos.lon.toFixed(7)}</b></div>${vn}` +
      `<div class="muted">Độ chính xác ±${fmt(geoPos.acc, 0)} m (GPS / Wi-Fi của thiết bị) — chỉ để tham khảo, không thay đo đạc.</div>` +
      // trục đường gần nhất trong bảng giá đất + giá đất ở tham khảo + nguồn (docs/js/giadat.js)
      (VN.giaDatHtml ? VN.giaDatHtml(geoPos.lat, geoPos.lon, 500, moGd) : "");
  });
  geo.on("error", (e) => {
    toast(e && e.code === 1 ? "Chưa cho phép truy cập vị trí — bật quyền Vị trí cho trang này trong trình duyệt"
      : "Không lấy được vị trí — kiểm tra GPS / kết nối rồi thử lại");
  });
  
  // ---------------- Chia sẻ vị trí (như Zalo): gửi kèm link Google Maps chỉ đường — người nhận bấm link là Google Maps
  // chỉ đường từ chỗ họ tới điểm đó. Link theo Google Maps URLs (developers.google.com/maps/documentation/urls):
  // https://www.google.com/maps/dir/?api=1&destination=vĩ độ,kinh độ. Điện thoại: bảng chia sẻ của máy (Zalo, Messenger,
  // tin nhắn…); máy không có bảng chia sẻ: sao chép nội dung + link để dán.
  const linkChiDuong = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(7)},${lon.toFixed(7)}`;
  async function chiaSeViTri(tieuDe, lat, lon, them) {
    const url = linkChiDuong(lat, lon);
    let vn = "";
    try { const l0 = getLon0(); const [x, y] = VN.wgs84ToVn2000(lat, lon, 0, l0); vn = `\nVN-2000 (KTT ${l0}°): X = ${fmt(x, 2)} · Y = ${fmt(y, 2)}`; }
    catch (_) { /* chưa có kinh tuyến trục hợp lệ */ }
    const text = `📍 ${tieuDe}\nWGS84: ${lat.toFixed(7)}, ${lon.toFixed(7)}${vn}${them ? "\n" + them : ""}\nChỉ đường Google Maps:`;
    if (navigator.share) {
      try { await navigator.share({ title: tieuDe, text, url }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }      // người dùng đóng bảng chia sẻ
    }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("Đã sao chép vị trí và link chỉ đường — dán vào Zalo / tin nhắn để gửi"); }
    catch (_) { toast("Không chia sẻ được trên trình duyệt này"); }
  }
  VN.chiaSeViTri = chiaSeViTri;
  $("geo-share").addEventListener("click", () => {
    if (!geoPos) return;
    const gd = VN.giaDatDong ? VN.giaDatDong(geoPos.lat, geoPos.lon) : [];
    chiaSeViTri("Vị trí của tôi", geoPos.lat, geoPos.lon, [`Độ chính xác ±${fmt(geoPos.acc, 0)} m (GPS điện thoại)`, ...gd].join("\n"));
  });
  $("geo-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(geoText()); toast("Đã sao chép vị trí"); }
    catch (_) { toast("Không sao chép được"); }
  });
  $("geo-close").addEventListener("click", () => { $("geo-info").hidden = true; });

  // ---------------- Chụp ảnh có in toạ độ (docs/js/chupanh.js) — nút máy ảnh nằm dưới nút định vị ----------------
  if (VN.chupAnhInit) VN.chupAnhInit(map, { escapeHtml, fmt, toast, getLon0, viTri: () => geoPos,
    giaDat: (lat, lon) => (VN.giaDatDong ? VN.giaDatDong(lat, lon) : []),
    tinhTai: (lon, lat) => { const f = nen.tinh.length && VN.findFeature(lon, lat, nen.tinh); return f ? "Tỉnh/thành phố: " + f.properties.ten : ""; } });

  const base = store.get("base", document.documentElement.dataset.trong ? "sat" : "osm");
  function setBase(b) {
    store.set("base", b);
    document.querySelectorAll(".basemap button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.base === b)));
    if (!map.getLayer("osm")) return;
    map.setLayoutProperty("osm", "visibility", b === "osm" ? "visible" : "none");
    // nền Google: ảnh Esri vẫn bật bên dưới để chỗ Google chưa có ảnh / đang tải không bị trống
    map.setLayoutProperty("sat", "visibility", b === "sat" || b === "gsat" ? "visible" : "none");
    if (VN.googleBat) VN.googleBat(b === "gsat");
    if (VN.waybackBat) VN.waybackBat(b === "sat");   // phiên bản ảnh Esri (World Imagery Wayback) — docs/js/wayback.js
    if (VN.lopFileNen) VN.lopFileNen(b);             // màu 7 của bản vẽ CAD: trắng trên nền ảnh, đen trên nền sáng
  }
  document.querySelectorAll(".basemap button").forEach((b) => b.addEventListener("click", () => setBase(b.dataset.base)));

  // Popup của điểm: toạ độ + tuỳ chọn vẽ vòng tròn bán kính R (m) tâm tại điểm
  function popupFor(r) {
    const popup = new maplibregl.Popup({ offset: 10, closeButton: true, maxWidth: "300px" })
      .setLngLat([r.lon, r.lat]);
    const build = () => {
      const el = document.createElement("div");
      el.className = "pt-pop";
      const mine = state.circles.filter((c) => c.lat === r.lat && c.lon === r.lon);
      el.innerHTML = `<b>${escapeHtml(r.name)}</b><br>
        X: ${r.x.toFixed(3)} · Y: ${r.y.toFixed(3)} · H: ${r.h.toFixed(3)}<br>
        ${r.lat.toFixed(8)}, ${r.lon.toFixed(8)} · h: ${r.hw.toFixed(3)}
        <form class="circle-form">
          <label>Vòng tròn bán kính
            <input type="text" name="r" inputmode="decimal" autocomplete="off" required
              value="${escapeHtml(store.get("radius", "50"))}"> m</label>
          <button type="submit" class="btn small primary">Vẽ</button>
        </form>
        ${mine.length ? `<ul class="circle-mine">${mine.map((c) =>
          `<li>R = ${fmt(c.r, c.r % 1 ? 2 : 0)} m <button type="button" class="link" data-del="${c.id}">Xoá</button></li>`).join("")}</ul>` : ""}
        <button type="button" class="btn small pt-share" data-share>🔗 Chia sẻ vị trí điểm này</button>
        ${VN.mocThemTuDiem ? `<button type="button" class="btn small pt-moc" data-moc>△ Lưu thành mốc (Quản lý mốc)</button>` : ""}
        ${VN.thuaDatCo && VN.thuaDatCo() ? `<button type="button" class="btn small td-them-pt" data-td-them>＋ Thêm thông tin thửa đất tại điểm này</button>` : ""}`;
      el.querySelector("form").addEventListener("submit", (e) => {
        e.preventDefault();
        const radius = Number(String(e.target.r.value).replace(",", "."));
        if (!(radius > 0 && radius <= 50000)) { toast("Bán kính phải từ 0,1 đến 50 000 m"); return; }
        store.set("radius", String(radius));
        popup.remove();            // đóng popup để không che vòng tròn (xoá được ở bảng điều khiển)
        addCircle(r, radius);
      });
      // chế độ ẩn Thửa đất (docs/js/thuadat.js): thêm dòng thửa mới vào Google Sheets, toạ độ lấy theo điểm này
      el.querySelector("[data-share]").addEventListener("click", () => chiaSeViTri(`Điểm ${r.name}`, r.lat, r.lon));
      const moc = el.querySelector("[data-moc]");
      if (moc) moc.addEventListener("click", () => VN.mocThemTuDiem(r, state.lon0, state.dirKq || state.dir));
      const them = el.querySelector("[data-td-them]");
      if (them) them.addEventListener("click", () => { popup.remove(); VN.thuaDatThem([r.lat, r.lon]); });
      el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
        removeCircle(Number(b.dataset.del));
        popup.setDOMContent(build());
      }));
      return el;
    };
    popup.setDOMContent(build());
    popup.on("open", () => popup.setDOMContent(build()));   // cập nhật danh sách vòng tròn mỗi lần mở
    return popup;
  }

  // ---------------- Vòng tròn bán kính ----------------
  function addCircle(r, radius) {
    state.circles.push({ id: ++circleSeq, name: r.name, lat: r.lat, lon: r.lon, r: radius });
    renderCircles();
    // Phóng / thu bản đồ cho thấy trọn vòng tròn
    const ring = VN.geodesicCircle(r.lat, r.lon, radius, 32);
    const b = new maplibregl.LngLatBounds();
    ring.forEach((c) => b.extend(c));
    map.fitBounds(b, { padding: 70, maxZoom: 19, duration: 500 });
  }
  function removeCircle(id) {
    state.circles = state.circles.filter((c) => c.id !== id);
    renderCircles();
  }
  function renderCircles() {
    state.circleMarkers.forEach((m) => m.remove());
    state.circleMarkers = [];
    const fc = { type: "FeatureCollection", features: state.circles.map((c) => ({
      type: "Feature", properties: { id: c.id },
      geometry: { type: "Polygon", coordinates: [VN.geodesicCircle(c.lat, c.lon, c.r)] },
    })) };
    whenStyleReady(() => map.getSource("circles").setData(fc));
    // Nhãn "R = … m" ở mép trên vòng tròn
    for (const c of state.circles) {
      const top = VN.geodesicCircle(c.lat, c.lon, c.r, 4)[0];   // phương vị 0° = hướng Bắc
      const el = document.createElement("div");
      el.className = "circle-label";
      el.textContent = `R = ${fmt(c.r, c.r % 1 ? 2 : 0)} m`;
      state.circleMarkers.push(new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(top).addTo(map));
    }
    // Danh sách trong bảng điều khiển
    const box = $("circles");
    box.hidden = !state.circles.length;
    box.innerHTML = state.circles.length
      ? `<div class="row between"><strong>Vòng tròn bán kính</strong>
           <button type="button" class="btn small" id="circles-clear">Xoá tất cả</button></div>
         <ul>${state.circles.map((c) => `<li><span class="sw" style="background:#d81b60"></span>
           Tâm <b>${escapeHtml(c.name)}</b> · R = ${fmt(c.r, c.r % 1 ? 2 : 0)} m
           <small>(≈ ${fmt(Math.PI * c.r * c.r, 0)} m²)</small>
           <button type="button" class="link" data-del="${c.id}">Xoá</button></li>`).join("")}</ul>`
      : "";
    box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => removeCircle(Number(b.dataset.del))));
    const clr = $("circles-clear");
    if (clr) clr.addEventListener("click", () => { state.circles = []; renderCircles(); });
  }

  function renderMap(fit) {
    state.markers.forEach((m) => m.remove());
    state.markers = [];

    const rows = sortedRows();
    for (const r of rows) {
      const el = document.createElement("div");
      el.className = "pt";
      el.innerHTML = `<span>${escapeHtml(r.name)}</span>`;
      const mk = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([r.lon, r.lat]).setPopup(popupFor(r)).addTo(map);
      state.markers.push(mk);
    }

    renderNoi();

    if (fit && rows.length) {
      const b = new maplibregl.LngLatBounds();
      rows.forEach((r) => b.extend([r.lon, r.lat]));
      map.fitBounds(b, { padding: 60, maxZoom: 19, duration: 600 });
    }
  }

  // Ranh nối (vùng xanh), chiều dài cạnh, diện tích — vẽ lại riêng, không dựng lại dấu điểm. nhanh: đang kéo đỉnh, chỉ vẽ ranh
  function renderNoi(nhanh) {
    const tat = sortedRows();
    noi = VN.noiDiem ? VN.noiDiem.lay(tat) : { rows: tat, kin: true, rieng: false };
    const rows = noi.rows;
    const joined = joinBox.checked && rows.length >= 2;
    const ring = rows.map((r) => [r.lon, r.lat]);
    let geom = { type: "FeatureCollection", features: [] };
    if (joined) {
      const closed = ring.concat([ring[0]]);
      geom.features.push(rows.length >= 3 && noi.kin
        ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [closed] } }
        : { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ring } });
    }
    const src = map.getSource("parcel");
    if (src) src.setData(geom);
    if (nhanh) return;
    state.edgeMarkers.forEach((m) => m.remove());
    state.edgeMarkers = [];

    if (joined && lengthsBox.checked) {
      const n = rows.length === 2 || !noi.kin ? rows.length - 1 : rows.length;
      for (let i = 0; i < n; i++) {
        const p = rows[i], q = rows[(i + 1) % rows.length];
        const d = VN.geodesicDistance(p.lat, p.lon, q.lat, q.lon);
        const el = document.createElement("div");
        el.className = "edge";
        el.textContent = `${fmt(d, 2)} m`;
        state.edgeMarkers.push(new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([(p.lon + q.lon) / 2, (p.lat + q.lat) / 2]).addTo(map));
      }
    }

    renderArea(rows);
    renderTuyen(joinBox.checked ? rows : tat);
    if (VN.noiDiem) VN.noiDiem.veTt();
    if (VN.bdh) VN.bdh.ve();
  }

  // Chạy fn ngay khi style bản đồ sẵn sàng (không đợi tải xong ảnh nền)
  function whenStyleReady(fn) {
    if (map.getSource("parcel")) { fn(); return; }
    const check = () => { if (map.getSource("parcel")) { map.off("styledata", check); fn(); } };
    map.on("styledata", check);
  }

  function render(fit) {
    khoaKhung = null;                                      // kết quả mới: lần dời bản đồ tới phải tính lại ô theo khung
    renderTable();
    renderProvinces();
    if (VN.giadatRows) VN.giadatRows(state.rows);
    if (VN.giaDatFormRows) VN.giaDatFormRows(state.rows);
    if (VN.thuaDatRows) VN.thuaDatRows(state.rows);
    whenStyleReady(() => {
      renderMap(fit);
      schedulePlanningHits();
    });
  }

  // ---------------- Lớp quy hoạch Hướng Hóa (PMTiles do GitHub Actions tạo) ----------------
  // ?qh=đường-dẫn cho phép thử với file khác (vd GeoJSON mẫu khi phát triển)
  const QH_URL = new URL(new URLSearchParams(location.search).get("qh") || "data/quyhoach.pmtiles", location.href).href;
  const QH_IS_PM = /\.pmtiles$/i.test(QH_URL);
  const QH_SRC = QH_IS_PM ? { source: "qh", sourceLayer: "quyhoach" } : { source: "qh" };
  const QH_ATTRIBUTION = '<a href="huong-dan.html#nguon-du-lieu" target="_blank">Quy hoạch: Bản đồ điều chỉnh QHSDĐ đến năm 2030 huyện Hướng Hóa</a>';
  const qhToggle = $("qh-toggle");
  let qhReady = false;
  let qhVisible = store.get("qh", "1") === "1";
  let qhHitIds = [];

  async function addPlanningLayer() {
    try {
      if (location.protocol === "file:") throw new Error("cần http(s)");
      const res = await fetch(QH_URL, { method: "HEAD" });
      if (!res.ok) throw new Error(String(res.status));
    } catch (_) {
      return;   // chưa có file (Actions chưa chạy) → ẩn nút, bản đồ vẫn dùng bình thường
    }
    if (QH_IS_PM) {
      const protocol = new pmtiles.Protocol();
      maplibregl.addProtocol("pmtiles", protocol.tile);
      // tippecanoe --use-attribute-for-id=id đã chuyển "id" thành feature id (bỏ khỏi properties)
      // → dùng feature id có sẵn, KHÔNG promoteId
      map.addSource("qh", { type: "vector", url: "pmtiles://" + QH_URL, attribution: QH_ATTRIBUTION });
    } else {
      map.addSource("qh", { type: "geojson", data: QH_URL, promoteId: "id", attribution: QH_ATTRIBUTION });
    }
    const sl = QH_IS_PM ? { "source-layer": "quyhoach" } : {};
    const hit = ["boolean", ["feature-state", "hit"], false];
    // Tô theo màu gốc của bản đồ quy hoạch (thuộc tính "mau"); thửa chứa điểm đậm hơn, viền cam
    map.addLayer({
      id: "qh-fill", type: "fill", source: "qh", ...sl, minzoom: 10,
      paint: {
        "fill-color": ["coalesce", ["get", "mau"], "#ffc107"],
        // "zoom" phải ở ngoài cùng → interpolate bọc case
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, ["case", hit, 0.85, 0.7], 16, ["case", hit, 0.85, 0.5]],
      },
    }, "parcel-fill");
    map.addLayer({
      id: "qh-line", type: "line", source: "qh", ...sl, minzoom: 12,
      paint: {
        "line-color": ["case", hit, "#ff3d00", "#8d6e00"],
        "line-opacity": ["case", hit, 1, 0.6],
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, ["case", hit, 2, 0.3], 16, ["case", hit, 3.5, 0.8], 19, ["case", hit, 5, 1.5]],
      },
    }, "parcel-fill");

    map.on("click", "qh-fill", (e) => {
      if (VN.dangGhim || VN.dangVe) return;         // đang đặt ghim thửa mới (thuadat.js) / đang vẽ hình (hinhve.js)
      if (VN.hinhThuaTaiDiem && VN.hinhThuaTaiDiem(e.point)) return;   // bấm trúng hình thửa: ô thửa đã kèm quy hoạch tại điểm

      // Vùng lớn (đường, khu vực) có thể phủ lên thửa nhỏ → lấy thửa nhỏ nhất tại điểm bấm
      const f = [...e.features].sort((a, b) => (a.properties.dien_tich ?? Infinity) - (b.properties.dien_tich ?? Infinity))[0];
      if (!f) return;
      const p = f.properties;
      const nguon = { nhan: "theo nhãn trên bản đồ", mau: "suy ra từ màu", nhom: "suy ra từ màu (chỉ biết nhóm)" }[p.nguon] || "";
      new maplibregl.Popup({ offset: 6, maxWidth: "280px" }).setLngLat(e.lngLat)
        .setHTML(
          `<div class="qh-pop"><span class="sw" style="background:${escapeHtml(p.mau || "#ffc107")}"></span>` +
          `<b>${escapeHtml(p.ten_dat || "Chưa xác định loại đất")}</b></div>` +
          (p.ma_dat ? `Mã: <b>${escapeHtml(p.ma_dat)}</b>${nguon ? ` <span style="color:#666">(${nguon})</span>` : ""}<br>` : "") +
          `Thửa quy hoạch số ${escapeHtml(f.id ?? p.id)} · ${fmt(p.dien_tich, 1)} m²` +
          ` <span style="color:#666">(${fmt(p.dien_tich / 10000, 4)} ha)</span>`)
        .addTo(map);
    });
    map.on("mouseenter", "qh-fill", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "qh-fill", () => { map.getCanvas().style.cursor = ""; });

    // Mỗi khi có thêm dữ liệu quy hoạch được tải về → tra lại thửa chứa điểm
    map.on("sourcedata", (e) => { if (e.sourceId === "qh" && e.isSourceLoaded) schedulePlanningHits(); });

    qhReady = true;
    applyOverlayOpacity();
    qhToggle.hidden = false;
    setQhVisible(qhVisible);
    loadLegend();
  }

  // Chú giải: data/quyhoach_chugiai.json (do scripts/extract_landuse_mapinfo.py tạo)
  async function loadLegend() {
    try {
      const res = await fetch(new URL("data/quyhoach_chugiai.json", location.href));
      if (!res.ok) return;
      const items = await res.json();
      $("legend").querySelector("ul").innerHTML = items.map((it) =>
        `<li><span class="sw" style="background:${escapeHtml(it.mau || "#ffc107")}"></span>` +
        `<span><b>${escapeHtml(it.ma)}</b> ${escapeHtml(it.ten)}</span>` +
        `<small>${fmt(it.so_thua, 0)}</small></li>`).join("");
      $("legend").hidden = !qhVisible;
    } catch (_) { /* không có chú giải thì thôi */ }
  }

  let qhTimer;
  function schedulePlanningHits() {
    clearTimeout(qhTimer);
    qhTimer = setTimeout(updatePlanningHits, 150);
  }

  function setQhVisible(v) {
    qhVisible = v;
    store.set("qh", v ? "1" : "0");
    qhToggle.setAttribute("aria-pressed", String(v));
    if (!qhReady) return;
    ["qh-fill", "qh-line"].forEach((id) => map.setLayoutProperty(id, "visibility", v ? "visible" : "none"));
    if ($("legend").querySelector("li")) $("legend").hidden = !v;
    schedulePlanningHits();
  }
  qhToggle.addEventListener("click", () => setQhVisible(!qhVisible));

  // Tô cam các thửa chứa điểm và liệt kê ở bảng điều khiển
  function updatePlanningHits() {
    if (!qhReady) return;
    qhHitIds.forEach((id) => map.setFeatureState({ ...QH_SRC, id }, { hit: false }));
    qhHitIds = [];
    const box = $("qh-info");
    if (!qhVisible || !state.rows.length) { box.hidden = true; return; }
    // Đọc thẳng dữ liệu đã tải (không phụ thuộc việc vẽ), rồi thử điểm-trong-đa-giác.
    // Ở PMTiles mức 16 hình thửa gần như nguyên bản; ở mức thấp hơn ranh đã được đơn giản hoá.
    const feats = map.querySourceFeatures("qh", QH_IS_PM ? { sourceLayer: "quyhoach" } : {});
    if (!feats.length) {
      box.hidden = false;
      box.innerHTML = "<small>Đang tải lớp quy hoạch… (phóng to bản đồ tới khu vực có điểm)</small>";
      return;
    }

    const plots = new Map();   // id → { area, names }
    const outside = [];
    const xem = new Set(trongKhung()), tatCa = sortedRows(), probes = tatCa.filter((r) => xem.has(r));   // liệt kê theo khung đang xem
    // Điểm nhập thường là góc thửa (nằm trên ranh) → thêm tâm thửa để biết thửa nào chứa phần lớn diện tích
    if (tatCa.length >= 3 && probes.length) {
      probes.unshift({
        name: "tâm thửa",
        lon: tatCa.reduce((s, r) => s + r.lon, 0) / tatCa.length,
        lat: tatCa.reduce((s, r) => s + r.lat, 0) / tatCa.length,
      });
    }
    if (!probes.length) { box.hidden = true; return; }       // không điểm nào trong khung đang xem
    for (const r of probes) {
      let found = false;
      for (const f of feats) {
        if (!VN.pointInGeometry(r.lon, r.lat, f.geometry)) continue;
        const id = f.id ?? f.properties.id;
        if (!plots.has(id)) plots.set(id, { area: f.properties.dien_tich, ma: f.properties.ma_dat,
          ten: f.properties.ten_dat, mau: f.properties.mau, names: [] });
        const names = plots.get(id).names;
        if (!names.includes(r.name)) names.push(r.name);   // thửa có thể lặp ở nhiều ô tile
        found = true;
      }
      if (!found) outside.push(r.name);
    }
    // Chỉ viền cam thửa chứa TÂM thửa (nếu có) — góc thửa nằm trên ranh nên hay "chạm" cả vùng đường
    // bao quanh, viền hết sẽ rối. Khi < 3 điểm thì viền mọi thửa chứa điểm.
    const centerIds = [...plots].filter(([, p]) => p.names.includes("tâm thửa")).map(([id]) => id);
    qhHitIds = centerIds.length ? centerIds : [...plots.keys()];
    qhHitIds.forEach((id) => map.setFeatureState({ ...QH_SRC, id }, { hit: true }));

    box.hidden = false;
    // Dữ liệu có vùng lớn bao vùng nhỏ → xếp thửa nhỏ (cụ thể nhất) lên đầu
    const list = [...plots].sort((a, b) => (qhHitIds.includes(b[0]) - qhHitIds.includes(a[0])) || (a[1].area - b[1].area)).map(([id, p]) =>
      `<li${qhHitIds.includes(id) ? "" : ' style="opacity:.7"'}><span class="sw" style="background:${escapeHtml(p.mau || "#ffc107")}"></span>` +
      `<strong>${escapeHtml(p.ma || "?")}</strong> ${escapeHtml(p.ten || "Chưa xác định loại đất")}` +
      `<br><small>Thửa số ${escapeHtml(id)} · ${fmt(p.area, 1)} m² · chứa ${p.names.map(escapeHtml).join(", ")}</small></li>`).join("");
    box.innerHTML = (plots.size
      ? `<div>Quy hoạch tại vị trí này (viền cam trên bản đồ):</div><ul class="qh-list">${list}</ul>`
      : "<div>Không điểm nào nằm trong thửa quy hoạch.</div>") +
      (outside.length && plots.size ? `<small>Nằm trên ranh hoặc ngoài thửa: ${outside.map(escapeHtml).join(", ")}</small>` : "") +
      `<small style="display:block;margin-top:4px">Theo Bản đồ điều chỉnh QHSDĐ đến năm 2030 huyện Hướng Hóa. Chỉ để tham khảo.</small>`;
  }

  // ---------------- Thông báo ngắn ----------------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }

  // ---------------- Nền hành chính Việt Nam (đề tài NV25-44) ----------------
  // data/nen_hanhchinh.geojson do scripts/build_basemap_nv2544.py tạo. Nguồn ghi trong mục "nguon" của file.
  // Zoom ≤ 9: nền hành chính (34 tỉnh, biên giới, Hoàng Sa, Trường Sa); từ zoom 9 → 10 chuyển dần sang OSM / vệ tinh.
  const nen = { tinh: [], labels: [] };

  async function loadBasemap() {
    let data;
    try {
      const res = await fetch(new URL("data/nen_hanhchinh.geojson", location.href));
      if (!res.ok) throw new Error(String(res.status));
      data = await res.json();
    } catch (_) {
      return;   // không nạp được (vd mở bằng file://) → giữ nền OSM / vệ tinh ở mọi mức zoom
    }
    map.getSource("nen").setData(data);
    nen.tinh = data.features.filter((f) => f.properties.lop === "tinh");
    // Chỉ khi có nền hành chính mới ẩn ảnh nền ở zoom nhỏ
    for (const id of ["osm", "sat", "gsat", "wb"]) {
      if (!map.getLayer(id)) continue;
      map.setLayerZoomRange(id, 8.5, 24);
      map.setPaintProperty(id, "raster-opacity", ["interpolate", ["linear"], ["zoom"], 8.5, 0, 10, 1]);
    }
    for (const f of data.features) {
      const p = f.properties;
      if (!p.lop.startsWith("nhan_")) continue;
      const el = document.createElement("div");
      el.className = "vn-lbl " + p.lop.replace("nhan_", "");
      el.innerHTML = escapeHtml(p.ten) + (p.phu ? `<small>${escapeHtml(p.phu)}</small>` : "");
      if (p.y_nghia) el.title = p.y_nghia;
      nen.labels.push({ lop: p.lop, mk: new maplibregl.Marker({ element: el, anchor: p.lop === "nhan_dao" ? "left" : "center" })
        .setLngLat(f.geometry.coordinates).addTo(map) });
    }
    updateLabels();
    renderProvinces();
  }

  // Nhãn tỉnh hiện ở zoom 5,5 – 9,5; Biển Đông, nước láng giềng ở zoom < 9,5;
  // đảo, quần đảo (Hoàng Sa, Trường Sa, Bạch Long Vĩ, Phú Quốc…) LUÔN hiện
  function updateLabels() {
    const z = map.getZoom();
    for (const { lop, mk } of nen.labels) {
      const luon = lop === "nhan_dao" || mk.getElement().querySelector("small");   // có dòng "(… – Việt Nam)"
      const show = luon ? true : lop === "nhan_tinh" ? z >= 5.5 && z < 9.5 : z < 9.5;
      mk.getElement().style.display = show ? "" : "none";
    }
  }
  map.on("zoom", updateLabels);

  // Điểm thuộc tỉnh nào (34 tỉnh mới) — tô hồng tỉnh đó trên nền hành chính
  // Chữ ghi theo các điểm trong khung bản đồ đang xem; tô hồng tỉnh trên nền hành chính vẫn theo mọi điểm
  const nhoTinh = new WeakMap();                           // dòng kết quả → tỉnh (khỏi dò lại mỗi lần kéo bản đồ)
  function tinhCua(r) { if (!nhoTinh.has(r)) nhoTinh.set(r, VN.findFeature(r.lon, r.lat, nen.tinh) || null); return nhoTinh.get(r); }
  function renderProvinces() {
    const box = $("tinh-moi"), xem = trongKhung(), it = xem.length < state.rows.length;
    const dau = it ? `<div class="tinh-khung">Khung đang xem: <strong>${fmt(xem.length, 0)}</strong>/${fmt(state.rows.length, 0)} điểm</div>` : "";
    // chế độ ẩn có hình thửa: thêm dòng "Thuộc: xã …" (xã của thửa chứa điểm, hoặc theo ranh xã) — hinhthua.js
    const xaHtml = xem.length && VN.hinhThuaXaDiem ? VN.hinhThuaXaDiem(xem) : "";
    if (!nen.tinh.length || !state.rows.length) {
      box.hidden = !xaHtml; box.innerHTML = xaHtml && dau + xaHtml;
      if (map.getLayer("nen-tinh-chon")) map.setFilter("nen-tinh-chon", ["all", ["==", ["get", "lop"], "tinh"], ["in", ["get", "ma"], ["literal", []]]]);
      return;
    }
    const found = new Map();   // mã tỉnh → { ten, so điểm }
    let outside = 0;
    const moiTinh = new Set(state.rows.map((r) => tinhCua(r)).filter(Boolean).map((f) => f.properties.ma));
    for (const r of xem) {
      const f = tinhCua(r);
      if (!f) { outside++; continue; }
      const p = f.properties;
      if (!found.has(p.ma)) found.set(p.ma, { ten: p.ten, n: 0 });
      found.get(p.ma).n++;
    }
    map.setFilter("nen-tinh-chon", ["all", ["==", ["get", "lop"], "tinh"], ["in", ["get", "ma"], ["literal", [...moiTinh]]]]);
    const list = [...found.values()].map((t) => `<strong>${escapeHtml(t.ten)}</strong>` +
      (found.size > 1 ? ` (${t.n} điểm)` : "")).join(", ");
    box.hidden = false;
    if (!xem.length) { box.innerHTML = dau + `<small>Kéo hoặc phóng bản đồ tới chỗ có điểm để xem điểm thuộc thửa, xã, tỉnh nào.</small>`; return; }
    box.innerHTML = dau + (found.size ? `Thuộc tỉnh/thành phố (34 tỉnh mới): ${list}` : "Không điểm nào nằm trong ranh 34 tỉnh") +
      (outside && found.size ? ` · ${outside} điểm ngoài ranh` : "") +
      `<br><small>Theo ranh giới hành chính tỷ lệ 1:1.000.000 — điểm sát ranh tỉnh có thể sai. ` +
      `Kinh tuyến trục vẫn chọn theo tỉnh cũ.</small>` + xaHtml;
  }
  VN.veTinhDiem = renderProvinces;   // hinhthua.js gọi lại khi nạp / xoá hình thửa

  // ---------------- Độ đậm lớp phủ (quy hoạch, giá đất) trên nền bản đồ / ảnh vệ tinh ----------------
  // ---------------- Thu gọn / mở nhóm tuỳ chọn bản đồ (nhớ trên máy; màn hình hẹp mặc định thu gọn) ----------------
  const ctlBtn = $("ctl-toggle"), ctlBody = $("ctl-body");
  function setCtl(mo) {
    ctlBody.hidden = !mo;
    ctlBtn.setAttribute("aria-expanded", String(mo));
    store.set("ctl", mo ? "1" : "0");
  }
  setCtl(store.get("ctl", window.innerWidth <= 820 ? "0" : "1") === "1");
  ctlBtn.addEventListener("click", () => setCtl(ctlBody.hidden));

  const opInput = $("overlay-opacity");
  opInput.value = store.get("opacity", "100");
  function overlayFactor() { return Math.max(0, Math.min(100, Number(opInput.value) || 0)) / 100; }
  function applyOverlayOpacity() {
    const f = overlayFactor();
    $("overlay-opacity-val").textContent = `${Math.round(f * 100)}%`;
    if (map.getLayer("qh-fill")) {
      const hit = ["boolean", ["feature-state", "hit"], false];
      map.setPaintProperty("qh-fill", "fill-opacity", ["interpolate", ["linear"], ["zoom"],
        10, ["case", hit, 0.85 * f, 0.7 * f], 16, ["case", hit, 0.85 * f, 0.5 * f]]);
      map.setPaintProperty("qh-line", "line-opacity", ["case", hit, Math.max(f, 0.4), 0.6 * Math.max(f, 0.3)]);
    }
    if (VN.giadatOpacity) VN.giadatOpacity(f);
  }
  opInput.addEventListener("input", () => { store.set("opacity", opInput.value); applyOverlayOpacity(); });

  // ---------------- Cỡ chữ (A− / A+) — phóng to bảng điều khiển, nhãn và ô thông tin trên bản đồ ----------------
  const CO_CHU = [0.9, 1, 1.15, 1.3, 1.5, 1.75];
  let coChu = CO_CHU.indexOf(Number(store.get("fs", "1")));
  if (coChu < 0) coChu = 1;
  function setCoChu(i) {
    coChu = Math.max(0, Math.min(CO_CHU.length - 1, i));
    document.documentElement.style.setProperty("--fs", CO_CHU[coChu]);
    store.set("fs", String(CO_CHU[coChu]));
    $("fs-val").textContent = `${Math.round(CO_CHU[coChu] * 100)}%`;
    map.resize();
  }
  $("fs-down").addEventListener("click", () => setCoChu(coChu - 1));
  $("fs-up").addEventListener("click", () => setCoChu(coChu + 1));
  setCoChu(coChu);

  // ---------------- Thanh kéo đổi độ rộng bảng điều khiển (điện thoại: đổi chiều cao bản đồ) ----------------
  (function () {
    const sp = $("splitter"), root = document.documentElement;
    const doc = () => window.matchMedia("(max-width: 820px)").matches;
    const ap = () => {
      root.style.setProperty("--panel-w", `${store.get("panelW", "400")}px`);
      // cỡ chữ của bảng co dãn theo độ rộng bảng (tắt được ở 🎨); điện thoại: bảng luôn rộng hết màn hình → giữ nguyên
      const noi = VN.boCucRong ? VN.boCucRong() : 0;            // bảng nổi (bocuc.js): theo độ rộng bảng nổi
      root.style.setProperty("--co", (doc() && !noi) || !VN.gdnCoChu || store.get("coTheo", "1") !== "1" ? "1" : String(VN.gdnCoChu(noi || store.get("panelW", "400"))));
      root.style.setProperty("--map-h", `${store.get("mapH", "50")}vh`);
      map.resize();
    };
    ap();
    let dragging = false;
    const move = (x, y) => {
      if (doc()) {
        const h = Math.round(Math.max(25, Math.min(85, (y / window.innerHeight) * 100)));
        store.set("mapH", String(h));
      } else {
        const w = Math.round(Math.max(240, Math.min(window.innerWidth - 300, x - $("panel").getBoundingClientRect().left)));
        store.set("panelW", String(w));
      }
      ap();
    };
    sp.addEventListener("pointerdown", (e) => { dragging = true; sp.setPointerCapture(e.pointerId); sp.classList.add("keo"); e.preventDefault(); });
    sp.addEventListener("pointermove", (e) => { if (dragging) move(e.clientX, e.clientY); });
    const stop = () => { dragging = false; sp.classList.remove("keo"); };
    sp.addEventListener("pointerup", stop);
    sp.addEventListener("pointercancel", stop);
    sp.addEventListener("dblclick", () => { store.set("panelW", "400"); store.set("mapH", "50"); ap(); });
    sp.addEventListener("keydown", (e) => {   // bàn phím: ← → (máy tính), ↑ ↓ (điện thoại)
      const d = { ArrowLeft: -20, ArrowRight: 20, ArrowUp: -5, ArrowDown: 5 }[e.key];
      if (!d) return;
      e.preventDefault();
      if (doc()) store.set("mapH", String(Math.max(25, Math.min(85, Number(store.get("mapH", "50")) + d / 4))));
      else store.set("panelW", String(Math.max(240, Math.min(window.innerWidth - 300, Number(store.get("panelW", "400")) + d))));
      ap();
    });
    window.addEventListener("resize", ap);
  })();

  // Cột trái: ô thông tin khi bấm trên bản đồ, Vị trí của tôi, Lớp bản đồ nằm ở cột trái; nút ẩn / hiện cột trái;
  // thu gọn phần đầu (docs/js/khungtrai.js)
  if (VN.khungTraiInit) VN.khungTraiInit(map, { store, toast });
  // Giao diện Sáng / Tối / HUD, độ trong của bảng (docs/js/giaodien.js)
  if (VN.giaoDienInit) VN.giaoDienInit(map);
  // Bố cục tuỳ chỉnh: kéo bảng, thanh biểu tượng, thanh và nút bản đồ; nhớ, khôi phục mặc định (docs/js/bocuc.js)
  if (VN.boCucInit) VN.boCucInit(map, { store, toast, escapeHtml, fmt, getLon0, soLieu: () => ({ tat: state.rows, rows: noi.rows, kin: noi.kin, noi: joinBox.checked }) });

  whenStyleReady(() => {
    // Phiên bản ảnh vệ tinh Esri theo năm, ngày chụp tại tâm bản đồ (docs/js/wayback.js) — trước setBase
    if (VN.waybackInit) VN.waybackInit(map, { store, toast, escapeHtml });
    // Địa hình 3D: ảnh bay phủ lên DEM như Global Mapper (docs/js/diahinh3d.js)
    if (VN.diaHinh3dInit) VN.diaHinh3dInit(map, { store, toast, escapeHtml });
    setBase(base); addPlanningLayer(); loadBasemap();
    // Lớp giá đất + form dò giá (docs/js/giadat.js, giadat-form.js)
    if (VN.giadatInit) VN.giadatInit(map, { store, escapeHtml, fmt, toast, getLon0, opacity: overlayFactor,
      attribution: '<a href="huong-dan.html#nguon-du-lieu" target="_blank">Giá đất: NQ 41/2026/NQ-HĐND tỉnh Quảng Trị; vị trí đoạn đường dò theo OSM/OSRM</a>' });
    // Lớp từ file KML / KMZ / DXF / DGN (docs/js/lopfile.js)
    // Xem đám mây điểm 3D (LAS, LAZ, COPC) — docs/js/maydiem.js
    if (VN.mayDiemInit) VN.mayDiemInit(map, { escapeHtml, fmt, toast, getLon0, store });
    if (VN.lopFileInit) VN.lopFileInit(map, { escapeHtml, fmt, toast, getLon0,
      provinces: VN.LON0_BY_PROVINCE, provinceValue: () => provinceSel.value, nen: () => store.get("base", "osm") });
    // Xuất các lớp đang mở (trừ ảnh trực giao) ra DGN MicroStation V8 theo file seed của người dùng (docs/js/xuatdgn.js)
    if (VN.xuatDgnInit) VN.xuatDgnInit({ escapeHtml, fmt, toast, getLon0 });
    // Vẽ vùng, đường như Google Earth Pro; xuất KML, DXF, DGN (docs/js/hinhve.js)
    if (VN.kinhLup) VN.kinhLup.init(map, { escapeHtml, fmt, store, getRows: () => state.rows });
    if (VN.noiDiem) VN.noiDiem.init(map, { escapeHtml, fmt, toast, store, getRows: () => state.rows, getLon0: () => state.lon0 ?? getLon0(),
      join: () => joinBox.checked, batJoin: () => { if (!joinBox.checked) { joinBox.checked = true; store.set("join", "1"); } },
      nay: () => noi, ve: () => renderNoi(), veNhanh: () => renderNoi(true) });
    if (VN.hinhVeInit) VN.hinhVeInit(map, { escapeHtml, fmt, toast, getLon0, getRows: () => state.rows });
    // Quản lý mốc: sổ mốc trên máy, ảnh hiện trạng, nhập / xuất theo kinh tuyến trục (docs/js/mocdo.js)
    if (VN.mocDoInit) VN.mocDoInit(map, { escapeHtml, fmt, toast, getLon0, store, viTri: () => geoPos,
      getKq: () => ({ rows: state.rows, lon0: state.lon0, dir: state.dirKq || state.dir }) });
    // Công cụ trắc địa: khối lượng đào đắp từ DEM, so 2 DEM, bài toán thuận nghịch, giao hội, mặt cắt — công thức KaTeX (docs/js/tracdia.js)
    if (VN.tracDiaInit) VN.tracDiaInit(map, { escapeHtml, fmt, toast, getLon0, store,
      getKq: () => ({ rows: state.rows, lon0: state.lon0, dir: state.dirKq || state.dir }) });
    // Ghi lộ trình (tracklog) bằng GPS; xong hiện diện tích ở cột trái, lưu file / gửi Gmail, Zalo (docs/js/lotrinh.js)
    if (VN.loTrinhInit) VN.loTrinhInit(map, { escapeHtml, fmt, toast, getLon0, store });
    // Hoạt động Strava của chính chủ tài khoản: đường đi, diện tích; chỉ hiển thị, không lưu — chế độ ẩn (docs/js/strava.js)
    if (VN.stravaInit) VN.stravaInit(map, { escapeHtml, fmt, toast, getLon0, store });
    // Thống kê truy cập — tab chỉ hiện cho chủ ứng dụng khi mở bằng ?thongke (docs/js/thongke.js)
    if (VN.thongKeInit) VN.thongKeInit(map, { escapeHtml, fmt, toast });
    // Thửa đất của tôi — chế độ ẩn, chỉ chủ ứng dụng; dữ liệu AppSheet đọc từ Google Sheets (docs/js/thuadat.js)
    if (VN.thuaDatInit) VN.thuaDatInit(map, { escapeHtml, fmt, toast, getLon0 });
    // Hình thửa (ranh + thông tin thửa xuất từ VBDLIS, file nạp trên máy) — cùng chế độ ẩn (docs/js/hinhthua.js)
    if (VN.hinhThuaInit) VN.hinhThuaInit(map, { escapeHtml, fmt, toast, getLon0 });
    // Trợ lý hồ sơ (TROLY_HOSO): tên chủ sử dụng theo mã xã + tờ + thửa, ưu tiên hơn nguồn khác — cùng chế độ ẩn (docs/js/trolyhoso.js)
    if (VN.troLyInit) VN.troLyInit(map, { escapeHtml, fmt, toast });
    // Liên kết MicroStation V8i: bấm trong bản vẽ → toạ độ, thửa đất (docs/js/microstation.js)
    if (VN.msLinkInit) VN.msLinkInit(map, { store, toast, escapeHtml, fmt, getLon0 });
    // Gộp điểm đo: mọi file .dat / .txt trong một thư mục, điểm trùng toạ độ giữ 1, nút ⟳ Cập nhật (docs/js/gopdiem.js)
    if (VN.gopDiemInit) VN.gopDiemInit(map, { escapeHtml, toast, getLon0, store,
      napToaDo: (txt) => {
        setDir("vn2wgs"); coords.value = txt; store.set("input", txt);
        $("convert").click();
        if (VN.moMuc) VN.moMuc("ketqua");
      } });
    if (VN.thuaDatRows) VN.thuaDatRows(state.rows);
  });

  // Lần đầu mở: hiện ví dụ cho người dùng thấy ngay; các lần sau: chạy lại dữ liệu đã lưu
  if (!coords.value.trim()) coords.value = state.dir === "vn2wgs" ? SAMPLES.vn2000 : SAMPLES.wgs84;
  $("convert").click();
})();
