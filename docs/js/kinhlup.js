/*
 * Bắt điểm + kính lúp dùng chung cho Modify element (noidiem.js) và Vẽ hình (hinhve.js).
 *  - Bắt được: điểm đo của bảng Kết quả (✛), đỉnh hình đã vẽ (◇), góc thửa của hình thửa đang hiện (◻) trong 12 px.
 *  - Kính lúp phóng 5 lần chỗ đang trỏ, khoanh vàng điểm sẽ bắt. Nhiều điểm sát nhau → hoi(): kính ở lại cho chọn.
 *  - Hai ô "Kính lúp", "Bắt góc thửa" (mọi input[data-lup]) dùng chung lựa chọn, nhớ ở store ndLup, ndGoc.
 * Chỉ đọc bản đồ và trả vị trí; module gọi tự quyết định đổi đỉnh nào.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN, BAT = 12;          // px — tầm bắt điểm

  // xếp các điểm bắt được: ds [{d: khoảng cách px, x, y (px), goc | dinh | (không cờ) = điểm đo}] → gần nhất trước, nhưng điểm đo được ưu
  // tiên hơn đỉnh hình vẽ 1,5 px, hơn góc thửa 3 px; điểm hạng thấp trùng chỗ (≤ 0,3 px) với điểm hạng cao hơn (hoặc hai đỉnh, hai góc trùng nhau) thì bỏ
  const hangCua = (o) => (o.goc ? 2 : o.dinh ? 1 : 0);
  function xepBat(ds, tam = BAT) {
    const giu = [];
    for (const o of ds.filter((q) => q.d <= tam).sort((a, b) => hangCua(a) - hangCua(b))) {
      if (hangCua(o) && giu.some((q) => Math.hypot(q.x - o.x, q.y - o.y) <= 0.3)) continue;
      giu.push(o);
    }
    return giu.sort((a, b) => a.d + 1.5 * hangCua(a) - b.d - 1.5 * hangCua(b));
  }
  Object.assign(VN, { ndXepBat: xepBat });
  if (typeof document === "undefined") return;

  const $ = (id) => document.getElementById(id), S = { map: null, h: null };
  const L = { el: null, cv: null, bat: false, p: null, ung: [], goc: [], dinh: [], hoi: null, R: 84, f: 5 };
  const batGoc = () => S.h.store.get("ndGoc", "1") === "1", coLup = () => S.h.store.get("ndLup", "1") === "1";
  const hang = () => (S.h.getRows() || []).filter((r) => isFinite(r.lon) && isFinite(r.lat));
  // các điểm bắt được quanh ll {lng, lat}; opt: {goc: xét góc thửa, dinh: [{lon, lat, ten}] đỉnh hình vẽ}
  // → [{r: dòng điểm đo | null, goc, dinh, ten, lon, lat, d, x, y}] gần nhất trước
  function ungVien(ll, opt = {}) {
    const p = S.map.project(ll), ds = [];
    const them = (lon, lat, o) => { const q = S.map.project([lon, lat]), d = Math.hypot(q.x - p.x, q.y - p.y); if (d <= BAT) ds.push({ ...o, lon, lat, d, x: q.x, y: q.y }); };
    for (const r of hang()) them(r.lon, r.lat, { r, ten: String(r.name) });
    for (const o of opt.dinh || []) them(o.lon, o.lat, { r: null, dinh: true, ten: o.ten });
    if (opt.goc && batGoc()) for (const g of gocQuanh(p, BAT + 1)) them(g.lon, g.lat, { r: null, goc: true, ten: g.ten });
    return xepBat(ds);
  }
  function gocQuanh(p, px) {
    if (!VN.hinhThuaGoc) return [];
    const c = [[-px, -px], [px, -px], [px, px], [-px, px]].map(([x, y]) => S.map.unproject([p.x + x, p.y + y]));
    const lo = c.map((q) => q.lng), la = c.map((q) => q.lat);
    return VN.hinhThuaGoc(Math.min(...lo), Math.min(...la), Math.max(...lo), Math.max(...la));
  }
  function dung() {
    L.el = document.createElement("div"); L.el.className = "nd-lup"; L.el.innerHTML = `<div class="nd-lup-kinh"><canvas></canvas><div class="nd-lup-ten"></div></div><div class="nd-lup-ds" hidden></div>`;
    S.map.getContainer().appendChild(L.el); L.cv = L.el.querySelector("canvas");
    const k = Math.min(3, window.devicePixelRatio || 1); L.cv.width = L.cv.height = Math.round(2 * L.R * k); L.cv.style.width = L.cv.style.height = 2 * L.R + "px"; L.k = k;
    S.map.on("render", veLup);
    L.el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-u]"), h = L.hoi; if (!b || !h) return;
      const k2 = +b.dataset.u; an(); h.chon(k2 < 0 ? null : h.ung[k2]);
    });
    for (const t of ["mousedown", "touchstart", "pointerdown", "dblclick"]) L.el.addEventListener(t, (e) => e.stopPropagation());
  }
  function hien(ll, opt = {}, ung) {
    if (!coLup()) { an(); return; }
    if (!L.el) dung();
    L.hoi = null; L.p = S.map.project(ll); L.ung = ung || ungVien(ll, opt); L.goc = opt.goc && batGoc() ? gocQuanh(L.p, L.R / L.f) : []; L.dinh = opt.dinh || [];
    L.bat = true; L.el.hidden = false; L.el.querySelector(".nd-lup-ds").hidden = true;
    const u = L.ung[0], m = u ? VN.geodesicDistance(ll.lat, ll.lng, u.lat, u.lon) : 0;
    L.el.querySelector(".nd-lup-ten").textContent = u ? `⊙ ${u.ten} · ${S.h.fmt(m, 2)} m` + (L.ung.length > 1 ? ` (+${L.ung.length - 1})` : "") : "không bắt điểm";
    L.el.classList.toggle("co", !!u);
    datLup(); S.map.triggerRepaint();
  }
  // đặt kính phía trên con trỏ / ngón tay; sát mép trên thì sang bên cạnh. Chỉ trong phần bản đồ không bị bảng, thanh tìm, thanh thao tác che
  function datLup() {
    const c = S.map.getContainer(), r = c.getBoundingClientRect(), le = S.map.getPadding(), w = c.clientWidth - (le.right || 0), trai = (le.left || 0) + 8;
    let tren = (le.top || 0) + 8, duoi = c.clientHeight - (le.bottom || 0) - 8;
    for (const id of ["td-thanh", "nd-thanh", "hv-thanh"]) {
      const b = $(id) && $(id).getBoundingClientRect(); if (!b || !b.height) continue;
      if ((b.top + b.bottom) / 2 - r.top < (tren + duoi) / 2) tren = Math.max(tren, b.bottom - r.top + 6); else duoi = Math.min(duoi, b.top - r.top - 6);
    }
    const W = L.el.offsetWidth, C = L.el.offsetHeight, hoi = !!L.hoi;
    let x = L.p.x - L.R, y = L.p.y - C - 26;
    if (y < tren || hoi) { y = Math.max(tren, Math.min(duoi - C, L.p.y - (hoi ? C + 26 : L.R))); if (y + C > L.p.y - 14) x = L.p.x + 40 + W < w - 60 ? L.p.x + 40 : L.p.x - 40 - W; }
    L.el.style.left = Math.max(trai, Math.min(w - W - 8, x)) + "px"; L.el.style.top = y + "px";
  }
  // chép phần bản đồ quanh con trỏ (chỉ đọc được trong sự kiện render của WebGL), phóng L.f lần, vẽ lại dấu điểm cho nét
  function veLup() {
    if (!L.bat || !L.p) return;
    const x = L.cv.getContext("2d"), g = S.map.getCanvas(), tl = g.width / S.map.getContainer().clientWidth, R = L.R, s = (2 * R) / L.f;
    x.setTransform(L.k, 0, 0, L.k, 0, 0); x.clearRect(0, 0, 2 * R, 2 * R);
    x.save(); x.beginPath(); x.arc(R, R, R - 1, 0, 7); x.clip(); x.fillStyle = "#222"; x.fillRect(0, 0, 2 * R, 2 * R);
    x.imageSmoothingEnabled = true; x.drawImage(g, (L.p.x - s / 2) * tl, (L.p.y - s / 2) * tl, s * tl, s * tl, 0, 0, 2 * R, 2 * R);
    const px = (lon, lat) => { const q = S.map.project([lon, lat]); return [R + (q.x - L.p.x) * L.f, R + (q.y - L.p.y) * L.f]; }, trong = (q) => Math.hypot(q[0] - R, q[1] - R) < R + 8;
    x.lineWidth = 1.5; x.setLineDash([3, 3]); x.strokeStyle = "rgba(255,255,255,.7)"; x.beginPath(); x.arc(R, R, Math.min(R - 3, BAT * L.f), 0, 7); x.stroke(); x.setLineDash([]);
    for (const o of L.goc) { const q = px(o.lon, o.lat); if (!trong(q)) continue; x.fillStyle = "#fff"; x.strokeStyle = "#0b7a34"; x.lineWidth = 2; x.fillRect(q[0] - 4, q[1] - 4, 8, 8); x.strokeRect(q[0] - 4, q[1] - 4, 8, 8); }
    for (const o of L.dinh) { const q = px(o.lon, o.lat); if (!trong(q)) continue; x.fillStyle = "#fff"; x.strokeStyle = "#1565c0"; x.lineWidth = 2; x.beginPath(); x.moveTo(q[0], q[1] - 6); x.lineTo(q[0] + 6, q[1]); x.lineTo(q[0], q[1] + 6); x.lineTo(q[0] - 6, q[1]); x.closePath(); x.fill(); x.stroke(); }
    let n = 0; x.font = "700 12px system-ui, sans-serif";
    const net = (ve) => { x.strokeStyle = "#fff"; x.lineWidth = 4; ve(); x.strokeStyle = "#d00000"; x.lineWidth = 2; ve(); };
    for (const r of hang()) {
      const q = px(r.lon, r.lat); if (!trong(q)) continue;
      net(() => { x.beginPath(); x.moveTo(q[0] - 7, q[1]); x.lineTo(q[0] + 7, q[1]); x.moveTo(q[0], q[1] - 7); x.lineTo(q[0], q[1] + 7); x.stroke(); });
      if (n++ < 10) { x.strokeStyle = "#fff"; x.lineWidth = 3; x.strokeText(r.name, q[0] + 9, q[1] - 6); x.fillStyle = "#b00000"; x.fillText(r.name, q[0] + 9, q[1] - 6); }
    }
    L.ung.forEach((u, i) => { const q = px(u.lon, u.lat); x.strokeStyle = i ? "rgba(255,212,0,.65)" : "#ffd400"; x.lineWidth = i ? 2 : 3.5; x.beginPath(); x.arc(q[0], q[1], 11, 0, 7); x.stroke(); });
    x.strokeStyle = "rgba(0,0,0,.75)"; x.lineWidth = 1; x.beginPath(); x.moveTo(R - 16, R); x.lineTo(R - 4, R); x.moveTo(R + 4, R); x.lineTo(R + 16, R); x.moveTo(R, R - 16); x.lineTo(R, R - 4); x.moveTo(R, R + 4); x.lineTo(R, R + 16); x.stroke();
    x.restore();
  }
  function an() { L.bat = false; L.hoi = null; if (L.el) L.el.hidden = true; }
  // vừa thả / bấm ở chỗ có nhiều điểm sát nhau (ung ≥ 2; module đã lấy ung[0]): kính lúp ở lại cho chọn điểm khác → chon(u), "Đặt tự do" → chon(null)
  function hoi(ll, ung, opt, chon) {
    if (ung.length < 2 || !coLup()) { an(); return; }
    hien(ll, opt, ung); L.hoi = { ung, chon, ll };
    const e = S.h.escapeHtml, ds = L.el.querySelector(".nd-lup-ds");
    ds.innerHTML = `<small>Nhiều điểm sát nhau, chọn:</small>` + ung.slice(0, 6).map((u, i) => `<button type="button" data-u="${i}"${i ? "" : ' aria-pressed="true"'}>${u.goc ? "◻" : u.dinh ? "◇" : "✛"} ${e(u.ten)}</button>`).join("") +
      (opt.tuDo ? `<button type="button" data-u="-1">Đặt tự do</button>` : "");
    ds.hidden = false; L.el.querySelector(".nd-lup-ten").textContent = "Đã bắt: " + ung[0].ten;
    datLup();
  }
  // hiện ô "Bắt góc thửa" khi có hình thửa; gọi mỗi lần mở thanh thao tác
  function capNhatO() { const co = !!(VN.hinhThuaSo && VN.hinhThuaSo()); document.querySelectorAll("[data-lup-goc]").forEach((x) => { x.hidden = !co; }); }
  function init(map, h) {
    S.map = map; S.h = h;
    const KHOA = { lup: "ndLup", goc: "ndGoc" }, o = [...document.querySelectorAll("input[data-lup]")];
    for (const x of o) {
      x.checked = h.store.get(KHOA[x.dataset.lup], "1") === "1";
      x.addEventListener("change", () => { h.store.set(KHOA[x.dataset.lup], x.checked ? "1" : "0"); o.forEach((y) => { if (y.dataset.lup === x.dataset.lup) y.checked = x.checked; }); an(); });
    }
  }
  VN.kinhLup = { BAT, init, ungVien, hien, hoi, an, capNhatO, dangHien: () => L.bat, dangHoi: () => L.hoi };
})(typeof window !== "undefined" ? window : globalThis);
