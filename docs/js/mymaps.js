/*
 * Đưa kết quả lên Google My Maps để có đường liên kết chia sẻ.
 * Google KHÔNG có API cho My Maps (ứng dụng không tự tạo bản đồ My Maps được), nên làm 3 bước trong hộp #mm-dlg:
 *   ① tải file KML soạn riêng cho My Maps: mỗi điểm một Placemark (tên điểm; ExtendedData X, Y, H VN-2000 theo KTT, vĩ độ,
 *     kinh độ — My Maps hiện thành các trường trong ô thông tin), ranh thửa nối theo thứ tự tên điểm (như trên bản đồ của
 *     ứng dụng) kèm diện tích VN-2000 / WGS84 (ha), chu vi. Mô tả chữ thường (My Maps không nhận HTML trong ô thông tin);
 *   ② mở Google My Maps (www.google.com/maps/d/) ở thẻ mới;
 *   ③ hướng dẫn: Tạo bản đồ mới → Nhập → chọn file → Chia sẻ → "Bất kỳ ai có đường liên kết" → sao chép liên kết.
 * Dán đường liên kết My Maps vào ô cuối hộp → Sao chép / Chia sẻ (Zalo…) / Mở; ứng dụng nhớ liên kết gần nhất trên máy.
 * Diện tích dùng đúng VN.shoelaceArea / VN.geodesicArea như khung Diện tích của ứng dụng (không đổi thuật toán).
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  const xmlEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  const coSo = (v) => typeof v === "number" && isFinite(v);
  const so = (v, n) => (coSo(v) ? Number(v).toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n }) : "");
  const kttChu = (k) => (VN.mocKttChu ? VN.mocKttChu(k) : `${k}°`);
  const MAX_MY_MAPS = 2000;                                  // My Maps: tối đa 2.000 đối tượng mỗi lớp

  // diện tích, chu vi khi nối các điểm theo thứ tự đã cho (như renderArea của app.js)
  function dienTich(rows) {
    if (rows.length < 3) return null;
    const a1 = VN.shoelaceArea(rows.map((r) => [r.x, r.y])), a2 = VN.geodesicArea(rows.map((r) => [r.lat, r.lon]));
    let cv = 0;
    for (let i = 0; i < rows.length; i++) { const p = rows[i], q = rows[(i + 1) % rows.length]; cv += VN.geodesicDistance(p.lat, p.lon, q.lat, q.lon); }
    return { a1, a2, cv };
  }
  // rows: [{name, x, y, h, lat, lon}] (đã theo thứ tự nối); opt: { ten, lon0, ranh, vong: { rows, kin } khi ranh nối theo view / fence / đã sửa }
  function mmKml(rows, opt) {
    const o = { ten: "Toạ độ VN-2000", lon0: null, ranh: true, ...opt };
    const he = coSo(o.lon0) ? `VN-2000, KTT ${kttChu(o.lon0)}, múi 3°` : "VN-2000";
    const R = o.vong ? o.vong.rows : rows, dt = o.ranh && (!o.vong || o.vong.kin) ? dienTich(R) : null;
    const du = (ds) => "      <ExtendedData>\n" + ds.filter(([, v]) => v !== "" && v != null)
      .map(([k, v]) => `        <Data name="${xmlEsc(k)}"><value>${xmlEsc(v)}</value></Data>`).join("\n") + "\n      </ExtendedData>";
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2">', "  <Document>",
      `    <name>${xmlEsc(o.ten)}</name>`,
      `    <description>${xmlEsc(`${rows.length} điểm, toạ độ ${he} — xuất từ ứng dụng VN2000 ⇄ WGS84 (https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/).`)}</description>`,
      '    <Style id="ranh"><LineStyle><color>ff2f2fd3</color><width>3</width></LineStyle><PolyStyle><color>402f2fd3</color></PolyStyle></Style>',
      '    <Style id="diem"><IconStyle><color>ff2f2fd3</color><scale>0.9</scale><Icon><href>https://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>'];
    if (dt) {
      const vong = R.concat([R[0]]).map((r) => `${r.lon.toFixed(9)},${r.lat.toFixed(9)},0`).join(" ");
      out.push("    <Placemark>", `      <name>${xmlEsc(`Ranh thửa — ${so(dt.a1, 1)} m²`)}</name>`,
        `      <description>${xmlEsc(`Diện tích VN-2000: ${so(dt.a1, 1)} m² (${so(dt.a1 / 10000, 4)} ha). Diện tích WGS84: ${so(dt.a2, 1)} m². Chu vi: ${so(dt.cv, 2)} m. Nối ${R.length} điểm${o.vong ? "" : " theo thứ tự tên điểm"}.`)}</description>`,
        "      <styleUrl>#ranh</styleUrl>",
        du([["Diện tích VN-2000 (m²)", dt.a1.toFixed(1)], ["Diện tích (ha)", (dt.a1 / 10000).toFixed(4)], ["Diện tích WGS84 (m²)", dt.a2.toFixed(1)],
          ["Chu vi (m)", dt.cv.toFixed(2)], ["Số đỉnh", R.length], ["Thứ tự đỉnh", R.map((r) => r.name).join(" → ")], ["Hệ toạ độ", he]]),
        `      <Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${vong}</coordinates></LinearRing></outerBoundaryIs></Polygon>`,
        "    </Placemark>");
    }
    for (const r of rows) {
      out.push("    <Placemark>", `      <name>${xmlEsc(r.name)}</name>`, "      <styleUrl>#diem</styleUrl>",
        du([["X (m)", coSo(r.x) ? r.x.toFixed(3) : ""], ["Y (m)", coSo(r.y) ? r.y.toFixed(3) : ""], ["H (m)", coSo(r.h) ? r.h.toFixed(3) : ""],
          ["Hệ toạ độ", he], ["Vĩ độ", coSo(r.lat) ? r.lat.toFixed(8) : ""], ["Kinh độ", coSo(r.lon) ? r.lon.toFixed(8) : ""]]),
        `      <Point><coordinates>${r.lon.toFixed(9)},${r.lat.toFixed(9)},0</coordinates></Point>`, "    </Placemark>");
    }
    out.push("  </Document>", "</kml>");
    return out.join("\n");
  }
  // liên kết My Maps hợp lệ: www.google.com/maps/d/… (viewer, edit, u/0/…?mid=…)
  const laLinkMyMaps = (s) => /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/d\/[^\s]*mid=[\w-]+/i.test(String(s || "").trim());

  Object.assign(VN, { mmKml, mmDienTich: dienTich, mmLaLink: laLinkMyMaps, mmMax: MAX_MY_MAPS });
  if (typeof document === "undefined") return;

  // ===================================================================== giao diện
  const $ = (id) => document.getElementById(id);
  let H = null, rowsDang = [];
  const laDienThoai = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || !!(navigator.userAgentData && navigator.userAgentData.mobile);
  const sach = (s) => String(s).replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 80) || "toa_do";

  function moDlg() {
    const rs = H.getRows(); if (!rs.length) return;
    rowsDang = rs.slice().sort((a, b) => VN.comparePointNames(String(a.name), String(b.name)));   // thứ tự nối như trên bản đồ
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0");
    const ds = rowsDang.map((r) => String(r.name));
    $("mm-ten").value = `Toạ độ ${ds.length > 1 ? `${ds[0]}–${ds[ds.length - 1]}` : ds[0]} (${ds.length} điểm) ${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}`;   // tên cũng là tên file → không dùng "/"
    const v = H.getVong && H.getVong(), coRanh = v ? v.kin && v.rows.length >= 3 : rowsDang.length >= 3;
    $("mm-ranh").checked = coRanh && H.getJoin(); $("mm-ranh").disabled = !coRanh;
    $("mm-so").textContent = `${rowsDang.length} điểm` + (H.khung() ? " (trong khung bản đồ)" : "");
    $("mm-canh").innerHTML = (rowsDang.length > MAX_MY_MAPS ? `⚠ My Maps nhận tối đa ${MAX_MY_MAPS.toLocaleString("vi-VN")} đối tượng mỗi lớp — tick “Chỉ xuất điểm trong khung bản đồ” để chia nhỏ.<br>` : "") +
      (laDienThoai() ? "⚠ Google không cho tạo bản đồ My Maps trên điện thoại — tải file KML ở đây, rồi làm bước 2–3 trên máy tính (hoặc bật “Trang web cho máy tính” trong Chrome)." : "");
    $("mm-canh").hidden = !$("mm-canh").innerHTML;
    $("mm-link").value = H.store.get("mmLink", "");
    nutLink();
    $("mm-dlg").showModal();
  }
  function taiKml() {
    const ten = $("mm-ten").value.trim() || "Toạ độ VN-2000";
    VN.download(sach(ten) + ".kml", mmKml(rowsDang, { ten, lon0: H.getLon0(), ranh: $("mm-ranh").checked, vong: H.getVong && H.getVong() }), "application/vnd.google-earth.kml+xml");
    $("mm-b1").classList.add("mm-xong");
    H.toast("Đã tải file KML — bước 2: mở Google My Maps");
  }
  function moMyMaps() {
    root.open("https://www.google.com/maps/d/", "_blank", "noopener");
    $("mm-b2").classList.add("mm-xong");
  }
  function nutLink() {
    const v = $("mm-link").value.trim(), ok = laLinkMyMaps(v);
    for (const id of ["mm-chep", "mm-chiase", "mm-mo"]) $(id).disabled = !ok;
    $("mm-link-tt").textContent = v && !ok ? "Chưa phải liên kết My Maps (dạng https://www.google.com/maps/d/…mid=…)" : "";
    if (ok) H.store.set("mmLink", v);
  }
  async function chepLink() {
    try { await navigator.clipboard.writeText($("mm-link").value.trim()); H.toast("Đã sao chép liên kết My Maps"); }
    catch (_) { H.toast("Trình duyệt chặn sao chép"); }
  }
  async function chiaSe() {
    const url = $("mm-link").value.trim(), title = $("mm-ten").value.trim() || "Bản đồ My Maps";
    if (navigator.share) { try { await navigator.share({ title, text: title, url }); return; } catch (err) { if (err && err.name === "AbortError") return; } }
    chepLink();
  }
  function init(helpers) {
    H = helpers;
    if (!$("dl-mymaps") || !$("mm-dlg")) return;
    $("dl-mymaps").addEventListener("click", moDlg);
    $("mm-b1").addEventListener("click", taiKml);
    $("mm-b2").addEventListener("click", moMyMaps);
    $("mm-link").addEventListener("input", nutLink);
    $("mm-chep").addEventListener("click", chepLink);
    $("mm-chiase").addEventListener("click", chiaSe);
    $("mm-mo").addEventListener("click", () => root.open($("mm-link").value.trim(), "_blank", "noopener"));
    $("mm-dong").addEventListener("click", () => $("mm-dlg").close());
    $("mm-dlg").addEventListener("close", () => { $("mm-b1").classList.remove("mm-xong"); $("mm-b2").classList.remove("mm-xong"); });
  }
  VN.myMapsInit = init;
})(typeof window !== "undefined" ? window : globalThis);
