/*
 * Liên kết MicroStation V8i — bản vẽ đang mở hiện nguyên lên bản đồ; bấm chuột vào bản vẽ → toạ độ điểm và thửa đất chứa điểm đó.
 *
 *  · Chương trình trung gian docs/tai/LienKetMicroStation.cmd chạy trên máy có MicroStation: đọc qua COM điểm bấm sau cùng
 *    (tcb->lstpnt, đã bắt dính nếu có) và trả ở http://127.0.0.1:8792/diem?sau=N&ban=M (chờ tới 20 giây khi chưa có gì mới);
 *    /banve?i=K → nội dung file bản vẽ đang mở (0) và các file tham chiếu đặt trùng toạ độ (1, 2…), đọc từ ổ đĩa.
 *    Chỉ trả lời trang guitarkhongem.github.io trên chính máy đó. Không ghi gì vào bản vẽ.
 *  · Trang đổi VN-2000 → WGS84 bằng VN.vn2000ToWgs84 theo kinh tuyến trục của bản vẽ (chọn ở khung này), dời bản đồ tới điểm,
 *    tìm thửa trong hình thửa đã nạp trên máy (hinhthua.js) → mở thông tin thửa như khi bấm trên bản đồ.
 *  · Bản vẽ: đọc và vẽ bằng lopfile.js (VN.lopFileLienKet) — mọi level, màu, kiểu nét, vùng tô, chữ như mở file ở mục Lớp file;
 *    file trên ổ đĩa đổi thì vẽ lại, giữ các level / màu người dùng đã chỉnh. Bấm trúng đường, chữ nào thì ghi level, chiều dài, nội dung.
 *  · Cửa sổ nổi (Document Picture-in-Picture, Chrome / Edge): luôn nằm trên MicroStation, hiện toạ độ + thông tin thửa.
 *  · Không lưu, không gửi toạ độ đi đâu; chỉ nhớ: đang bật (msBat), kinh tuyến trục (msLon0), hiện bản vẽ (msBve).
 * app.js gọi VN.msLinkInit(map, {store, toast, escapeHtml, fmt, getLon0}).
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {}), $ = (i) => document.getElementById(i);
  const DIA_CHI = "http://127.0.0.1:8792/diem?sau=";
  const S = { map: null, h: null, bat: false, sau: -1, tep: null, noi: "", loi: "", diem: null, kq: null, ac: null, pip: null, moc: null, luot: 0, pb: 0, soBan: -1, ban: [], lop: new Map(), dangDoc: false, hienBan: true };

  // ---------------------------------------------------------------- hàm thuần (có test)
  // trả lời của chương trình trung gian → {n, tep, loi, diem: {dong, bac, luc} | null, pb, so, ban: [{i, ten, so, lon, ly}]}; sai dạng → null
  function doc(j) {
    if (!j || j.loai !== "lk_microstation" || !Number.isInteger(j.n)) return null;
    const d = j.diem, co = d && Number.isFinite(d.dong) && Number.isFinite(d.bac);
    return { n: j.n, tep: typeof j.tep === "string" ? j.tep : null, loi: String(j.loi || ""), diem: co ? { dong: d.dong, bac: d.bac, luc: String(d.luc || "") } : null,
      pb: Number(j.pb) || 1, so: Number.isInteger(j.so) ? j.so : -1,                     // bản 1, 2 của chương trình không gửi bản vẽ
      ban: Array.isArray(j.ban) ? j.ban.filter((b) => b && Number.isInteger(b.i) && typeof b.ten === "string").map((b) => ({ i: b.i, ten: b.ten, so: Number(b.so) || 0, lon: Number(b.lon) || 0, ly: String(b.ly || "") })) : [] };
  }
  // đối tượng của bản vẽ nằm ngay chỗ bấm (ents: toạ độ gốc của bản vẽ) → tối đa 4, gần nhất trước: {t, layer, d, text | dai, s}
  function doiTuong(ents, d, sai = 0.1) {
    const x = d.dong, y = d.bac, ra = [];
    for (const e of ents || []) {
      const p = e.pts; let kc = Infinity;
      if (e.t === "text") {                                  // trong khung chữ (bề rộng ≈ 0,6 · cao · số ký tự)
        const g = (-(e.rot || 0) * Math.PI) / 180, dx = x - p[0][0], dy = y - p[0][1], u = dx * Math.cos(g) - dy * Math.sin(g), v = dx * Math.sin(g) + dy * Math.cos(g);
        const h = e.h || 1, w = 0.6 * h * String(e.text).length, a = e.anchor || "bottom-left", u0 = /left/.test(a) ? 0 : /right/.test(a) ? -w : -w / 2, v0 = /bottom/.test(a) ? 0 : /top/.test(a) ? -h : -h / 2;
        kc = Math.hypot(Math.max(u0 - u, 0, u - u0 - w), Math.max(v0 - v, 0, v - v0 - h));
      } else if (p.length > 1) for (let i = 1; i < p.length + (e.closed ? 1 : 0); i++) {
        const a = p[i - 1], b = p[i % p.length], ex = b[0] - a[0], ey = b[1] - a[1], l = ex * ex + ey * ey, k = l ? Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / l)) : 0;
        kc = Math.min(kc, Math.hypot(a[0] + k * ex - x, a[1] + k * ey - y));
      } else if (p.length) kc = Math.hypot(p[0][0] - x, p[0][1] - y);
      if (!(kc <= sai)) continue;
      const o = { t: e.t === "text" ? "text" : e.closed ? "vung" : p.length > 1 ? "duong" : "diem", layer: e.layer, d: kc };
      if (o.t === "text") o.text = e.text;
      else if (p.length > 1) { o.dai = 0; for (let i = 1; i < p.length + (e.closed ? 1 : 0); i++) { const a = p[i - 1], b = p[i % p.length]; o.dai += Math.hypot(a[0] - b[0], a[1] - b[1]); } if (e.closed) o.s = VN.shoelaceArea(p.map((q) => [q[1], q[0]])); }
      ra.push(o);
    }
    return ra.sort((a, b) => a.d - b.d).slice(0, 4);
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
      try { const r = await fetch(DIA_CHI + S.sau + (S.pb >= 3 && S.sau >= 0 ? "&ban=" + S.soBan : ""), { cache: "no-store", signal: ac.signal }); if (r.ok) j = doc(await r.json()); } catch (_) { chan = await biChan(); } finally { clearTimeout(hen); }
      if (!S.bat || luot !== S.luot) return;
      if (!j) { S.noi = chan ? "chan" : "chua"; S.sau = -1; S.soBan = -1; S.pb = 0; for (const v of S.lop.values()) v.so = -1; veTt(); await nghi(3000); continue; }
      const moi = j.diem && j.n !== S.sau && j.n > 0 && S.sau >= 0;   // điểm bấm từ trước lúc nối thì không lấy
      if (S.tep !== j.tep) { S.diem = S.kq = null; if (S.moc) { S.moc.remove(); S.moc = null; } veKq(); }
      S.noi = "co"; S.tep = j.tep; S.loi = j.loi; S.sau = j.n; S.pb = j.pb; S.soBan = j.so; S.ban = j.ban; veTt(); docBan();
      if (moi) nhan(j.diem);
    }
  }

  // ---------------------------------------------------------------- bản vẽ đang mở → lớp trên bản đồ
  const conLop = (f) => !!f && VN.lopFileDs().includes(f);
  const goBan = (k) => { const v = S.lop.get(k); if (v && conLop(v.f)) VN.lopFileGo(v.f); S.lop.delete(k); };
  async function docBan() {
    if (S.dangDoc) return; S.dangDoc = true;                 // đang đọc dở: vòng lặp dưới tự lấy danh sách mới nhất
    try {
      for (let lam = true; lam;) {
        lam = false; const can = S.bat && S.hienBan ? S.ban : [], khoa = (b) => b.i + "|" + b.ten;
        for (const k of [...S.lop.keys()]) if (!can.some((b) => khoa(b) === k && !b.ly)) goBan(k);
        for (const b of can) {
          const k = khoa(b), l = lon0(), v = S.lop.get(k) || { so: -2, f: null }; if (b.ly || (v.so === b.so && v.lon0 === l)) continue;
          if (v.f && !conLop(v.f)) { v.so = b.so; v.lon0 = l; v.loi = "đã gỡ ở mục Lớp file"; continue; }   // người dùng tự gỡ → thôi, tới khi bật lại
          if (S.noi !== "co") return;                        // đang mất liên kết: nối lại thì docBan chạy tiếp
          const dau = !S.lop.has(k); S.lop.set(k, v); v.so = b.so; v.lon0 = l; v.dang = true; veBan();
          try {
            if (b.lon > 200 * 1048576) throw new Error("file lớn hơn 200 MB");
            const r = await fetch(DIA_CHI.replace(/diem.*/, "banve?i=") + b.i + "&so=" + b.so, { cache: "no-store" }); if (!r.ok) throw new Error(r.status === 503 ? "chưa đọc được file, đang thử lại" : "chương trình liên kết không gửi được file");
            const buf = await r.arrayBuffer(); if (!S.bat || !S.hienBan) { v.dang = false; lam = true; break; }
            v.f = await VN.lopFileLienKet(new File([buf], b.ten), { lon0: l, thay: v.f, phong: dau && b.i === 0 && !S.diem, duoi: b.i ? " · tham chiếu trong MicroStation" : " · đang mở trong MicroStation" }); v.loi = "";
          } catch (x) {
            v.loi = x.message || String(x);
            if (/Không có đối tượng/.test(v.loi)) { v.loi = "bản vẽ chưa có đối tượng nào"; if (conLop(v.f)) VN.lopFileGo(v.f); v.f = null; }
            else if (x.code === "he" && conLop(v.f)) { VN.lopFileGo(v.f); v.f = null; }
            else if (/503|thử lại|fetch/i.test(v.loi)) { v.so = -1; await nghi(1500); }
          }
          v.dang = false; lam = true; break;                 // danh sách có thể đã đổi trong lúc đọc → xét lại từ đầu
        }
      }
    } finally { S.dangDoc = false; veBan(); if (S.kq) { veKq(); vePip(); } }
  }
  function veBan() {
    const o = $("ms-ban"); if (!o) return; if (!S.hienBan || S.noi !== "co" || !S.tep) { o.innerHTML = ""; return; }
    if (S.pb < 3) { o.innerHTML = `<p class="ms-khong">Chương trình liên kết đang chạy là bản cũ nên chưa gửi được bản vẽ: đóng cửa sổ Liên kết MicroStation, <a href="tai/LienKetMicroStation.cmd" download>tải bản mới</a> rồi chạy lại.</p>`; return; }
    o.innerHTML = S.ban.map((b) => {
      const v = S.lop.get(b.i + "|" + b.ten) || {}, f = conLop(v.f) ? v.f : null, lop = f && f.lop ? f.lop.filter((l) => l.n) : [];
      const chu = b.ly ? "chưa hiện: " + b.ly : v.loi ? v.loi : v.f && !f ? "đã gỡ ở mục Lớp file" : f ? `${so(f.n, 0)} đường, vùng, điểm · ${so(f.chu.length, 0)} chữ · ${lop.length} level${f.an && lop.some((l) => f.an.has(l.ten)) ? ` (${lop.filter((l) => f.an.has(l.ten)).length} đang ẩn)` : ""}` : "đang đọc…";
      const bq = f && /bỏ qua (\d+)/.exec(f.loai);
      return `<div class="ms-bv"><b>${e(b.ten)}</b>${b.i ? " <small>tham chiếu</small>" : ""}<br><small>${e(chu)}${v.dang && f ? " · đang cập nhật…" : ""}${bq ? ` · ${bq[1]} đối tượng chưa vẽ được (kích thước, ký hiệu riêng)` : ""}</small>
        ${f ? `<div class="ms-nut"><button type="button" class="btn small" data-ms="phong" data-i="${e(f.id)}">Phóng tới</button><button type="button" class="btn small" data-ms="lop" data-i="${e(f.id)}">Bật / tắt level</button></div>` : ""}</div>`;
    }).join("");
  }
  function bamBan(ev) {
    const b = ev.target.closest("[data-ms]"), f = b && VN.lopFileDs().find((x) => x.id === b.dataset.i); if (!f) return;
    if (b.dataset.ms === "phong") S.map.fitBounds([[f.khung[0], f.khung[1]], [f.khung[2], f.khung[3]]], { padding: 40, maxZoom: 20 });
    else { VN.lopFileMoLop(f); if (VN.moMuc) VN.moMuc("file"); }
  }
  // đối tượng ngay chỗ bấm, từ mọi bản vẽ đang nối
  const trung = () => { const r = []; for (const v of S.lop.values()) if (conLop(v.f) && v.f.cad) r.push(...doiTuong(v.f.an && v.f.an.size ? v.f.cad.ents.filter((o) => !v.f.an.has(o.layer)) : v.f.cad.ents, S.diem)); return r.sort((a, b) => a.d - b.d).slice(0, 4); };
  const chuDt = (o) => `${o.t === "text" ? `Chữ “${e(o.text)}”` : o.t === "vung" ? `Vùng ${so(o.s, 1)} m², chu vi ${so(o.dai, 2)} m` : o.t === "duong" ? `Đường dài ${so(o.dai, 2)} m` : "Điểm"} <small>(${e(o.layer)})</small>`;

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
    const dt = trung(); if (dt.length) h += dong("Trong bản vẽ", [...new Set(dt.map(chuDt))].join("<br>"));
    return h + "</table>";
  }
  function veKq() { const o = $("ms-kq"); o.hidden = !S.kq; if (S.kq) o.innerHTML = bangHtml() + `<button type="button" class="btn small" data-ms="chep">Sao chép toạ độ</button>`; }
  const chuTt = () => (S.noi === "co" ? (S.tep ? `Đã nối: ${S.tep}${S.loi ? ` · ⚠ ${S.loi}` : ""}` : "Chương trình liên kết đang chạy nhưng chưa thấy MicroStation — mở bản vẽ trước")
    : S.noi === "chan" ? "Trình duyệt đang chặn quyền truy cập mạng cục bộ của trang này — bấm biểu tượng bên trái địa chỉ trang để cho phép"
      : S.noi === "chua" ? "Chưa thấy chương trình liên kết — tải ở dưới, bấm đúp để chạy" : "Đang nối…");
  function veTt() {
    $("ms-bat").setAttribute("aria-pressed", String(S.bat)); $("ms-than").hidden = !S.bat; const the = $("ms-card"), lop = $("map-ctl"); if (S.bat !== (the.nextElementSibling === lop)) lop[S.bat ? "before" : "after"](the);   // đang bật: đưa lên đầu mục Bản đồ
    const o = $("ms-tt"), ok = S.noi === "co" && !!S.tep;
    o.textContent = (ok ? "● " : "○ ") + chuTt(); o.classList.toggle("ms-ok", ok); $("ms-tai").hidden = S.noi === "co"; veBan(); vePip();
  }
  const CSS_PIP = `body{margin:0;padding:10px 12px;font:14px/1.45 "Segoe UI",system-ui,sans-serif;background:#0f1713;color:#e9f3ee}p{margin:0 0 6px}table{width:100%;border-collapse:collapse}th{text-align:left;font-weight:400;color:#93aaa0;width:104px;vertical-align:top;padding:2px 6px 2px 0}td{padding:2px 0;overflow-wrap:anywhere}
    .ms-thua{font-size:18px;color:#35e39a}.ms-thua small{color:#93aaa0;font-size:13px}.ms-khong{color:#ffd166}small{color:#93aaa0}.tt{font-size:12px;color:#93aaa0;margin-top:8px}`;
  function vePip() {
    const p = S.pip; if (!p || p.closed) return;
    p.document.body.innerHTML = (S.kq ? bangHtml() : `<p>Bấm chuột vào bản vẽ MicroStation để xem toạ độ và thửa đất.</p>`) + `<div class="tt">${e(chuTt())}${S.diem && S.diem.luc ? " · bấm lúc " + e(S.diem.luc) : ""}</div>`;
  }
  async function moPip() {
    if (S.pip && !S.pip.closed) { S.pip.close(); return; }
    const d = root.documentPictureInPicture;
    try { S.pip = d ? await d.requestWindow({ width: 390, height: 520 }) : root.open("", "vn_ms", "popup,width=380,height=420"); } catch (x) { S.h.toast("Không mở được cửa sổ nổi: " + x.message); return; }
    if (!S.pip) { S.h.toast("Trình duyệt chặn cửa sổ bật lên"); return; }
    if (!d) S.h.toast("Trình duyệt này không giữ được cửa sổ luôn ở trên — dùng Chrome hoặc Edge");
    const st = S.pip.document.createElement("style"); st.textContent = CSS_PIP; S.pip.document.head.append(st); S.pip.document.title = "Thửa đất — MicroStation"; vePip();
  }
  function bat(v) {
    S.bat = v; S.h.store.set("msBat", v ? "1" : "0"); if (S.ac) S.ac.abort(); S.noi = "";
    if (!v) { S.luot++; S.pb = 0; S.soBan = -1; docBan(); if (S.moc) { S.moc.remove(); S.moc = null; } if (S.pip && !S.pip.closed) S.pip.close(); }
    veTt(); if (v) chay();
  }
  function init(map, h) {
    S.map = map; S.h = h; const o = $("ms-card"); if (!o) return;
    if (root.matchMedia("(max-width: 820px)").matches && root.matchMedia("(pointer: coarse)").matches) return;   // điện thoại không có MicroStation
    o.hidden = false; const c = $("ms-lon0"), nho = h.store.get("msLon0", "");
    for (const l of [...new Set(Object.values(VN.LON0_BY_PROVINCE))].sort((a, b) => a - b)) c.add(new Option(ktt(l), String(l))); c.value = nho; if (c.selectedIndex < 0) c.value = "";
    c.addEventListener("change", () => { h.store.set("msLon0", c.value); docBan(); if (S.diem) nhan(S.diem); });
    const nd = $("ms-bve"); nd.checked = S.hienBan = h.store.get("msBve", "1") !== "0";
    nd.addEventListener("change", () => { S.hienBan = nd.checked; h.store.set("msBve", nd.checked ? "1" : "0"); docBan(); }); $("ms-ban").addEventListener("click", bamBan);
    $("ms-bat").addEventListener("click", () => bat(!S.bat)); $("ms-noi").addEventListener("click", moPip);
    $("ms-kq").addEventListener("click", (ev) => {
      if (!ev.target.closest("[data-ms=chep]")) return; const t = S.kq.t;
      navigator.clipboard.writeText(`X = ${t.x.toFixed(3)}, Y = ${t.y.toFixed(3)}` + (t.loi ? "" : ` (VN-2000 KTT ${ktt(lon0())}); WGS84: ${t.lat.toFixed(7)}, ${t.lon.toFixed(7)}`)).then(() => h.toast("Đã sao chép toạ độ"), () => h.toast("Trình duyệt không cho sao chép"));
    });
    const goi = new URLSearchParams(location.search).has("microstation"); if (goi && VN.moMuc) VN.moMuc("bando");
    if (goi || h.store.get("msBat", "0") === "1") bat(true); else veTt();
  }
  Object.assign(VN, { msLinkInit: init, msDoc: doc, msToaDo: toaDo, msDoiTuong: doiTuong,
    // toạ độ chỗ bấm khi thửa đang mở là do MicroStation (bangdieuhanh.js) → null nếu mở bằng cách khác
    msDiemBam: (p) => { const t = S.bat && S.kq && S.kq.t; return t && !t.loi && p && p[0] === t.lon && p[1] === t.lat ? { x: t.x, y: t.y, lat: t.lat, lon: t.lon, ktt: "KTT " + ktt(lon0()) } : null; }, _ms: { S, nhan } });
})(typeof window !== "undefined" ? window : globalThis);
