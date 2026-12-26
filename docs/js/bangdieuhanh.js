/*
 * Kiểu xem "Bảng điều hành" (bocuc.js: M().ray = "bdh"): thanh trên (tên ứng dụng, các mục, báo hiệu lực giá đất, đồng hồ),
 * bản đồ ở giữa, bảng điều khiển bên phải; bấm một thửa đất thì hiện dải thông tin thửa ở dưới.
 *  · Ý bố cục tham khảo mẫu bảng điều hành giao thông chủ ứng dụng chọn trên Pinterest; hình, biểu tượng, mã tự viết.
 *  · Các mục vẫn là nút của #ray (khungtrai.js), ở đây chỉ thêm biểu tượng nét của vong.js và xếp ngang.
 *  · Dải thông tin (#bdh-day) chỉ có khi đang bấm một thửa: thửa trong hình thửa (hinhthua.js gọi moThua) hoặc thửa vừa chuyển đổi
 *    (vùng xanh). Chỉ hiện số có thật: VBDLIS, bảng Excel người dùng nhập, Trợ lý hồ sơ, giá đất NQ 41/2026, quy hoạch tại điểm bấm.
 *  · Mục Kết quả: cả khung Kết quả (#results-card) dời xuống dải này, chia thành các ô xếp ngang (toạ độ, nối điểm, diện tích, thuộc thửa,
 *    giá đất); chính các phần tử cũ được chuyển chỗ nên nút, ô chọn chạy như trước. Rời mục hoặc đổi kiểu xem → trả về khung cũ.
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
  // số ngày (theo lịch giờ Việt Nam) còn lại tới 01/01/2027; ≤ 0 = đã áp dụng
  const conNgay = (now = Date.now()) => Math.floor(Date.UTC(2027, 0, 1) / 864e5) - Math.floor((now + 7 * 36e5) / 864e5);
  Object.assign(VN, { bdhSoLieu: soLieu, bdhConNgay: conNgay });
  if (typeof document === "undefined") return;

  const $ = (id) => document.getElementById(id), S = { map: null, h: null, bat: false, hen: 0, thua: null, pop: null, kq: false, goc: [] };
  const e = (s) => S.h.escapeHtml(String(s)), f = (v, n) => S.h.fmt(v, n), tr = (v) => (v ? f(v / 1e6, 2) : "–");
  // một thẻ: tên + nội dung; dòng "nhãn: giá trị", bỏ dòng trống
  const the = (ten, phu, noi, lop) => `<section class="bdh-the ${lop || ""}"><h3>${e(ten)}${phu ? `<small>${e(phu)}</small>` : ""}</h3><div class="bdh-noi">${noi}</div></section>`;
  const dong = (ds) => { const c = ds.filter(([, v]) => v !== "" && v != null); return c.length ? `<dl>${c.map(([n, v, l]) => `<div${l ? ` class="${l}"` : ""}><dt>${e(n)}</dt><dd>${e(v)}</dd></div>`).join("")}</dl>` : ""; };
  const trong = (chu) => `<p class="bdh-trong">${e(chu)}</p>`;
  const lon = (v, n) => `<p class="bdh-lon">${f(v, n)}<small>m²</small></p>`;

  function theGia(lat, lon1) {
    const g = VN.giaDatGan ? VN.giaDatGan(lat, lon1, 500) : null, d = g && g.d;
    if (!d) return the("Giá đất ở gần nhất", "", trong("Không có đoạn đường nào có giá trong 500 m quanh thửa."));
    const ten = `<p class="bdh-duong"><b>${e(d.duong || "?")}</b> cách ${f(g.k, 0)} m`;
    if (d.ds) {                                                         // chỉ biết tên đường, chưa rõ đoạn → nêu khoảng giá
      const v = d.ds.map((x) => x.o[0]).filter(Boolean), a = Math.min(...v), b = Math.max(...v);
      return the("Giá đất ở gần nhất", "triệu đ/m²", `${ten}, chưa rõ đoạn</p>` + dong([["VT1", v.length ? (a === b ? tr(a) : `${tr(a)} – ${tr(b)} (${d.ds.length} đoạn)`) : ""]]) + `<button type="button" class="bdh-lk" data-bdh="gia">Mở Dò giá đất</button>`);
    }
    const max = Math.max(...d.o.map((x) => x || 0)) || 1, so = VN.giaDatSo ? VN.giaDatSo(d) : -1, cho = conNgay() > 0;
    return the("Giá đất ở gần nhất", "triệu đ/m²", `${ten}</p>` + (d.tu || d.den ? `<p class="bdh-doan" title="${e([d.tu, d.den].filter(Boolean).join(" → "))}">${e([d.tu, d.den].filter(Boolean).join(" → "))}</p>` : "") +
      `<div class="bdh-gia">${d.o.map((v, i) => `<span><i>VT${i + 1}</i><b>${tr(v)}</b><u style="width:${(((v || 0) / max) * 100).toFixed(0)}%"></u></span>`).join("")}</div>` +
      `<p class="bdh-trong">${cho ? `Từ 01/01/2027${d.g12 ? ` · hiện hành VT1 ${tr(d.g12)}` : ""}` : "Theo NQ 41/2026"}${d.cl && d.cl !== "tot" ? " · vị trí đoạn cần xem lại" : ""}</p>` +
      (so >= 0 ? `<button type="button" class="bdh-lk" data-gt-mo="${so}">Xem đoạn đường</button> <button type="button" class="bdh-lk" data-gt-tinh="${so}">Tính giá thửa</button>` : ""), "bdh-the-gia");
  }
  const td = (d) => [["X", f(d.x[0], 2)], ["Y", f(d.x[1], 2)], ["Vĩ độ", d.lat.toFixed(6)], ["Kinh độ", d.lon.toFixed(6)]];
  // thửa trong hình thửa (dữ liệu: hinhthua.js tomTat)
  function noiThua(d, bam) {                                 // bam: thửa mở từ MicroStation → ghi đúng toạ độ chỗ bấm, không phải tâm thửa
    const gcn = dong([["Số phát hành", d.gcn], ["Số vào sổ", d.vaoSo], ["Ngày vào sổ", d.ngayVaoSo], ["Đăng ký", d.dangKy], ["Tờ / thửa", d.toGcn || d.thuaGcn ? `${d.toGcn || "?"} / ${d.thuaGcn || "?"}` : ""], ["Diện tích", d.dtGcn && isFinite(d.dtGcn) ? f(Number(d.dtGcn), 1) + " m²" : d.dtGcn], ["Mục đích", d.mucDichGcn], ["Nguồn gốc", d.nguonGoc]]);
    return the("Thửa đất", "VBDLIS", (d.dt ? lon(d.dt, 1) : "") + dong([["Nhóm", d.nhom ? d.nhom.gt : "", "bdh-hep"], ["Xã", d.xa.replace(/^xã /, ""), "bdh-hep"], ["Loại đất", d.mucDich], ["Chu vi", f(d.chuVi, 1) + " m"], ["Quy hoạch", d.qh.replace(/ — QHSDĐ.*$/, "")]]), "bdh-the-dt") +
      the("Chủ sử dụng", d.loaiChu, (d.chu ? `<p class="bdh-chu">${e(d.chu)}</p>` : trong("Chưa có tên chủ trong dữ liệu đã nạp.")) +
        dong([["Địa chỉ", d.diaChi], ["Hồ sơ", d.tl ? [`${d.tl.n} hồ sơ`, d.tl.sbn, d.tl.tienDo].filter(Boolean).join(" · ") : ""], ["Còn thiếu", d.thieu, "bdh-thieu"]])) +
      the("Giấy chứng nhận", "", gcn || trong(d.coN1 ? "Thửa này không có trong Excel nhóm 1." : "Chưa nhập Excel nhóm 1."), "bdh-the-gcn") +
      theGia(d.lat, d.lon) + (bam ? the("Điểm vừa bấm", bam.ktt, dong(td({ x: [bam.x, bam.y], lat: bam.lat, lon: bam.lon })) + `<p class="muted">Tâm thửa cách chỗ bấm ${f(VN.geodesicDistance(d.lat, d.lon, bam.lat, bam.lon), 0)} m</p>`, "bdh-the-td") : "") +
      (bam ? "" : the("Tâm thửa", d.kt ? `KTT ${String(d.kt).replace(".", ",")}°` : "", dong(td(d)), "bdh-the-td"));
  }
  // thửa vừa chuyển đổi (vùng xanh nối các điểm của bảng Kết quả)
  function noiKq() {
    const k = S.h.lay(), sl = soLieu(k.rows, k.kin), n = k.rows.length, tb = (c) => k.rows.reduce((s, r) => s + r[c], 0) / n, max = Math.max(...sl.canh.map((c) => c.d)) || 1, ds = sl.canh.slice(0, 12);
    return the("Diện tích", "VN-2000", lon(sl.s, 1) + dong([["Hecta", f(sl.s / 10000, 4)], ["Chu vi", f(sl.dai, 2) + " m"], ["Số điểm", String(n)]]), "bdh-the-dt") +
      the("Chiều dài cạnh", sl.canh.length > 12 ? `12/${sl.canh.length} cạnh, m` : "m", `<div class="bdh-cot-ds">${ds.map((c) => `<span class="bdh-cot" title="${e(c.a)} – ${e(c.b)}: ${f(c.d, 2)} m"><em>${f(c.d, ds.length > 6 ? 0 : 1)}</em><b style="height:${Math.max(3, (c.d / max) * 100).toFixed(1)}%"></b><i>${e(c.a)}–${e(c.b)}</i></span>`).join("")}</div>`, "bdh-the-canh") +
      theGia(tb("lat"), tb("lon")) + the("Tâm thửa", `KTT ${String(S.h.getLon0()).replace(".", ",")}°`, dong(td({ x: [tb("x"), tb("y")], lat: tb("lat"), lon: tb("lon") })), "bdh-the-td");
  }
  function ve() {
    const t = S.thua; if (!S.bat || !t) return;
    const d = t.d, k = S.h.lay();
    if (!d && !(k.noi && k.kin && k.rows.length >= 3)) { dongThua(); return; }
    $("bdh-dau-thua").innerHTML = d
      ? `<b>Tờ ${e(d.to || "?")} · Thửa ${e(d.so || "?")}</b>${d.nhom ? `<span class="ht-the" style="background:${e(d.nhom.mau)}">${e(d.nhom.gt)}</span>` : ""}<span class="bdh-xa">${e(d.xa)}</span>` +
        (d.khac.length ? `<span class="bdh-chong">⚠ Chồng lấn: ${d.khac.slice(0, 3).map((x) => `<button type="button" class="bdh-lk" data-bdh-thua="${x.i}">${e(x.ten)}</button>`).join(", ")}${d.khac.length > 3 ? ` và ${d.khac.length - 3} thửa` : ""}</span>` : "")
      : `<b>Thửa vừa chuyển đổi</b><span class="bdh-xa">${k.rows.length} điểm, nối theo khung Kết quả</span>`;
    $("bdh-lam").innerHTML = (d ? `<button type="button" data-bdh="du" title="Mở mọi thông tin của thửa ở bảng bên cạnh">Đầy đủ</button><a href="${e(d.link)}" target="_blank" rel="noopener" title="Mở Google Maps chỉ đường tới tâm thửa">Chỉ đường</a><button type="button" data-bdh="chia" title="Gửi vị trí thửa (Zalo, tin nhắn…)">Chia sẻ</button>`
      : `<button type="button" data-bdh="kq">Bảng kết quả</button>`) + `<button type="button" data-bdh="dong" class="bdh-x" title="Đóng thông tin thửa" aria-label="Đóng thông tin thửa">✕</button>`;
    $("bdh-ds").innerHTML = d ? noiThua(d, VN.msDiemBam && VN.msDiemBam(t.ll)) : noiKq();
  }
  // mở / đóng dải làm phần bản đồ cao thấp đi → giữ chỗ đang bấm đứng yên trên màn hình, chỉ dời khi bị dải che
  function xep(ll) {
    const m = S.map, a = ll && m.project(ll);
    S.h.xep();
    if (!a) return;
    m.resize(); const b = m.project(ll); if (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 0.5) m.panBy([b.x - a.x, b.y - a.y], { duration: 0 });
    if (S.thua && VN.khungNhin && !VN.khungNhin(m).contains(ll)) m.easeTo({ center: ll, duration: 400 });
  }
  function moThua(d, ll, lam) {
    const cu = !!S.thua; clearTimeout(S.dongSau); S.thua = { d, ll, lam }; S.pop = null;
    if (!cu || $("bdh-day").hidden) xep(ll); ve(); $("bdh-ds").scrollLeft = 0;
  }
  // đóng sau một nhịp: bấm sang thửa khác thì ô cũ đóng rồi ô mới mở ngay, dải không nhấp nháy
  function dongThua(pop) {
    if (pop && pop !== S.pop) return;
    clearTimeout(S.dongSau); S.dongSau = setTimeout(() => { if (!S.thua) return; const ll = S.map.getCenter(); S.thua = null; S.pop = null; xep([ll.lng, ll.lat]); }, 0);
  }
  function bamBanDo(ev) {
    if (!S.bat || VN.dangGhim || VN.dangVe) return;
    const co = S.map.getLayer("parcel-fill") && S.map.queryRenderedFeatures(ev.point, { layers: ["parcel-fill"] }).length;
    if (co && !S.kq && !(VN.hinhThuaTaiDiem && VN.hinhThuaTaiDiem(ev.point))) { if (!S.thua || S.thua.d) moThua(null, [ev.lngLat.lng, ev.lngLat.lat], {}); }
    else if (S.thua && !S.thua.d) dongThua();
  }
  // ---- mục Kết quả ở dải dưới
  const oKq = (ten, lop, nhac) => `<section class="bdh-the ${lop}"><h3>${ten}</h3><div class="bdh-noi">${nhac ? `<p class="bdh-trong bdh-nhac">${nhac}</p>` : ""}</div></section>`;
  // moi: vừa có kết quả mới → sau khi dải mở, phóng lại vừa các điểm (đổi khung bản đồ làm mất lần phóng của app.js)
  function moKq(v, moi) {
    const the = $("results-card"), o = $("bdh-kq"); if (v === S.kq || !the || !o) return;
    S.kq = v;
    if (v) {
      if (S.thua) boThua();
      S.goc = [...the.children];
      const dau = $("bdh-kq-dau"), dat = (lop, ds) => { const n = o.querySelector(lop + " .bdh-noi"); for (const x of ds) if (x) n.append(x); }, cha = (id) => S.goc.find((x) => x.contains($(id)));
      dau.prepend(cha("count"), cha("xuat-khung"));
      dat(".bdh-kq-bang", [cha("table")]); dat(".bdh-kq-noi", [cha("join"), the.querySelector(".nd-hop")]);
      dat(".bdh-kq-do", [$("area"), $("tuyen-hop"), $("circles")]); dat(".bdh-kq-thua", [$("td-gan"), $("qh-info"), $("tinh-moi")]); dat(".bdh-kq-gia", [$("gd-gan")]);
    } else for (const x of S.goc) the.append(x);
    document.documentElement.classList.toggle("bdh-co-kq", v);
    S.h.xep();
    if (v && moi) phong();
  }
  function phong() {
    clearTimeout(S.henPhong); S.henPhong = setTimeout(() => {
      const k = S.h.lay().tat; if (!S.kq || !k.length) return;
      const b = new root.maplibregl.LngLatBounds(); k.forEach((r) => b.extend([r.lon, r.lat]));
      S.map.fitBounds(b, { padding: 50, maxZoom: 19, duration: 500 });
    }, 380);
  }
  function boThua() { const t = S.thua; if (!t) return; if (t.lam.dong) t.lam.dong(); clearTimeout(S.dongSau); S.thua = null; S.pop = null; S.h.xep(); }
  const henVe = () => { clearTimeout(S.hen); S.hen = setTimeout(ve, 60); };
  // đồng hồ, báo ngày áp dụng giá đất mới
  function gio() {
    if (!S.bat) return;
    const d = new Date(), h2 = (v) => String(v).padStart(2, "0");
    $("bdh-ngay").textContent = `${h2(d.getDate())}/${h2(d.getMonth() + 1)}/${d.getFullYear()}`; $("bdh-gio").textContent = `${h2(d.getHours())}:${h2(d.getMinutes())}:${h2(d.getSeconds())}`;
    const c = conNgay(d.getTime()), b = $("bdh-bao"), chu = c > 0 ? `Giá đất NQ 41/2026 áp dụng sau ${c} ngày (01/01/2027)` : "Đang áp dụng giá đất NQ 41/2026";
    b.classList.toggle("da", c <= 0); if (b.lastChild.textContent !== chu) b.lastChild.textContent = chu;
  }
  function bat(v) {
    if (!S.h) return;
    if (!v && S.thua) { const l = S.thua.lam; S.thua = null; if (l.dong) l.dong(); }
    const doi = S.bat !== v; S.bat = v;
    if (doi && VN.ttDongBoKq) setTimeout(VN.ttDongBoKq, 0);
    $("bdh-dau").hidden = !v; $("bdh-day").hidden = !v || !(S.thua || S.kq);
    $("bdh-day").classList.toggle("kq", S.kq && !S.thua);
    if (v) { gio(); ve(); }
  }
  function init(map, h) {
    S.map = map; S.h = h;
    const dau = document.createElement("header"); dau.id = "bdh-dau"; dau.className = "bdh-dau"; dau.hidden = true;
    dau.innerHTML = `<a href="./" class="bdh-hieu" title="VN2000 ⇄ WGS84 — Bất động sản huyện Hướng Hóa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.700 5v10L12 22l-8.700-5V7zM12 7.500v9M7.800 9.800l8.400 4.400M16.200 9.800l-8.400 4.400"/></svg><span><b>VN2000 ⇄ WGS84</b><small>BĐS huyện Hướng Hóa</small></span></a>
      <button type="button" id="bdh-bao" class="bdh-bao" title="Mở mục Giá đất"><i></i><span></span></button><div class="bdh-gio"><small id="bdh-ngay"></small><b id="bdh-gio"></b></div>`;
    const day = document.createElement("section"); day.id = "bdh-day"; day.className = "bdh-day"; day.hidden = true; day.setAttribute("aria-label", "Thông tin thửa đất");
    day.innerHTML = `<div class="bdh-tieu"><div id="bdh-dau-thua" class="bdh-dau-thua" aria-live="polite"></div><div id="bdh-lam" class="bdh-lam"></div></div><div id="bdh-ds" class="bdh-ds"></div>
      <div id="bdh-kq-dau" class="bdh-kq-dau"><button type="button" id="bdh-kq-dong" class="btn small" title="Đóng dải kết quả (bấm lại mục Kết quả để mở)" aria-label="Đóng dải kết quả">✕</button></div>
      <div id="bdh-kq" class="bdh-ds bdh-kq">${oKq("Toạ độ", "bdh-kq-bang")}${oKq("Nối điểm, đo cạnh", "bdh-kq-noi")}${oKq("Diện tích, khoảng cách", "bdh-kq-do", "Bật <b>Nối điểm</b> để tính diện tích, <b>Khoảng cách theo tuyến</b> để đo từ điểm này đến điểm kia.")}${oKq("Thuộc thửa, xã, tỉnh", "bdh-kq-thua")}${oKq("Giá đất quanh thửa", "bdh-kq-gia")}</div>`;
    document.body.append(dau, day);
    for (const b of document.querySelectorAll("#ray .ray-nut")) b.querySelector(".ray-ico").insertAdjacentHTML("afterend", `<span class="ray-net" aria-hidden="true">${VN.vongIco(b.dataset.nhom || "hd")}</span>`);
    $("bdh-bao").addEventListener("click", () => VN.moMuc("giadat"));
    day.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-bdh],[data-bdh-thua]"), l = S.thua && S.thua.lam; if (!b || !l) return;
      if (b.dataset.bdhThua) l.mo(Number(b.dataset.bdhThua));
      else ({ dong: () => (l.dong ? l.dong() : dongThua()), chia: () => l.chiaSe(), du: () => VN.ttMoDu(), kq: () => VN.moMuc("ketqua"), gia: () => VN.moMuc("giadat") })[b.dataset.bdh]();
    });
    $("bdh-kq-dong").addEventListener("click", () => VN.ttKq(false));
    map.on("click", bamBanDo);
    if (map.on) for (const [k, c] of [["mouseenter", "pointer"], ["mouseleave", ""]]) map.on(k, "parcel-fill", () => { if (S.bat && !VN.dangVe) map.getCanvas().style.cursor = c; });
    // lăn chuột trên thanh mục, dải thẻ → cuộn ngang
    for (const el of [$("ray"), $("bdh-ds"), $("bdh-kq")]) el.addEventListener("wheel", (ev) => { if (S.bat && !ev.ctrlKey && !ev.target.closest(".bdh-noi") && Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft += ev.deltaY; ev.preventDefault(); } }, { passive: false });
    setInterval(gio, 1000);
  }
  VN.bdh = { init, bat, ve: henVe, moThua, dongThua, gan: (p) => { S.pop = p; }, coThua: () => !!S.thua, boThua, moKq, phong, kqMo: () => S.kq, dangBat: () => S.bat };
})(typeof window !== "undefined" ? window : globalThis);
