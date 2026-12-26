/*
 * Kiểu xem "Bảng điều hành" (bocuc.js: M().ray = "bdh"): thanh trên (tên ứng dụng, các mục, báo hiệu lực giá đất, đồng hồ),
 * bản đồ ở giữa, bảng điều khiển bên phải, dải thẻ số liệu ở dưới (thu gọn được).
 *  · Ý bố cục tham khảo mẫu bảng điều hành giao thông chủ ứng dụng chọn trên Pinterest; hình, biểu tượng, mã tự viết.
 *  · Các mục vẫn là nút của #ray (khungtrai.js), ở đây chỉ thêm biểu tượng nét của vong.js và xếp ngang.
 *  · Thẻ số liệu chỉ lấy số THẬT ứng dụng đang có: bảng Kết quả, giá đất NQ 41/2026, nhóm thửa (hình thửa + Excel nạp trên máy),
 *    toạ độ tâm bản đồ. Không có số thì ghi rõ là chưa có.
 * Diện tích, chiều dài: VN.shoelaceArea, VN.geodesicDistance như khung Kết quả; đổi hệ: VN.wgs84ToVn2000.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  // số liệu thửa từ các đỉnh đã xếp thứ tự → {n, canh: [{a, b, d}], dai: tổng chiều dài, s: diện tích m² (null nếu không khép kín)}
  function soLieu(rows, kin) {
    const n = rows.length, canh = [], khep = kin && n >= 3;
    for (let i = 0; i < (khep ? n : n - 1); i++) {
      const p = rows[i], q = rows[(i + 1) % n];
      canh.push({ a: p.name, b: q.name, d: VN.geodesicDistance(p.lat, p.lon, q.lat, q.lon) });
    }
    return { n, canh, dai: canh.reduce((s, c) => s + c.d, 0), s: khep ? VN.shoelaceArea(rows.map((r) => [r.x, r.y])) : null };
  }
  // vành khuyên: các phần n → [{dau, dai}] theo % chu vi, chừa khe khi có từ 2 phần
  function cung(ds, khe = 1.5) {
    const co = ds.filter((v) => v > 0), t = co.reduce((a, b) => a + b, 0), k = co.length > 1 ? khe : 0; let x = 0;
    return ds.map((v) => { const p = t ? (v / t) * 100 : 0, o = { dau: x, dai: v > 0 ? Math.max(0.6, p - k) : 0 }; x += p; return o; });
  }
  // số ngày (theo lịch giờ Việt Nam) còn lại tới 01/01/2027; ≤ 0 = đã áp dụng
  const conNgay = (now = Date.now()) => Math.floor(Date.UTC(2027, 0, 1) / 864e5) - Math.floor((now + 7 * 36e5) / 864e5);
  Object.assign(VN, { bdhSoLieu: soLieu, bdhCung: cung, bdhConNgay: conNgay });
  if (typeof document === "undefined") return;

  const $ = (id) => document.getElementById(id), S = { map: null, h: null, bat: false, mo: true, hen: 0 };
  const e = (s) => S.h.escapeHtml(String(s)), f = (v, n) => S.h.fmt(v, n);
  const the = (nhom, ten, phu, noi, lop) => `<button type="button" class="bdh-the ${lop || ""}" data-bdh="${nhom}" title="Mở mục ${e(ten)}"><span class="bdh-ten">${e(ten)}<small>${phu ? e(phu) : ""}</small></span>${noi}</button>`;
  const trong = (chu) => `<span class="bdh-trong">${e(chu)}</span>`;
  const thanh = (ds, max, lon) => `<span class="bdh-hang-ds">${ds.map((x) => `<span class="bdh-hang"><i>${e(x.ten)}</i><b><u style="width:${max ? Math.max(1.5, (x.v / max) * 100).toFixed(1) : 0}%"></u></b><em>${e(x.chu)}</em></span>`).join("")}</span>`;

  function theThua(k, sl) {
    if (!k.rows.length) return the("nhap", "Thửa đang xem", "", trong("Chưa có điểm. Nhập toạ độ rồi bấm Chuyển đổi."));
    const lon = !k.noi || sl.s === null ? `${k.noi && sl.canh.length ? f(sl.dai, 2) : sl.n}` : f(sl.s, 1), dv = !k.noi || sl.s === null ? (k.noi && sl.canh.length ? "m dài" : "điểm") : "m²";
    return the("ketqua", "Thửa đang xem", `${sl.n} điểm`, `<span class="bdh-lon">${lon}<small>${dv}</small></span>` +
      (k.noi && sl.s !== null ? `<span class="bdh-doi"><span><i>Hecta</i>${f(sl.s / 10000, 4)}</span><span><i>Chu vi</i>${f(sl.dai, 2)} m</span></span>` : `<span class="bdh-doi"><span><i>${k.noi ? "Đường nối không khép kín" : "Chưa nối điểm"}</i></span></span>`), "bdh-chinh");
  }
  function theCanh(k, sl) {
    if (!k.noi || !sl.canh.length) return the("ketqua", "Chiều dài cạnh", "", trong("Cần từ 2 điểm và bật Nối điểm."));
    const ds = sl.canh.slice(0, 10), max = Math.max(...ds.map((c) => c.d)) || 1;
    return the("ketqua", "Chiều dài cạnh", sl.canh.length > 10 ? `10/${sl.canh.length} cạnh · m` : "m",
      `<span class="bdh-cot-ds">${ds.map((c) => `<span class="bdh-cot" title="${e(c.a)} – ${e(c.b)}: ${f(c.d, 2)} m"><em>${f(c.d, ds.length > 6 ? 0 : 1)}</em><b style="height:${Math.max(3, (c.d / max) * 100).toFixed(1)}%"></b><i>${e(c.a)}–${e(c.b)}</i></span>`).join("")}</span>`);
  }
  function theNhom() {
    const d = VN.hinhThuaNhom ? VN.hinhThuaNhom() : null; if (!d) return "";
    const c = cung(d.ds.map((x) => x.n));
    return the("bando", d.ten, "", `<span class="bdh-nhom"><svg viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="15.9155" class="bdh-ray"/>${d.ds.map((x, i) => (c[i].dai ? `<circle cx="21" cy="21" r="15.9155" stroke="${e(x.mau)}" stroke-dasharray="${c[i].dai.toFixed(2)} ${(100 - c[i].dai).toFixed(2)}" stroke-dashoffset="${(25 - c[i].dau).toFixed(2)}"/>` : "")).join("")}</svg>` +
      `<strong>${d.tong.toLocaleString("vi-VN")}<small>thửa</small></strong><span class="bdh-cg">${d.ds.map((x) => `<span><i style="background:${e(x.mau)}"></i>${e(x.ten)}<b>${x.n.toLocaleString("vi-VN")}</b></span>`).join("")}</span></span>`);
  }
  function tam(k) {                                                     // tâm các điểm kết quả; chưa có điểm thì tâm bản đồ
    if (!k.rows.length) { const c = S.map.getCenter(); return [c.lat, c.lng]; }
    return [k.rows.reduce((s, r) => s + r.lat, 0) / k.rows.length, k.rows.reduce((s, r) => s + r.lon, 0) / k.rows.length];
  }
  function theGia(k) {
    const [la, lo] = tam(k), g = VN.giaDatGan ? VN.giaDatGan(la, lo, 500) : null, d = g && g.d;
    if (!d || !d.o) return the("giadat", "Giá đất ở gần nhất", "", trong(d ? `${d.duong}: ${d.ds ? d.ds.length + " đoạn, mở để chọn đoạn" : "mở để xem"}` : "Không có đoạn đường nào trong 500 m."));
    const ds = d.o.map((v, i) => ({ ten: "VT" + (i + 1), v: v || 0, chu: v ? f(v / 1e6, 2) : "–" }));
    return the("giadat", "Giá đất ở gần nhất", "triệu đ/m²", `<span class="bdh-phu" title="${e(d.duong)}">${e(d.duong)} · cách ${f(g.k, 0)} m</span>${thanh(ds, Math.max(...ds.map((x) => x.v)))}`);
  }
  function theTam() {
    const c = S.map.getCenter(), l = S.h.getLon0(); let v = null;
    try { v = VN.wgs84ToVn2000(c.lat, c.lng, 0, l); } catch (_) { v = null; }
    return the("bando", "Tâm bản đồ", `KTT ${String(l).replace(".", ",")}°`, `<span class="bdh-td">${v ? `<span><i>X</i>${f(v[0], 2)}</span><span><i>Y</i>${f(v[1], 2)}</span>` : ""}<span><i>Vĩ</i>${c.lat.toFixed(6)}</span><span><i>Kinh</i>${c.lng.toFixed(6)}</span></span>`, "bdh-tam");
  }
  function ve() {
    if (!S.bat) return;
    const k = S.h.lay(), sl = soLieu(k.rows, k.kin), n = $("bdh-nut");
    n.setAttribute("aria-expanded", String(S.mo));
    n.innerHTML = `<b>${S.mo ? "▾" : "▴"} Số liệu</b><span>${!k.rows.length ? "chưa có điểm" : k.noi && sl.s !== null ? `${f(sl.s, 1)} m² · ${sl.n} điểm · chu vi ${f(sl.dai, 2)} m` : `${sl.n} điểm`}</span>`;
    $("bdh-ds").hidden = !S.mo;
    if (S.mo) $("bdh-ds").innerHTML = theThua(k, sl) + theCanh(k, sl) + theGia(k) + theNhom() + theTam();
  }
  const henVe = () => { clearTimeout(S.hen); S.hen = setTimeout(ve, 60); };
  // đồng hồ, báo ngày áp dụng giá đất mới
  function gio() {
    if (!S.bat) return;
    const d = new Date(), h2 = (v) => String(v).padStart(2, "0");
    $("bdh-ngay").textContent = `${h2(d.getDate())}/${h2(d.getMonth() + 1)}/${d.getFullYear()}`; $("bdh-gio").textContent = `${h2(d.getHours())}:${h2(d.getMinutes())}:${h2(d.getSeconds())}`;
    const c = conNgay(d.getTime()), b = $("bdh-bao"), chu = c > 0 ? `Giá đất NQ 41/2026 áp dụng sau ${c} ngày (01/01/2027)` : "Đang áp dụng giá đất NQ 41/2026";
    b.classList.toggle("da", c <= 0); if (b.lastChild.textContent !== chu) b.lastChild.textContent = chu;
  }
  function bat(v, mo) {
    if (!S.h) return;
    S.bat = v; S.mo = mo; $("bdh-dau").hidden = !v; $("bdh-day").hidden = !v;
    if (v) { gio(); ve(); }
  }
  function init(map, h) {
    S.map = map; S.h = h;
    const dau = document.createElement("header"); dau.id = "bdh-dau"; dau.className = "bdh-dau"; dau.hidden = true;
    dau.innerHTML = `<a href="./" class="bdh-hieu" title="VN2000 ⇄ WGS84 — Bất động sản huyện Hướng Hóa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.700 5v10L12 22l-8.700-5V7zM12 7.500v9M7.800 9.800l8.400 4.400M16.200 9.800l-8.400 4.400"/></svg><span><b>VN2000 ⇄ WGS84</b><small>BĐS huyện Hướng Hóa</small></span></a>
      <button type="button" id="bdh-bao" class="bdh-bao" title="Mở mục Giá đất"><i></i><span></span></button><div class="bdh-gio"><small id="bdh-ngay"></small><b id="bdh-gio"></b></div>`;
    const day = document.createElement("section"); day.id = "bdh-day"; day.className = "bdh-day"; day.hidden = true; day.setAttribute("aria-label", "Số liệu");
    day.innerHTML = `<button type="button" id="bdh-nut" class="bdh-nut" title="Mở / thu gọn dải số liệu"></button><div id="bdh-ds" class="bdh-ds"></div>`;
    document.body.append(dau, day);
    for (const b of document.querySelectorAll("#ray .ray-nut")) b.querySelector(".ray-ico").insertAdjacentHTML("afterend", `<span class="ray-net" aria-hidden="true">${VN.vongIco(b.dataset.nhom || "hd")}</span>`);
    $("bdh-nut").addEventListener("click", () => h.doiMo(!S.mo));
    $("bdh-bao").addEventListener("click", () => VN.moMuc("giadat"));
    $("bdh-ds").addEventListener("click", (ev) => { const b = ev.target.closest("[data-bdh]"); if (b) VN.moMuc(b.dataset.bdh); });
    // lăn chuột trên thanh mục, dải thẻ → cuộn ngang
    for (const el of [$("ray"), $("bdh-ds")]) el.addEventListener("wheel", (ev) => { if (S.bat && !ev.ctrlKey && Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft += ev.deltaY; ev.preventDefault(); } }, { passive: false });
    map.on("moveend", henVe);
    if ($("lon0")) $("lon0").addEventListener("change", henVe);
    setInterval(gio, 1000);
  }
  VN.bdh = { init, bat, ve: henVe };
})(typeof window !== "undefined" ? window : globalThis);
