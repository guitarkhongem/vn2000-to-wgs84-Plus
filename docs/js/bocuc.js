/*
 * Bố cục tuỳ chỉnh: mỗi người tự đặt chỗ cho bảng điều khiển, thanh biểu tượng, các thanh và cột nút trên bản đồ.
 *  · Bảng: kéo ⠿ (hoặc cả dòng tiêu đề) → bảng nổi, thả ở đâu nằm ở đó (gần mép / góc thì hút vào), kéo góc ◢ để đổi cỡ.
 *  · Thanh biểu tượng: kéo ⠿ sang một trong 4 cạnh màn hình. Thanh tìm thửa, thanh thao tác (vẽ, sửa đỉnh, ghim…), thanh ghi
 *    lộ trình, cột nút bản đồ: kéo ⠿; bấm đúp ⠿ → riêng phần đó về chỗ cũ.
 *  · Nhớ trên máy (localStorage vn2000:boCuc = {rong, hep}), màn rộng và màn hẹp (≤ 820 px) nhớ riêng. "Khôi phục bố cục
 *    mặc định" xoá hết. Mặc định: bảng điều hành (bangdieuhanh.js); chọn được menu vòng lục giác (vong.js). Chọn "Thanh biểu tượng" (goc()) mà không dời gì → CSS gốc.
 *  · <html data-noi>: #panel, #ray đứng yên trên màn hình; .map-wrap = phần bản đồ không bị bảng che (bcCat), còn #map trải hết
 *    phía dưới bảng; giaodien.js đo phần bị che → map.setPadding, VN.khungNhin.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN, HUT = 28, NHO = { w: 200, h: 150 };
  const kep = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  // chỗ của bảng: b = {g: góc neo "tl|tr|bl|br", dx, dy: cách góc đó (px), w, h (9999 = hết chiều)}; A = {w, h} vùng còn lại ngoài thanh biểu tượng
  function dat(A, b) {
    const w = kep(b.w, Math.min(NHO.w, A.w), A.w), h = kep(b.h, Math.min(NHO.h, A.h), A.h);
    const x = kep(b.g[1] === "l" ? b.dx : A.w - w - b.dx, 0, A.w - w), y = kep(b.g[0] === "t" ? b.dy : A.h - h - b.dy, 0, A.h - h);
    return { x, y, w, h };
  }
  // ngược lại: khung đang nằm ở r → neo vào góc gần nhất, sát mép ≤ HUT thì hút hẳn vào mép
  function neo(A, r) {
    const hut = (v) => (v < HUT ? 0 : Math.round(v)), t = r.y + r.h / 2 <= A.h / 2, l = r.x + r.w / 2 <= A.w / 2;
    return { g: (t ? "t" : "b") + (l ? "l" : "r"), dx: hut(l ? r.x : A.w - r.x - r.w), dy: hut(t ? r.y : A.h - r.y - r.h),
      w: r.w >= A.w - 2 ? 9999 : Math.round(r.w), h: r.h >= A.h - 2 ? 9999 : Math.round(r.h) };
  }
  // bảng che bản đồ: cắt bỏ phía nào thì phần còn lại rộng nhất → {t, r, b, l} (px); còn lại quá hẹp (< 120 px) → không cắt
  function cat(A, r) {
    const ds = [["t", r.y + r.h], ["b", A.h - r.y], ["l", r.x + r.w], ["r", A.w - r.x]].map(([k, v]) => {
      const con = k === "t" || k === "b" ? A.h - v : A.w - v;
      return { k, v, con, s: con * (k === "t" || k === "b" ? A.w : A.h) };
    }).sort((a, b) => b.s - a.s), kq = { t: 0, r: 0, b: 0, l: 0 };
    if (ds[0].con >= 120) kq[ds[0].k] = Math.round(ds[0].v);
    return kq;
  }
  // cạnh màn hình gần điểm (x, y) nhất
  const canh = (x, y, W, H) => [["trai", x], ["phai", W - x], ["tren", y], ["duoi", H - y]].sort((a, b) => a[1] - b[1])[0][0];
  // vị trí thanh trong bản đồ: tỉ lệ 0–1 của khoảng trống, hút vào mép và chính giữa
  const tiLe = (v, trong) => { const f = trong > 1 ? kep(v / trong, 0, 1) : 0; return f < 0.06 ? 0 : f > 0.94 ? 1 : Math.abs(f - 0.5) < 0.04 ? 0.5 : Math.round(f * 1000) / 1000; };
  /* Thanh tìm thửa theo độ rộng W (px) của phần bản đồ còn trống; fs: hệ số A− / A+. Liên tục và tăng dần theo W → kéo bảng tới đâu
   * thanh giãn tới đó; chừa 52 px cho cột nút bên phải. → {w: rộng, x: cách trái, z: tỉ lệ chữ, kieu: "rong" | "nho" (một hàng gọn) | "hai" (hai hàng)} */
  function thanhTim(W, fs = 1) {
    const w = Math.max(150, Math.min(W - 58, 540 + Math.max(0, W - 598) / 2, 900)), x = Math.max(6, Math.min((W - w) / 2, W - w - 52)), n = w / (fs || 1);
    const kieu = n >= 540 ? "rong" : n >= 280 ? "nho" : "hai", z = kieu === "rong" ? kep(n / 600, 1, 1.35) : kep(n / 390, 0.85, 1.15);
    return { w: Math.round(w), x: Math.round(x), z: Math.round(z * 100) / 100, kieu };
  }
  Object.assign(VN, { bcThanhTim: thanhTim, bcDat: dat, bcNeo: neo, bcCat: cat, bcCanh: canh, bcTiLe: tiLe });
  if (typeof document === "undefined") return;

  const $ = (id) => document.getElementById(id), doc = document.documentElement, KHOA = "vn2000:boCuc", DAY = 64;
  const mq = root.matchMedia("(max-width: 820px)"), khoaMan = () => (mq.matches ? "hep" : "rong");
  const THANH = { tim: ["td-thanh"], thaotac: ["hv-thanh", "nd-thanh", "mc-thanh", "td-ghim", "gd-chi"], lotrinh: ["lt-thanh"] };
  const S = { map: null, h: null, ds: {}, tay: {} };
  const M = () => (S.ds[khoaMan()] = S.ds[khoaMan()] || {});            // bố cục của cỡ màn hình đang dùng: {bang, ray, tim, thaotac, lotrinh, nut}
  function doc1() {
    try { const o = JSON.parse(localStorage.getItem(KHOA) || "{}"); S.ds = o && typeof o === "object" ? o : {}; } catch (_) { S.ds = {}; }
    // dữ liệu hỏng → bỏ phần đó, không để trang vỡ bố cục
    for (const k of ["rong", "hep"]) {
      const o = S.ds[k]; if (!o || typeof o !== "object") { delete S.ds[k]; continue; }
      const b = o.bang; if (b && !(/^[tb][lr]$/.test(b.g) && [b.dx, b.dy, b.w, b.h].every(Number.isFinite))) delete o.bang;
      if (!["trai", "phai", "tren", "duoi", "vong", "bdh"].includes(o.ray)) delete o.ray;
      if (o.the !== 0 && o.the !== 1) delete o.the;                      // dải số liệu của bảng điều hành: 1 mở, 0 thu gọn
      if (o.vong && !(o.vong.length === 3 && o.vong.every(Number.isFinite))) delete o.vong;       // menu vòng lục giác (vong.js): [fx, fy, cỡ]
      for (const t of ["tim", "thaotac", "lotrinh", "nut"]) if (o[t] && !(o[t].length === 2 && o[t].every(Number.isFinite))) delete o[t];
    }
  }
  // bố cục lưu từ bản cũ. Bản 1 (trước menu vòng): đã dời bảng mà không ghi thanh → giữ thanh ở chỗ cũ. Bản 2 (menu vòng là mặc định):
  // ai đang dùng menu vòng → sang bảng điều hành một lần, bố cục cũ cất lại để chọn "Vòng lục giác" là có ngay
  function nangCap() {
    try {
      const ban = localStorage.getItem("vn2000:bcBan"); if (ban === "3") return;
      if (ban !== "2") {
        if (S.ds.rong && S.ds.rong.bang && !S.ds.rong.ray) S.ds.rong.ray = "trai";
        if (S.ds.hep && S.ds.hep.bang && !S.ds.hep.ray) S.ds.hep.ray = "duoi";
      } else {
        const cat = kieuCat(), kd = localStorage.getItem("vn2000:giaoDien"), td = Number(localStorage.getItem("vn2000:doTrong")) || 0;
        for (const k of ["rong", "hep"]) {
          const o = S.ds[k] || {}; if (o.ray && o.ray !== "vong") continue;
          (cat[k] = cat[k] || {}).vong = { bc: { ...o, ray: "vong" }, gd: [kd, td] }; delete S.ds[k];
        }
        localStorage.setItem(KIEU, JSON.stringify(cat));
        if (kd === "mono" && rayNay() === "bdh") VN.gdnDat("luc", 20);
      }
      localStorage.setItem("vn2000:bcBan", "3"); luu();
    } catch (_) { /* bỏ qua */ }
  }
  // bố cục, màu của từng kiểu xem khi đổi qua lại: {rong|hep: {vong|cu|bdh: {bc: bố cục, gd: [giao diện, độ trong]}}}
  const KIEU = "vn2000:boCucKieu";
  const kieuCat = () => { try { const o = JSON.parse(localStorage.getItem(KIEU) || "{}"); return o && typeof o === "object" ? o : {}; } catch (_) { return {}; } };
  const luu = () => { try { localStorage.setItem(KHOA, JSON.stringify(S.ds)); } catch (_) { /* bỏ qua */ } };

  // ---- bảng + thanh biểu tượng
  const rayMd = () => "bdh", goc = () => (mq.matches ? "duoi" : "trai"), rayNay = () => M().ray || rayMd();
  const noi = () => !!(M().bang || rayNay() !== goc());
  // bảng điều hành: chiều cao thanh trên, phần dưới (dải số liệu + thanh mục trên điện thoại). Màn hình thấp thì dải thu gọn sẵn
  const moThe = () => (M().the === undefined ? !mq.matches && root.innerHeight >= 700 : !!M().the);
  const caoBdh = () => { const h = mq.matches, day = moThe() ? (h ? 156 : 176) : 28; return { tren: h ? 42 : 52, day, ray: h ? 62 : 0, duoi: day + (h ? 62 : 0) }; };
  // vùng màn hình ngoài thanh biểu tượng (toạ độ màn hình)
  function vung() {
    const W = root.innerWidth, H = root.innerHeight, r = rayNay();
    if (r === "bdh") { const d = caoBdh(); return { x: 0, y: d.tren, w: W, h: H - d.tren - d.duoi }; }
    return { x: r === "trai" ? DAY : 0, y: r === "tren" ? DAY : 0, w: W - (r === "trai" || r === "phai" ? DAY : 0), h: H - (r === "tren" || r === "duoi" ? DAY : 0) };
  }
  const rongBang = () => Number(S.h.store.get("panelW", "400")) || 400;
  // mới dời thanh biểu tượng, bảng chưa đụng tới → bảng nằm sát thanh đó như bố cục gốc
  function bangMd() {
    if (mq.matches) return { g: rayNay() === "tren" ? "tl" : "bl", dx: 0, dy: 0, w: 9999, h: Math.round(vung().h * 0.5) };
    return { g: ["phai", "vong", "bdh"].includes(rayNay()) ? "tr" : "tl", dx: 0, dy: 0, w: rongBang(), h: 9999 };
  }
  const datBien = (o) => { for (const k of Object.keys(o)) doc.style.setProperty(k, o[k]); };
  function veKhung(r, A) { datBien({ "--bx": A.x + r.x + "px", "--by": A.y + r.y + "px", "--bw": r.w + "px", "--bh": r.h + "px" }); }
  function ap() {
    const bat = noi(), anCot = !!document.querySelector(".layout.an-cot");
    if (bat) {
      const A = vung(), b = M().bang || bangMd(), r = dat(A, b), c = anCot ? { t: 0, r: 0, b: 0, l: 0 } : cat(A, r);
      if (!doc.dataset.noi) { doc.dataset.noi = "1"; root.scrollTo(0, 0); }
      doc.dataset.ray = rayNay();
      veKhung(r, A);
      datBien({ "--vt": A.y + "px", "--vl": A.x + "px", "--vb": root.innerHeight - A.y - A.h + "px", "--vr": root.innerWidth - A.x - A.w + "px",
        "--ct": c.t + "px", "--cl": c.l + "px", "--cb": c.b + "px", "--cr": c.r + "px" });
      // nút đổi cỡ nằm ở góc bảng phía trong màn hình (đối diện góc neo)
      $("bc-co").dataset.g = (b.g[0] === "t" ? "b" : "t") + (b.g[1] === "l" ? "r" : "l");
    } else { delete doc.dataset.noi; delete doc.dataset.ray; }
    $("bc-co").hidden = !bat || anCot;
    if (VN.vongMenu) VN.vongMenu.bat(rayNay() === "vong");
    if (VN.bdh) { const d = caoBdh(); datBien({ "--bdh-tren": d.tren + "px", "--bdh-day": d.day + "px", "--bdh-ray": d.ray + "px" }); VN.bdh.bat(rayNay() === "bdh", moThe()); }
    datThanh(); ve();
    if (VN.gdnApLe) VN.gdnApLe();
  }
  // độ rộng bảng nổi quy về thang của cột trái (400 = cỡ chữ gốc) — app.js dùng để co chữ; 0 = không nổi
  function rong() {
    if (!S.h || !noi()) return 0;                                      // app.js gọi lần đầu trước init
    const A = vung(), w = dat(A, M().bang || bangMd()).w;
    return mq.matches ? 400 * Math.min(1, w / Math.min(360, A.w)) : w;
  }
  const coLai = () => root.dispatchEvent(new Event("resize"));           // app.js đặt lại --co, bản đồ đo lại; ap() chạy theo

  // kéo bằng con trỏ: bd(e) → đối tượng {di(e), tha(e, daDi)} hoặc null
  function keo(el, bd) {
    el.addEventListener("pointerdown", (e) => {
      if (e.button || S.keo) return;
      const k = bd(e); if (!k) return;
      const x0 = e.clientX, y0 = e.clientY; let di = false;
      S.keo = true; e.preventDefault(); e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* con trỏ giả lập */ }
      const mv = (v) => {
        if (v.pointerId !== e.pointerId) return;
        if (!di && Math.hypot(v.clientX - x0, v.clientY - y0) < 6) return;
        if (!di) { di = true; doc.classList.add("bc-dang-keo"); if (k.dau) k.dau(); }
        k.di(v);
      };
      const het = (v) => {
        if (v.pointerId !== e.pointerId) return;
        el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", het); el.removeEventListener("pointercancel", het);
        S.keo = false; doc.classList.remove("bc-dang-keo"); if (di) k.tha(v);
      };
      el.addEventListener("pointermove", mv); el.addEventListener("pointerup", het); el.addEventListener("pointercancel", het);
    });
  }
  function keoBang(e) {
    const p = $("panel").getBoundingClientRect(); let A, r, ox, oy;
    return {
      dau() {
        if (!M().bang) {                                                // đang ở chỗ gốc → tách ra thành bảng nổi vừa phải
          const v = vung(), day = noi() ? dat(v, bangMd()) : null;
          M().bang = { g: "tl", dx: 0, dy: 0, w: mq.matches ? Math.round(v.w * 0.82) : day ? day.w : rongBang(), h: Math.round(v.h * (mq.matches ? 0.5 : 0.68)) };
          ap(); coLai();
        }
        A = vung(); r = dat(A, M().bang);
        ox = kep((e.clientX - p.left) / Math.max(1, p.width), 0.05, 0.95) * r.w; oy = kep(e.clientY - p.top, 8, 40);
      },
      di(v) { r.x = kep(v.clientX - A.x - ox, 0, A.w - r.w); r.y = kep(v.clientY - A.y - oy, 0, A.h - r.h); veKhung(r, A); $("bc-co").hidden = true; },
      tha() { M().bang = neo(A, r); luu(); ap(); },
    };
  }
  function keoCo(e) {
    const A = vung(), b = M().bang || bangMd(), r0 = dat(A, b), g = $("bc-co").dataset.g, r = { ...r0 }, x0 = e.clientX, y0 = e.clientY;
    return {
      di(v) {
        const dx = v.clientX - x0, dy = v.clientY - y0;
        if (g[1] === "r") r.w = kep(r0.w + dx, NHO.w, A.w - r0.x); else { r.w = kep(r0.w - dx, NHO.w, r0.x + r0.w); r.x = r0.x + r0.w - r.w; }
        if (g[0] === "b") r.h = kep(r0.h + dy, NHO.h, A.h - r0.y); else { r.h = kep(r0.h - dy, NHO.h, r0.y + r0.h); r.y = r0.y + r0.h - r.h; }
        veKhung(r, A); const c = cat(A, r); datBien({ "--ct": c.t + "px", "--cl": c.l + "px", "--cb": c.b + "px", "--cr": c.r + "px" });   // phần bản đồ, thanh tìm giãn theo ngay khi kéo
      },
      tha() { M().bang = { ...neo(A, r), g: b.g }; const n = M().bang;       // giữ góc neo cũ
        n.dx = Math.round(b.g[1] === "l" ? r.x : A.w - r.x - r.w); n.dy = Math.round(b.g[0] === "t" ? r.y : A.h - r.y - r.h); luu(); ap(); coLai(); },
    };
  }
  function keoRay() {
    const goi = $("bc-goi"); let c = rayNay();
    return { di(v) { c = canh(v.clientX, v.clientY, root.innerWidth, root.innerHeight); goi.dataset.c = c; goi.hidden = false; },
      tha() { goi.hidden = true; datRay(c); } };
  }
  function datRay(c) {
    if (c === rayNay()) return;
    if (c === rayMd()) delete M().ray; else M().ray = c;
    luu(); ap(); coLai();
  }
  const kieuNay = () => (["bdh", "vong"].includes(rayNay()) ? rayNay() : "cu");
  // Kiểu xem: một chạm đổi cả menu, màu, độ trong
  function kieuXem(k) {
    const man = khoaMan(), cat = kieuCat(), o = (cat[man] = cat[man] || {}), cu = kieuNay(), lay = (x) => localStorage.getItem("vn2000:" + x);
    const v = k !== cu && o[k] && o[k].bc ? o[k] : { bc: k === "bdh" ? {} : { ray: k === "vong" ? "vong" : goc() }, gd: { bdh: ["luc", 20], vong: ["mono", 35], cu: ["", 0] }[k] };   // bấm lại kiểu đang dùng = về mặc định của kiểu đó
    o[cu] = { bc: M(), gd: [lay("giaoDien") || "", Number(lay("doTrong")) || 0] };
    try { localStorage.setItem(KIEU, JSON.stringify(cat)); } catch (_) { /* bỏ qua */ }
    S.ds[man] = v.bc; VN.gdnDat(...v.gd);
    luu(); ap(); coLai();
    if (k === "vong") { if (!$("gdn-hop").hidden) $("gdn-nut").click(); VN.vongMenu.mo(true); }
  }
  // thanh tìm thửa thu lại còn một nút; đang lọc thì nút ghi điều kiện để biết bản đồ chưa hiện hết thửa
  function datGon(v, nho) {
    const t = $("td-thanh"), n = $("td-gon"); if (!t || !n) return;
    if (nho) S.h.store.set("tdGon", v ? "1" : "0");
    const g = (id) => ($(id) ? $(id).value.trim() : ""), loc = [g("td-tim"), g("ht-lt-to") && "Tờ " + g("ht-lt-to"), g("ht-lt-th") && "Thửa " + g("ht-lt-th")].filter(Boolean).join(" · ");
    t.classList.toggle("gon", v); n.setAttribute("aria-expanded", String(!v));
    n.textContent = v ? "🔎 " + (loc || "Tìm thửa") : "▴"; n.title = v ? "Mở thanh tìm thửa" : "Thu gọn thanh tìm thửa"; n.setAttribute("aria-label", n.title + (v && loc ? ", đang lọc " + loc : ""));
  }
  function datGoc(g) {
    const v = vung(), b = M().bang;
    M().bang = { g, dx: 0, dy: 0, w: b && b.w < 9999 ? b.w : mq.matches ? Math.round(v.w * 0.82) : rongBang(), h: b && b.h < 9999 ? b.h : Math.round(v.h * (mq.matches ? 0.5 : 0.68)) };
    luu(); ap(); coLai();
  }

  // ---- thanh, cột nút trên bản đồ
  function coThanhTim() {
    const w = document.querySelector(".map-wrap"), t = $("td-thanh"); if (!w || !t) return;
    const k = thanhTim(w.clientWidth, parseFloat(getComputedStyle(doc).getPropertyValue("--fs")) || 1);
    t.style.setProperty("--tdw", k.w + "px"); t.style.setProperty("--tdx", k.x + "px"); t.style.setProperty("--tdz", k.z);
    t.classList.toggle("nho", k.kieu !== "rong"); t.classList.toggle("hai", k.kieu === "hai");
  }
  const nutBd = () => S.map && S.map.getContainer().querySelector(".maplibregl-ctrl-top-right");
  const elCua = (k) => (k === "nut" ? [nutBd()] : THANH[k].map($)).filter(Boolean);
  function datThanh() {
    for (const k of ["tim", "thaotac", "lotrinh", "nut"]) for (const el of elCua(k)) {
      const v = M()[k]; el.classList.toggle("bc-dat", !!v);
      if (v) { el.style.setProperty("--fx", v[0]); el.style.setProperty("--fy", v[1]); }
    }
  }
  function keoThanh(k, el, e) {
    const w = document.querySelector(".map-wrap").getBoundingClientRect(), r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    return {
      di(v) { M()[k] = [tiLe(v.clientX - ox - w.left, w.width - r.width), tiLe(v.clientY - oy - w.top, w.height - r.height)]; datThanh(); },
      tha() { luu(); ve(); },
    };
  }
  function tayNam(ten, nhan) {
    const b = document.createElement("span");
    b.className = "bc-tay"; b.textContent = "⠿"; b.title = `Kéo để dời ${ten}; bấm đúp: về chỗ cũ`; b.setAttribute("aria-hidden", "true"); if (nhan) b.classList.add(nhan);
    for (const t of ["click", "touchstart", "mousedown"]) b.addEventListener(t, (e) => { e.stopPropagation(); if (t === "click") e.preventDefault(); });
    return b;
  }
  function bamDup(el, f) { el.addEventListener("dblclick", (e) => { e.preventDefault(); e.stopPropagation(); f(); }); }
  function ganTay() {
    const NOI = { "td-thanh": ".td-thanh-hang", "td-ghim": ".td-ghim-dau", "gd-chi": null }, TEN = { tim: "thanh tìm thửa", thaotac: "thanh này", lotrinh: "thanh ghi lộ trình" };
    for (const k of Object.keys(THANH)) for (const id of THANH[k]) {
      const el = $(id); if (!el) continue;
      const t = tayNam(TEN[k]), cha = NOI[id] === null ? el : el.querySelector(NOI[id] || ".hv-thanh-dau") || el;
      cha.prepend(t); keo(t, (e) => keoThanh(k, el, e)); bamDup(t, () => { delete M()[k]; luu(); ap(); });
    }
    const n = nutBd();
    if (n) {
      const t = tayNam("cột nút bản đồ", "maplibregl-ctrl"); t.classList.add("bc-tay-nut"); n.prepend(t);
      keo(t, (e) => keoThanh("nut", n, e)); bamDup(t, () => { delete M().nut; luu(); ap(); });
    }
    const tr = tayNam("thanh biểu tượng sang cạnh khác", "bc-tay-ray"); $("ray").prepend(tr);
    keo(tr, keoRay); bamDup(tr, () => datRay(goc()));
    const d = document.querySelector("#panel .ngan-dau"), tb = tayNam("bảng", "bc-tay-bang"); d.prepend(tb);
    // chuột: cả dòng tiêu đề; cảm ứng ở bố cục gốc: chỉ ⠿ (chỗ khác để cuộn trang)
    keo(d, (e) => (e.target.closest("button,a,input,select") || !(e.pointerType === "mouse" || noi() || e.target === tb) ? null : keoBang(e)));
    bamDup(tb, () => { delete M().bang; luu(); ap(); coLai(); });
  }

  // ---- hộp 🎨 › Bố cục
  function ve() {
    const b = M().bang;
    for (const x of document.querySelectorAll("[data-bc-goc]")) x.setAttribute("aria-pressed", String(x.dataset.bcGoc === (b ? (b.dx || b.dy ? "" : b.g) : "goc")));
    for (const x of document.querySelectorAll("[data-bc-ray]")) x.setAttribute("aria-pressed", String(x.dataset.bcRay === rayNay()));
    for (const x of document.querySelectorAll("[data-kx]")) x.setAttribute("aria-pressed", String(x.dataset.kx === kieuNay()));
    const n = $("bc-mac"); if (n) n.disabled = !["rong", "hep"].some((k) => S.ds[k] && Object.keys(S.ds[k]).length) && rongBang() === 400 && S.h.store.get("mapH", "50") === "50";
  }
  function khoiPhuc() {
    S.ds = {}; try { localStorage.removeItem(KHOA); } catch (_) { /* bỏ qua */ }
    S.h.store.set("panelW", "400"); S.h.store.set("mapH", "50");
    ap(); coLai(); S.h.toast("Đã khôi phục bố cục mặc định");
  }
  function init(map, h) {
    S.map = map; S.h = h; if (!$("panel") || !$("ray")) return;
    const co = document.createElement("div"); co.id = "bc-co"; co.className = "bc-co"; co.hidden = true; co.title = "Kéo để đổi cỡ bảng"; document.body.appendChild(co);
    const goi = document.createElement("div"); goi.id = "bc-goi"; goi.className = "bc-goi"; goi.hidden = true; document.body.appendChild(goi);
    const lanDau = !localStorage.getItem(KHOA) && h.store.get("vgDaMo", "0") !== "1";
    doc1(); nangCap(); ganTay(); keo(co, keoCo);
    if (VN.vongMenu) VN.vongMenu.init({ escapeHtml: h.escapeHtml, lay: () => M().vong, md: () => (mq.matches ? [0, 0.3, 1] : [0, 0.5, 1]), luu: (v) => { M().vong = v; luu(); } });
    if (VN.bdh) VN.bdh.init(map, { escapeHtml: h.escapeHtml, fmt: h.fmt, getLon0: h.getLon0, lay: h.soLieu, doiMo: (v) => { M().the = v ? 1 : 0; luu(); ap(); coLai(); } });
    $("bc-hop").addEventListener("click", (e) => {
      const b = e.target.closest("[data-bc-goc],[data-bc-ray]"); if (!b) return;
      if (b.dataset.bcRay) datRay(b.dataset.bcRay);
      else if (b.dataset.bcGoc === "goc") { delete M().bang; luu(); ap(); coLai(); } else datGoc(b.dataset.bcGoc);
    });
    $("bc-mac").addEventListener("click", khoiPhuc);
    document.querySelector(".kx-hang").addEventListener("click", (e) => { const b = e.target.closest("[data-kx]"); if (b) kieuXem(b.dataset.kx); });
    coThanhTim(); if (root.ResizeObserver) new ResizeObserver(coThanhTim).observe(document.querySelector(".map-wrap"));
    for (const id of ["fs-down", "fs-up"]) if ($(id)) $(id).addEventListener("click", () => setTimeout(coThanhTim, 0));
    datGon(h.store.get("tdGon", "0") === "1");
    if ($("td-gon")) $("td-gon").addEventListener("click", () => { const v = !$("td-thanh").classList.contains("gon"); datGon(v, true); if (!v && !mq.matches) $("td-tim").focus(); });
    root.addEventListener("resize", () => { if (!S.keo) ap(); });
    let an = null;                                                       // đóng / mở cột → tính lại phần bản đồ bị che
    new MutationObserver(() => { const a = !!document.querySelector(".layout.an-cot"); if (a !== an) { an = a; if (noi()) ap(); } }).observe(document.querySelector(".layout"), { attributes: true, attributeFilter: ["class"] });
    ap(); if (noi()) coLai();
    doc.classList.remove("bc-cho");
    if (rayNay() === "vong") { h.store.set("vgDaMo", "1"); if (lanDau) VN.vongMenu.mo(true); }        // lần đầu: mở sẵn cho biết menu ở đâu
  }
  Object.assign(VN, { boCucInit: init, boCucRong: rong });
})(typeof window !== "undefined" ? window : globalThis);
