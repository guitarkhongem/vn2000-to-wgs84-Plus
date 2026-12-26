/*
 * Liên kết MicroStation V8i — bấm chuột vào bản vẽ → ứng dụng hiện toạ độ điểm và thửa đất chứa điểm đó.
 *
 *  · Chương trình trung gian docs/tai/LienKetMicroStation.cmd chạy trên máy có MicroStation: đọc qua COM điểm bấm sau cùng
 *    (tcb->lstpnt, đã bắt dính nếu có) và trả ở http://127.0.0.1:8792/diem?sau=N (chờ tới 20 giây khi chưa có điểm mới).
 *    Chỉ trả lời trang guitarkhongem.github.io; gửi toạ độ Đông / Bắc, tên file, giờ bấm. Không ghi gì vào bản vẽ.
 *  · Trang đổi VN-2000 → WGS84 bằng VN.vn2000ToWgs84 theo kinh tuyến trục của bản vẽ (chọn ở khung này), dời bản đồ tới điểm,
 *    tìm thửa trong hình thửa đã nạp trên máy (hinhthua.js) → mở thông tin thửa như khi bấm trên bản đồ.
 *  · Nối đường: các điểm bấm liên tiếp nối thành đường (hoặc vùng khép kín) trên bản đồ, chiều dài cạnh / diện tích tính thẳng
 *    trên toạ độ VN-2000 của bản vẽ; bấm lại điểm đầu là khép vùng; lưu sang mục Vẽ hình để xuất KML, DXF, DGN.
 *  · Cửa sổ nổi (Document Picture-in-Picture, Chrome / Edge): luôn nằm trên MicroStation, hiện toạ độ + thông tin thửa.
 *  · Không lưu, không gửi toạ độ đi đâu; chỉ nhớ: đang bật (msBat), kinh tuyến trục (msLon0), nối đường (msNoi).
 * app.js gọi VN.msLinkInit(map, {store, toast, escapeHtml, fmt, getLon0}).
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {}), $ = (i) => document.getElementById(i);
  const DIA_CHI = "http://127.0.0.1:8792/diem?sau=";
  const S = { map: null, h: null, bat: false, sau: -1, tep: null, noi: "", loi: "", diem: null, kq: null, ac: null, pip: null, moc: null, luot: 0, duong: [], kin: false, noiDuong: true, nhan: [] };

  // ---------------------------------------------------------------- hàm thuần (có test)
  // trả lời của chương trình trung gian → {n, tep, loi, diem: {dong, bac, luc} | null}; sai dạng → null
  function doc(j) {
    if (!j || j.loai !== "lk_microstation" || !Number.isInteger(j.n)) return null;
    const d = j.diem, co = d && Number.isFinite(d.dong) && Number.isFinite(d.bac);
    return { n: j.n, tep: typeof j.tep === "string" ? j.tep : null, loi: String(j.loi || ""), diem: co ? { dong: d.dong, bac: d.bac, luc: String(d.luc || "") } : null,
      ds: Array.isArray(j.ds) ? j.ds.filter((x) => x && Number.isFinite(x.dong) && Number.isFinite(x.bac)).map((x) => ({ dong: x.dong, bac: x.bac, luc: String(x.luc || "") })) : null };   // bản 1 của chương trình không có ds
  }
  // thêm một điểm bấm vào đường đang nối: trùng điểm vừa rồi → bỏ; trùng điểm đầu (≤ 5 cm, đã có ≥ 3 điểm) → khép vùng; đã khép → bắt đầu đường mới
  function themDinh(t, d) {
    const p = t.kin ? [] : t.duong, c = p[p.length - 1], xa = (a) => Math.hypot(a.dong - d.dong, a.bac - d.bac);
    if (c && xa(c) < 0.005) return { duong: p, kin: false };
    if (p.length >= 3 && xa(p[0]) <= 0.05) return { duong: p, kin: true };
    return { duong: p.concat([{ dong: d.dong, bac: d.bac }]), kin: false };
  }
  // chiều dài từng cạnh, tổng, diện tích trên mặt phẳng toạ độ của bản vẽ
  function doDuong(p, kin) {
    const n = p.length, canh = []; for (let i = 1; i < n + (kin && n > 2 ? 1 : 0); i++) { const a = p[i - 1], b = p[i % n]; canh.push({ a, b, d: Math.hypot(a.dong - b.dong, a.bac - b.bac) }); }
    return { canh, dai: canh.reduce((s, c) => s + c.d, 0), s: n > 2 ? VN.shoelaceArea(p.map((q) => [q.bac, q.dong])) : 0 };
  }
  // điểm trong bản vẽ (Đông, Bắc) → { x: Bắc, y: Đông, lat, lon } | { loi }
  function toaDo(d, lon0) {
    const r = { x: d.bac, y: d.dong };
    if (!(d.dong > 330000 && d.dong < 670000 && d.bac > 500000 && d.bac < 2650000)) return { ...r, loi: "Điểm ngoài miền toạ độ VN-2000 — bản vẽ dùng toạ độ giả định hoặc hệ khác" };
    const w = VN.vn2000ToWgs84(d.bac, d.dong, 0, lon0); return { ...r, lat: w[0], lon: w[1] };
  }

  const lon0 = () => { const v = Number($("ms-lon0").value); return v || S.h.getLon0(); };
  const so = (v, n) => S.h.fmt(v, n), e = (s) => S.h.escapeHtml(String(s == null ? "" : s));
  const ktt = (l) => `${Math.floor(l + 1e-9)}°${String(Math.round((l % 1) * 60)).padStart(2, "0")}'`;

  // ---------------------------------------------------------------- nối với chương trình trung gian
  const nghi = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function biChan() {                                  // người dùng đã chặn quyền "mạng cục bộ" của Chrome?
    for (const name of ["loopback-network", "local-network-access"]) try { if ((await navigator.permissions.query({ name })).state === "denied") return true; } catch (_) { /* trình duyệt không có quyền này */ }
    return false;
  }
  async function chay() {
    const luot = ++S.luot; S.sau = -1;
    while (S.bat && luot === S.luot) {
      const ac = (S.ac = new AbortController()), hen = setTimeout(() => ac.abort(), 30000); let j = null, chan = false;
      try { const r = await fetch(DIA_CHI + S.sau, { cache: "no-store", signal: ac.signal }); if (r.ok) j = doc(await r.json()); } catch (_) { chan = await biChan(); } finally { clearTimeout(hen); }
      if (!S.bat || luot !== S.luot) return;
      if (!j) { S.noi = chan ? "chan" : "chua"; S.sau = -1; veTt(); await nghi(3000); continue; }
      const moi = j.diem && j.n !== S.sau && j.n > 0, dau = S.sau < 0; S.noi = "co"; if (S.tep !== j.tep && j.tep) { S.duong = []; S.kin = false; } S.tep = j.tep; S.loi = j.loi; S.sau = j.n; veTt();
      if (moi && !dau && S.noiDuong) for (const d of j.ds && j.ds.length ? j.ds : [j.diem]) ({ duong: S.duong, kin: S.kin } = themDinh(S, d));
      if (moi) { nhan(j.diem); veDuong(); }
    }
  }

  // ---------------------------------------------------------------- có điểm mới
  function nhan(d) {
    S.diem = d; const t = toaDo(d, lon0()), m = S.map; let thua = null, ds = [];
    if (!t.loi && VN.hinhThuaChua) { const r = VN.hinhThuaChua(t.lon, t.lat); ds = r.ds; thua = ds.length ? VN.hinhThuaTomTat(ds[0], ds.slice(1)) : null; t.coDl = r.coDl; t.xa = r.xa; }
    S.kq = { t, thua, ds }; veKq(); vePip();
    if (t.loi) { if (S.moc) { S.moc.remove(); S.moc = null; } return; }
    const el = document.createElement("div"); el.className = "ms-moc"; el.innerHTML = `<i></i><span>${so(t.x, 2)}<br>${so(t.y, 2)}</span>`;
    if (S.moc) S.moc.remove(); S.moc = new root.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([t.lon, t.lat]).addTo(m);
    // điểm đang nằm giữa khung nhìn thì giữ nguyên bản đồ; xa hoặc đang nhìn quá rộng → dời tới
    const k = VN.khungNhin ? VN.khungNhin(m) : m.getBounds(), a = 0.12, w = k.getEast() - k.getWest(), h = k.getNorth() - k.getSouth();
    const trong = t.lon > k.getWest() + a * w && t.lon < k.getEast() - a * w && t.lat > k.getSouth() + a * h && t.lat < k.getNorth() - a * h, z = m.getZoom();
    const mo = () => { if (S.diem === d && ds.length) VN.hinhThuaMoTai(ds, [t.lon, t.lat]); };
    if (trong && z >= 16) mo();
    else {
      const den = { center: [t.lon, t.lat], zoom: z >= 16 ? z : 18 };
      if (document.hidden) { m.jumpTo(den); mo(); } else { m.once("moveend", () => setTimeout(mo, 200)); m.easeTo({ ...den, duration: 500 }); }
    }
    if (!ds.length && VN.hinhThuaDong) VN.hinhThuaDong();       // không để thông tin thửa của lần bấm trước
  }

  // ---------------------------------------------------------------- nối đường
  const GJ = (f) => ({ type: "FeatureCollection", features: f }), ll = (p) => { const w = VN.vn2000ToWgs84(p.bac, p.dong, 0, lon0()); return [w[1], w[0]]; };
  function veDuong() {
    const m = S.map, p = S.duong.filter((q) => !toaDo(q, lon0()).loi), c = p.map(ll), f = [];
    if (c.length > 1) f.push({ type: "Feature", properties: {}, geometry: S.kin ? { type: "Polygon", coordinates: [[...c, c[0]]] } : { type: "LineString", coordinates: c } });
    for (const q of c) f.push({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: q } });
    if (!m.getSource("ms")) {
      if (!f.length) { veNoi(); return; }
      m.addSource("ms", { type: "geojson", data: GJ([]), attribution: "Điểm bấm trong MicroStation của người dùng" });
      m.addLayer({ id: "ms-nen", type: "fill", source: "ms", filter: ["==", "$type", "Polygon"], paint: { "fill-color": "#ffe600", "fill-opacity": 0.18 } });
      m.addLayer({ id: "ms-vien", type: "line", source: "ms", filter: ["!=", "$type", "Point"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#000", "line-width": 5.5, "line-opacity": 0.65 } });
      m.addLayer({ id: "ms-line", type: "line", source: "ms", filter: ["!=", "$type", "Point"], layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#ffe600", "line-width": 3 } });
      m.addLayer({ id: "ms-dinh", type: "circle", source: "ms", filter: ["==", "$type", "Point"], paint: { "circle-radius": 4.5, "circle-color": "#ff2d2d", "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } });
    }
    m.getSource("ms").setData(GJ(f)); S.nhan.forEach((x) => x.remove()); S.nhan = [];
    for (const k of doDuong(p, S.kin).canh.slice(-60)) {
      const el = document.createElement("div"); el.className = "ms-canh"; el.textContent = so(k.d, 2);
      S.nhan.push(new root.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(ll({ dong: (k.a.dong + k.b.dong) / 2, bac: (k.a.bac + k.b.bac) / 2 })).addTo(m));
    }
    veNoi();
  }
  function noiHtml() {
    if (!S.noiDuong) return ""; const n = S.duong.length, r = doDuong(S.duong, S.kin), nut = (a, t, tat) => `<button type="button" class="btn small" data-ms="${a}" ${tat ? "disabled" : ""}>${t}</button>`;
    return (n ? `<table>${dong("Số điểm", n)}${dong(S.kin ? "Chu vi" : "Tổng dài", n > 1 ? `<b>${so(r.dai, 2)} m</b>` : "")}${dong(S.kin ? "Diện tích" : "Diện tích nếu khép", n > 2 ? `<b>${so(r.s, 1)} m²</b>` : "")}</table>`
      : `<p class="ms-goi">Bấm lần lượt các điểm trong bản vẽ — ứng dụng nối thành đường. Bấm lại điểm đầu để khép vùng.</p>`) +
      `<div class="ms-nut">${nut("khep", S.kin ? "Mở vùng" : "Khép vùng", n < 3)}${nut("lui", "↶ Bỏ điểm cuối", !n)}${nut("xoa", "Đường mới", !n)}${nut("luu", "Lưu vào Vẽ hình", n < 2)}</div>`;
  }
  function veNoi() { $("ms-noi-kq").innerHTML = noiHtml(); vePip(); }
  function bamNut(ev) {                                     // nút ở khung và ở cửa sổ nổi
    const b = ev.target.closest("[data-ms]"), a = b && b.dataset.ms; if (!a || a === "chep") return;
    if (a === "khep") S.kin = !S.kin; else if (a === "lui") { if (S.kin) S.kin = false; else S.duong = S.duong.slice(0, -1); } else if (a === "xoa") { S.duong = []; S.kin = false; }
    else if (a === "luu") {
      if (S.duong.some((q) => toaDo(q, lon0()).loi)) { S.h.toast("Đường có điểm ngoài miền VN-2000 nên không lưu được"); return; }
      const loai = S.kin ? "vung" : "duong", dau = S.kin ? "Vùng MicroStation " : "Đường MicroStation ", co = new Set(VN.hinhVeDs().map((h) => h.ten)); let i = 1; while (co.has(dau + i)) i++;
      VN.hinhVeThem({ loai, ten: dau + i, pts: S.duong.map(ll) }); S.duong = []; S.kin = false; S.h.toast(`Đã lưu “${dau + i}” vào mục Vẽ hình`);
    }
    veDuong();
  }

  // ---------------------------------------------------------------- hiển thị
  const dong = (ten, v) => (v === "" || v == null ? "" : `<tr><th>${ten}</th><td>${v}</td></tr>`);
  function bangHtml() {
    const { t, thua: x, ds } = S.kq;
    let h = x ? `<p class="ms-thua">Tờ <b>${e(x.to)}</b> · Thửa <b>${e(x.so)}</b>${x.xa ? ` <small>${e(x.xa)}</small>` : ""}</p>`
      : `<p class="ms-khong">${t.loi ? e(t.loi) : !VN.hinhThuaChua || !t.coDl ? "Chưa nạp hình thửa trên máy này nên chưa biết thuộc thửa nào (mục Bản đồ → Thửa đất → 📂)" : `Điểm không nằm trong thửa nào${t.xa ? ` — thuộc ${e(t.xa)}` : " của các xã đã nạp"}`}</p>`;
    h += "<table>";
    if (x) h += dong("Chủ sử dụng", e(x.chu)) + dong("Loại đất", e(x.mucDich)) + dong("Diện tích", x.dt ? so(x.dt, 1) + " m²" : "") + dong("Địa chỉ", e(x.diaChi)) + dong("Số GCN", e(x.gcn)) + dong("Nhóm", e(x.nhom)) + dong("Thiếu", e(x.thieu)) +
      dong("Hồ sơ", x.tl ? e([x.tl.thuTuc, x.tl.tienDo].filter(Boolean).join(" · ")) : "") + dong("Chồng lấn", ds.length > 1 ? `⚠ ${ds.length} thửa: ${x.khac.slice(0, 4).map((k) => e(k.ten)).join("; ")}` : "");
    h += dong("X (Bắc)", `<b>${so(t.x, 3)}</b>`) + dong("Y (Đông)", `<b>${so(t.y, 3)}</b>`) + (t.loi ? "" : dong("Kinh tuyến trục", ktt(lon0())) + dong("WGS84", `${t.lat.toFixed(7)}, ${t.lon.toFixed(7)}`));
    return h + "</table>";
  }
  function veKq() { const o = $("ms-kq"); o.hidden = !S.kq; if (S.kq) o.innerHTML = bangHtml() + `<button type="button" class="btn small" data-ms="chep">Sao chép toạ độ</button>`; }
  const chuTt = () => (S.noi === "co" ? (S.tep ? `Đã nối: ${S.tep}${S.loi ? ` · ⚠ ${S.loi}` : ""}` : "Chương trình liên kết đang chạy nhưng chưa thấy MicroStation — mở bản vẽ trước")
    : S.noi === "chan" ? "Trình duyệt đang chặn quyền truy cập mạng cục bộ của trang này — bấm biểu tượng bên trái địa chỉ trang để cho phép"
      : S.noi === "chua" ? "Chưa thấy chương trình liên kết — tải ở dưới, bấm đúp để chạy" : "Đang nối…");
  function veTt() {
    $("ms-bat").setAttribute("aria-pressed", String(S.bat)); $("ms-than").hidden = !S.bat; const the = $("ms-card"), lop = $("map-ctl"); if (S.bat !== (the.nextElementSibling === lop)) lop[S.bat ? "before" : "after"](the);   // đang bật: đưa lên đầu mục Bản đồ
    const o = $("ms-tt"), ok = S.noi === "co" && !!S.tep;
    o.textContent = (ok ? "● " : "○ ") + chuTt(); o.classList.toggle("ms-ok", ok); $("ms-tai").hidden = S.noi === "co"; vePip();
  }
  const CSS_PIP = `body{margin:0;padding:10px 12px;font:14px/1.45 "Segoe UI",system-ui,sans-serif;background:#0f1713;color:#e9f3ee}p{margin:0 0 6px}table{width:100%;border-collapse:collapse}th{text-align:left;font-weight:400;color:#93aaa0;width:104px;vertical-align:top;padding:2px 6px 2px 0}td{padding:2px 0;overflow-wrap:anywhere}
    .ms-thua{font-size:18px;color:#35e39a}.ms-thua small{color:#93aaa0;font-size:13px}.ms-khong{color:#ffd166}.ms-nut{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}button{font:inherit;font-size:13px;background:#1c2b24;color:#e9f3ee;border:1px solid #35594a;border-radius:6px;padding:4px 9px;cursor:pointer}button:disabled{opacity:.45}.noi{border-top:1px solid #2a3b34;margin-top:8px;padding-top:6px}.ms-goi{color:#93aaa0;font-size:12.5px}.tt{font-size:12px;color:#93aaa0;margin-top:8px}`;
  function vePip() {
    const p = S.pip; if (!p || p.closed) return;
    p.document.body.innerHTML = (S.kq ? bangHtml() : `<p>Bấm chuột vào bản vẽ MicroStation để xem toạ độ và thửa đất.</p>`) + (S.noiDuong ? `<div class="noi">${noiHtml()}</div>` : "") + `<div class="tt">${e(chuTt())}${S.diem && S.diem.luc ? " · bấm lúc " + e(S.diem.luc) : ""}</div>`;
  }
  async function moPip() {
    if (S.pip && !S.pip.closed) { S.pip.close(); return; }
    const d = root.documentPictureInPicture;
    try { S.pip = d ? await d.requestWindow({ width: 390, height: 520 }) : root.open("", "vn_ms", "popup,width=380,height=420"); } catch (x) { S.h.toast("Không mở được cửa sổ nổi: " + x.message); return; }
    if (!S.pip) { S.h.toast("Trình duyệt chặn cửa sổ bật lên"); return; }
    if (!d) S.h.toast("Trình duyệt này không giữ được cửa sổ luôn ở trên — dùng Chrome hoặc Edge");
    const st = S.pip.document.createElement("style"); st.textContent = CSS_PIP; S.pip.document.head.append(st); S.pip.document.title = "Thửa đất — MicroStation"; S.pip.document.body.addEventListener("click", bamNut); vePip();
  }
  function bat(v) {
    S.bat = v; S.h.store.set("msBat", v ? "1" : "0"); if (S.ac) S.ac.abort(); S.noi = "";
    if (!v) { S.luot++; S.duong = []; S.kin = false; veDuong(); if (S.moc) { S.moc.remove(); S.moc = null; } if (S.pip && !S.pip.closed) S.pip.close(); }
    veTt(); if (v) chay();
  }
  function init(map, h) {
    S.map = map; S.h = h; const o = $("ms-card"); if (!o) return;
    if (root.matchMedia("(max-width: 820px)").matches && root.matchMedia("(pointer: coarse)").matches) return;   // điện thoại không có MicroStation
    o.hidden = false; const c = $("ms-lon0"), nho = h.store.get("msLon0", "");
    for (const l of [...new Set(Object.values(VN.LON0_BY_PROVINCE))].sort((a, b) => a - b)) c.add(new Option(ktt(l), String(l))); c.value = nho; if (c.selectedIndex < 0) c.value = "";
    c.addEventListener("change", () => { h.store.set("msLon0", c.value); if (S.diem) nhan(S.diem); veDuong(); });
    const nd = $("ms-noiduong"); nd.checked = S.noiDuong = h.store.get("msNoi", "1") !== "0";
    nd.addEventListener("change", () => { S.noiDuong = nd.checked; h.store.set("msNoi", nd.checked ? "1" : "0"); S.duong = []; S.kin = false; veDuong(); }); $("ms-noi-kq").addEventListener("click", bamNut); veNoi();
    $("ms-bat").addEventListener("click", () => bat(!S.bat)); $("ms-noi").addEventListener("click", moPip);
    $("ms-kq").addEventListener("click", (ev) => {
      if (!ev.target.closest("[data-ms=chep]")) return; const t = S.kq.t;
      navigator.clipboard.writeText(`X = ${t.x.toFixed(3)}, Y = ${t.y.toFixed(3)}` + (t.loi ? "" : ` (VN-2000 KTT ${ktt(lon0())}); WGS84: ${t.lat.toFixed(7)}, ${t.lon.toFixed(7)}`)).then(() => h.toast("Đã sao chép toạ độ"), () => h.toast("Trình duyệt không cho sao chép"));
    });
    const goi = new URLSearchParams(location.search).has("microstation"); if (goi && VN.moMuc) VN.moMuc("bando");
    if (goi || h.store.get("msBat", "0") === "1") bat(true); else veTt();
  }
  Object.assign(VN, { msLinkInit: init, msDoc: doc, msToaDo: toaDo, msThemDinh: themDinh, msDoDuong: doDuong,
    // toạ độ chỗ bấm khi thửa đang mở là do MicroStation (bangdieuhanh.js) → null nếu mở bằng cách khác
    msDiemBam: (p) => { const t = S.bat && S.kq && S.kq.t; return t && !t.loi && p && p[0] === t.lon && p[1] === t.lat ? { x: t.x, y: t.y, lat: t.lat, lon: t.lon, ktt: "KTT " + ktt(lon0()) } : null; }, _ms: { S, nhan } });
})(typeof window !== "undefined" ? window : globalThis);
