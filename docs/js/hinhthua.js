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
  // file đã đọc (JSON) → { nguon, cot, nhan, thua: [{ a, t, x, g: [[[lon,lat]…]…], bb, tim }] }
  function giaiMa(dl) {
    if (!dl || dl.loai !== "vn_hinhthua" || !Array.isArray(dl.thua)) throw new Error("Không phải file hình thửa của ứng dụng (file .json.gz do hinh_thua.py tạo)");
    const iTo = cot(dl, "soHieuToBanDo"), iTh = cot(dl, "soThuTuThua");
    // tô màu theo một cột (vd phanLoai: Nhóm 1 / Nhóm 2 của bảng phân loại KH 515): nh = 1…n theo toMau.nhom, 0 = giá trị khác / trống
    const tm = dl.toMau && cot(dl, dl.toMau.cot) >= 0 && Array.isArray(dl.toMau.nhom) ? dl.toMau : null, jm = tm ? cot(dl, tm.cot) : -1;
    const thua = dl.thua.map((t) => {
      const g = t.g.map((p) => p.map(giaiVong));
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of g) for (const [lon, lat] of p[0]) {
        if (lon < bb[0]) bb[0] = lon; if (lat < bb[1]) bb[1] = lat; if (lon > bb[2]) bb[2] = lon; if (lat > bb[3]) bb[3] = lat;
      }
      const to = iTo >= 0 ? t.a[iTo] : "", th = iTh >= 0 ? t.a[iTh] : "";
      const nh = tm ? tm.nhom.findIndex((n) => n.gt === String(t.a[jm] == null ? "" : t.a[jm]).trim()) + 1 : 0;
      return { a: t.a, t: t.t, x: t.x, g, bb, nh, tim: " " + boDau(`${to}/${th} to ${to} thua ${th} ${t.a.join(" ")}`) + " " };
    });
    return { nguon: dl.nguon || "", kt: dl.kt, cot: dl.cot, nhan: dl.nhan || dl.cot, thua, toMau: tm };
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
    const tu = boDau(q).trim().split(/\s+/).filter(Boolean).map((w) => (/^\d+\/\d+$/.test(w) ? ` ${w} ` : w)), out = [];
    if (!tu.length) return out;
    thua.forEach((t, i) => { if (tu.every((w) => t.tim.includes(w))) out.push(i); });
    return out;
  }
  Object.assign(VN, { htGiaiVong: giaiVong, htGiaiMa: giaiMa, htChuaDiem: chuaDiem, htChuaTatCa: chuaDiemTatCa, htTim: timThua });

  if (typeof document === "undefined") return;

  // ======================================================================= giao diện
  const H = { map: null, h: null, dl: null, ten: "", luc: 0, hien: true, nhan: new Map(), popup: null, loc: null, an: new Set() };
  try { H.an = new Set(JSON.parse(localStorage.getItem("vn_ht_an") || "[]")); } catch (_) { /* bỏ qua */ }
  const $ = (id) => document.getElementById(id);
  const laQuanTri = () => { try { return localStorage.getItem("vn_tk_admin") === "1"; } catch (_) { return false; } };
  const so = () => (H.dl ? H.dl.thua.length : 0);
  const gt = (t, ten) => { const j = H.dl.cot.indexOf(ten); return j >= 0 && t.a[j] != null ? t.a[j] : ""; };
  const tieuDe = (t) => `Tờ ${gt(t, "soHieuToBanDo") || "?"} · Thửa ${gt(t, "soThuTuThua") || "?"}`;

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

  async function docFile(buf) {
    const u8 = new Uint8Array(buf);
    let text;
    if (u8[0] === 0x1f && u8[1] === 0x8b) {
      const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
      text = await new Response(s).text();
    } else text = new TextDecoder().decode(u8);
    let dl;
    try { dl = JSON.parse(text); } catch (_) { throw new Error("File không đọc được (không phải JSON / JSON nén gzip)"); }
    return giaiMa(dl);
  }

  // ---- bản đồ
  function geojson(ds) {
    return { type: "FeatureCollection", features: ds.map((i) => { const t = H.dl.thua[i];
      return { type: "Feature", properties: { i, nh: t.nh || 0 }, geometry: t.g.length === 1 ? { type: "Polygon", coordinates: t.g[0] } : { type: "MultiPolygon", coordinates: t.g } }; }) };
  }
  const tatCa = () => H.dl.thua.map((_, i) => i);
  function bo(id) { const m = H.map; if (m.getLayer(id)) m.removeLayer(id); }
  function veLop() {
    const map = H.map; if (!map || !map.getSource) return;
    const co = H.hien && so() > 0;
    if (!co) {
      ["ht-loc-vien", "ht-loc", "ht-line", "ht-fill"].forEach(bo);
      for (const s of ["ht", "ht-loc"]) if (map.getSource(s)) map.removeSource(s);
      veNhan(); return;
    }
    if (!map.getSource("ht")) {
      map.addSource("ht", { type: "geojson", data: geojson(tatCa()), attribution: "Hình thửa: VBDLIS (file nạp trên máy này)" });
      const truoc = map.getLayer("parcel-fill") ? "parcel-fill" : undefined;   // dưới thửa vừa chuyển đổi và chấm thửa AppSheet
      const tm = H.dl.toMau;
      // có cột tô màu: nền + viền theo nhóm; không có: nền gần trong suốt, viền hồng
      const mau = tm ? ["match", ["get", "nh"], ...tm.nhom.flatMap((n, k) => [k + 1, n.mau]), (tm.khac && tm.khac.mau) || "#9e9e9e"] : null;
      map.addLayer({ id: "ht-fill", type: "fill", source: "ht", minzoom: 12,
        paint: { "fill-color": mau || "#ffffff", "fill-opacity": tm ? ["interpolate", ["linear"], ["zoom"], 12, 0.45, 17, 0.32] : ["interpolate", ["linear"], ["zoom"], 12, 0.02, 17, 0.08] } }, truoc);
      map.addLayer({ id: "ht-line", type: "line", source: "ht", minzoom: 12,
        paint: { "line-color": mau || "#ff006e", "line-opacity": 0.9, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.4, 16, 1.2, 19, 2.4] } }, truoc);
    } else map.getSource("ht").setData(geojson(tatCa()));
    locNhom(); veLoc(); veNhan();
  }
  // bộ lọc nhóm: chỉ hiện các nhóm đang tích (nh trong H.an bị ẩn)
  function locNhom() {
    const map = H.map; if (!map || !map.getLayer || !map.getLayer("ht-fill")) return;
    const an = [...H.an];
    const f = H.dl && H.dl.toMau && an.length ? ["!", ["in", ["get", "nh"], ["literal", an]]] : null;
    for (const id of ["ht-fill", "ht-line"]) if (map.setFilter) map.setFilter(id, f);
  }
  function veNhom() {
    const hop = $("ht-nhom"); if (!hop) return;
    const tm = H.dl && H.dl.toMau;
    if (!tm || !H.hien) { hop.hidden = true; hop.innerHTML = ""; return; }
    const dem = new Map();
    for (const t of H.dl.thua) dem.set(t.nh, (dem.get(t.nh) || 0) + 1);
    const e = H.h.escapeHtml;
    const dong = (nh, ten, mau) => `<label class="ht-nh"><input type="checkbox" data-nh="${nh}"${H.an.has(nh) ? "" : " checked"}>` +
      `<span class="sw" style="background:${e(mau)}"></span>${e(ten)} <small class="muted">(${(dem.get(nh) || 0).toLocaleString("vi-VN")})</small></label>`;
    hop.innerHTML = `<div class="ht-nh-dau" title="${e(tm.nguon || "")}">Tô màu: ${e(tm.ten || tm.cot)}</div>` +
      tm.nhom.map((n, k) => dong(k + 1, n.gt, n.mau)).join("") +
      (dem.get(0) ? dong(0, (tm.khac && tm.khac.ten) || "Khác", (tm.khac && tm.khac.mau) || "#9e9e9e") : "");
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
  function popupHtml(i, qh, khac) {
    const t = H.dl.thua[i], e = H.h.escapeHtml, f = H.h.fmt;
    const dong = H.dl.cot.map((c, j) => [H.dl.nhan[j] || c, t.a[j]]).filter(([, v]) => v !== "" && v != null)
      .map(([n, v]) => `<tr><th>${e(n)}</th><td>${e(typeof v === "number" && /Diện tích/.test(n) ? f(v, 2) : String(v))}</td></tr>`).join("");
    const kt = H.dl.kt ? `KTT ${e(String(H.dl.kt))}°` : "VN-2000";
    const tm = H.dl.toMau, nhom = tm ? (t.nh ? tm.nhom[t.nh - 1] : { gt: (tm.khac && tm.khac.ten) || "Khác", mau: (tm.khac && tm.khac.mau) || "#9e9e9e" }) : null;
    return `<div class="td-pop ht-pop"><b>📐 ${e(tieuDe(t))}</b>` +
      (nhom ? ` <span class="ht-the" style="background:${e(nhom.mau)}">${e(nhom.gt)}</span>` : "") +
      `<div class="muted">${e([gt(t, "mucDichSuDung"), gt(t, "dienTich") !== "" ? f(gt(t, "dienTich"), 2) + " m²" : ""].filter(Boolean).join(" · "))}</div>` +
      `<table>${dong}` +
      `<tr><th>Tâm thửa VN-2000 (${kt})</th><td>X = ${f(t.x[0], 2)}<br>Y = ${f(t.x[1], 2)}</td></tr>` +
      `<tr><th>Tâm thửa WGS84</th><td>${t.t[0].toFixed(7)}, ${t.t[1].toFixed(7)}</td></tr>` +
      (qh ? `<tr><th>Quy hoạch tại điểm bấm</th><td>${e(qh)}</td></tr>` : "") + `</table>` +
      (khac && khac.length ? `<div class="gd-canh">⚠ Chồng lấn: điểm bấm còn nằm trong ${khac.map((k) =>
        `<button type="button" class="ht-mo" data-ht-mo="${k}">${e(tieuDe(H.dl.thua[k]))}</button>`).join(", ")} — dữ liệu VBDLIS cần rà soát.</div>` : "") +
      `<small class="muted">Nguồn: ${e(H.dl.nguon || "file hình thửa")} — file nạp trên máy này lúc ${e(gio(H.luc))}. Tâm thửa: điểm trong thửa xa ranh nhất.</small>` +
      `<div class="td-pop-nut"><a href="${e(chiDuong(t))}" target="_blank" rel="noopener" title="Mở Google Maps chỉ đường tới tâm thửa">🚗 Chỉ đường</a>` +
      (VN.chiaSeViTri ? `<button type="button" data-ht-share="${i}" title="Gửi vị trí thửa (Zalo, tin nhắn…) — người nhận bấm là Google Maps chỉ đường">🔗 Chia sẻ</button>` : "") +
      `</div></div>`;
  }
  function moThua(i, bay, lngLat, qh, khac) {
    const t = H.dl && H.dl.thua[i]; if (!t || !H.map) return;
    if (bay) {
      const b = t.bb;
      H.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, maxZoom: 19, duration: 700 });
    }
    if (H.popup) H.popup.remove();
    H.popup = new root.maplibregl.Popup({ offset: 6, maxWidth: "360px" }).setLngLat(lngLat || [t.t[1], t.t[0]]).setHTML(popupHtml(i, qh, khac)).addTo(H.map);
    const el = H.popup.getElement && H.popup.getElement();
    if (el) el.addEventListener("click", (ev) => {
      const m = ev.target.closest("[data-ht-mo]");
      if (m) { const k = Number(m.dataset.htMo); moThua(k, false, lngLat, qh, [i, ...(khac || [])].filter((x) => x !== k)); return; }
      const c = ev.target.closest("[data-ht-share]");
      if (c && VN.chiaSeViTri) VN.chiaSeViTri(`Thửa đất: ${tieuDe(t)}`, t.t[0], t.t[1],
        [gt(t, "mucDichSuDung"), gt(t, "dienTich") !== "" ? H.h.fmt(gt(t, "dienTich"), 2) + " m²" : ""].filter(Boolean).join(" · "));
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

  // ---- ô "Thửa đất gần đây": mỗi điểm vừa chuyển nằm trong thửa nào
  function ganHtml(rows) {
    if (!H.dl || !H.hien || !rows || !rows.length) return "";
    const e = H.h.escapeHtml, out = [];
    rows.slice(0, 12).forEach((r) => {
      const ds = chuaDiemTatCa(H.dl.thua, r.lon, r.lat);
      ds.forEach((i) => out.push(`<li data-ht="${i}"><span class="sw ht-sw"></span><div><b>${e(r.name)}</b> → ${e(tieuDe(H.dl.thua[i]))}` +
        (ds.length > 1 ? ` <small class="gd-canh">⚠ chồng lấn ${ds.length} thửa</small>` : "") +
        `<div class="muted">${e([gt(H.dl.thua[i], "mucDichSuDung"), gt(H.dl.thua[i], "tenChu")].filter(Boolean).join(" · "))}</div></div></li>`));
    });
    if (!out.length) return `<div class="ht-gan muted">📐 Các điểm không nằm trong thửa nào của file hình thửa đã nạp.</div>`;
    return `<div class="ht-gan"><strong>📐 Điểm nằm trong thửa</strong> <small class="muted">(hình thửa VBDLIS)</small><ul class="gd-list td-list">${out.join("")}</ul>` +
      (rows.length > 12 ? `<small class="muted">Chỉ xét 12 điểm đầu.</small>` : "") + `</div>`;
  }

  // ---- tìm (gọi từ ô tìm của chế độ Thửa đất, docs/js/thuadat.js)
  const SO_DS = 30;
  function tim(q, bayNeuRieng) {
    if (!H.dl || String(q).trim().length < 2) { if (H.loc) { H.loc = null; veLoc(); } return ""; }
    const ds = timThua(H.dl.thua, q);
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
        return `<li data-ht="${i}"><b>${e(tieuDe(t))}</b><small>${e([gt(t, "tenChu"), gt(t, "mucDichSuDung")].filter(Boolean).join(" · "))}</small></li>`; }).join("")}</ul>` +
      (ds.length > SO_DS ? `<small class="muted">và ${(ds.length - SO_DS).toLocaleString("vi-VN")} thửa khác (viền đỏ trên bản đồ).</small>` : "");
  }

  // ---- giao diện trong ô dưới nút "Thửa đất"
  function giaoDien(dang) {
    const tt = $("ht-tt"); if (!tt) return;
    if (dang) tt.textContent = dang;
    else if (so()) { tt.textContent = `📐 ${so().toLocaleString("vi-VN")} hình thửa`; tt.title = `${H.dl.nguon} · file “${H.ten}” nạp lúc ${gio(H.luc)}`; }
    else { tt.textContent = "📐 Chưa nạp hình thửa"; tt.title = "Bấm 📂 chọn file .json.gz (hinh_thua.py tạo từ Shapefile VBDLIS)"; }
    $("ht-xoa").hidden = !so();
    veNhom();
  }
  function apDung(rec) {
    return (async () => {
      if (!rec || !rec.file) { H.dl = null; H.ten = ""; H.luc = 0; }
      else {
        giaoDien("📐 Đang đọc hình thửa…");
        H.dl = await docFile(await rec.file.arrayBuffer()); H.ten = rec.ten || ""; H.luc = rec.luc || 0;
      }
      H.hien = VN.thuaDatHien ? VN.thuaDatHien() : true;
      veLop(); giaoDien();
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
    })();
  }
  async function nap(file) {
    try {
      giaoDien("📐 Đang đọc file…");
      const buf = await file.arrayBuffer();
      const dl = await docFile(buf);                    // kiểm tra đúng định dạng trước khi lưu
      const rec = { ten: file.name, luc: Date.now(), file: new Blob([buf]) };
      try { await dbLam("readwrite", (s) => s.put(rec, "file")); } catch (_) { H.h.toast("Không lưu được vào máy (trình duyệt hết chỗ / chế độ ẩn danh) — chỉ dùng trong lần mở này"); }
      H.dl = dl; H.ten = rec.ten; H.luc = rec.luc;
      H.hien = true; if (VN.thuaDatBat) VN.thuaDatBat();   // bật nút "Thửa đất" để thấy ngay
      veLop(); giaoDien();
      if (VN.thuaDatLamMoi) VN.thuaDatLamMoi();
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const t of dl.thua) { b[0] = Math.min(b[0], t.bb[0]); b[1] = Math.min(b[1], t.bb[1]); b[2] = Math.max(b[2], t.bb[2]); b[3] = Math.max(b[3], t.bb[3]); }
      if (isFinite(b[0])) H.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 40, duration: 800 });
      H.h.toast(`Đã nạp ${so().toLocaleString("vi-VN")} hình thửa — chỉ lưu trên máy này`);
    } catch (err) {
      giaoDien();
      H.h.toast(err && err.message ? err.message : String(err), 7000);
    }
  }

  function init(map, helpers) {
    H.map = map; H.h = helpers;
    if (!laQuanTri() || !$("ht-nap")) return;            // người dùng thường: không hiện, không đọc gì
    $("ht-nap").addEventListener("click", () => $("ht-input").click());
    $("ht-input").addEventListener("change", (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ""; if (f) nap(f); });
    $("ht-xoa").addEventListener("click", async () => {
      await dbXoa(); H.loc = null; if (H.popup) { H.popup.remove(); H.popup = null; }
      await apDung(null);
      H.h.toast("Đã xoá hình thửa khỏi máy này");
    });
    $("ht-nhom").addEventListener("change", (ev) => {
      const c = ev.target.closest("[data-nh]"); if (!c) return;
      const nh = Number(c.dataset.nh);
      if (c.checked) H.an.delete(nh); else H.an.add(nh);
      try { localStorage.setItem("vn_ht_an", JSON.stringify([...H.an])); } catch (_) { /* bỏ qua */ }
      locNhom(); setTimeout(veNhan, 50);
    });
    map.on("click", "ht-fill", (ev) => {
      if (VN.dangGhim) return;                            // đang đặt ghim thửa mới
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
    map.on("moveend", veNhan);
    map.on("sourcedata", (ev) => { if (ev.sourceId === "ht" && ev.isSourceLoaded) veNhan(); });
    giaoDien();
    dbLam("readonly", (s) => s.get("file")).then((rec) => apDung(rec)).catch(() => { /* chưa có / trình duyệt không cho → bỏ qua */ });
  }

  Object.assign(VN, {
    hinhThuaInit: init,
    hinhThuaSo: so,
    hinhThuaHien: (v) => { H.hien = !!v; veLop(); veNhom(); },
    hinhThuaTaiDiem: taiDiem,
    hinhThuaGan: ganHtml,
    hinhThuaTim: tim,
    hinhThuaMo: (i) => moThua(i, true),
  });
})(typeof window !== "undefined" ? window : globalThis);
