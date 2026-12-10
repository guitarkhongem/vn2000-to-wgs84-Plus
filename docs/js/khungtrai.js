/*
 * Cột trái (bảng điều khiển) gánh mọi thông tin của bản đồ — để trên điện thoại các khung không choán chỗ bản đồ:
 *  · Ô thông tin khi bấm trên bản đồ (maplibregl.Popup của mọi module: thửa đất, điểm kết quả, giá đất, quy hoạch,
 *    lớp từ file, ảnh chụp, Trợ lý…) hiện ở khung "📌 Thông tin" đầu cột trái thay vì đè lên bản đồ; trên bản đồ chỉ
 *    còn vòng đánh dấu vị trí đang xem. "Vị trí của tôi" và khung "Lớp bản đồ" nằm sẵn trong cột trái (index.html).
 *  · Nút trên bản đồ ẩn / hiện cả cột trái (vẫn kéo rộng hẹp bằng thanh chia); cột đang ẩn mà có thông tin mới → tự kéo ra.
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
    the.hidden = false; capNhatVung();
    const ll = lngLatCua(p);
    datMoc(map, ll);
    const daAn = cotAn();
    if (daAn) datCot(true, false);                     // cột đang ẩn → tự kéo ra (không đổi lựa chọn đã nhớ)
    hienRo(the, map, ll, daAn);
  }
  // cho khung vừa hiện nằm trong tầm mắt; vị trí đang xem còn trong bản đồ sau khi bản đồ co lại
  function hienRo(el, map, ll, vuaMo) {
    if (hep()) {
      const r = el.getBoundingClientRect(), vh = root.innerHeight;
      if (r.top > vh - 80 || r.bottom < 0) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }                                                  // máy tính: #tt-vung dính ở đầu cột trái (CSS sticky)
    if (ll && map && vuaMo) setTimeout(() => { try { if (!map.getBounds().contains(ll)) map.easeTo({ center: ll, duration: 400 }); } catch (_) { /* bản đồ giả lập */ } }, 380);
  }
  function capNhatVung() {
    const v = $("tt-vung"); if (!v) return;
    v.hidden = $("tt-the").hidden && $("geo-info").hidden;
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
    nhanNut();
    const doi = () => { try { K.map.resize(); } catch (_) { /* chưa có bản đồ */ } };
    requestAnimationFrame(doi);
    setTimeout(() => { l.classList.remove("dang-truot"); doi(); }, 320);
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
    datCot(helpers.store.get("anCot", "0") !== "1", false);
    if (root.matchMedia) root.matchMedia("(max-width: 820px)").addEventListener("change", nhanNut);

    // phần đầu: điện thoại (màn hẹp hoặc thấp) mặc định thu gọn
    const md = root.innerWidth <= 820 || root.innerHeight <= 560 ? "1" : "0";
    datDau(helpers.store.get("dauGon", md) === "1", false);
    $("dau-nut").addEventListener("click", () => datDau(!$("panel").classList.contains("dau-gon")));
  }

  Object.assign(VN, { khungTraiInit: init, cotTraiHien: (v) => datCot(v !== false), cotTraiAn: () => cotAn() });
})(typeof window !== "undefined" ? window : globalThis);
