/*
 * Menu vòng lục giác — cách bày thứ 5 của thanh biểu tượng (bocuc.js: M().ray = "vong"): lục giác lớn ở giữa, đường nối toả ra
 * các thẻ mục hình mũi tên có biểu tượng trong lục giác nhỏ. Bố cục, nét vẽ, biểu tượng tự thiết kế cho ứng dụng này.
 *  · Thu gọn: một nút lục giác trên bản đồ (biểu tượng = mục đang mở). Chạm → toả ra; chạm mục → mở mục, tự thu lại.
 *  · Kéo lục giác tới chỗ khác: nửa trái màn hình thì thẻ toả sang phải và ngược lại. Phóng to, thu nhỏ: − / +, Ctrl + lăn chuột,
 *    hai ngón tay. Phóng to quá chiều cao màn hình → chỉ hiện vừa số thẻ, lăn chuột / vuốt / ▲ ▼ để xem tiếp.
 *  · Các mục lấy từ #ray (khungtrai.js vẫn giữ mọi xử lý; ở đây chỉ bấm hộ nút tương ứng).
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN, P = 54, LE = 10, CAN3 = Math.sqrt(3);
  const kep = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
  /* Hình học (đơn vị chưa nhân cỡ s, gốc = tâm lục giác). W, H: màn hình; n: số mục; fx, fy: tâm muốn đặt (0–1); s: cỡ; f: mục đầu tiên
   * → {cx, cy (px màn hình), s, k: số thẻ hiện, f, R, w: rộng thẻ, d: 1 toả phải | −1 toả trái, muc: [{i, x, y: đầu thẻ, xd, yd: chấm trên lục giác}]} */
  function bo({ W, H, n, fx, fy, s, f = 0 }) {
    const hep = W < 560, R = hep ? 60 : 104, x0 = hep ? 88 : 168, B = hep ? 26 : 66;
    s = kep(s, 0.6, Math.min(2, (W - 2 * LE) / (R + x0 + B + 120)));
    const cho = Math.floor((H - 2 * LE) / (P * s)), k = cho >= n ? n : Math.min(n, Math.max(2, cho - 1)), w = Math.min(hep ? 190 : 264, (W - 2 * LE) / s - R - x0 - B);
    f = kep(Math.round(f), 0, n - k);
    const d = fx <= 0.5 ? 1 : -1, trong = LE + R * s, ngoai = LE + (x0 + B + w) * s, nua = Math.max(((k + (k < n ? 1 : 0)) * P) / 2, (R * CAN3) / 2 + 40) * s;
    const cx = d > 0 ? kep(fx * W, trong, W - ngoai) : kep(fx * W, ngoai, W - trong), cy = 2 * nua + 2 * LE > H ? H / 2 : kep(fy * H, LE + nua, H - LE - nua);
    const muc = [];
    for (let j = 0; j < k; j++) {
      const y = (j - (k - 1) / 2) * P, t = (2 * y) / (k * P), yd = t * R * 0.82;
      muc.push({ i: f + j, x: d * (x0 + B * (1 - t * t)), y, xd: d * (R - Math.abs(yd) / CAN3), yd });
    }
    return { cx, cy, s, k, f, R, w, d, muc };
  }
  Object.assign(VN, { vongBo: bo });
  if (typeof document === "undefined") return;

  const $ = (id) => document.getElementById(id);
  // biểu tượng nét mảnh 24 × 24 (tự vẽ) + dòng mô tả ngắn
  const MUC = {
    bando: ["M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14", "Nền, quy hoạch, giá đất, thửa đất"],
    nhap: ["M12 3a9 9 0 100 18 9 9 0 000-18zM15.5 8.5l-2 5-5 2 2-5z", "Kinh tuyến trục, nhập toạ độ"],
    ketqua: ["M6 4h12v17H6zM9 2.5h6v3H9zM9 10h6M9 13.5h6M9 17h4", "Bảng điểm, diện tích, xuất file"],
    giadat: ["M12 3a9 9 0 100 18 9 9 0 000-18zM15 9c-.6-1.2-1.700-1.600-3-1.600-1.800 0-3 .9-3 2.200 0 3 6 1.600 6 4.700 0 1.400-1.300 2.300-3 2.300-1.500 0-2.700-.6-3.200-1.800M12 5.800v12.400", "Tra giá, tính giá thửa"],
    moc: ["M12 4l9 16H3zM12 13.500v.1", "Sổ mốc, ảnh, nhập xuất"],
    lotrinh: ["M6 20a2 2 0 100-4 2 2 0 000 4zM18 8a2 2 0 100-4 2 2 0 000 4zM8 18h7a3 3 0 000-6H9a3 3 0 010-6h7", "Ghi đường đi bằng GPS"],
    strava: ["M3 12h4l3-7 4 14 3-7h4", "Hoạt động Strava"],
    ve: ["M4 20l1-4L16 5l3 3L8 19zM14 7l3 3", "Vẽ vùng, đường; KML, DXF, DGN"],
    tracdia: ["M4 20V4l16 16zM8 16v-4l4 4z", "Khối lượng, bài toán trắc địa"],
    gopdiem: ["M12 21s6-6 6-11a6 6 0 10-12 0c0 5 6 11 6 11zM12 12a2 2 0 100-4 2 2 0 000 4z", "Gộp file điểm đo"],
    file: ["M3 6h6l2 2h10v11H3z", "KML, DWG, DXF, DGN, ảnh bay"],
    hd: ["M12 3a9 9 0 100 18 9 9 0 000-18zM9.500 9.500a2.500 2.500 0 113.600 2.200c-.8.4-1.100.9-1.100 1.800M12 16.800v.1", "Cách dùng ứng dụng"],
  };
  const S = { h: null, mo: false, f: 0, bat: false, g: null, el: null };
  const ico = (ma) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${(MUC[ma] || MUC.hd)[0]}"/></svg>`;
  VN.vongIco = ico;                                                        // bangdieuhanh.js dùng lại biểu tượng
  const lucGiac = (x, y, r) => [0, 1, 2, 3, 4, 5].map((i) => `${(x + r * Math.cos((i * Math.PI) / 3)).toFixed(1)},${(y + r * Math.sin((i * Math.PI) / 3)).toFixed(1)}`).join(" ");
  const nay = () => S.h.lay() || S.h.md();                                 // [fx, fy, s]
  const ds = () => [...document.querySelectorAll("#ray .ray-nut")].filter((b) => !b.hidden);
  const maCua = (b) => b.dataset.nhom || "hd";
  const tenCua = (b) => b.querySelector(".ray-chu").textContent.trim();
  const dangMo = (b) => b.getAttribute("aria-pressed") === "true";

  function dung() {
    const el = document.createElement("div"); el.id = "vong"; el.className = "vong"; el.hidden = true;
    el.innerHTML = `<div class="vg-nen"></div><div class="vg-than"><svg class="vg-net" aria-hidden="true"></svg><div class="vg-ds" role="menu" aria-label="Các mục"></div>
      <button type="button" class="vg-tam" aria-haspopup="menu"></button>
      <div class="vg-nut" role="group" aria-label="Cỡ menu"><button type="button" data-vg="nho" title="Thu nhỏ" aria-label="Thu nhỏ menu">−</button><span class="vg-co"></span><button type="button" data-vg="to" title="Phóng to" aria-label="Phóng to menu">+</button><button type="button" data-vg="mau" title="Giao diện, bố cục" aria-label="Giao diện, bố cục">🎨</button></div></div>`;
    document.body.appendChild(el); S.el = el;
    el.addEventListener("click", bam);
    el.addEventListener("wheel", (e) => {
      if (!S.mo) return; e.preventDefault();
      if (e.ctrlKey) datCo(nay()[2] * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); else cuon(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    ganKeo(el);
    document.addEventListener("keydown", (e) => { if (S.mo && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); mo(false); } }, true);
    // đổi mục, có thêm mục, số trên nút → vẽ lại
    let hen = 0;
    new MutationObserver(() => { if (S.bat && !hen) hen = requestAnimationFrame(() => { hen = 0; if (!S.keo) ve(); }); }).observe($("ray"), { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-pressed", "hidden"] });
  }
  function bam(e) {
    if (S.boClick) { S.boClick = false; e.preventDefault(); return; }
    const m = e.target.closest("[data-vg-i]"), n = e.target.closest("[data-vg]");
    if (m) { const b = ds()[+m.dataset.vgI]; mo(false); if (b && !dangMo(b)) b.click(); return; }
    if (n) {
      const k = n.dataset.vg;
      if (k === "nho" || k === "to") datCo(Math.round((nay()[2] + (k === "to" ? 0.1 : -0.1)) * 10) / 10);
      else if (k === "len" || k === "xuong") cuon(k === "len" ? -1 : 1);
      else { mo(false); if (VN.cotTraiAn && VN.cotTraiAn()) VN.cotTraiHien(true); if ($("gdn-hop").hidden) $("gdn-nut").click(); $("panel").scrollTop = 0; }
      return;
    }
    if (e.target.closest(".vg-tam")) mo(!S.mo); else if (S.mo) mo(false);
  }
  function mo(v) {
    S.mo = v;
    if (v) { const L = ds(), i = L.findIndex(dangMo), g = bo({ ...kt(), n: L.length }); S.f = i < g.f || i >= g.f + g.k ? i - (g.k >> 1) : g.f; }
    ve();
  }
  function cuon(d) { const f = S.f; S.f = kep(S.f + d, 0, ds().length - (S.g ? S.g.k : 1)); if (f !== S.f) ve(); }
  function datCo(s) { const v = nay(), g = bo({ ...kt(), n: ds().length, s }); S.h.luu([v[0], v[1], Math.round(g.s * 100) / 100]); ve(); }
  function kt() { const v = nay(); return { W: root.innerWidth, H: root.innerHeight, fx: v[0], fy: v[1], s: v[2], f: S.f }; }

  function ve() {
    if (!S.el) return;
    S.el.hidden = !S.bat; if (!S.bat) return;
    const L = ds(), o = kt(), g = (S.g = bo({ ...o, n: L.length })), than = S.el.querySelector(".vg-than"), tam = S.el.querySelector(".vg-tam"), chon = L.find(dangMo);
    S.f = g.f; S.el.classList.toggle("mo", S.mo); S.el.classList.toggle("hep", g.w < 180); tam.setAttribute("aria-expanded", String(S.mo));
    tam.setAttribute("aria-label", S.mo ? "Thu gọn menu" : "Mở menu" + (chon ? ", đang ở " + tenCua(chon) : "")); tam.title = S.mo ? "Chạm: thu gọn · kéo: dời chỗ" : "Chạm: mở menu · kéo: dời chỗ";
    if (!S.mo) {                                                          // nút lục giác thu gọn
      const co = Math.max(0.8, g.s), r = 34 * co;           // nút thu gọn không nhỏ hơn cỡ ngón tay
      Object.assign(than.style, { left: kep(o.fx * o.W, r + 4, o.W - r - 4) + "px", top: kep(o.fy * o.H, r + 4, o.H - r - 4) + "px", transform: `scale(${co})` });
      Object.assign(tam.style, { width: "68px", height: "60px" });
      tam.innerHTML = (chon ? ico(maCua(chon)) : '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>') + `<small>${chon ? tenCua(chon) : "Menu"}</small>`;
      S.el.querySelector(".vg-net").innerHTML = `<polygon class="vg-hub" points="${lucGiac(0, 0, 34)}"/><polygon class="vg-vien" points="${lucGiac(0, 0, 29)}"/>`;
      S.el.querySelector(".vg-ds").innerHTML = "";
      return;
    }
    Object.assign(than.style, { left: g.cx + "px", top: g.cy + "px", transform: `scale(${g.s})` });
    Object.assign(tam.style, { width: 2 * g.R + "px", height: g.R * CAN3 + "px" });
    tam.innerHTML = `<b>VN2000</b><i>WGS84</i>${chon ? `<small>${tenCua(chon)}</small>` : ""}`;
    tam.classList.toggle("nho", g.R < 80);
    const nut = S.el.querySelector(".vg-nut"); nut.style.top = (g.R * CAN3) / 2 + 10 + "px"; S.el.querySelector(".vg-co").textContent = Math.round(g.s * 100) + "%";
    const e = S.h.escapeHtml; let net = "", the = "";
    for (const m of g.muc) {
      const b = L[m.i], on = dangMo(b) ? " on" : "", d = g.d, x2 = m.x + d * g.w, xa = m.xd + d * 12, xb = m.x - d * 34;
      net += `<path class="vg-day" d="M${m.xd} ${m.yd}L${xa} ${m.yd}L${xb} ${m.y}L${m.x - d * 24} ${m.y}"/><circle class="vg-cham" cx="${m.xd}" cy="${m.yd}" r="${g.R < 80 ? 3 : 4.5}"/>` +
        `<polygon class="vg-the${on}" data-p="${m.i}" points="${m.x},${m.y - 21} ${x2 - d * 13},${m.y - 21} ${x2},${m.y} ${x2 - d * 13},${m.y + 21} ${m.x},${m.y + 21}"/>` +
        `<polygon class="vg-luc${on}" points="${lucGiac(m.x, m.y, 25)}"/><polygon class="vg-vien${on}" points="${lucGiac(m.x, m.y, 21)}"/>`;
      const so = b.querySelector(".ray-so"), dau = d > 0 ? m.x - 25 : x2;
      the += `<button type="button" role="menuitem" class="vg-muc${d < 0 ? " trai" : ""}${on}" data-vg-i="${m.i}" style="left:${dau}px;top:${m.y - 23}px;width:${g.w + 25}px"${on ? ' aria-current="true"' : ""}>` +
        `<span class="vg-ico">${ico(maCua(b))}</span><span class="vg-chu"><b>${e(tenCua(b))}</b>${g.w >= 180 ? `<small>${(MUC[maCua(b)] || MUC.hd)[1]}</small>` : ""}</span>${so && !so.hidden ? `<em>${e(so.textContent)}</em>` : ""}</button>`;
    }
    if (g.k < L.length) {
      const y = (g.k * P) / 2 + 12, x = g.muc[0].x + g.d * g.w * 0.45;
      the += `<button type="button" class="vg-cuon" data-vg="len" style="left:${x}px;top:${-y}px" aria-label="Các mục phía trên"${g.f ? "" : " disabled"}>▲</button><button type="button" class="vg-cuon" data-vg="xuong" style="left:${x}px;top:${y}px" aria-label="Các mục phía dưới"${g.f + g.k < L.length ? "" : " disabled"}>▼</button>`;
    }
    S.el.querySelector(".vg-net").innerHTML = net + `<polygon class="vg-ngoai" points="${lucGiac(0, 0, g.R)}"/><polygon class="vg-hub" points="${lucGiac(0, 0, g.R - 8)}"/>`;
    S.el.querySelector(".vg-ds").innerHTML = the;
  }

  // kéo lục giác = dời; kéo dọc chỗ khác = cuộn thẻ; hai ngón = phóng to, thu nhỏ
  function ganKeo(el) {
    const tay = new Map(); let k = null;
    const cach = () => { const [a, b] = [...tay.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    el.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      if (e.isPrimary) { tay.clear(); S.boClick = false; }
      tay.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (tay.size === 2 && S.mo) { k = { kieu: "co", d: cach(), s: nay()[2] }; S.boClick = true; return; }
      if (e.target.closest(".vg-nut,.vg-cuon")) return;
      const v = nay(), hub = !!e.target.closest(".vg-tam"), g = S.g;
      const x = S.mo ? g.cx : kep(v[0] * root.innerWidth, 34, root.innerWidth - 34), y = S.mo ? g.cy : kep(v[1] * root.innerHeight, 34, root.innerHeight - 34);
      k = { kieu: hub ? "doi" : "cuon", x0: e.clientX, y0: e.clientY, x, y, f: S.f, di: false };
    });
    root.addEventListener("pointermove", (e) => {
      if (!k || !tay.has(e.pointerId)) return;
      tay.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (k.kieu === "co") { if (tay.size === 2) datCo((k.s * cach()) / Math.max(20, k.d)); return; }
      const dx = e.clientX - k.x0, dy = e.clientY - k.y0;
      if (!k.di && Math.hypot(dx, dy) < 7) return;
      k.di = S.keo = true; S.boClick = true;
      if (k.kieu === "doi") { const v = nay(), t = (a, b) => Math.round(kep(a / b, 0, 1) * 1000) / 1000; S.h.luu([t(k.x + dx, root.innerWidth), t(k.y + dy, root.innerHeight), v[2]]); ve(); }
      else if (S.mo && S.g) { const f = kep(k.f - Math.round(dy / (P * S.g.s)), 0, ds().length - S.g.k); if (f !== S.f) { S.f = f; ve(); } }
    });
    const het = (e) => { tay.delete(e.pointerId); if (!tay.size) { k = null; S.keo = false; setTimeout(() => { S.boClick = false; }, 60); } };
    root.addEventListener("pointerup", het); root.addEventListener("pointercancel", het);
  }
  VN.vongMenu = {
    // h: {lay() → [fx, fy, s] | undefined, luu(v), md() → mặc định, escapeHtml}
    init(h) { S.h = h; if (!S.el) dung(); },
    bat(v) { S.bat = v; if (!v) S.mo = false; if (S.h && !S.keo) ve(); },
    mo,
  };
})(typeof window !== "undefined" ? window : globalThis);
