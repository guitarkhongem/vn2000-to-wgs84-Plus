/*
 * Cột trái (bảng điều khiển) gánh mọi thông tin của bản đồ — để trên điện thoại các khung không choán chỗ bản đồ:
 *  · Ô thông tin khi bấm trên bản đồ (maplibregl.Popup của mọi module: thửa đất, điểm kết quả, giá đất, quy hoạch,
 *    lớp từ file, ảnh chụp, Trợ lý…) hiện ở khung "📌 Thông tin" đầu cột trái thay vì đè lên bản đồ; trên bản đồ chỉ
 *    còn vòng đánh dấu vị trí đang xem. "Vị trí của tôi" và khung "Lớp bản đồ" nằm sẵn trong cột trái (index.html).
 *  · Nút trên bản đồ ẩn / hiện cả cột trái (vẫn kéo rộng hẹp bằng thanh chia); cột đang ẩn mà có thông tin mới → tự kéo ra.
 *  · Thanh biểu tượng (#ray): mỗi nút mở một mục (Bản đồ, Chuyển đổi, Kết quả, Mốc, Lộ trình, Vẽ hình, Lớp file…) —
 *    cột trái chỉ hiện các thẻ của mục đó (thẻ có data-nhom); bấm lại nút đang mở → đóng cột (bản đồ rộng hết).
 *    Cột kéo rộng hẹp bằng thanh chia (điện thoại: kéo đổi chiều cao bản đồ); thanh biểu tượng nằm dưới đáy màn hình.
 *  · Thu gọn phần đầu (logo, tên, cỡ chữ) còn một dòng.
 * Chỉ đổi chỗ hiển thị — nội dung, nút bấm trong từng ô do module gốc dựng như cũ.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  const $ = (id) => document.getElementById(id);
  const K = { map: null, h: null, hien: null, moc: null };
  const hep = () => root.matchMedia && root.matchMedia("(max-width: 820px)").matches;

  // =================================================================== ô thông tin: maplibregl.Popup → khung ở cột trái
  function chanPopup() {
    const ml = root.maplibregl;
    if (!ml || !ml.Popup || ml.Popup.prototype.__vnCotTrai) return;
    const P = ml.Popup.prototype, goc = { addTo: P.addTo, getElement: P.getElement };
    P.__vnCotTrai = true;
    P.addTo = function (map) {
      const noi = typeof document !== "undefined" && $("tt-noi");
      if (!noi || typeof this.on !== "function" || typeof this.fire !== "function" || typeof this.remove !== "function") return goc.addTo.call(this, map);
      if (this._map) this.remove();
      if (!this._content) this.setDOMContent(document.createTextNode(""));   // module đặt nội dung sau addTo
      if (!this._content) return goc.addTo.call(this, map);                 // Popup lạ (bản đồ giả lập khi kiểm thử)
      this._update = () => {};                         // không dựng khung nổi trên bản đồ
      this._map = map;
      // giữ hành vi gốc: bấm chỗ khác trên bản đồ thì đóng (closeOnClick mặc định), map bị gỡ thì đóng
      if (this.options.closeOnClick) map.on("click", this._onClose);
      if (this.options.closeOnMove) map.on("move", this._onClose);
      map.on("remove", this.remove);
      if (!this.__vnNghe) { this.__vnNghe = true; this.on("close", () => dongNeuLa(this)); }
      if (K.hien && K.hien !== this) K.hien.remove();      // mỗi lúc chỉ một ô (như trên bản đồ trước đây)
      K.hien = this;
      // vỏ riêng cho từng ô: module gắn sự kiện vào getElement() không bị dồn sang ô sau
      const vo = document.createElement("div");
      vo.className = "tt-pop";
      vo.appendChild(this._content);
      noi.replaceChildren(vo);
      this.__vnVo = vo;
      moThe(this, map);
      this.fire("open");
      return this;
    };
    P.getElement = function () { return this.__vnVo && this._map ? this.__vnVo : goc.getElement.call(this); };
  }
  chanPopup();

  function dongNeuLa(p) {
    if (K.hien !== p) return;
    K.hien = null;
    $("tt-noi").replaceChildren();
    $("tt-the").hidden = true;
    boMoc(); capNhatVung();
  }
  function lngLatCua(p) { try { return p.getLngLat(); } catch (_) { return null; } }
  function datMoc(map, ll) {
    if (!ll || !root.maplibregl) { boMoc(); return; }
    if (!K.moc) {
      const el = document.createElement("div");
      el.className = "tt-moc"; el.setAttribute("aria-hidden", "true");
      K.moc = new root.maplibregl.Marker({ element: el }).setLngLat(ll).addTo(map);
    } else K.moc.setLngLat(ll);
  }
  function boMoc() { if (K.moc) { K.moc.remove(); K.moc = null; } }
  function moThe(p, map) {
    const the = $("tt-the");
    // ô "lặng" (thông tin đã hiện ở dải dưới bản đồ — bangdieuhanh.js): không kéo bảng ra, chỉ đánh dấu vị trí; VN.ttMoDu() mới hiện đầy đủ
    if (p.vnLang) { the.hidden = true; capNhatVung(); datMoc(map, lngLatCua(p)); return; }
    the.hidden = false; capNhatVung();
    const ll = lngLatCua(p);
    datMoc(map, ll);
    const daAn = cotAn();
    if (daAn) datCot(true, false);                     // cột đang ẩn → tự kéo ra (không đổi lựa chọn đã nhớ)
    hienRo(the, map, ll, daAn);
  }
  // cho khung vừa hiện nằm trong tầm mắt; vị trí đang xem còn trong bản đồ sau khi bản đồ co lại
  function hienRo(el, map, ll, vuaMo) {
    if (document.documentElement.dataset.noi) el.scrollIntoView({ behavior: "smooth", block: "nearest" });   // bảng nổi (bocuc.js)
    else if (hep()) {
      const r = el.getBoundingClientRect(), vh = root.innerHeight;
      if (r.top > vh - 80 || r.bottom < 0) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }                                                  // máy tính: #tt-vung dính ở đầu cột trái (CSS sticky)
    if (ll && map && vuaMo) setTimeout(() => { try { if (!(VN.khungNhin ? VN.khungNhin(map) : map.getBounds()).contains(ll)) map.easeTo({ center: ll, duration: 400 }); } catch (_) { /* bản đồ giả lập */ } }, 380);
  }
  function capNhatVung() {
    const v = $("tt-vung"); if (!v) return;
    v.hidden = $("tt-the").hidden && $("geo-info").hidden;
    // mục Kết quả đang ở dải dưới: bảng chỉ mở để xem thông tin, đóng thông tin thì bảng thu lại
    if (v.hidden && kqMo()) setTimeout(() => { if (v.hidden && kqMo() && !cotAn()) datCot(false, false); }, 0);
  }

  // =================================================================== ẩn / hiện cột trái
  const layout = () => document.querySelector(".layout");
  const cotAn = () => { const l = layout(); return !!l && l.classList.contains("an-cot"); };
  function nhanNut() {
    const nut = $("cot-nut"); if (!nut) return;
    const an = cotAn();
    nut.setAttribute("aria-expanded", String(!an));
    nut.classList.toggle("dang-an", an);
    nut.querySelector(".cot-ico").textContent = an ? "☰" : hep() ? "⤢" : "◀";
    nut.querySelector(".cot-chu").textContent = an ? "Bảng điều khiển" : hep() ? "Toàn bản đồ" : "Ẩn bảng";
    nut.title = an ? "Hiện bảng điều khiển" : "Ẩn bảng điều khiển — bản đồ rộng hết màn hình";
  }
  function datCot(hien, luu) {
    const l = layout(); if (!l) return;
    l.classList.add("dang-truot");
    l.classList.toggle("an-cot", !hien);
    if (luu !== false && K.h) K.h.store.set("anCot", hien ? "0" : "1");
    nhanNut(); veRay();
    const doi = () => { try { K.map.resize(); } catch (_) { /* chưa có bản đồ */ } };
    requestAnimationFrame(doi);
    setTimeout(() => { l.classList.remove("dang-truot"); doi(); }, 320);
  }

  // =================================================================== thanh biểu tượng: các mục của bảng điều khiển
  // Bảng điều hành (bangdieuhanh.js): mục Kết quả nằm ở dải dưới bản đồ, bảng bên cạnh thu lại. moi: vừa có kết quả mới
  const kqMo = () => !!(VN.bdh && VN.bdh.kqMo());
  function dongBoKq(moi) {
    if (!VN.bdh || !$("results-card")) return;
    const v = VN.bdh.dangBat() && K.nhom === "ketqua" && !$("results-card").hidden && !K.kqDong;
    if (v === kqMo()) return;
    if (!v && !K.kqDong) datCot(K.h.store.get("anCot", "0") !== "1", false);       // rời mục / đổi kiểu xem / hết kết quả → bảng về như đã nhớ
    VN.bdh.moKq(v, moi);
    if (v && $("tt-vung").hidden) datCot(false, false);
    veRay();
  }
  const nutRay = (n) => document.querySelector(`#ray .ray-nut[data-nhom="${n}"]`);
  const dsNutRay = () => [...document.querySelectorAll("#ray .ray-nut[data-nhom]")];
  function veRay() {
    const an = cotAn();
    for (const b of dsNutRay()) b.setAttribute("aria-pressed", String(b.dataset.nhom === K.nhom && (!an || (K.nhom === "ketqua" && kqMo()))));
  }
  function chonNhom(n, luu) {
    const b = nutRay(n);
    if (!b || b.hidden) n = "nhap";
    if (n !== "ketqua") K.kqDong = false;
    K.nhom = n;
    for (const el of document.querySelectorAll("#panel [data-nhom]")) el.classList.toggle("nhom-an", el.dataset.nhom !== n);
    const nb = nutRay(n);
    if (nb && $("ngan-ten")) {
      $("ngan-ten").textContent = nb.dataset.ten || nb.textContent.trim();
      $("ngan-ico").textContent = (nb.querySelector(".ray-ico") || {}).textContent || "";
    }
    if (luu !== false && K.h) K.h.store.set("nhom", n);
    const p = $("panel"); if (p) p.scrollTop = 0;
    veRay(); trong(); dongBoKq(false);
  }
  // mục chưa có gì để hiện (vd Kết quả khi chưa chuyển đổi) → dòng nhắc
  const NHAC = { ketqua: "Chưa có kết quả — mở mục 🧭 Chuyển đổi, dán toạ độ rồi bấm Chuyển đổi." };
  function trong() {
    const e = $("ngan-trong"); if (!e) return;
    const co = [...document.querySelectorAll(`#panel [data-nhom="${K.nhom}"]`)].some((t) => !t.hidden);
    e.hidden = co; if (!co) e.textContent = NHAC[K.nhom] || "Mục này chưa có nội dung.";
  }
  // bấm nút trên thanh: mở mục đó; bấm lại mục đang mở → đóng cột
  function bamNhom(n) {
    if (n === "ketqua" && VN.bdh && VN.bdh.dangBat() && !$("results-card").hidden) {
      if (kqMo() && VN.bdh.coThua()) VN.bdh.boThua(); else { K.kqDong = kqMo(); if (K.nhom !== n) chonNhom(n); else dongBoKq(false); }
      return;
    }
    if (n === K.nhom && !cotAn()) { datCot(false); return; }
    chonNhom(n);
    if (cotAn()) datCot(true);
    if (hep() && !document.documentElement.dataset.noi) { const p = $("panel"); if (p) setTimeout(() => p.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }
  }
  // nút của mục có thẻ đang ẩn hết (vd Giá đất chưa bật, Strava không phải chủ ứng dụng) → ẩn nút; data-luon → làm mờ
  function dongBoNut() {
    for (const b of dsNutRay()) {
      const the = [...document.querySelectorAll(`#panel [data-nhom="${b.dataset.nhom}"]`)];
      const co = the.some((t) => !t.hidden);
      if (b.hasAttribute("data-luon")) b.classList.toggle("ray-mo", !co);
      else b.hidden = !co;
    }
    if (K.nhom && nutRay(K.nhom) && nutRay(K.nhom).hidden) chonNhom("nhap", false);
    trong(); dongBoKq(true);
  }
  function dem(b, so) {
    const e = b && b.querySelector(".ray-so"); if (!e) return;
    e.hidden = !so; e.textContent = so > 999 ? "999+" : String(so || "");
  }
  function initRay(helpers) {
    const ray = $("ray"); if (!ray) return;
    // hộp thoại nằm trong cột trái → chuyển ra ngoài để vẫn mở được khi cột đang đóng
    for (const d of document.querySelectorAll("#panel > dialog")) document.body.appendChild(d);
    ray.addEventListener("click", (ev) => { const b = ev.target.closest(".ray-nut[data-nhom]"); if (b) bamNhom(b.dataset.nhom); });
    if ($("ngan-dong")) $("ngan-dong").addEventListener("click", () => datCot(false));
    const mo = new MutationObserver(dongBoNut);
    for (const t of document.querySelectorAll("#panel [data-nhom]")) mo.observe(t, { attributes: true, attributeFilter: ["hidden"] });
    dongBoNut();
    chonNhom(helpers.store.get("nhom", "nhap"), false);
    // số trên nút: số điểm kết quả, số lớp từ file
    const nKq = () => { const m = /(\d+)/.exec(($("count") || {}).textContent || ""); return m ? Number(m[1]) : 0; };
    let vuaChuyen = false;
    // chỉ khi người dùng bấm thật (lúc mở trang app.js tự bấm Chuyển đổi để chạy lại dữ liệu cũ → giữ mục đã nhớ)
    const danhDau = (e) => { if (e && e.isTrusted === false) return; vuaChuyen = true; setTimeout(() => { vuaChuyen = false; }, 4000); };
    for (const id of ["convert", "ocr-ok"]) if ($(id)) $(id).addEventListener("click", danhDau, true);
    if ($("file")) $("file").addEventListener("change", danhDau, true);
    if ($("coords")) $("coords").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) danhDau(); }, true);
    if ($("count")) new MutationObserver(() => {
      dem(nutRay("ketqua"), nKq());
      // vừa bấm Chuyển đổi khi đang ở mục Chuyển đổi → mở mục Kết quả
      if (vuaChuyen && K.nhom === "nhap" && $("results-card") && !$("results-card").hidden) { vuaChuyen = false; K.kqDong = false; chonNhom("ketqua"); if (kqMo()) { VN.bdh.phong(); } }
    }).observe($("count"), { childList: true, characterData: true, subtree: true });
    dem(nutRay("ketqua"), nKq());
    // kéo thả file vào bản đồ → mở mục Lớp file (danh sách lớp, màu, level)
    if (K.map) K.map.getContainer().addEventListener("drop", (e) => { if (e.dataTransfer && e.dataTransfer.files.length) chonNhom("file"); });
    const ds = $("lf-ds");
    if (ds) { const d = () => dem(nutRay("file"), ds.querySelectorAll(":scope > li[data-id]").length); new MutationObserver(d).observe(ds, { childList: true }); d(); }
  }

  // =================================================================== thu gọn phần đầu
  function datDau(gon, luu) {
    const panel = $("panel"), nut = $("dau-nut"); if (!panel || !nut) return;
    panel.classList.toggle("dau-gon", gon);
    nut.setAttribute("aria-expanded", String(!gon));
    nut.textContent = gon ? "⌄" : "⌃";
    nut.title = gon ? "Mở rộng phần đầu (tên ứng dụng, cỡ chữ)" : "Thu gọn phần đầu (tên ứng dụng, cỡ chữ)";
    nut.setAttribute("aria-label", nut.title);
    if (luu !== false && K.h) K.h.store.set("dauGon", gon ? "1" : "0");
  }

  function init(map, helpers) {
    K.map = map; K.h = helpers;
    if (!$("tt-the")) return;
    $("tt-dong").addEventListener("click", () => { if (K.hien) K.hien.remove(); });
    $("tt-toi").addEventListener("click", () => {
      const ll = K.hien && lngLatCua(K.hien);
      if (ll) map.easeTo({ center: ll, zoom: Math.max(map.getZoom(), 17), duration: 500 });
    });
    // "Vị trí của tôi" (app.js bật / tắt #geo-info): hiện → kéo cột ra, cho vào tầm mắt
    const geo = $("geo-info");
    new MutationObserver(() => {
      capNhatVung();
      if (!geo.hidden) { const daAn = cotAn(); if (daAn) datCot(true, false); hienRo(geo, null, null, false); }
    }).observe(geo, { attributes: true, attributeFilter: ["hidden"] });
    capNhatVung();

    // cột trái: nhớ lựa chọn trên máy
    const nut = $("cot-nut");
    if (nut) nut.addEventListener("click", () => datCot(cotAn()));
    initRay(helpers);
    datCot(helpers.store.get("anCot", "0") !== "1", false);
    if (root.matchMedia) root.matchMedia("(max-width: 820px)").addEventListener("change", nhanNut);

    // phần đầu: điện thoại (màn hẹp hoặc thấp) mặc định thu gọn
    const md = root.innerWidth <= 820 || root.innerHeight <= 560 ? "1" : "0";
    datDau(helpers.store.get("dauGon", md) === "1", false);
    $("dau-nut").addEventListener("click", () => datDau(!$("panel").classList.contains("dau-gon")));
  }

  Object.assign(VN, { khungTraiInit: init, cotTraiHien: (v) => datCot(v !== false), cotTraiAn: () => cotAn(),
    ttMoDu: () => { if (!K.hien) return; K.hien.vnLang = false; moThe(K.hien, K.map); },
    ttKq: (v) => { K.kqDong = !v; dongBoKq(false); }, ttDongBoKq: () => dongBoKq(false),
    moMuc: (n) => { K.kqDong = false; chonNhom(n); if (kqMo()) { if (VN.bdh.coThua()) VN.bdh.boThua(); } else if (cotAn()) datCot(true); } });
})(typeof window !== "undefined" ? window : globalThis);
