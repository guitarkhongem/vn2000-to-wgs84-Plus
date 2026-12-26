/*
 * Liên kết MicroStation V8i — bấm chuột vào bản vẽ → ứng dụng hiện toạ độ điểm và thửa đất chứa điểm đó.
 *
 *  · Chương trình trung gian docs/tai/LienKetMicroStation.cmd chạy trên máy có MicroStation: đọc qua COM điểm bấm sau cùng
 *    (tcb->lstpnt, đã bắt dính nếu có) và trả ở http://127.0.0.1:8792/diem?sau=N (chờ tới 20 giây khi chưa có điểm mới).
 *    Chỉ trả lời trang guitarkhongem.github.io; gửi toạ độ Đông / Bắc, tên file, giờ bấm. Không ghi gì vào bản vẽ.
 *  · Trang đổi VN-2000 → WGS84 bằng VN.vn2000ToWgs84 theo kinh tuyến trục của bản vẽ (chọn ở khung này), dời bản đồ tới điểm,
 *    tìm thửa trong hình thửa đã nạp trên máy (hinhthua.js) → mở thông tin thửa như khi bấm trên bản đồ.
 *  · Cửa sổ nổi (Document Picture-in-Picture, Chrome / Edge): luôn nằm trên MicroStation, hiện toạ độ + thông tin thửa.
 *  · Không lưu, không gửi toạ độ đi đâu; chỉ nhớ: đang bật (msBat), kinh tuyến trục (msLon0).
 * app.js gọi VN.msLinkInit(map, {store, toast, escapeHtml, fmt, getLon0}).
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {}), $ = (i) => document.getElementById(i);
  const DIA_CHI = "http://127.0.0.1:8792/diem?sau=";
  const S = { map: null, h: null, bat: false, sau: -1, tep: null, noi: "", loi: "", diem: null, kq: null, ac: null, pip: null, moc: null, luot: 0 };

  // ---------------------------------------------------------------- hàm thuần (có test)
  // trả lời của chương trình trung gian → {n, tep, loi, diem: {dong, bac, luc} | null}; sai dạng → null
  function doc(j) {
    if (!j || j.loai !== "lk_microstation" || !Number.isInteger(j.n)) return null;
    const d = j.diem, co = d && Number.isFinite(d.dong) && Number.isFinite(d.bac);
    return { n: j.n, tep: typeof j.tep === "string" ? j.tep : null, loi: String(j.loi || ""), diem: co ? { dong: d.dong, bac: d.bac, luc: String(d.luc || "") } : null };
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
      const moi = j.diem && j.n !== S.sau && j.n > 0; S.noi = "co"; S.tep = j.tep; S.loi = j.loi; S.sau = j.n; veTt();
      if (moi) nhan(j.diem);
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
    .ms-thua{font-size:18px;color:#35e39a}.ms-thua small{color:#93aaa0;font-size:13px}.ms-khong{color:#ffd166}.tt{font-size:12px;color:#93aaa0;margin-top:8px}`;
  function vePip() {
    const p = S.pip; if (!p || p.closed) return;
    p.document.body.innerHTML = (S.kq ? bangHtml() : `<p>Bấm chuột vào bản vẽ MicroStation để xem toạ độ và thửa đất.</p>`) + `<div class="tt">${e(chuTt())}${S.diem && S.diem.luc ? " · bấm lúc " + e(S.diem.luc) : ""}</div>`;
  }
  async function moPip() {
    if (S.pip && !S.pip.closed) { S.pip.close(); return; }
    const d = root.documentPictureInPicture;
    try { S.pip = d ? await d.requestWindow({ width: 380, height: 400 }) : root.open("", "vn_ms", "popup,width=380,height=420"); } catch (x) { S.h.toast("Không mở được cửa sổ nổi: " + x.message); return; }
    if (!S.pip) { S.h.toast("Trình duyệt chặn cửa sổ bật lên"); return; }
    if (!d) S.h.toast("Trình duyệt này không giữ được cửa sổ luôn ở trên — dùng Chrome hoặc Edge");
    const st = S.pip.document.createElement("style"); st.textContent = CSS_PIP; S.pip.document.head.append(st); S.pip.document.title = "Thửa đất — MicroStation"; vePip();
  }
  function bat(v) {
    S.bat = v; S.h.store.set("msBat", v ? "1" : "0"); if (S.ac) S.ac.abort(); S.noi = "";
    if (!v) { S.luot++; if (S.moc) { S.moc.remove(); S.moc = null; } if (S.pip && !S.pip.closed) S.pip.close(); }
    veTt(); if (v) chay();
  }
  function init(map, h) {
    S.map = map; S.h = h; const o = $("ms-card"); if (!o) return;
    if (root.matchMedia("(max-width: 820px)").matches && root.matchMedia("(pointer: coarse)").matches) return;   // điện thoại không có MicroStation
    o.hidden = false; const c = $("ms-lon0"), nho = h.store.get("msLon0", "");
    for (const l of [...new Set(Object.values(VN.LON0_BY_PROVINCE))].sort((a, b) => a - b)) c.add(new Option(ktt(l), String(l))); c.value = nho; if (c.selectedIndex < 0) c.value = "";
    c.addEventListener("change", () => { h.store.set("msLon0", c.value); if (S.diem) nhan(S.diem); });
    $("ms-bat").addEventListener("click", () => bat(!S.bat)); $("ms-noi").addEventListener("click", moPip);
    $("ms-kq").addEventListener("click", (ev) => {
      if (!ev.target.closest("[data-ms=chep]")) return; const t = S.kq.t;
      navigator.clipboard.writeText(`X = ${t.x.toFixed(3)}, Y = ${t.y.toFixed(3)}` + (t.loi ? "" : ` (VN-2000 KTT ${ktt(lon0())}); WGS84: ${t.lat.toFixed(7)}, ${t.lon.toFixed(7)}`)).then(() => h.toast("Đã sao chép toạ độ"), () => h.toast("Trình duyệt không cho sao chép"));
    });
    const goi = new URLSearchParams(location.search).has("microstation"); if (goi && VN.moMuc) VN.moMuc("bando");
    if (goi || h.store.get("msBat", "0") === "1") bat(true); else veTt();
  }
  Object.assign(VN, { msLinkInit: init, msDoc: doc, msToaDo: toaDo, _ms: { S, nhan } });
})(typeof window !== "undefined" ? window : globalThis);
