/*
 * giadat-form.js — form dò giá đất (mục 💰 Giá đất, #gd-card), 6 thẻ:
 *   tim  Đoạn đường: ô tìm tự hiểu (tên đường, xã, viết tắt QL9, "thửa 28 tờ 70", "2-5 triệu", gõ sai 1 ký tự), lọc, dò quanh một điểm,
 *        đường không có trong danh mục (chọn theo mặt cắt ngang)
 *   tinh Tính thửa: diện tích từng vị trí (rộng × sâu / nhập tay / thửa trên bản đồ cắt dải 30-60-90 m), các trường hợp Điều 4, 6, 7, 8, bảng cộng nhiều phần
 *   ss   So với 2026: tăng / giảm từng đoạn NQ 41 so với NQ 12 theo loại đất, chiều sâu thửa, bảng theo xã, đoạn không còn, tải Excel
 *   nn   Nông nghiệp, khoáng sản · khu  Phụ lục III, IV · luat  Quy định
 * Tính toán ở giadat-tinh.js (hàm thuần). Dữ liệu do giadat.js nạp: VN.giaDatFormInit(G, tiện ích).
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  if (typeof document === "undefined") return;
  const $ = (id) => document.getElementById(id);
  const S = { G: null, u: null, cm: null, ds: [], hien: 25, mo: -1, diem: null, chon: null, tong: [], thua: null };
  let e, tien, fmt;
  const luu = (k, v) => S.G.h.store.set("gt" + k, v), lay = (k, d) => S.G.h.store.get("gt" + k, d);
  const so = (id) => { const v = parseFloat(String($(id).value).replace(/\s/g, "").replace(",", ".")); return isFinite(v) && v > 0 ? v : 0; };
  const m2 = (v) => fmt(v, 2).replace(/,00$/, "");
  const don = (v) => (v == null ? "—" : Number(v).toLocaleString("vi-VN", { maximumFractionDigits: 1 }));
  const doanChu = (d) => [d.tu, d.den].filter(Boolean).join(" → ");
  const tenLoai = (id) => VN.gtLoai.find((l) => l.id === id).ten;
  const tenXa = (id) => S.G.data.nong_nghiep[id].ten;

  const TABS = [["tim", "🔎 Đoạn đường"], ["tinh", "🧮 Tính thửa"], ["ss", "📊 So với 2026"], ["nn", "🌾 Nông nghiệp"], ["khu", "🏭 Khu, cụm"], ["luat", "📖 Quy định"]];
  function the(t) {
    if (!TABS.some((x) => x[0] === t)) t = "tim";
    luu("Tab", t);
    for (const [k] of TABS) { $("gt-" + k).hidden = k !== t; document.querySelector(`#gt-tab [data-gt="${k}"]`).setAttribute("aria-selected", String(k === t)); }
    if (t === "ss") veSS();
    if (t === "tinh") { veNguonThua(); tinh(); }
  }

  function chenhHtml(moi, cu) {
    if (cu == null) return `<span class="gt-the moi">mới</span>`;
    const p = (moi / cu - 1) * 100;
    return Math.abs(p) < 0.05 ? `<span class="gt-the">= NQ 12</span>` : `<span class="gt-the ${p > 0 ? "tang" : "giam"}">${p > 0 ? "▲ +" : "▼ −"}${don(Math.abs(p))}%</span>`;
  }

  // ===================================================================== thẻ Đoạn đường
  function dungKhung() {
    const xa = Object.entries(S.G.data.nong_nghiep).sort((a, b) => a[1].ten.localeCompare(b[1].ten, "vi"));
    const opXa = xa.map(([k, v]) => `<option value="${k}">${e(v.ten)}</option>`).join("");
    const opLoai = VN.gtLoai.map((l) => `<option value="${l.id}">${e(l.ten)}</option>`).join("");
    $("gt-tab").innerHTML = TABS.map(([k, t]) => `<button type="button" role="tab" data-gt="${k}">${t}</button>`).join("");
    $("gt-tim").innerHTML = `
      <label class="field"><span>Tìm đường, xã, thửa, mức giá</span>
        <input id="gt-q" type="search" autocomplete="off" placeholder="vd: lê duẩn khe sanh · ql9 lao bảo · thửa 28 tờ 70 · 2-5 triệu"></label>
      <div class="gt-luoi">
        <label class="field"><span>Xã, phường, đặc khu</span><select id="gt-xa"><option value="">Tất cả 78</option>${opXa}</select></label>
        <label class="field"><span>Loại đất</span><select id="gt-loai">${opLoai}</select></label>
      </div>
      <div class="gt-nut"><span class="muted small">Dò quanh:</span>
        <button type="button" class="btn small" data-gt-do="cham">🎯 Chạm bản đồ</button><button type="button" class="btn small" data-gt-do="toi">📍 Vị trí của tôi</button>
        <button type="button" class="btn small" data-gt-do="thua" hidden>▱ Tâm thửa vừa đo</button></div>
      <div id="gt-quanh" class="gt-quanh" hidden></div>
      <details class="gt-gon"><summary>Lọc, sắp xếp thêm</summary><div class="gt-luoi">
        <label class="field"><span>So với NQ 12/2025</span><select id="gt-gc"><option value="">Tất cả</option><option>Thay đổi giá</option><option>Bổ sung</option><option value="Tách đoạn">Tách đoạn đường</option><option value="Thay đổi mô tả">Thay đổi mô tả đường</option><option value="khong">Không thay đổi</option></select></label>
        <label class="field"><span>Sắp xếp</span><select id="gt-sap"><option value="">Khớp nhất, theo phụ lục</option><option value="cao">Giá VT1 cao → thấp</option><option value="thap">Giá VT1 thấp → cao</option><option value="tang">Tăng nhiều nhất</option><option value="giam">Giảm nhiều nhất</option></select></label>
      </div><label class="gt-o"><input type="checkbox" id="gt-cohinh"> Chỉ đoạn xem được trên bản đồ</label></details>
      <details class="gt-gon" id="gt-khac"><summary>Đường không có trong danh mục? Chọn theo mặt cắt ngang</summary>
        <div class="gt-luoi"><label class="field"><span>Mặt cắt điểm đầu (m)</span><input id="gt-mc1" inputmode="decimal" placeholder="vd 5,5"></label>
        <label class="field"><span>Điểm cuối (nếu không đều)</span><input id="gt-mc2" inputmode="decimal"></label></div>
        <label class="gt-o"><input type="checkbox" id="gt-dat0"> Đường đất hoặc cấp phối (tính 0,9 lần)</label><div id="gt-khac-kq"></div></details>
      <div class="gt-dau"><span id="gt-dem" class="muted small"></span><button type="button" class="btn small ghost" id="gt-chep">📋 Chép bảng</button></div>
      <div id="gt-kq"></div>`;
    $("gt-tinh").innerHTML = `
      <div id="gt-chon"></div>
      <label class="field"><span>Loại đất</span><select id="gt-tl">${opLoai}</select></label>
      <div class="segmented gt-cach" role="tablist" aria-label="Cách nhập diện tích"><button type="button" data-gt-cach="cn">Rộng × sâu</button><button type="button" data-gt-cach="tay">Từng vị trí</button><button type="button" data-gt-cach="thua">Thửa trên bản đồ</button></div>
      <div data-cach="cn" class="gt-luoi"><label class="field"><span>Mặt tiền (m)</span><input id="gt-rong" inputmode="decimal" value="10"></label><label class="field"><span>Chiều sâu từ ranh đường (m)</span><input id="gt-sau" inputmode="decimal" value="45"></label></div>
      <div data-cach="tay" class="gt-luoi bon">${[1, 2, 3, 4].map((k) => `<label class="field"><span>VT${k} (m²)</span><input id="gt-s${k}" inputmode="decimal"></label>`).join("")}</div>
      <div data-cach="thua"><div class="gt-luoi"><label class="field"><span>Thửa</span><select id="gt-thua"></select></label><label class="field"><span>Cạnh giáp đường</span><select id="gt-canh"></select></label></div>
        <small class="muted" id="gt-thua-tt"></small></div>
      <details class="gt-gon" id="gt-db"><summary>Trường hợp riêng: lùi vị trí, giáp ranh, đường gom, nhiều mặt đường</summary>
        <label class="gt-o"><input type="checkbox" id="gt-lui"> Thửa không giáp đường: lùi 1 vị trí <small class="muted">(Đ4 k1 đ.e; không tích nếu thửa giáp đường phía trước cùng người sử dụng)</small></label>
        <div id="gt-che"><small class="muted">Phần bị thửa của người khác che khuất (Đ4 k1 đ.đ), m²:</small><div class="gt-luoi ba">${[1, 2, 3].map((k) => `<label class="field"><span>trong VT${k}</span><input id="gt-c${k}" inputmode="decimal"></label>`).join("")}</div></div>
        <label class="gt-o"><input type="checkbox" id="gt-dat"> Đường đất, cấp phối: 0,9 lần <small class="muted">(chỉ với "các tuyến đường còn lại")</small></label>
        <label class="field"><span>Giáp ranh trong 100 m với đoạn giá cao hơn (Đ7 k2): giá VT1 đoạn kia, đ/m²</span><input id="gt-giap" inputmode="numeric" placeholder="để trống nếu không"></label>
        <label class="field"><span>Đường gom quốc lộ, đường tỉnh chưa có trong bảng (Đ7 k3)</span><select id="gt-gom"><option value="1">Không áp dụng</option><option value="0.8">Đã rải nhựa / bê tông: 80%</option><option value="0.4">Quy hoạch / chưa đầu tư: 40%</option></select></label>
        <div id="gt-tang"><label class="field"><span>Giáp nhiều đường (Đ7 k1)</span><select id="gt-nhieu"><option value="">Không</option><option value="lien">Hai đường liền cạnh</option><option value="sau">Mặt trước và mặt sau</option></select></label>
          <div id="gt-lien" class="gt-luoi"><label class="field"><span>Mặt cắt đường 1 (m)</span><input id="gt-r1" inputmode="decimal"></label><label class="field"><span>Mặt cắt đường 2 (m)</span><input id="gt-r2" inputmode="decimal"></label>
            <label class="gt-o"><input type="checkbox" id="gt-n1" checked> Đường 1 nhựa / BT</label><label class="gt-o"><input type="checkbox" id="gt-n2" checked> Đường 2 nhựa / BT</label>
            <label class="field"><span>Diện tích cùng thuộc VT1 hai đường (m²)</span><input id="gt-ts" inputmode="decimal"></label></div>
          <label class="field" id="gt-tg-o"><span>Giá VT1 của đường kia nếu cao hơn, đ/m²</span><input id="gt-tg" inputmode="numeric"></label></div>
      </details>
      <div id="gt-ra"></div>
      <details class="gt-gon"><summary>Thêm đất vườn, nông nghiệp trong cùng thửa có đất ở</summary>
        <div class="gt-luoi ba"><label class="field"><span>Diện tích (m²)</span><input id="gt-vs" inputmode="decimal"></label><label class="field"><span>Vị trí</span><select id="gt-vv"><option value="0">VT1</option><option value="1">VT2</option><option value="2">VT3</option><option value="3">VT4</option></select></label>
        <label class="field"><span>Loại</span><select id="gt-vl"><option value="cln">Cây lâu năm</option><option value="hnk">Cây hằng năm</option><option value="nts">Thủy sản</option></select></label></div><div id="gt-vra"></div></details>
      <div id="gt-tong"></div>`;
    $("gt-ss").innerHTML = `<p class="muted small">Giá năm 2027 (NQ 41/2026) so với năm 2026 (NQ 12/2025). Giá năm 2026 đã đối chiếu với bản quét gốc Phụ lục II, III của NQ 12.</p>
      <div class="gt-luoi"><label class="field"><span>Xã, phường, đặc khu</span><select id="gt-sx"><option value="">Tất cả 78</option>${opXa}</select></label>
        <label class="field"><span>Loại đất</span><select id="gt-sl">${opLoai}</select></label>
        <label class="field"><span>Sắp xếp</span><select id="gt-ssap"><option value="tl">Đổi nhiều nhất (%)</option><option value="lech">Đổi nhiều nhất (đồng)</option><option value="pl">Theo phụ lục</option></select></label>
        <label class="field"><span>Chiều sâu thửa (m)</span><input id="gt-ssau" inputmode="decimal" placeholder="trống: so giá VT1"></label></div>
      <div id="gt-sloc" class="gt-sloc" role="group" aria-label="Lọc tăng giảm"></div><div id="gt-sghi" class="small muted"></div>
      <div class="gt-nut"><button type="button" class="btn small" id="gt-sxl">⬇ Tải Excel danh sách này</button></div>
      <div id="gt-skq"></div><div id="gt-sxa"></div>`;
    $("gt-nn").innerHTML = `<p class="muted small">Theo NQ 12/2025/NQ-HĐND, NQ 41 không sửa. VT1: cách đường giao thông, công trình thủy lợi, mặt nước chuyên dùng gần nhất không quá 500 m; VT2: còn lại.</p>
      <div class="gt-luoi"><label class="field"><span>Xã, phường, đặc khu</span><select id="gt-nx"><option value="">— Chọn —</option>${opXa}</select></label><label class="field"><span>Diện tích (m²), để tính tiền</span><input id="gt-ns" inputmode="decimal"></label></div><div id="gt-nkq"></div>
      <ul class="gt-ghi"><li>Chăn nuôi tập trung, nông nghiệp khác: bằng giá cây lâu năm cùng vị trí.</li><li>Rừng phòng hộ, đặc dụng: bằng giá rừng sản xuất.</li><li>Đất nông nghiệp trong cùng thửa có đất ở: 50% giá đất ở cùng vị trí, không thấp hơn giá nông nghiệp độc lập (tính ở thẻ 🧮).</li></ul>`;
    $("gt-khu").innerHTML = `<label class="field"><span>Tìm khu kinh tế, cửa khẩu, KCN, CCN</span><input id="gt-kq0" type="search" placeholder="vd: lao bảo · hòn la · cam lộ" autocomplete="off"></label><div id="gt-kkq"></div>`;
    $("gt-luat").innerHTML = luatHtml();
  }

  function mota(d, i) {
    const id = $("gt-loai").value, g = VN.gtGia(d, id), hinh = d.hinh || S.G.chung.some((t) => t.ds.includes(d));
    const k = S.diem && S.kc ? S.kc.get(i) : null;
    return `<li data-gt-i="${i}" class="${S.mo === i ? "mo" : ""}"><button type="button" class="gt-dong" aria-expanded="${S.mo === i}">
      <span class="sw line" style="background:${S.u.mauGia(d.o[0])}"></span><span class="gt-ten"><b>${e(d.duong)}</b>${doanChu(d) ? `<span>${e(doanChu(d))}</span>` : ""}
      <small class="muted">${e(d.xa)}${k != null ? ` · cách ${fmt(k, 0)} m` : ""}${hinh ? "" : " · chưa có trên bản đồ"}</small></span>
      <span class="gt-gia"><b>${don(g[0])}</b><small>VT1 đ/m²</small>${chenhHtml(g[0], (VN.gtGia12(d, id) || [null])[0])}</span></button>${S.mo === i ? chiTiet(d, i, hinh) : ""}</li>`;
  }
  function chiTiet(d, i, hinh) {
    const id = $("gt-loai").value, dat = coDat(d);
    return `<div class="gt-ct"><table class="gd-bang gt-nam"><thead><tr><th>đ/m²</th><th>VT1</th><th>VT2</th><th>VT3</th><th>VT4</th></tr></thead><tbody>${VN.gtLoai.map((l) =>
      `<tr class="${l.id === id ? "dang" : ""}"><th title="${e(l.ten)} — ${e(l.nguon)}">${e(l.ngan)}</th>${VN.gtGia(d, l.id).map((v) => `<td>${don(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <div class="small muted">Phụ lục I, II mục ${e(d.stt)}${d.xa_cu ? ` · xã, phường cũ: ${e(d.xa_cu)}` : ""}${d.gc ? ` · ${e(d.gc)}` : ""}${d.g12 != null ? ` · đất ở VT1 theo NQ 12: ${tien(d.g12)}` : " · không có giá NQ 12 tương ứng"}${d.ghi12 ? ` (${e(d.ghi12)})` : ""}${d.k ? ` · hệ số K tham khảo ${don(d.k)}` : ""}</div>
      ${d.mt12 ? `<div class="small muted">Mô tả cũ (NQ 12): ${e(d.mt12.filter(Boolean).join(" · "))}</div>` : ""}${dat ? `<div class="small muted">Đường đất, cấp phối cùng mặt cắt: 0,9 lần giá trên.</div>` : ""}
      <div class="gt-nut"><button type="button" class="btn small primary" data-gt-tinh="${i}">🧮 Tính giá thửa</button>${hinh ? `<button type="button" class="btn small" data-gt-bay="${i}">🗺 Xem bản đồ</button>` : ""}<button type="button" class="btn small" data-gt-chep="${i}">📋 Chép giá</button></div></div>`;
  }
  const coDat = (d) => !d.khu && (S.G.data.rieng[d.xa_id] || []).some(([s, t]) => s === d.stt && /0,9 lần/.test(t));

  function tim(giu) {
    const D = S.G.doan, loai = $("gt-loai").value, xa = $("gt-xa").value, sap = $("gt-sap").value, q = $("gt-q").value.trim();
    luu("Loai", loai); luu("Xa", xa);
    S.kc = null;
    if (S.diem) {
      const [lon, lat] = S.diem.ll, r = S.diem.r; S.kc = new Map();
      for (const { d, k } of S.u.doanGanNhat(lon, lat, D, r, 200)) S.kc.set(D.indexOf(d), k);
      for (const { d, k } of S.u.doanGanNhat(lon, lat, S.G.chung, r, 200)) for (const x of d.ds) { const i = D.indexOf(x); if (!S.kc.has(i) || S.kc.get(i) > k) S.kc.set(i, k); }
    }
    const coHinh = $("gt-cohinh").checked && new Set(S.G.chung.flatMap((t) => t.ds));
    const kq = VN.gtTim(D, S.cm, { q, xa, loai, gc: $("gt-gc").value, loc: (d, i) => (!S.kc || S.kc.has(i)) && (!coHinh || !!d.hinh || coHinh.has(d)) });
    let ds = kq.ds; const g = (i) => VN.gtGia(D[i], loai)[0], tl = (i) => D[i].o[0] / D[i].g12;
    if (sap === "tang" || sap === "giam") ds = ds.filter((i) => D[i].g12);
    const sx = { cao: (a, b) => g(b) - g(a), thap: (a, b) => g(a) - g(b), tang: (a, b) => tl(b) - tl(a), giam: (a, b) => tl(a) - tl(b) }[sap] || (S.kc && ((a, b) => S.kc.get(a) - S.kc.get(b)));
    if (sx) ds = ds.slice().sort(sx);
    S.ds = ds; if (!giu) { S.hien = 25; if (S.mo >= 0 && !ds.includes(S.mo)) { S.mo = -1; S.u.chiHien(null); } }
    const c = kq.cau, hieu = [];
    for (const [a, b] of Object.entries(kq.sua)) hieu.push(`“${a}” hiểu là “${b}”`);
    if (c.thua != null || c.to != null) hieu.push(`thửa / tờ nêu trong mô tả đoạn: ${[c.thua != null && "thửa " + c.thua, c.to != null && "tờ " + c.to].filter(Boolean).join(", ")}`);
    if (c.min != null || c.max != null) hieu.push(`giá VT1 ${c.min != null ? "từ " + fmt(c.min / 1e6, 1) : ""}${c.max != null ? " đến " + fmt(c.max / 1e6, 1) : ""} triệu`);
    $("gt-dem").textContent = `${fmt(ds.length, 0)} đoạn${hieu.length ? " · " + hieu.join(" · ") : ""}`;
    $("gt-chep").hidden = !ds.length;
    $("gt-kq").innerHTML = ds.length ? `<ul class="gt-ds">${ds.slice(0, S.hien).map((i) => mota(D[i], i)).join("")}</ul>${ds.length > S.hien ? `<button type="button" class="btn small" id="gt-them">Xem thêm ${Math.min(25, ds.length - S.hien)} đoạn</button>` : ""}`
      : `<p class="gt-trong">Không có đoạn phù hợp. ${S.kc && !S.kc.size ? trongQuanh() : c.thua != null || c.to != null ? "Bảng giá chỉ nêu số thửa ở đầu và cuối đoạn; dò theo tên đường hoặc 🎯 chạm bản đồ." : "Bớt từ khoá, bỏ lọc xã, hoặc chọn theo mặt cắt ngang ở trên."}</p>`;
    veKhac();
  }

  // dò quanh một điểm không ra: nêu đoạn gần nhất có hình tuyến
  function trongQuanh() {
    const [lon, lat] = S.diem.ll, g = S.u.doanGanNhat(lon, lat, S.G.doan.concat(S.G.chung), 20000, 1)[0];
    return `${g ? `Đoạn gần nhất có trên bản đồ: <b>${e(g.d.duong)}</b> (${e(g.d.xa)}), cách ${fmt(g.k / 1000, 1)} km. ` : ""}Bản đồ mới có hình khoảng một phần ba số đoạn, nên quanh đây vẫn có thể có đường trong bảng giá: chọn xã rồi tìm theo tên đường, hoặc chọn theo mặt cắt ngang.`;
  }

  // các dòng "đường còn lại" của xã khớp mặt cắt
  function veKhac() {
    const xa = $("gt-xa").value, v = VN.gtMatCat(so("gt-mc1"), so("gt-mc2")), o = $("gt-khac-kq");
    if (!xa || !v) { o.innerHTML = `<small class="muted">${xa ? "Nhập mặt cắt ngang: bề rộng phần đất giao thông gồm lòng, lề, vỉa hè theo bản đồ địa chính (Điều 8)." : "Chọn xã, phường ở trên trước."}</small>`; return; }
    const id = $("gt-loai").value, dat = $("gt-dat0").checked;
    const ds = S.G.doan.map((d, i) => [d, i]).filter(([d]) => String(d.xa_id) === xa && /còn lại/i.test(d.duong) && VN.gtTrongKhoang(VN.gtKhoangMatCat(d.tu), v));
    o.innerHTML = `<small class="muted">Mặt cắt áp dụng ${don(v)} m. Trước hết xem có tuyến đường tương đương đã có giá trong xã này hoặc xã liền kề; không có mới dùng dòng dưới đây.</small>` + (ds.length ? `<ul class="gt-ds">${ds.map(([d, i]) => {
      const g = VN.gtGia(d, id).map((x) => x * (dat && coDat(d) ? 0.9 : 1));
      return `<li><div class="gt-ct"><b>${e(d.duong)}</b><div class="small">${e(d.tu)}</div><div class="gd-vt">${e(tenLoai(id))}: VT1 <b>${don(g[0])}</b> · VT2 ${don(g[1])} · VT3 ${don(g[2])} · VT4 ${don(g[3])} đ/m²</div>${dat && !coDat(d) ? `<small class="gd-canh">Mục ${e(d.stt)} không có quy định 0,9 lần cho đường đất.</small>` : ""}
        <div class="gt-nut"><button type="button" class="btn small" data-gt-tinh="${i}" data-dat="${dat && coDat(d) ? 1 : ""}">🧮 Tính giá thửa</button></div></div></li>`; }).join("")}</ul>` : `<p class="gt-trong">Xã này không có dòng “đường còn lại” cho mặt cắt ${don(v)} m.</p>`);
  }

  // ---- dò quanh một điểm
  function datDiem(ll, ten) {
    S.diem = { ll, ten, r: +lay("R", "300") || 300 };
    if (S.mk) S.mk.remove();
    S.mk = new root.maplibregl.Marker({ color: "#1565c0" }).setLngLat(ll).addTo(S.G.map);
    veDiem(); the("tim"); tim();
  }
  function veDiem() {
    const o = $("gt-quanh"); o.hidden = !S.diem; if (!S.diem) return;
    o.innerHTML = `Quanh <b>${e(S.diem.ten)}</b>, bán kính <select id="gt-r" aria-label="Bán kính">${[100, 200, 300, 500, 1000, 2000].map((r) => `<option value="${r}"${r === S.diem.r ? " selected" : ""}>${fmt(r, 0)} m</option>`).join("")}</select> <button type="button" class="btn small" id="gt-boqh">✕ Bỏ</button>`;
  }
  function boDiem() { S.diem = null; if (S.mk) S.mk.remove(); S.mk = null; veDiem(); tim(); }
  function choCham() {
    if (S.cham) return S.cham();
    const map = S.G.map, cv = map.getCanvas(), nut = document.querySelector('[data-gt-do="cham"]');
    const xong = () => { map.off("click", bam); document.removeEventListener("keydown", phim); cv.style.cursor = ""; nut.classList.remove("primary"); S.cham = null; setTimeout(() => { VN.dangGhim = false; }, 0); };
    const bam = (ev) => { xong(); datDiem([ev.lngLat.lng, ev.lngLat.lat], "điểm vừa chạm"); };
    const phim = (ev) => { if (ev.key === "Escape") xong(); };
    if (VN.dangGhim || VN.dangVe) { S.G.h.toast("Đang đặt ghim / vẽ hình — xong việc đó trước"); return; }
    VN.dangGhim = true; S.cham = xong; cv.style.cursor = "crosshair"; nut.classList.add("primary");   // các lớp khác không mở ô thông tin
    map.on("click", bam); document.addEventListener("keydown", phim);
    const w = map.getContainer().closest(".map-wrap") || map.getContainer();
    if (root.matchMedia("(max-width: 820px)").matches) w.scrollIntoView({ behavior: "smooth", block: "start" });
    S.G.h.toast("Chạm vào thửa đất hoặc con đường trên bản đồ");
  }
  function viTriToi() {
    if (!navigator.geolocation) return S.G.h.toast("Thiết bị không hỗ trợ định vị");
    S.G.h.toast("Đang định vị…");
    navigator.geolocation.getCurrentPosition((p) => { const ll = [p.coords.longitude, p.coords.latitude]; datDiem(ll, `vị trí của tôi (±${fmt(p.coords.accuracy, 0)} m)`); S.G.map.flyTo({ center: ll, zoom: 16 }); },
      () => S.G.h.toast("Chưa lấy được vị trí — kiểm tra quyền định vị"), { enableHighAccuracy: true, timeout: 15000 });
  }
  const tam = (rows) => [rows.reduce((s, r) => s + r.lon, 0) / rows.length, rows.reduce((s, r) => s + r.lat, 0) / rows.length];

  // ===================================================================== thẻ Tính thửa
  function chon(d, dat) {
    S.chon = d; $("gt-tl").value = $("gt-loai").value;
    if (!VN.gtGia(d, $("gt-tl").value)) $("gt-tl").value = VN.gtLoai.find((l) => VN.gtGia(d, l.id)).id;
    // đoạn khác → các trường hợp riêng của thửa trước không còn đúng
    $("gt-lui").checked = false; $("gt-gom").value = "1"; $("gt-nhieu").value = ""; $("gt-dat").checked = !!dat;
    for (const k of ["gt-c1", "gt-c2", "gt-c3", "gt-giap", "gt-tg", "gt-r1", "gt-r2", "gt-ts"]) $(k).value = "";
    VN.moMuc && VN.moMuc("giadat"); the("tinh"); $("gd-card").scrollIntoView({ block: "start" });
  }
  function veChon() {
    const d = S.chon;
    $("gt-chon").innerHTML = d ? `<div class="gt-dangchon"><small class="muted">Đang tính theo</small><b>${e(d.duong || d.ten)}</b><div class="small">${e(doanChu(d) || d.doan || "")}</div><small class="muted">${e(d.xa || d.khu)}</small><button type="button" class="btn small" data-gt="tim">Đổi đoạn</button></div>`
      : `<div class="gt-trong">Chưa chọn đoạn đường. <button type="button" class="btn small primary" data-gt="tim">🔎 Chọn đoạn đường</button></div>`;
  }
  // các thửa đo được: bảng Kết quả + vùng đã vẽ → [{ma, ten, ll: [[lon, lat]]}]
  function dsThua() {
    const ra = [], r = (S.rows || []).slice();
    if (r.length >= 3) ra.push({ ma: "kq", ten: `Bảng Kết quả (${r.length} điểm)`, dinh: r.sort((a, b) => VN.comparePointNames(a.name, b.name)).map((x) => ({ ten: x.name, ll: [x.lon, x.lat], xy: [x.x, x.y] })) });
    for (const h of VN.hinhVeDs ? VN.hinhVeDs() : []) if (h.loai === "vung" && h.pts && h.pts.length >= 3) {
      const l0 = S.G.h.getLon0 ? S.G.h.getLon0() : 106.25;
      ra.push({ ma: "hv" + h.id, ten: `Hình vẽ: ${h.ten}`, dinh: h.pts.map((p, i) => ({ ten: String(i + 1), ll: p, xy: VN.wgs84ToVn2000(p[1], p[0], 0, l0).slice(0, 2) })) });
    }
    return ra;
  }
  function veNguonThua() {
    veChon();
    const ds = dsThua(), cu = $("gt-thua").value; S.dsThua = ds;
    $("gt-thua").innerHTML = ds.length ? ds.map((t) => `<option value="${e(t.ma)}">${e(t.ten)}</option>`).join("") : `<option value="">Chưa có thửa</option>`;
    if (ds.some((t) => t.ma === cu)) $("gt-thua").value = cu;
    veCanh();
  }
  function veCanh() {
    const t = S.dsThua.find((x) => x.ma === $("gt-thua").value), o = $("gt-canh"); S.thua = t || null;
    if (!t) { o.innerHTML = ""; $("gt-thua-tt").textContent = "Chuyển đổi toạ độ ≥ 3 điểm hoặc vẽ vùng (mục ✏️) để có thửa."; return; }
    const n = t.dinh.length, canh = t.dinh.map((a, i) => { const b = t.dinh[(i + 1) % n]; return { i, dai: Math.hypot(b.xy[0] - a.xy[0], b.xy[1] - a.xy[1]), giua: [(a.ll[0] + b.ll[0]) / 2, (a.ll[1] + b.ll[1]) / 2], ten: `${a.ten}–${b.ten}` }; });
    let k = canh.reduce((m, c) => (c.dai > m.dai ? c : m)).i, gan = "";
    const h = S.chon && S.chon.hinh;
    if (h) { const s = canh.filter((c) => c.dai > 0.5).map((c) => [VN.khoangCachToiDuong(c.giua[0], c.giua[1], h), c.i]).sort((a, b) => a[0] - b[0]); k = s[0][1]; gan = `Đã chọn sẵn cạnh gần đường nhất (cách tim đường ${fmt(s[0][0], 0)} m).`; }
    o.innerHTML = canh.map((c) => `<option value="${c.i}"${c.i === k ? " selected" : ""}>${e(c.ten)} · ${m2(c.dai)} m</option>`).join("");
    $("gt-thua-tt").textContent = `${gan} Diện tích chia theo khoảng cách vuông góc tới cạnh này; cạnh phải trùng ranh đất giao thông.`.trim();
  }
  function dienTich() {
    const c = lay("Cach", "cn");
    if (c === "tay") return { dt: [1, 2, 3, 4].map((k) => so("gt-s" + k)) };
    if (c === "thua") { if (!S.thua || $("gt-canh").value === "") return { dt: [0, 0, 0, 0] }; const p = S.thua.dinh.map((d) => d.xy), k = +$("gt-canh").value; return { dt: VN.gtChiaDai(p, k) || [0, 0, 0, 0], cu: (D) => VN.gtChiaDai(p, k, D) }; }
    return { dt: VN.gtChiaChuNhat(so("gt-rong"), so("gt-sau")), cu: (D) => VN.gtChiaChuNhat(so("gt-rong"), so("gt-sau"), D) };
  }

  function tinh() {
    const cach = lay("Cach", "cn");
    document.querySelectorAll("#gt-tinh [data-cach]").forEach((x) => { x.hidden = x.dataset.cach !== cach; });
    document.querySelectorAll("#gt-tinh [data-gt-cach]").forEach((x) => x.setAttribute("aria-selected", String(x.dataset.gtCach === cach)));
    const id = $("gt-tl").value, l = VN.gtLoai.find((x) => x.id === id), nhieu = l.tang ? $("gt-nhieu").value : "";
    $("gt-tang").hidden = !l.tang; $("gt-lien").hidden = nhieu !== "lien"; $("gt-tg-o").hidden = !nhieu; $("gt-che").hidden = $("gt-lui").checked;
    const ra = $("gt-ra"), d = S.chon; S.kq = null; veVuon(); veTong();
    if (!d) { ra.innerHTML = ""; return; }
    const g = VN.gtGia(d, id);
    if (!g) { ra.innerHTML = `<p class="gt-trong">Bảng giá không quy định giá ${e(l.ten.toLowerCase())} cho khu này.</p>`; return; }
    $("gt-dat").disabled = !coDat(d); if (!coDat(d)) $("gt-dat").checked = false;
    const { dt, cu } = dienTich(), lui = $("gt-lui").checked, gom = +$("gt-gom").value, che = [1, 2, 3].map((k) => so("gt-c" + k));
    const giap1 = l.tang ? so("gt-giap") : 0, giap = giap1 ? g.map((v) => (v / g[0]) * giap1) : null; $("gt-giap").disabled = !l.tang;
    const mt = VN.gtMucTang({ lien: nhieu === "lien", truocSau: nhieu === "sau", rong1: so("gt-r1"), rong2: so("gt-r2"), nhua1: $("gt-n1").checked, nhua2: $("gt-n2").checked });
    const thieu = nhieu === "lien" && !(so("gt-r1") && so("gt-r2"));
    const s1 = lui ? 0 : Math.max(0, dt[0] - che[0]);
    const kq = VN.gtTinhGia({ gia: g, dt, che, lui, gom, dat: $("gt-dat").checked, giap, tang: nhieu && !thieu ? { tyLe: mt.tyLe, dt: nhieu === "sau" ? s1 : so("gt-ts"), gia: so("gt-tg") } : null });
    if (thieu) kq.loi.push("Nhập mặt cắt hai đường để xác định mức tăng.");
    else if (nhieu === "lien" && !so("gt-ts")) kq.loi.push(`Mức tăng ${mt.tyLe * 100}% (${mt.can}) — nhập diện tích cùng thuộc VT1 của hai đường.`);
    if (giap1 && giap1 <= g[0]) kq.loi.push("Giáp ranh chỉ áp dụng khi đoạn kia có giá cao hơn.");
    const rieng = lui || che.some(Boolean) || giap || gom !== 1 || nhieu || $("gt-dat").checked;
    let ss = "";
    if (!rieng && cu && d.g12 && kq.tien) {
      const D12 = cu(l.dai12), t = [1, 0.7, 0.5, 0.3].reduce((s, h, i) => s + D12[i] * d.g12 * l.g12 * h, 0);
      ss = `<div class="small muted">Ước theo NQ 12 (dải ${l.dai12.join("/")} m): ${fmt(t, 0)} đ → ${kq.tien >= t ? "tăng" : "giảm"} ${don(Math.abs(kq.tien / t - 1) * 100)}%.</div>`;
    }
    S.kq = { ...kq, loai: l, d };
    ra.innerHTML = `${kq.loi.map((t) => `<div class="gt-canh">⚠ ${e(t)}</div>`).join("")}
      <table class="gd-bang gt-bang"><thead><tr><th>Phần diện tích</th><th>m²</th><th>đ/m²</th><th>Thành tiền</th></tr></thead><tbody>${kq.dong.map((x) => `<tr><th>${x.vt ? "Vị trí " + x.vt : "Giáp nhiều đường"}${x.ghi ? `<small>${e(x.ghi)}${x.vt && x.tinh !== x.vt ? ` → giá VT${x.tinh}` : ""}</small>` : ""}</th><td>${m2(x.dt)}</td><td>${don(x.gia)}</td><td>${fmt(x.tien, 0)}</td></tr>`).join("") || `<tr><td colspan="4">Nhập diện tích để tính</td></tr>`}</tbody></table>
      <div class="gt-ketqua"><span>${e(l.ten)} · ${m2(kq.dt)} m²</span><b>${fmt(kq.tien, 0)} đ</b>${kq.dt ? `<small>bình quân ${fmt(kq.tien / kq.dt, 0)} đ/m²</small>` : ""}</div>${ss}
      <div class="gt-nut"><button type="button" class="btn small" id="gt-cong"${kq.tien ? "" : " disabled"}>＋ Cộng vào bảng tổng</button></div>
      <small class="muted">Tính theo bảng giá, chưa phải nghĩa vụ tài chính. Vị trí thửa do cơ quan có thẩm quyền xác định.${VN.gtDaHieuLuc() ? "" : " Giá này áp dụng từ 01/01/2027."}</small>`;
  }
  function veVuon() {
    const o = $("gt-vra"), d = S.chon, s = so("gt-vs"); S.vuon = null;
    if (!d || !d.o) { o.innerHTML = `<small class="muted">Chọn đoạn đường có giá đất ở trước.</small>`; return; }
    const v = +$("gt-vv").value, id = $("gt-vl").value, nn = S.G.data.nong_nghiep[d.xa_id][id][0], g = VN.gtGiaVuon(d.o[v] * ($("gt-dat").checked ? 0.9 : 1) * +$("gt-gom").value, nn);
    S.vuon = { dt: s, tien: s * g, ten: `Đất nông nghiệp cùng thửa đất ở, VT${v + 1}` };
    o.innerHTML = `<small class="muted">50% giá đất ở VT${v + 1}, tối thiểu bằng giá nông nghiệp VT1 của xã (${tien(nn)}): <b>${don(g)}</b> đ/m²${s ? ` → <b>${fmt(s * g, 0)} đ</b>` : ""}</small><div class="gt-nut"><button type="button" class="btn small" id="gt-congv"${s ? "" : " disabled"}>＋ Cộng vào bảng tổng</button></div>`;
  }
  function veTong() {
    const t = S.tong;
    $("gt-tong").innerHTML = t.length ? `<h3>Bảng tổng</h3><table class="gd-bang gt-bang"><tbody>${t.map((x, i) => `<tr><th>${e(x.ten)}<small>${e(x.noi)}</small></th><td>${m2(x.dt)} m²</td><td>${fmt(x.tien, 0)}</td><td><button type="button" class="td-nut" data-gt-xoa="${i}" aria-label="Bỏ dòng này">✕</button></td></tr>`).join("")}</tbody></table>
      <div class="gt-ketqua"><span>Tổng ${m2(t.reduce((s, x) => s + x.dt, 0))} m²</span><b>${fmt(t.reduce((s, x) => s + x.tien, 0), 0)} đ</b></div><div class="gt-nut"><button type="button" class="btn small" id="gt-cheptong">📋 Chép bảng tổng</button><button type="button" class="btn small ghost" id="gt-xoatong">Xoá hết</button></div>` : "";
  }

  // ===================================================================== nông nghiệp, khu, quy định
  function veNN() {
    const x = S.G.data.nong_nghiep[$("gt-nx").value], s = so("gt-ns"); if (!x) { $("gt-nkq").innerHTML = ""; return; }
    const o = (v) => (v == null ? "—" : `${tien(v)}${s ? `<small>${fmt(v * s, 0)} đ</small>` : ""}`);
    $("gt-nkq").innerHTML = `<table class="gd-bang gt-bang"><thead><tr><th>${e(x.ten)} · ${e(x.nhom)}</th><th>VT1</th><th>VT2</th></tr></thead><tbody>${[["Trồng cây hằng năm", x.hnk], ["Trồng cây lâu năm", x.cln], ["Nuôi trồng thủy sản", x.nts]].map(([t, a]) => `<tr><th>${t}</th><td>${o(a[0])}</td><td>${o(a[1])}</td></tr>`).join("")}
      ${[["Rừng sản xuất", x.rsx], ["Làm muối", x.lmu], ["Hoạt động khoáng sản", x.ks]].map(([t, v]) => (v == null ? "" : `<tr><th>${t}</th><td colspan="2">${o(v)}</td></tr>`)).join("")}</tbody></table><small class="muted">đ/m²${s ? `; dòng nhỏ: thành tiền cho ${m2(s)} m²` : ""}</small>`;
  }
  function veKhu() {
    const tu = VN.gtChuan($("gt-kq0").value).split(" ").filter(Boolean), khop = (...a) => { const s = " " + VN.gtChuan(a.join(" ")); return tu.every((t) => s.includes(" " + t)); };
    const c = S.G.data.kcn.filter((x) => khop(x.loai, x.ten, x.o_dau)); let khu = "", h = "";
    S.G.data.kkt.forEach((x, i) => { if (!khop(x.khu, x.ten, x.doan)) return; if (x.khu !== khu) { khu = x.khu; h += `<li class="gt-nhom">${e(khu)}</li>`; }
      h += `<li><div class="gt-ct"><b>${e(x.ten)}</b>${x.doan ? `<div class="small">${e(x.doan)}</div>` : ""}<div class="gd-vt">${x.tm[0] == null ? "" : `TMDV: ${x.tm.map(tien).join(" · ")}<br>`}${x.sx[0] == null ? "" : `SXKD, công cộng có KD: ${x.sx.map(tien).join(" · ")}`}</div><small class="muted">${x.moi ? "Mục mới, NQ 12 chưa có" : "Bằng giá NQ 12"}</small><div class="gt-nut"><button type="button" class="btn small" data-gt-kkt="${i}">🧮 Tính giá thửa</button></div></div></li>`; });
    $("gt-kkq").innerHTML = `<h3>Khu kinh tế, cửa khẩu, sân bay, cao tốc <small class="muted">Phụ lục III, VT1–VT4 đ/m²</small></h3>${h ? `<ul class="gt-ds">${h}</ul>` : `<p class="gt-trong">Không có khu phù hợp.</p>`}
      <h3>Khu, cụm công nghiệp <small class="muted">Phụ lục IV, một mức giá</small></h3>${c.length ? `<table class="gd-bang gt-bang"><tbody>${c.map((x) => `<tr><th>${e(x.ten)}<small>${e(x.o_dau)}</small></th><td>${tien(x.gia)}${x.g12 && x.g12 !== x.gia ? `<small>NQ 12: ${tien(x.g12)}</small>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="gt-trong">Không có khu, cụm phù hợp.</p>`}`;
  }
  function luatHtml() {
    const muc = [["Vị trí theo khoảng cách (Đ4 k1)", "Từ ranh giới đất giao thông: VT1 đến 30 m, VT2 trên 30–60 m, VT3 trên 60–90 m, VT4 phần còn lại. NQ 12 tính TMDV, SXKD theo 60/120/180 m."],
      ["Lùi 1 vị trí (Đ4 k1 đ.đ, e, g)", "Phần bị thửa của người khác che khuất; thửa không giáp đường (theo đường gần nhất). VT4 giữ nguyên. Không lùi nếu cùng người sử dụng đất. Đường không được đấu nối thì không dùng để xác định vị trí."],
      ["Hệ số 70% (Đ6 k5, 6, 7)", "Đất công cộng có mục đích kinh doanh, trụ sở, sự nghiệp, tôn giáo, nghĩa trang… tính bằng 70% mức giá tham chiếu; NQ 12 là 100%."],
      ["Giáp nhiều đường (Đ7 k1)", "Đất ở, TMDV: một mức tăng cao nhất. 20% khi đường ≥ 10,5 m và ≥ 3,5 m đều nhựa hoặc bê tông; 10% khi cả hai ≥ 3,5 m nhựa hoặc bê tông; 5% các trường hợp còn lại và thửa có mặt trước, mặt sau giáp đường."],
      ["Giáp ranh (Đ7 k2)", "Trong 100 m từ điểm giáp ranh vào đoạn giá thấp: bình quân hai đoạn, khi hơn 50% mặt tiền nằm trong phạm vi đó."],
      ["Đường gom (Đ7 k3)", "Chưa có trong bảng giá: 80% giá quốc lộ, đường tỉnh nếu đã rải nhựa hoặc bê tông; 40% nếu là quy hoạch hoặc chưa đầu tư. NQ 12: 80% chung."],
      ["Mặt cắt ngang (Đ8 mới)", "Bề rộng phần đất giao thông gồm lòng, lề, vỉa hè. Không đều: trung bình hai điểm giới hạn mặt tiền."],
      ["Cần hướng dẫn thêm", "NQ 41 thay “bằng mức giá đất” thành “bằng 70% mức giá đất” ở cả khoản 7 Điều 6, nên mặt nước chuyên dùng nuôi trồng thủy sản cũng bị tính 70% theo câu chữ. Đường nội bộ dự án (Đ7 k4) form chưa tính."]];
    const D = S.G.data;
    return `<dl class="gt-luat">${muc.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>
      <details class="gt-gon"><summary>Nội dung sửa đổi của NQ 41/2026</summary>${D.nq41.map((p) => `<p>${e(p)}</p>`).join("")}</details><details class="gt-gon"><summary>Phụ lục V: cách xác định vị trí, tăng giảm, mặt cắt</summary>${D.pl5.map((p) => `<p>${e(p)}</p>`).join("")}</details>`;
  }

  // ===================================================================== sự kiện
  // ===================================================================== thẻ So với 2026
  const KIEU = [["tang", "Tăng"], ["giam", "Giảm"], ["bang", "Không đổi"], ["moi", "Không có giá 2026"], ["con", "Không còn ở NQ 41"]];
  const pt = (v) => `${v > 0 ? "+" : "−"}${don(Math.abs(v * 100))}%`;
  const lechHtml = (r) => (r.kieu === "moi" ? `<span class="gt-the moi">không so được</span>` : r.kieu === "bang" ? `<span class="gt-the">không đổi</span>` : `<span class="gt-the ${r.kieu}">${r.kieu === "tang" ? "▲" : "▼"} ${pt(r.tl)}</span>`);
  function veSS(giu) {
    const G = S.G, id = $("gt-sl").value, xa = $("gt-sx").value, sau = so("gt-ssau"), sap = $("gt-ssap").value, l = VN.gtLoai.find((x) => x.id === id);
    luu("SsLoai", id); luu("SsXa", xa); if (!giu) S.shien = 25;
    const nhom = { tang: [], giam: [], bang: [], moi: [], con: G.data.con12.filter((d) => !xa || String(d.xa_id) === xa) }, theoXa = new Map();
    G.doan.forEach((d, i) => {
      const r = VN.gtSoSanh(d, id, sau); if (!r) return; r.d = d; r.i = i;
      if (!xa) { let x = theoXa.get(d.xa_id); if (!x) theoXa.set(d.xa_id, (x = { ten: d.xa, tang: 0, giam: 0, bang: 0, moi: 0, t: 0, n: 0 })); x[r.kieu]++; if (r.tl != null) { x.t += r.tl; x.n++; } }
      if (!xa || String(d.xa_id) === xa) nhom[r.kieu].push(r);
    });
    let k = lay("SsKieu", "tang"); if (!nhom[k]) k = "tang";
    $("gt-sloc").innerHTML = KIEU.map(([a, t]) => `<button type="button" data-gt-sk="${a}" aria-pressed="${a === k}"><b>${fmt(nhom[a].length, 0)}</b>${t}</button>`).join("");
    const ds = nhom[k].slice(); if (sap !== "pl" && (k === "tang" || k === "giam")) ds.sort((a, b) => Math.abs(b[sap]) - Math.abs(a[sap]));
    S.ss = { k, ds, id, sau };
    const ghi = [`${sau ? `Giá bình quân 1 m² của thửa sâu ${don(sau)} m` : "Giá vị trí 1"}, đ/m²`];
    if (id !== "o") ghi.push(`${l.ngan}: NQ 12 tính vị trí theo 60/120/180 m, NQ 41 theo 30/60/90 m. Thửa sâu hơn 30 m giảm thêm; nhập chiều sâu để thấy`);
    if (id === "cc" || id === "ts") ghi.push("năm 2026 tính 100% mức tham chiếu, năm 2027 còn 70%");
    if (k === "moi") ghi.push("đoạn mới, đoạn tách, gộp hoặc dự án chưa có giá riêng trong NQ 12");
    if (k === "con") ghi.push("giá đất ở VT1 năm 2026 của các dòng không thấy dòng tương ứng ở NQ 41; có thể đã gộp, đổi tên hoặc bỏ");
    $("gt-sghi").textContent = ghi.join(". ") + ".";
    $("gt-skq").innerHTML = ds.length ? `<ul class="gt-ds">${ds.slice(0, S.shien).map((r) => { const d = r.d || r;
      return `<li><${r.d ? `button type="button" data-gt-mo="${r.i}"` : "div"} class="gt-sd"><span class="gt-ten"><b>${e(d.duong)}</b>${doanChu(d) ? `<span>${e(doanChu(d))}</span>` : ""}<small class="muted">${e(tenXa(d.xa_id))}</small></span>
        <span class="gt-gia">${r.d ? `<b>${don(Math.round(r.moi))}</b><small>${r.cu == null ? "" : "2026: " + don(Math.round(r.cu))}</small>${lechHtml(r)}` : `<b>${don(d.o)}</b><small>năm 2026</small>`}</span></${r.d ? "button" : "div"}></li>`; }).join("")}</ul>${ds.length > S.shien ? `<button type="button" class="btn small" id="gt-sthem">Xem thêm ${Math.min(25, ds.length - S.shien)} dòng</button>` : ""}` : `<p class="gt-trong">Không có dòng nào.</p>`;
    $("gt-sxa").innerHTML = xa ? "" : `<details class="gt-gon"${S.sxaMo ? " open" : ""}><summary>Tổng hợp theo xã, phường</summary><table class="gd-bang"><thead><tr><th>Xã, phường</th><th>Tăng</th><th>Giảm</th><th>Không đổi</th><th>TB</th></tr></thead><tbody>${[...theoXa].sort((a, b) => b[1].t / (b[1].n || 1) - a[1].t / (a[1].n || 1)).map(([m, x]) =>
      `<tr><th><button type="button" class="gt-lk" data-gt-sxa="${m}">${e(x.ten)}</button></th><td>${x.tang}</td><td>${x.giam}</td><td>${x.bang}</td><td>${!x.n ? "—" : Math.abs(x.t / x.n) < 0.0005 ? "0%" : pt(x.t / x.n)}</td></tr>`).join("")}</tbody></table><small class="muted">TB: bình quân số học tỉ lệ thay đổi của các đoạn có giá cả hai năm.</small></details>`;
  }
  function taiSS() {
    const { k, ds, id, sau } = S.ss, ten = KIEU.find((x) => x[0] === k)[1], l = tenLoai(id);
    const dau = [["So sánh giá đất Quảng Trị năm 2027 (NQ 41/2026/NQ-HĐND) với năm 2026 (NQ 12/2025/NQ-HĐND)"], [k === "con" ? "Đất ở VT1 năm 2026 của các dòng không còn ở NQ 41" : `${l}, ${sau ? `bình quân thửa sâu ${don(sau)} m` : "vị trí 1"}, đ/m². Nhóm: ${ten}`], []];
    const hang = k === "con" ? [["Xã, phường", "Mục NQ 12", "Đường", "Từ", "Đến", "Đất ở VT1 2026"], ...ds.map((d) => [tenXa(d.xa_id), d.stt, d.duong, d.tu, d.den, d.o])]
      : [["Xã, phường", "Mục NQ 41", "Đường", "Từ", "Đến", "Năm 2026", "Năm 2027", "Chênh lệch", "Tỉ lệ (%)", "Ghi chú"], ...ds.map((r) => [r.d.xa, r.d.stt, r.d.duong, r.d.tu, r.d.den, r.cu == null ? "" : Math.round(r.cu), Math.round(r.moi), r.lech == null ? "" : Math.round(r.lech), r.tl == null ? "" : Math.round(r.tl * 1000) / 10, r.d.ghi12 || r.d.gc || ""])];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([VN.xlsxGhi([{ ten: "So sánh", hang: dau.concat(hang) }])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = `so_sanh_gia_dat_2027_2026_${k}.xlsx`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  function chep(t) { navigator.clipboard.writeText(t).then(() => S.G.h.toast("Đã sao chép"), () => S.G.h.toast("Trình duyệt không cho sao chép")); }
  const chuGia = (d) => [`${d.duong}${doanChu(d) ? ` (${doanChu(d)})` : ""} — ${d.xa}`, ...VN.gtLoai.map((l) => `${l.ten}: ${VN.gtGia(d, l.id).map((v, i) => `VT${i + 1} ${don(v)}`).join(" · ")} đ/m²`), "Nguồn: NQ 41/2026/NQ-HĐND tỉnh Quảng Trị, áp dụng từ 01/01/2027"].join("\n");

  function init(G, u) {
    S.G = G; S.u = u; e = G.h.escapeHtml; tien = u.tien; fmt = G.h.fmt; S.cm = VN.gtChiMuc(G.doan, (d) => d.xa);
    dungKhung(); S.rows = G.lastRows || [];
    $("gd-nguon").innerHTML = u.NGUON();
    $("gt-hieuluc").innerHTML = VN.gtDaHieuLuc() ? "Đang áp dụng từ 01/01/2027." : "<b>Áp dụng từ 01/01/2027.</b> Hồ sơ đến hết 31/12/2026 vẫn theo NQ 12/2025/NQ-HĐND.";
    $("gt-hieuluc").classList.toggle("cho", !VN.gtDaHieuLuc());
    $("gt-loai").value = lay("Loai", "o"); $("gt-xa").value = lay("Xa", ""); $("gt-nx").value = lay("Xa", "");
    $("gt-sl").value = lay("SsLoai", "o"); $("gt-sx").value = lay("SsXa", "");
    let cho; const card = $("gd-card");
    card.addEventListener("input", (ev) => {
      const t = ev.target;
      if (t.id === "gt-q") { clearTimeout(cho); cho = setTimeout(() => tim(), 150); }
      else if (t.id === "gt-mc1" || t.id === "gt-mc2") veKhac();
      else if (t.id === "gt-ns") veNN();
      else if (t.id === "gt-ssau") { clearTimeout(cho); cho = setTimeout(() => veSS(), 200); }
      else if (t.id === "gt-kq0") veKhu();
      else if (t.closest("#gt-tinh") && t.tagName === "INPUT" && t.type !== "checkbox") tinh();
    });
    card.addEventListener("change", (ev) => {
      const t = ev.target;
      if (["gt-xa", "gt-loai", "gt-gc", "gt-sap", "gt-cohinh"].includes(t.id)) tim();
      else if (["gt-sx", "gt-sl", "gt-ssap"].includes(t.id)) veSS();
      else if (t.id === "gt-dat0") veKhac();
      else if (t.id === "gt-r") { S.diem.r = +t.value; luu("R", t.value); tim(); }
      else if (t.id === "gt-nx") veNN();
      else if (t.id === "gt-thua") { veCanh(); tinh(); }
      else if (t.closest("#gt-tinh") && (t.tagName === "SELECT" || t.type === "checkbox")) tinh();
    });
    // các nút data-gt-* có cả trong ô thông tin trên bản đồ và khung Kết quả
    document.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-gt-tinh],[data-gt-mo]"); if (!b) return;
      ev.preventDefault();
      if (b.dataset.gtTinh != null) return chon(G.doan[+b.dataset.gtTinh], b.dataset.dat);
      const i = +b.dataset.gtMo; S.diem = null; if (S.mk) S.mk.remove(); veDiem();
      $("gt-q").value = G.doan[i].duong; $("gt-xa").value = G.doan[i].xa_id; $("gt-gc").value = ""; $("gt-sap").value = ""; $("gt-cohinh").checked = false; S.mo = i;
      if (VN.moMuc) VN.moMuc("giadat"); the("tim"); tim();
      u.chiHien(G.doan[i], { bay: true });
      const p = S.ds.indexOf(i); if (p >= S.hien) { S.hien = p + 5; tim(true); }
      const li = document.querySelector(`#gt-kq [data-gt-i="${i}"]`); if (li) li.scrollIntoView({ block: "center" });
    });
    card.addEventListener("click", (ev) => {
      const t = ev.target.closest("button"); if (!t) return; const s = t.dataset;
      if (s.gt) the(s.gt);
      else if (s.gtSk) { luu("SsKieu", s.gtSk); veSS(); const n = document.querySelector(`#gt-sloc [data-gt-sk="${s.gtSk}"]`); if (n) n.focus({ preventScroll: true }); }
      else if (s.gtSxa) { $("gt-sx").value = s.gtSxa; veSS(); $("gt-ss").scrollIntoView({ block: "nearest" }); }
      else if (t.id === "gt-sthem") { S.shien += 25; veSS(true); }
      else if (t.id === "gt-sxl") taiSS();
      else if (s.gtCach) { luu("Cach", s.gtCach); tinh(); }
      else if (s.gtDo) { if (s.gtDo === "cham") choCham(); else if (s.gtDo === "toi") viTriToi(); else datDiem(tam(S.rows), "tâm thửa vừa đo"); }
      else if (s.gtBay) {   // điện thoại: bản đồ nằm trên danh sách → cuộn tới bản đồ, không mở ô thông tin (dòng đang mở đã đủ giá)
        if (root.matchMedia("(max-width: 820px)").matches) { u.chiHien(G.doan[+s.gtBay], { bay: true }); G.map.getContainer().scrollIntoView({ behavior: "smooth", block: "start" }); }
        else u.bayToi(G.doan[+s.gtBay]);
      }
      else if (s.gtChep) chep(chuGia(G.doan[+s.gtChep]));
      else if (s.gtKkt) chon(G.data.kkt[+s.gtKkt]);
      else if (s.gtXoa) { S.tong.splice(+s.gtXoa, 1); veTong(); }
      else if (t.classList.contains("gt-dong")) { const i = +t.closest("li").dataset.gtI; S.mo = S.mo === i ? -1 : i; tim(true); u.chiHien(S.mo < 0 ? null : G.doan[i], { bay: true }); const n = document.querySelector(`#gt-kq [data-gt-i="${i}"] .gt-dong`); if (n) n.focus({ preventScroll: true }); }
      else if (t.id === "gt-them") { S.hien += 25; tim(true); }
      else if (t.id === "gt-boqh") boDiem();
      else if (t.id === "gt-chep") { const id = $("gt-loai").value; chep([["Xã, phường", "Mục", "Đường", "Từ", "Đến", "VT1", "VT2", "VT3", "VT4", "Ghi chú"], ...S.ds.map((i) => { const d = G.doan[i]; return [d.xa, d.stt, d.duong, d.tu, d.den, ...VN.gtGia(d, id).map((v) => String(v).replace(".", ",")), d.gc || ""]; })].map((r) => r.join("\t")).join("\n")); }
      else if (t.id === "gt-cong") { S.tong.push({ ten: S.kq.loai.ten, noi: S.kq.d.duong || S.kq.d.ten, dt: S.kq.dt, tien: S.kq.tien }); veTong(); }
      else if (t.id === "gt-congv") { S.tong.push({ ...S.vuon, noi: S.chon.duong }); veTong(); }
      else if (t.id === "gt-xoatong") { S.tong = []; veTong(); }
      else if (t.id === "gt-cheptong") chep([...S.tong.map((x) => `${x.ten} (${x.noi})\t${m2(x.dt)} m²\t${fmt(x.tien, 0)} đ`), `Tổng\t${m2(S.tong.reduce((a, x) => a + x.dt, 0))} m²\t${fmt(S.tong.reduce((a, x) => a + x.tien, 0), 0)} đ`, "Theo NQ 41/2026/NQ-HĐND tỉnh Quảng Trị, áp dụng từ 01/01/2027"].join("\n"));
    });
    document.addEventListener("vn-hinhve", () => { if (!$("gt-tinh").hidden) { veNguonThua(); tinh(); } });
    capNhat(S.rows); tim(); veNN(); veKhu(); the(lay("Tab", "tim"));
  }
  function capNhat(rows) {
    S.rows = rows || []; if (!S.G) return;
    document.querySelector('[data-gt-do="thua"]').hidden = !S.rows.length;
    if (!$("gt-tinh").hidden) { veNguonThua(); tinh(); }
  }
  VN.giaDatFormInit = init;
  VN.giaDatFormRows = capNhat;
})(typeof window !== "undefined" ? window : globalThis);
