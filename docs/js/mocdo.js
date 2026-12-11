/*
 * Quản lý mốc — sổ mốc đo đạc lưu trên máy này (IndexedDB), không gửi đi đâu.
 * Tham khảo trang "Mốc đo" của App ĐĐBĐ (TS. Nguyễn Tuấn Anh; tài liệu hội thảo App ĐĐBĐ, makeinvietnam.mic.gov.vn):
 *  · thêm mốc bằng GPS của thiết bị, tâm chữ thập trên bản đồ, nhập toạ độ VN-2000 theo kinh tuyến trục bất kỳ hoặc WGS84
 *    (cả độ-phút-giây), lấy từ bảng Kết quả; sửa tên, loại, cấp hạng, tình trạng, ghi chú nhiều dòng, nguồn toạ độ;
 *  · gắn ảnh hiện trạng mốc (chụp hoặc chọn ảnh, tuỳ chọn in tên mốc + toạ độ lên ảnh), xem lớn, tải, xoá ảnh;
 *  · tìm theo tên / ghi chú, sắp theo tên / khoảng cách / mới thêm, lọc theo bán kính quanh vị trí của tôi (hoặc tâm bản đồ),
 *    khoảng cách + phương vị từ vị trí của tôi tới mốc (mặt phẳng VN-2000);
 *  · nhập TXT / CSV / DAT / XLSX / KML / KMZ; xuất TXT, CSV, KML, KMZ (kèm ảnh, nhập lại được), DXF, DGN, sao chép (Zalo…)
 *    theo kinh tuyến trục chọn khi xuất.
 * Toạ độ gốc của mốc giữ đúng như khi nhập (goc). Đổi sang kinh tuyến trục khác / sang WGS84 bằng VN.vn2000ToWgs84,
 * VN.wgs84ToVn2000 (thuật toán của ứng dụng, docs/js/converter.js — không sửa); cùng kinh tuyến trục gốc thì trả đúng số gốc.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;

  // ===================================================================== hàm thuần (kiểm thử trong tests.html)
  // mốc: { id, ten, loai, cap, tt: "tot" | "hong" | "mat" | "chua", gc (ghi chú), nguon (nguồn toạ độ),
  //        goc: { he: "vn2000", x (Bắc), y (Đông), h, lon0 } | { he: "wgs84", lat, lon, h },
  //        lat, lon (WGS84, tính từ goc — để vẽ, đo khoảng cách), anh: [id ảnh], tao, sua (thời điểm) }
  const TT = { tot: "Còn tốt", hong: "Hư hỏng", mat: "Mất", chua: "Chưa kiểm tra" };
  const MAU_TT = { tot: "#e03131", hong: "#f08c00", mat: "#868e96", chua: "#1c7ed6" };
  const LOAI = ["Mốc toạ độ quốc gia", "Mốc toạ độ địa chính", "Mốc độ cao (thuỷ chuẩn)", "Điểm khống chế đo vẽ",
    "Điểm khống chế ảnh (GCP)", "Điểm trạm máy", "Mốc ranh giới", "Mốc giới quy hoạch", "Điểm chi tiết", "Khác"];
  const coSo = (v) => typeof v === "number" && isFinite(v);
  const hopXY = (x, y) => x >= 500000 && x <= 2650000 && y >= 330000 && y <= 670000;   // như parse.js
  const boDau = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
  const chuan = (s) => boDau(s).toLowerCase().replace(/[^a-z0-9]/g, "");
  const xmlEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  // 106.25 → 106°15'
  function kttChu(k) {
    k = Number(k); if (!isFinite(k)) return "?";
    let d = Math.floor(k + 1e-9), m = Math.round((k - d) * 60);
    if (m === 60) { d += 1; m = 0; }
    return m ? `${d}°${String(m).padStart(2, "0")}'` : `${d}°`;
  }
  // số người dùng gõ / ô bảng tính: "1839936,234", "1.839.936,234" (kiểu Việt Nam), "16.635" → số; không đọc được → NaN
  function docSo(s) {
    if (typeof s === "number") return s;
    let t = String(s ?? "").trim().replace(/\s+/g, "");
    if (!t) return NaN;
    if (/^[+-]?\d{1,3}(\.\d{3}){2,}(,\d+)?$/.test(t) || /^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
    else if (/^[+-]?\d+,\d+$/.test(t)) t = t.replace(",", ".");
    return /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t) ? Number(t) : NaN;
  }
  // độ: số thập phân hoặc độ-phút-giây 16°38'06.8"N / 16 38 6.8 / 106d44m20s E
  function docDo(s) {
    const t0 = String(s ?? "").trim();
    if (!/[\s°º'′’"″”dmsNSWnsw]/.test(t0)) return docSo(t0);
    const t = t0.replace(/,(?=\d)/g, ".");
    const m = /^([+-]?\d+(?:\.\d+)?)\s*(?:°|º|d|\s)\s*(?:(\d+(?:\.\d+)?)\s*(?:'|′|’|m|\s)\s*)?(?:(\d+(?:\.\d+)?)\s*(?:"|″|”|''|s)?\s*)?([NSEWnsew])?$/.exec(t);
    if (!m) return docSo(t0);
    const f = (v) => (v ? Number(v) : 0);
    if (f(m[2]) >= 60 || f(m[3]) >= 60) return NaN;
    let v = Math.abs(f(m[1])) + f(m[2]) / 60 + f(m[3]) / 3600;
    if (m[1].startsWith("-") || /[SWsw]/.test(m[4] || "")) v = -v;
    return v;
  }
  // toạ độ WGS84 của mốc theo toạ độ gốc (VN-2000 → đổi bằng thuật toán của ứng dụng)
  function mocWgs(goc) {
    if (!goc) return null;
    if (goc.he === "wgs84") return coSo(goc.lat) && coSo(goc.lon) ? { lat: goc.lat, lon: goc.lon } : null;
    if (!(coSo(goc.x) && coSo(goc.y) && coSo(goc.lon0))) return null;
    const r = VN.vn2000ToWgs84(goc.x, goc.y, coSo(goc.h) ? goc.h : 0, goc.lon0);
    return { lat: r[0], lon: r[1] };
  }
  // [X Bắc, Y Đông, H] của mốc theo kinh tuyến trục lon0. Cùng KTT gốc → đúng số gốc (không tính lại);
  // KTT khác → đổi VN-2000 (KTT gốc) → WGS84 → VN-2000 (lon0); H giữ nguyên (độ cao không phụ thuộc phép chiếu).
  function mocVn(m, lon0) {
    const g = (m && m.goc) || {};
    if (g.he === "vn2000" && Math.abs(g.lon0 - lon0) < 1e-9) return [g.x, g.y, coSo(g.h) ? g.h : NaN];
    let lat, lon, hw;
    if (g.he === "vn2000" && coSo(g.x) && coSo(g.y)) { const r = VN.vn2000ToWgs84(g.x, g.y, coSo(g.h) ? g.h : 0, g.lon0); lat = r[0]; lon = r[1]; hw = r[2]; }
    else if (g.he === "wgs84") { lat = g.lat; lon = g.lon; hw = coSo(g.h) ? g.h : 0; }
    if (!(coSo(lat) && coSo(lon) && coSo(lon0))) return [NaN, NaN, NaN];
    const r = VN.wgs84ToVn2000(lat, lon, hw, lon0);
    return [r[0], r[1], g.he === "vn2000" ? (coSo(g.h) ? g.h : NaN) : (coSo(g.h) ? r[2] : NaN)];
  }
  // khoảng cách, phương vị (độ, từ hướng Bắc lưới theo chiều kim đồng hồ) trên mặt phẳng: a, b = [X Bắc, Y Đông]
  function doHuong(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    let az = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (az < 0) az += 360;
    return { d: Math.hypot(dx, dy), az };
  }
  function gocDms(v) {
    let t = Math.round(Number(v) * 3600); t = ((t % 1296000) + 1296000) % 1296000;
    const d = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return `${d}°${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}"`;
  }
  // toạ độ gốc thành chữ (cột "Toạ độ gốc" của CSV — đọc lại được bằng gocDoc)
  function gocChu(g) {
    if (!g) return "";
    if (g.he === "wgs84") return `WGS84 ${(+g.lat).toFixed(9)}, ${(+g.lon).toFixed(9)}` + (coSo(g.h) ? `, h = ${g.h.toFixed(3)}` : "");
    if (g.he === "vn2000") return `VN-2000 KTT ${+g.lon0}°: X = ${(+g.x).toFixed(4)}, Y = ${(+g.y).toFixed(4)}` + (coSo(g.h) ? `, H = ${g.h.toFixed(4)}` : "");
    return "";
  }
  function gocDoc(s) {
    const t = String(s ?? "").trim(); let m;
    if ((m = /^WGS84\s+(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)(?:,\s*h\s*=\s*(-?\d+(?:\.\d+)?))?$/.exec(t))) {
      const lat = +m[1], lon = +m[2];
      return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { he: "wgs84", lat, lon, h: m[3] != null ? +m[3] : null } : null;
    }
    if ((m = /^VN-2000 KTT (\d+(?:\.\d+)?)°:\s*X\s*=\s*(-?\d+(?:\.\d+)?),\s*Y\s*=\s*(-?\d+(?:\.\d+)?)(?:,\s*H\s*=\s*(-?\d+(?:\.\d+)?))?$/.exec(t))) {
      const k = +m[1], x = +m[2], y = +m[3];
      return k >= 102 && k <= 110 && hopXY(x, y) ? { he: "vn2000", x, y, h: m[4] != null ? +m[4] : null, lon0: k } : null;
    }
    return null;
  }
  function docTt(s) {
    const k = chuan(s);
    if (!k) return "chua";
    if (TT[k]) return k;
    if (/^(con)?tot$|^ok$|^good$/.test(k)) return "tot";
    if (/hong|^hu|damage/.test(k)) return "hong";
    if (/^mat$|^khongcon|lost|^mat/.test(k)) return "mat";
    return "chua";
  }
  // tên kế tiếp: "GPS-07" → "GPS-08", "M9" → "M10"; chưa có mốc → "M1"
  function tenTiep(ds) {
    const cuoi = ds.length ? ds.reduce((a, b) => ((b.tao || 0) >= (a.tao || 0) ? b : a)) : null;
    const co = new Set(ds.map((m) => chuan(m.ten)));
    const m = cuoi && /^(.*?)(\d+)$/.exec(String(cuoi.ten).trim());
    const truoc = m ? m[1] : "M", dai = m ? m[2].length : 1;
    let n = m ? Number(m[2]) + 1 : ds.length + 1;
    while (co.has(chuan(truoc + String(n).padStart(dai, "0")))) n++;
    return truoc + String(n).padStart(dai, "0");
  }
  // chữ gửi qua Zalo / tin nhắn
  function mocChu(m, lon0) {
    const [x, y, H] = mocVn(m, lon0), L = [], phu = [m.loai, m.cap].filter(Boolean).join(", ");
    L.push(`Mốc ${m.ten}` + (phu ? ` (${phu})` : "") + (TT[m.tt] ? ` — ${TT[m.tt]}` : ""));
    if (coSo(x)) L.push(`VN-2000 KTT ${kttChu(lon0)}: X = ${x.toFixed(3)}  Y = ${y.toFixed(3)}` + (coSo(H) ? `  H = ${H.toFixed(3)}` : ""));
    if (m.goc && m.goc.he === "vn2000" && Math.abs(m.goc.lon0 - lon0) > 1e-9) L.push(`(toạ độ gốc ${gocChu(m.goc)})`);
    if (coSo(m.lat)) L.push(`WGS84: ${m.lat.toFixed(7)}, ${m.lon.toFixed(7)}`, `https://www.google.com/maps?q=${m.lat.toFixed(7)},${m.lon.toFixed(7)}`);
    if (m.gc) L.push(`Ghi chú: ${m.gc}`);
    if (m.nguon) L.push(`Nguồn toạ độ: ${m.nguon}`);
    return L.join("\n");
  }

  // ---- xuất
  // TXT "Tên X Y H" (cách nhau dấu cách — đọc lại được ở ô nhập toạ độ, máy toàn đạc / RTK); H chưa có ghi 0.000
  function mocTxt(ds, lon0) {
    const L = [];
    for (const m of ds) {
      const [x, y, H] = mocVn(m, lon0);
      if (!coSo(x) || !coSo(y)) continue;
      L.push([String(m.ten).trim().replace(/\s+/g, "_") || "M", x.toFixed(3), y.toFixed(3), (coSo(H) ? H : 0).toFixed(3)].join(" "));
    }
    return L.join("\r\n") + "\r\n";
  }
  const COT_CSV = ["STT", "Tên mốc", "Loại", "Cấp hạng", "X (m)", "Y (m)", "H (m)", "KTT (°)", "Vĩ độ", "Kinh độ", "Tình trạng", "Ghi chú", "Nguồn toạ độ", "Toạ độ gốc", "Số ảnh", "Ngày thêm"];
  function ngayChu(t) {
    if (!t) return "";
    const d = new Date(t), p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function mocCsv(ds, lon0) {
    const q = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const body = ds.map((m, i) => {
      const [x, y, H] = mocVn(m, lon0);
      return [i + 1, m.ten, m.loai, m.cap, coSo(x) ? x.toFixed(3) : "", coSo(y) ? y.toFixed(3) : "", coSo(H) ? H.toFixed(3) : "", lon0,
        coSo(m.lat) ? m.lat.toFixed(8) : "", coSo(m.lon) ? m.lon.toFixed(8) : "", TT[m.tt] || "", m.gc, m.nguon, gocChu(m.goc),
        (m.anh || []).length, ngayChu(m.tao)].map(q).join(",");
    });
    return "﻿" + [COT_CSV.map(q).join(","), ...body].join("\r\n") + "\r\n";   // BOM: Excel đọc đúng tiếng Việt
  }
  // DXF R12 (AutoCAD): ký hiệu mốc tam giác (lớp MOC) + điểm tâm, tên mốc (lớp TEN_MOC). CAD: X = Đông, Y = Bắc.
  function mocDxf(ds, lon0, opt) {
    const o = { canh: 1.5, co: 1.5, ...opt }, g = [], p = (c, v) => g.push(String(c), String(v)), f = (v) => (+v).toFixed(4);
    const chu = (s) => String(s).replace(/[^\x20-\x7e]/g, (c) => "\\U+" + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));
    p(0, "SECTION"); p(2, "TABLES"); p(0, "TABLE"); p(2, "LAYER"); p(70, 2);
    for (const [n, c] of [["MOC", 1], ["TEN_MOC", 3]]) { p(0, "LAYER"); p(2, n); p(70, 0); p(62, c); p(6, "CONTINUOUS"); }
    p(0, "ENDTAB"); p(0, "ENDSEC"); p(0, "SECTION"); p(2, "ENTITIES");
    const a = o.canh, r = a / Math.sqrt(3);                       // tam giác đều cạnh a, tâm tại mốc
    for (const m of ds) {
      const [x, y] = mocVn(m, lon0); if (!coSo(x) || !coSo(y)) continue;
      const E = y, N = x;
      p(0, "POINT"); p(8, "MOC"); p(10, f(E)); p(20, f(N)); p(30, 0);
      p(0, "POLYLINE"); p(8, "MOC"); p(66, 1); p(10, 0); p(20, 0); p(30, 0); p(70, 1);
      for (const [dE, dN] of [[0, r], [-a / 2, -r / 2], [a / 2, -r / 2]]) { p(0, "VERTEX"); p(8, "MOC"); p(10, f(E + dE)); p(20, f(N + dN)); p(30, 0); }
      p(0, "SEQEND"); p(8, "MOC");
      p(0, "TEXT"); p(8, "TEN_MOC"); p(10, f(E + a * 0.8)); p(20, f(N + a * 0.2)); p(30, 0); p(40, o.co); p(1, chu(m.ten));
    }
    p(0, "ENDSEC"); p(0, "EOF");
    return g.join("\r\n") + "\r\n";
  }
  // KML 2.2 (Google Earth): mỗi mốc một Placemark; mô tả bảng thông tin + ảnh; ExtendedData giữ đủ để nhập lại đúng số gốc.
  // opt: { lon0 (KTT ghi X, Y trong mô tả), ten (tên tài liệu), anh: (m) → ["files/…jpg", …] (KMZ) }
  function mocKml(ds, opt) {
    const o = { lon0: 105.5, ten: "Sổ mốc", anh: null, ...opt };
    const kml = (h) => { const x = String(h).replace("#", ""); return "ff" + x.slice(4, 6) + x.slice(2, 4) + x.slice(0, 2); };
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2">', "<Document>", `  <name>${xmlEsc(o.ten)}</name>`];
    for (const k of Object.keys(TT)) {
      out.push(`  <Style id="tt-${k}"><IconStyle><color>${kml(MAU_TT[k])}</color><scale>1.1</scale>` +
        `<Icon><href>http://maps.google.com/mapfiles/kml/shapes/triangle.png</href></Icon></IconStyle><LabelStyle><scale>0.9</scale></LabelStyle></Style>`);
    }
    for (const m of ds) {
      if (!coSo(m.lat) || !coSo(m.lon)) continue;
      const [X, Y, H] = mocVn(m, o.lon0), anh = o.anh ? o.anh(m) || [] : [], g = m.goc || {};
      const hang = [["Loại", m.loai], ["Cấp hạng", m.cap], ["Tình trạng", TT[m.tt]],
        [`X (VN-2000, KTT ${kttChu(o.lon0)})`, coSo(X) ? X.toFixed(3) : ""], ["Y", coSo(Y) ? Y.toFixed(3) : ""], ["H", coSo(H) ? H.toFixed(3) : ""],
        ["WGS84", `${m.lat.toFixed(8)}, ${m.lon.toFixed(8)}`], ["Ghi chú", m.gc], ["Nguồn toạ độ", m.nguon], ["Toạ độ gốc", gocChu(g)]]
        .filter(([, v]) => v != null && String(v) !== "");
      const mota = `<table>${hang.map(([k, v]) => `<tr><td><b>${xmlEsc(k)}</b></td><td>${xmlEsc(v).replace(/\n/g, "<br>")}</td></tr>`).join("")}</table>` +
        anh.map((a) => `<p><img src="${xmlEsc(a)}" width="360"></p>`).join("");
      const du = [["loai", m.loai], ["cap", m.cap], ["tinh_trang", m.tt], ["ghi_chu", m.gc], ["nguon", m.nguon], ["goc_he", g.he]];
      if (g.he === "vn2000") du.push(["goc_x", g.x], ["goc_y", g.y], ["goc_h", coSo(g.h) ? g.h : ""], ["goc_ktt", g.lon0]);
      if (g.he === "wgs84") du.push(["goc_lat", g.lat], ["goc_lon", g.lon], ["goc_h", coSo(g.h) ? g.h : ""]);
      du.push(["X_VN2000", coSo(X) ? X.toFixed(3) : ""], ["Y_VN2000", coSo(Y) ? Y.toFixed(3) : ""], ["KTT", o.lon0], ["anh", anh.join("|")]);
      out.push("  <Placemark>", `    <name>${xmlEsc(m.ten)}</name>`, `    <styleUrl>#tt-${TT[m.tt] ? m.tt : "chua"}</styleUrl>`,
        `    <description><![CDATA[${mota.replace(/]]>/g, "]]&gt;")}]]></description>`,
        "    <ExtendedData>", ...du.map(([k, v]) => `      <Data name="${k}"><value>${xmlEsc(v ?? "")}</value></Data>`), "    </ExtendedData>",
        `    <Point><coordinates>${m.lon.toFixed(9)},${m.lat.toFixed(9)},0</coordinates></Point>`, "  </Placemark>");
    }
    out.push("</Document>", "</kml>");
    return out.join("\n");
  }

  // ---- nhập
  const TIEU_DE = {
    ten: ["ten", "tenmoc", "tendiem", "sohieu", "sohieumoc", "sohieudiem", "name", "diem", "point", "pointname", "kyhieu", "tenmocdiem"],
    x: ["x", "xm", "xbac", "toadox", "bac", "north", "northing", "n"],
    y: ["y", "ym", "ydong", "toadoy", "dong", "east", "easting", "e"],
    h: ["h", "hm", "docao", "docaoh", "caodo", "z", "hvn2000", "hvn2000m", "elevation", "elev", "htc", "hthuychuan"],
    ktt: ["ktt", "kinhtuyentruc", "lon0", "kttdo"],
    lat: ["vido", "vidolat", "lat", "latitude", "b"],
    lon: ["kinhdo", "kinhdolon", "lon", "lng", "long", "longitude", "l"],
    hw: ["hwgs84", "hwgs84m", "alt", "altitude"],
    loai: ["loai", "loaimoc", "code", "madiem", "ma"],
    cap: ["cap", "caphang", "hang", "capmoc", "class"],
    tt: ["tinhtrang", "trangthai", "hientrang", "status"],
    gc: ["ghichu", "mota", "note", "notes", "description", "ghichudiem"],
    nguon: ["nguon", "nguontoado", "source"],
    goc: ["toadogoc"],
  };
  // bảng có dòng tiêu đề (CSV ứng dụng xuất, Kết quả CSV, Excel…) → mốc. hang: [[ô…]…] (VN.docCsv / VN.docBangTinh)
  // opt: { lon0 (KTT khi bảng không có cột KTT), he: "tu" | "vn2000" | "wgs84", loai, nguon } → { ds, loi } | null (không có tiêu đề)
  function mocBangDoc(hang, opt) {
    const o = { he: "tu", lon0: 105.5, ...opt };
    let td = -1, cot = null;
    for (let r = 0; r < Math.min(10, hang.length); r++) {
      const c = {};
      (hang[r] || []).forEach((v, i) => { const k = chuan(v); for (const [ten, bd] of Object.entries(TIEU_DE)) if (c[ten] == null && bd.includes(k)) c[ten] = i; });
      if ((c.x != null && c.y != null) || (c.lat != null && c.lon != null)) { td = r; cot = c; break; }
    }
    if (td < 0) return null;
    const ds = [], loi = [];
    for (let r = td + 1; r < hang.length; r++) {
      const row = hang[r] || [];
      if (!row.some((v) => String(v ?? "").trim())) continue;
      const g = (k) => (cot[k] == null ? "" : String(row[cot[k]] ?? "").trim());
      let goc = null, ly = "";
      const cu = o.he === "tu" ? gocDoc(g("goc")) : null;         // cột "Toạ độ gốc" do ứng dụng xuất → đúng số gốc
      if (cu) goc = cu;
      if (!goc && o.he !== "wgs84" && cot.x != null) {
        let x = docSo(g("x")), y = docSo(g("y"));
        if (isFinite(x) && isFinite(y)) {
          if (!hopXY(x, y) && hopXY(y, x)) [x, y] = [y, x];
          const k = docSo(g("ktt")), h = docSo(g("h"));
          if (hopXY(x, y)) goc = { he: "vn2000", x, y, h: isFinite(h) ? h : null, lon0: k >= 102 && k <= 110 ? k : o.lon0 };
          else ly = `X, Y ngoài vùng VN-2000 (X ${x}, Y ${y})`;
        }
      }
      if (!goc && o.he !== "vn2000" && cot.lat != null) {
        const lat = docDo(g("lat")), lon = docDo(g("lon")), h = docSo(g("hw"));
        if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)) goc = { he: "wgs84", lat, lon, h: isFinite(h) ? h : null };
      }
      if (!goc) { loi.push([r + 1, ly || "Không đọc được toạ độ"]); continue; }
      ds.push({ ten: g("ten") || `M${ds.length + 1}`, loai: g("loai") || o.loai || "", cap: g("cap"), tt: docTt(g("tt")), gc: g("gc"),
        nguon: g("nguon") || o.nguon || "", goc });
    }
    return { ds, loi, tieuDe: true };
  }
  // văn bản TXT / CSV / DAT: có dòng tiêu đề → mocBangDoc; không có → như ô nhập toạ độ (parse.js), tự nhận VN-2000 / WGS84
  function mocChuDoc(text, opt) {
    const o = { he: "tu", lon0: 105.5, ...opt };
    text = String(text || "").replace(/^﻿/, "");
    const bang = VN.docCsv ? VN.docCsv(text)[0].hang : text.split(/\r?\n/).map((l) => l.split(/[,;\t]/));
    const kq = mocBangDoc(bang, o);
    if (kq) return kq;
    const vn = VN.parseCoordinates(text), wg = VN.parseWgs84(text);
    // "Tên 16°43'18.2"N 106°46'00.1"E": parse.js chỉ nhận độ-phút-giây không kèm tên → tách tên rồi đọc lại
    if (VN.docDMS) wg.errors = wg.errors.filter(([dong]) => {
      const m = /^(\S+)\s+(.+)$/.exec(String(dong).trim()); if (!m) return true;
      try { const c = VN.docDMS(m[2]); if (c && Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180) { wg.points.push([m[1], c.lat, c.lon, c.h || 0]); return false; } } catch (_) { /* giữ lỗi */ }
      return true;
    });
    const nVn = vn.points.filter((p) => hopXY(p[1], p[2])).length, nWg = wg.points.length;
    const he = o.he !== "tu" ? o.he : nVn >= nWg ? "vn2000" : "wgs84";
    const ds = [], loi = [];
    if (he === "vn2000") {
      for (const [ten, x, y, h] of vn.points) {
        if (!hopXY(x, y)) { loi.push([ten, `X, Y ngoài vùng VN-2000 (X ${x}, Y ${y})`]); continue; }
        ds.push({ ten: String(ten), loai: o.loai || "", cap: "", tt: "chua", gc: "", nguon: o.nguon || "", goc: { he, x, y, h: coSo(h) ? h : null, lon0: o.lon0 } });
      }
      loi.push(...vn.errors);
    } else {
      for (const [ten, lat, lon, h] of wg.points) ds.push({ ten: String(ten), loai: o.loai || "", cap: "", tt: "chua", gc: "", nguon: o.nguon || "", goc: { he, lat, lon, h: coSo(h) && h !== 0 ? h : null } });
      loi.push(...wg.errors);
    }
    return { ds, loi, tieuDe: false, he };
  }
  const boHtml = (s) => {
    const t = String(s || "");
    if (!/[<&]/.test(t)) return t.trim();
    if (typeof DOMParser !== "undefined") {
      const d = new DOMParser().parseFromString(t.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li)>/gi, "\n"), "text/html");
      return (d.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
    }
    return t.replace(/<[^>]+>/g, " ").trim();
  };
  // KML (Google Earth, hoặc KML / KMZ do ứng dụng xuất — có ExtendedData) → { ds: [mốc + anhRef: ["files/…"]], loi }
  function mocKmlDoc(text, opt) {
    const o = { nguon: "", loai: "", ...opt };
    const doc = new DOMParser().parseFromString(String(text).replace(/^﻿/, ""), "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("File KML hỏng (không đọc được XML)");
    const tags = (el, n) => Array.from(el.getElementsByTagNameNS("*", n));
    const con = (el, n) => Array.from(el.children).find((c) => c.localName === n);
    const ds = [], loi = [];
    for (const pm of tags(doc, "Placemark")) {
      const pt = tags(pm, "Point")[0]; if (!pt) continue;
      const ten = ((con(pm, "name") || {}).textContent || "").trim() || `M${ds.length + 1}`;
      const c = ((tags(pt, "coordinates")[0] || {}).textContent || "").trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (!(isFinite(c[0]) && isFinite(c[1]) && Math.abs(c[1]) <= 90 && Math.abs(c[0]) <= 180)) { loi.push([ten, "Không đọc được toạ độ"]); continue; }
      const ed = {};
      for (const d of tags(pm, "Data")) { const v = tags(d, "value")[0]; ed[d.getAttribute("name")] = v ? v.textContent : ""; }
      for (const d of tags(pm, "SimpleData")) ed[d.getAttribute("name")] = d.textContent;
      const n = (k) => (ed[k] == null || String(ed[k]).trim() === "" ? NaN : Number(ed[k]));
      let goc = null;
      if (ed.goc_he === "vn2000" && hopXY(n("goc_x"), n("goc_y")) && n("goc_ktt") >= 102 && n("goc_ktt") <= 110) {
        goc = { he: "vn2000", x: n("goc_x"), y: n("goc_y"), h: isFinite(n("goc_h")) ? n("goc_h") : null, lon0: n("goc_ktt") };
      } else if (ed.goc_he === "wgs84" && Math.abs(n("goc_lat")) <= 90 && Math.abs(n("goc_lon")) <= 180) {
        goc = { he: "wgs84", lat: n("goc_lat"), lon: n("goc_lon"), h: isFinite(n("goc_h")) ? n("goc_h") : null };
      }
      if (!goc) goc = { he: "wgs84", lat: c[1], lon: c[0], h: c.length > 2 && c[2] ? c[2] : null };
      const mota = ((con(pm, "description") || {}).textContent || "");
      const anhRef = ed.anh != null ? String(ed.anh).split("|").filter(Boolean) : [...mota.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((x) => x[1]);
      const cua = ed.goc_he != null;                     // KML do ứng dụng xuất
      ds.push({ ten, loai: cua ? ed.loai || "" : o.loai, cap: cua ? ed.cap || "" : "", tt: TT[ed.tinh_trang] ? ed.tinh_trang : "chua",
        gc: cua ? ed.ghi_chu || "" : boHtml(mota), nguon: (cua ? ed.nguon : "") || o.nguon, goc, anhRef });
    }
    return { ds, loi };
  }

  // ---- ZIP (KMZ): ghi không nén (ảnh JPEG đã nén), đọc cả kiểu nén deflate
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zipGhi(tep, luc) {
    const te = new TextEncoder(), d = luc || new Date();
    const gio = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const ngay = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const phan = [], muc = []; let vt = 0;
    for (const t of tep) {
      const ten = te.encode(t.ten), du = t.du instanceof Uint8Array ? t.du : new Uint8Array(t.du), crc = crc32(du);
      const h = new Uint8Array(30 + ten.length), v = new DataView(h.buffer);
      v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true);
      v.setUint16(10, gio, true); v.setUint16(12, ngay, true); v.setUint32(14, crc, true); v.setUint32(18, du.length, true); v.setUint32(22, du.length, true);
      v.setUint16(26, ten.length, true); h.set(ten, 30);
      muc.push({ ten, crc, n: du.length, vt }); phan.push(h, du); vt += h.length + du.length;
    }
    const dau = vt;
    for (const m of muc) {
      const c = new Uint8Array(46 + m.ten.length), v = new DataView(c.buffer);
      v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x0800, true);
      v.setUint16(12, gio, true); v.setUint16(14, ngay, true); v.setUint32(16, m.crc, true); v.setUint32(20, m.n, true); v.setUint32(24, m.n, true);
      v.setUint16(28, m.ten.length, true); v.setUint32(42, m.vt, true); c.set(m.ten, 46);
      phan.push(c); vt += c.length;
    }
    const e = new Uint8Array(22), v = new DataView(e.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, muc.length, true); v.setUint16(10, muc.length, true); v.setUint32(12, vt - dau, true); v.setUint32(16, dau, true);
    phan.push(e);
    const out = new Uint8Array(vt + 22); let p = 0;
    for (const x of phan) { out.set(x, p); p += x.length; }
    return out;
  }
  async function zipDoc(buf) {
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("File KMZ hỏng (không phải ZIP)");
    const n = dv.getUint16(e + 10, true), out = new Map(), td = new TextDecoder();
    let p = dv.getUint32(e + 16, true);
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const pp = dv.getUint16(p + 10, true), nen = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      const lo = dv.getUint32(p + 42, true), ten = td.decode(u8.subarray(p + 46, p + 46 + nl)).replace(/\\/g, "/");
      p += 46 + nl + xl + cl;
      if (dv.getUint32(lo, true) !== 0x04034b50) continue;
      const bd = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), du = u8.subarray(bd, bd + nen);
      if (pp === 0) out.set(ten, du);
      else if (pp === 8 && typeof DecompressionStream !== "undefined") {
        const s = new Blob([du]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        out.set(ten, new Uint8Array(await new Response(s).arrayBuffer()));
      }
    }
    return out;
  }

  Object.assign(VN, { mocTT: TT, mocLoai: LOAI, mocVn, mocWgs, mocDoHuong: doHuong, mocGocDms: gocDms, mocKttChu: kttChu, mocDocSo: docSo, mocDocDo: docDo,
    mocGocChu: gocChu, mocGocDoc: gocDoc, mocTenTiep: tenTiep, mocChu, mocTxt, mocCsv, mocDxf, mocKml, mocBangDoc, mocChuDoc, mocKmlDoc,
    mocCrc32: crc32, mocZipGhi: zipGhi, mocZipDoc: zipDoc });

  if (typeof document === "undefined") return;

  // ===================================================================== giao diện
  const S = { map: null, h: null, ds: [], db: null, chon: null, popup: null, hien: true, tam: null, dlg: null, xem: null, anhCho: null,
    loc: { tim: "", sap: "ten", bk: 0, tam: null }, url: new Map(), nhan: new Map(), nhap: null };
  const $ = (id) => document.getElementById(id);
  const tim = (id) => S.ds.find((m) => m.id === id);
  const taoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const lon0Nay = () => { try { return S.h.getLon0(); } catch (_) { return NaN; } };
  const e = (s) => S.h.escapeHtml(s);
  const so = (v, n) => (coSo(v) ? S.h.fmt(v, n) : "—");
  const BIEN = { osm: "bản đồ OpenStreetMap", sat: "ảnh vệ tinh Esri", gsat: "ảnh vệ tinh Google" };

  // ---- IndexedDB: kho "moc" (thông tin mốc), "anh" (ảnh — blob)
  function moDb() {
    return new Promise((res, rej) => {
      if (!root.indexedDB) { rej(new Error("không có IndexedDB")); return; }
      const r = indexedDB.open("vn_mocdo", 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains("moc")) d.createObjectStore("moc", { keyPath: "id" });
        if (!d.objectStoreNames.contains("anh")) d.createObjectStore("anh", { keyPath: "id" }).createIndex("moc", "moc");
      };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  function lam(kho, che, fn) {
    if (!S.db) return Promise.resolve(che === "readonly" ? undefined : null);
    return new Promise((res, rej) => {
      const t = S.db.transaction(kho, che), s = t.objectStore(kho), r = fn(s);
      t.oncomplete = () => res(r && "result" in r ? r.result : undefined);
      t.onerror = t.onabort = () => rej(t.error || new Error("IndexedDB lỗi"));
    });
  }
  const BO = new Map();                                     // ảnh khi trình duyệt không cho dùng IndexedDB (chỉ trong phiên)
  const ghiMoc = (m) => lam("moc", "readwrite", (s) => s.put(m)).catch(() => S.h.toast("Không lưu được mốc trên máy này (bộ nhớ trình duyệt đầy?)"));
  const xoaMocDb = (id) => lam("moc", "readwrite", (s) => s.delete(id));
  const ghiAnh = (a) => { if (!S.db) { BO.set(a.id, a); return Promise.resolve(); } return lam("anh", "readwrite", (s) => s.put(a)); };
  const docAnh = (id) => (S.db ? lam("anh", "readonly", (s) => s.get(id)) : Promise.resolve(BO.get(id)));
  const xoaAnhDb = (id) => { BO.delete(id); return lam("anh", "readwrite", (s) => s.delete(id)); };
  async function urlAnh(id) {
    if (S.url.has(id)) return S.url.get(id);
    const a = await docAnh(id); if (!a || !a.blob) return "";
    const u = URL.createObjectURL(a.blob); S.url.set(id, u); return u;
  }
  function boUrl(id) { const u = S.url.get(id); if (u) { URL.revokeObjectURL(u); S.url.delete(id); } }

  // ---- vị trí của tôi: nút ◎ của bản đồ đang bật (app.js) hoặc vừa xin riêng (≤ 3 phút)
  function viTriNay() {
    const g = S.h.viTri && S.h.viTri();
    if (g && coSo(g.lat)) return g;
    return S.vt && Date.now() - S.vt.t < 180000 ? S.vt : null;
  }
  function xinViTri(xong) {
    if (!navigator.geolocation) { S.h.toast("Thiết bị không có định vị"); return; }
    navigator.geolocation.getCurrentPosition((p) => {
      S.vt = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() };
      if (xong) xong();
    }, (err) => S.h.toast("Không lấy được vị trí: " + ((err && err.message) || "bị từ chối")), { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 });
  }
  // ---- danh sách đang lọc
  function tamLoc(lamMoi) {
    if (S.loc.tam && !lamMoi) return S.loc.tam;
    const g = viTriNay();
    if (g) S.loc.tam = { lat: g.lat, lon: g.lon, nhan: "vị trí của tôi" };
    else {
      const c = S.map.getCenter(); S.loc.tam = { lat: c.lat, lon: c.lng, nhan: "tâm bản đồ" };
      // chưa bật định vị: tạm tính từ tâm bản đồ, xin vị trí một lần rồi tính lại
      if (lamMoi && !S.loc.dangXin) { S.loc.dangXin = true; xinViTri(() => { S.loc.dangXin = false; tamLoc(true); veDs(); veBanDo(); }); setTimeout(() => { S.loc.dangXin = false; }, 21000); }
    }
    return S.loc.tam;
  }
  const kc = (m, t) => (t && coSo(m.lat) ? VN.geodesicDistance(t.lat, t.lon, m.lat, m.lon) : NaN);
  function dsLoc() {
    const q = chuan(S.loc.tim), bk = S.loc.bk, canTam = bk > 0 || S.loc.sap === "gan", t = canTam ? tamLoc() : null;
    let ds = S.ds.map((m) => ({ m, d: t ? kc(m, t) : NaN }));
    if (q) ds = ds.filter(({ m }) => chuan([m.ten, m.loai, m.cap, m.gc, m.nguon].join(" ")).includes(q));
    if (bk > 0) ds = ds.filter(({ d }) => d <= bk);
    if (S.loc.sap === "gan") ds.sort((a, b) => a.d - b.d);
    else if (S.loc.sap === "moi") ds.sort((a, b) => (b.m.tao || 0) - (a.m.tao || 0));
    else ds.sort((a, b) => VN.comparePointNames(String(a.m.ten), String(b.m.ten)));
    return ds;
  }

  // ---- bản đồ
  function veKyHieu() {
    for (const [k, mau] of Object.entries(MAU_TT)) {
      const id = "mc-" + k; if (S.map.hasImage(id)) continue;
      const W = 44, H = 40, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      const c = cv.getContext("2d");
      c.beginPath(); c.moveTo(W / 2, 3); c.lineTo(W - 4, H - 4); c.lineTo(4, H - 4); c.closePath();
      c.fillStyle = k === "mat" ? "rgba(255,255,255,.85)" : mau; c.fill();
      c.lineWidth = 5; c.strokeStyle = "#fff"; c.stroke();
      c.lineWidth = 2.5; c.strokeStyle = k === "mat" ? mau : "rgba(0,0,0,.55)"; c.setLineDash(k === "mat" ? [4, 3] : []); c.stroke();
      c.setLineDash([]); c.beginPath(); c.arc(W / 2, H * 0.62, 4, 0, Math.PI * 2); c.fillStyle = k === "mat" ? mau : "#fff"; c.fill();
      S.map.addImage(id, c.getImageData(0, 0, W, H), { pixelRatio: 2 });
    }
  }
  function veBanDo() {
    if (S.khongBD) return;
    const src = S.map.getSource("mc"); if (!src) return;
    const ds = S.hien ? dsLoc().map((x) => x.m) : [];
    src.setData({ type: "FeatureCollection", features: ds.filter((m) => coSo(m.lat)).map((m) => ({ type: "Feature",
      properties: { id: m.id, tt: TT[m.tt] ? m.tt : "chua" }, geometry: { type: "Point", coordinates: [m.lon, m.lat] } })) });
    S.map.setFilter("mc-chon", ["==", ["get", "id"], S.chon || ""]);
    const vong = S.map.getSource("mc-vong");
    if (vong) {
      const t = S.loc.bk > 0 && S.hien ? tamLoc() : null;
      vong.setData(t ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: VN.geodesicCircle(t.lat, t.lon, S.loc.bk, 96) } }] } : { type: "FeatureCollection", features: [] });
    }
    veNhan();
  }
  // tên mốc (bản đồ nền không có phông chữ → nhãn HTML, chỉ khi phóng to và không quá nhiều)
  function veNhan() {
    const z = S.map.getZoom(), b = S.map.getBounds(), con = new Set();
    if (S.hien && z >= 14) {
      const ds = dsLoc().map((x) => x.m).filter((m) => coSo(m.lat) && b.contains([m.lon, m.lat]));
      if (ds.length <= 250) for (const m of ds) {
        con.add(m.id);
        let mk = S.nhan.get(m.id);
        if (!mk) {
          const el = document.createElement("div"); el.className = "mc-nhan";
          mk = new root.maplibregl.Marker({ element: el, anchor: "left", offset: [9, 0] }).setLngLat([m.lon, m.lat]).addTo(S.map);
          S.nhan.set(m.id, mk);
        }
        mk.setLngLat([m.lon, m.lat]); mk.getElement().textContent = m.ten;
        mk.getElement().classList.toggle("mc-nhan-mat", m.tt === "mat");
      }
    }
    for (const [id, mk] of S.nhan) if (!con.has(id)) { mk.remove(); S.nhan.delete(id); }
  }

  // ---- ô thông tin của mốc (khungtrai.js đưa vào cột trái)
  function moPopup(id, bay) {
    const m = tim(id); if (!m || !coSo(m.lat)) return;
    if (S.popup) S.popup.remove();                   // ô cũ đóng (S.chon về null) rồi mới chọn mốc mới
    S.chon = id;
    const p = new root.maplibregl.Popup({ offset: 14, maxWidth: "330px" }).setLngLat([m.lon, m.lat]).setDOMContent(noiDung(m));
    p.on("close", () => { if (S.popup === p) { S.popup = null; S.chon = null; veBanDo(); } });
    S.popup = p; p.addTo(S.map);
    veBanDo();
    if (bay) S.map.easeTo({ center: [m.lon, m.lat], zoom: Math.max(S.map.getZoom(), 17), duration: 500 });
  }
  function lamMoiPopup() {
    const m = S.popup && tim(S.chon);
    if (m) S.popup.setLngLat([m.lon, m.lat]).setDOMContent(noiDung(m));
    else if (S.popup) S.popup.remove();
  }
  function dongKc(m) {
    const g = viTriNay(), k = lon0Nay();
    if (!g || !coSo(k)) return `<button type="button" class="btn small" data-mc-vt>📡 Khoảng cách, phương vị từ chỗ tôi đứng</button>`;
    const a = VN.wgs84ToVn2000(g.lat, g.lon, 0, k), b = mocVn(m, k), r = doHuong(a, b);
    return `Từ vị trí của tôi: <b>${so(r.d, r.d < 100 ? 2 : 1)} m</b> · phương vị <b>${gocDms(r.az)}</b> ` +
      `<button type="button" class="link" data-mc-vt title="Lấy lại vị trí của tôi">↻</button>` +
      `<br><span class="muted">mặt phẳng VN-2000 KTT ${kttChu(k)}; GPS thiết bị ±${coSo(g.acc) ? Math.round(g.acc) : "?"} m</span>`;
  }
  function noiDung(m) {
    const k = lon0Nay(), [x, y, H] = coSo(k) ? mocVn(m, k) : [NaN, NaN, NaN], g = m.goc || {};
    const khacKtt = g.he === "vn2000" && coSo(k) && Math.abs(g.lon0 - k) > 1e-9;
    const el = document.createElement("div");
    el.className = "mc-pop";
    el.innerHTML = `<div class="mc-pop-dau"><span class="mc-kh mc-kh-${e(m.tt)}" aria-hidden="true"></span><b>${e(m.ten)}</b>` +
      `<span class="mc-tt mc-tt-${e(m.tt)}">${e(TT[m.tt] || "")}</span></div>` +
      ([m.loai, m.cap].filter(Boolean).length ? `<div class="mc-pop-loai">${e([m.loai, m.cap].filter(Boolean).join(" · "))}</div>` : "") +
      `<table class="mc-bang"><tr><th>X</th><td>${so(x, 3)}</td><th>Y</th><td>${so(y, 3)}</td></tr>` +
      `<tr><th>H</th><td>${so(H, 3)}</td><th>KTT</th><td>${coSo(k) ? kttChu(k) : "—"}</td></tr></table>` +
      `<div class="mc-pop-dong">VN-2000 theo kinh tuyến trục đang chọn` + (khacKtt ? ` — đổi từ toạ độ gốc ${e(gocChu(g))}` : g.he === "wgs84" ? " — đổi từ WGS84" : "") + `</div>` +
      `<div class="mc-pop-dong">WGS84: ${coSo(m.lat) ? `${m.lat.toFixed(8)}, ${m.lon.toFixed(8)}` : "—"}</div>` +
      `<div class="mc-pop-kc" data-mc-kc>${dongKc(m)}</div>` +
      (m.gc ? `<div class="mc-gc">${e(m.gc)}</div>` : "") +
      `<div class="mc-pop-dong mc-nguon">Nguồn toạ độ: ${m.nguon ? e(m.nguon) : "<i>chưa ghi</i>"}</div>` +
      `<div class="mc-anh-ds" data-mc-anh></div>` +
      `<div class="mc-pop-nut">` +
        `<button type="button" class="btn small" data-mc-sua>✎ Sửa</button>` +
        `<button type="button" class="btn small" data-mc-chup>📷 Chụp ảnh</button>` +
        `<button type="button" class="btn small" data-mc-themanh>🖼 Thêm ảnh</button>` +
        `<button type="button" class="btn small" data-mc-chep>📋 Sao chép</button>` +
        (navigator.share ? `<button type="button" class="btn small" data-mc-chiase>🔗 Chia sẻ</button>` : "") +
      `</div>`;
    el.querySelector("[data-mc-sua]").addEventListener("click", () => moDlg(m.id));
    el.querySelector("[data-mc-chup]").addEventListener("click", () => chonAnh(m.id, true));
    el.querySelector("[data-mc-themanh]").addEventListener("click", () => chonAnh(m.id, false));
    el.querySelector("[data-mc-chep]").addEventListener("click", () => chep(mocChu(m, coSo(k) ? k : 105.5)));
    const vt = el.querySelector("[data-mc-vt]");
    if (vt) vt.addEventListener("click", () => xinViTri(() => lamMoiPopup()));
    const cs = el.querySelector("[data-mc-chiase]");
    if (cs) cs.addEventListener("click", () => navigator.share({ title: `Mốc ${m.ten}`, text: mocChu(m, coSo(k) ? k : 105.5) }).catch(() => {}));
    veAnh(el.querySelector("[data-mc-anh]"), m.id, m.anh || []);
    return el;
  }
  async function chep(t) {
    try { await navigator.clipboard.writeText(t); S.h.toast("Đã sao chép — dán vào Zalo, tin nhắn…"); }
    catch (_) { S.h.toast("Không sao chép được (trình duyệt chặn)"); }
  }
  // hàng ảnh nhỏ: bấm để xem lớn
  async function veAnh(hop, mocId, ids, dlg) {
    if (!hop) return;
    hop.replaceChildren();
    hop.hidden = !ids.length && !dlg;
    for (let i = 0; i < ids.length; i++) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "mc-anh-o"; b.title = "Xem ảnh lớn"; b.setAttribute("aria-label", `Xem ảnh ${i + 1}`);
      b.addEventListener("click", () => xemAnh(mocId, ids, i));
      hop.appendChild(b);
      urlAnh(ids[i]).then((u) => { if (u) { const im = new Image(); im.alt = ""; im.src = u; b.appendChild(im); } else b.textContent = "?"; });
    }
  }

  // ---- danh sách trong khung
  function veDs() {
    const k = lon0Nay(), loc = dsLoc(), tong = S.ds.length;
    $("mc-dem").textContent = tong ? `(${tong})` : "";
    $("mc-loc").hidden = !tong; $("mc-ds").hidden = !tong; $("mc-xuat").hidden = !tong;
    const t = S.loc.bk > 0 || S.loc.sap === "gan" ? tamLoc() : null;
    $("mc-loc-tt").innerHTML = !tong ? "" : (coSo(k) ? `Toạ độ theo KTT <b>${kttChu(k)}</b> (đang chọn ở trên)` : "") +
      (t ? ` · khoảng cách tính từ <b>${e(t.nhan)}</b> <button type="button" class="link" id="mc-loc-lai" title="Lấy lại vị trí của tôi / tâm bản đồ">↻</button>` : "") +
      (loc.length !== tong ? ` · <b>${loc.length}</b> / ${tong} mốc` : "");
    const lai = $("mc-loc-lai"); if (lai) lai.addEventListener("click", () => { tamLoc(true); veDs(); veBanDo(); });
    const ul = $("mc-ds"), MAX = 300;
    ul.innerHTML = loc.slice(0, MAX).map(({ m, d }) => {
      const [x, y] = coSo(k) ? mocVn(m, k) : [NaN, NaN];
      const phu = [m.loai, m.cap].filter(Boolean).join(" · "), na = (m.anh || []).length;
      return `<li class="mc-hang${m.id === S.chon ? " mc-dang" : ""}" data-mc-id="${e(m.id)}">` +
        `<button type="button" class="mc-hang-chinh" data-mc-toi title="Xem mốc trên bản đồ">` +
        `<span class="mc-kh mc-kh-${e(m.tt)}" aria-hidden="true"></span>` +
        `<span class="mc-hang-ten"><b>${e(m.ten)}</b>${phu ? `<small>${e(phu)}</small>` : ""}` +
        `<small class="mc-hang-xy">X ${so(x, 3)} · Y ${so(y, 3)}</small></span>` +
        `<span class="mc-hang-phu">${na ? `<span title="${na} ảnh">📷${na}</span>` : ""}${coSo(d) ? `<span>${d < 1000 ? so(d, 0) + " m" : so(d / 1000, 2) + " km"}</span>` : ""}</span></button>` +
        `<button type="button" class="hv-nut" data-mc-sua title="Sửa mốc" aria-label="Sửa mốc ${e(m.ten)}">✎</button></li>`;
    }).join("") + (loc.length > MAX ? `<li class="muted small">…và ${loc.length - MAX} mốc nữa — gõ vào ô tìm để lọc</li>` : "") +
      (!loc.length && tong ? `<li class="muted small">Không có mốc nào khớp bộ lọc</li>` : "");
    $("mc-xuat-so").textContent = loc.length;
  }
  function veLai() { veDs(); veBanDo(); lamMoiPopup(); }

  // ---- hộp sửa / thêm mốc
  const oSo = (id) => docSo($(id).value);
  function datHe(he) {
    S.dlg.he = he;
    document.querySelectorAll("[data-mc-he]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mcHe === he)));
    $("mc-o-vn").hidden = he !== "vn2000"; $("mc-o-wgs").hidden = he !== "wgs84";
  }
  // toạ độ đang gõ trong hộp → goc (hoặc { loi })
  function gocDlg() {
    if (S.dlg.he === "vn2000") {
      let x = oSo("mc-x"), y = oSo("mc-y"); const h = oSo("mc-h"), k = oSo("mc-ktt");
      if (!isFinite(x) || !isFinite(y)) return { loi: "Nhập X (Bắc), Y (Đông) bằng số" };
      if (!(k >= 102 && k <= 110)) return { loi: "Kinh tuyến trục phải trong khoảng 102°–110°" };
      if (!hopXY(x, y) && hopXY(y, x)) [x, y] = [y, x];
      if (!hopXY(x, y)) return { loi: "X, Y ngoài vùng VN-2000 (X Bắc 500 000–2 650 000 m, Y Đông 330 000–670 000 m)" };
      return { he: "vn2000", x, y, h: isFinite(h) ? h : null, lon0: k };
    }
    let lat = docDo($("mc-lat").value), lon = docDo($("mc-lon").value);
    const h = oSo("mc-hw");
    if (!isFinite(lat) && !$("mc-lon").value.trim() && VN.docDMS) {     // dán cả cặp "16.63, 106.74" / 16°38'N 106°44'E vào ô vĩ độ
      try { const c = VN.docDMS($("mc-lat").value); if (c) { lat = c.lat; lon = c.lon; } } catch (_) { /* không phải cặp */ }
      const p = $("mc-lat").value.split(/[,;\s]+/).filter(Boolean);
      if (!isFinite(lat) && p.length === 2) { lat = docSo(p[0]); lon = docSo(p[1]); }
    }
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return { loi: "Nhập vĩ độ, kinh độ (số thập phân hoặc độ-phút-giây)" };
    return { he: "wgs84", lat, lon, h: isFinite(h) ? h : null };
  }
  function dienGoc(g) {
    if (!g) return;
    if (g.he === "vn2000") {
      $("mc-x").value = g.x.toFixed(3); $("mc-y").value = g.y.toFixed(3); $("mc-h").value = coSo(g.h) ? g.h.toFixed(3) : ""; $("mc-ktt").value = g.lon0;
    } else {
      $("mc-lat").value = g.lat.toFixed(9); $("mc-lon").value = g.lon.toFixed(9); $("mc-hw").value = coSo(g.h) ? g.h.toFixed(3) : "";
    }
  }
  // đổi sang ô bên kia (chỉ để xem / sửa tiếp — lưu theo ô đang chọn)
  function doiHe(he) {
    if (he === S.dlg.he) return;
    const g = gocDlg();
    if (!g.loi) {
      if (he === "wgs84") { const w = mocWgs(g); dienGoc({ he, lat: w.lat, lon: w.lon, h: null }); }
      else { let k = oSo("mc-ktt"); if (!(k >= 102 && k <= 110)) k = lon0Nay(); const [x, y] = mocVn({ goc: g }, k); dienGoc({ he, x, y, h: coSo(g.h) ? g.h : null, lon0: k }); }
    }
    datHe(he); xemDoi();
  }
  function xemDoi() {
    const g = gocDlg(), o = $("mc-doi"), k = lon0Nay();
    if (g.loi) { o.textContent = $("mc-x").value || $("mc-lat").value ? "⚠ " + g.loi : ""; return; }
    const w = mocWgs(g), L = [`= WGS84 ${w.lat.toFixed(8)}, ${w.lon.toFixed(8)}`];
    if (coSo(k) && !(g.he === "vn2000" && Math.abs(g.lon0 - k) < 1e-9)) { const [x, y] = mocVn({ goc: g }, k); L.push(`= VN-2000 KTT ${kttChu(k)} (đang chọn): X ${x.toFixed(3)} · Y ${y.toFixed(3)}`); }
    o.textContent = L.join("\n");
  }
  function moDlg(id, mau) {
    if (S.tam) { S.h.toast("Đang chọn vị trí trên bản đồ — chốt (✓) hoặc huỷ trước"); return; }
    const cu = id ? tim(id) : null;
    S.dlg = { id: cu ? cu.id : taoId(), moi: !cu, he: "vn2000", sua: false, nguonTu: !cu, anh: cu ? (cu.anh || []).slice() : [], daLuu: false };
    const m = cu || { ten: tenTiep(S.ds), loai: "", cap: "", tt: "tot", gc: "", nguon: "", goc: null, ...(mau || {}) };
    $("mc-tieude").textContent = cu ? `Sửa mốc ${cu.ten}` : "Thêm mốc";
    $("mc-ten").value = m.ten || ""; $("mc-loai").value = m.loai || ""; $("mc-cap").value = m.cap || "";
    $("mc-tt").value = TT[m.tt] ? m.tt : "tot"; $("mc-gc").value = m.gc || ""; $("mc-nguon").value = m.nguon || "";
    for (const i of ["mc-x", "mc-y", "mc-h", "mc-lat", "mc-lon", "mc-hw"]) $(i).value = "";
    const k = lon0Nay(); $("mc-ktt").value = coSo(k) ? k : 105.5;
    if (m.goc) { dienGoc(m.goc); datHe(m.goc.he); if (mau) S.dlg.sua = true; } else datHe("vn2000");
    if (mau && mau.nguon) S.dlg.nguonTu = true;
    $("mc-xoa").hidden = !cu; $("mc-loi").hidden = true;
    $("mc-inanh").checked = S.h.store.get("mcInAnh", "1") === "1";
    veAnhDlg(); xemDoi();
    const d = $("mc-dlg"); if (!d.open) d.showModal();
    if (!cu) setTimeout(() => { $("mc-ten").focus(); $("mc-ten").select(); }, 30);
  }
  function veAnhDlg() {
    $("mc-anh-dem").textContent = S.dlg.anh.length ? `(${S.dlg.anh.length})` : "";
    veAnh($("mc-anh-ds"), S.dlg.id, S.dlg.anh, true);
  }
  // nguồn toạ độ tự ghi: lấy GPS / chọn trên bản đồ thì luôn ghi (ep); gõ tay thì chỉ ghi khi người dùng chưa tự sửa ô nguồn
  function batNguon(chu, ep) { if (S.dlg.nguonTu || ep) { $("mc-nguon").value = chu; if (ep) S.dlg.nguonTu = true; } }
  async function luuDlg() {
    const ten = $("mc-ten").value.trim(), loi = $("mc-loi"), cu = tim(S.dlg.id);
    const bao = (t) => { loi.textContent = "⚠ " + t; loi.hidden = false; };
    if (!ten) { bao("Nhập tên / số hiệu mốc"); $("mc-ten").focus(); return; }
    let goc = cu && !S.dlg.sua ? cu.goc : gocDlg();
    if (goc.loi) { bao(goc.loi); return; }
    if (S.ds.some((m) => m.id !== S.dlg.id && chuan(m.ten) === chuan(ten)) && !confirm(`Đã có mốc tên “${ten}”. Vẫn lưu thêm mốc trùng tên?`)) return;
    const w = mocWgs(goc), now = Date.now();
    const m = { ...(cu || { id: S.dlg.id, tao: now }), ten, loai: $("mc-loai").value.trim(), cap: $("mc-cap").value.trim(), tt: $("mc-tt").value,
      gc: $("mc-gc").value.replace(/\s+$/, ""), nguon: $("mc-nguon").value.trim(), goc, lat: w.lat, lon: w.lon, anh: S.dlg.anh.slice(), sua: now };
    if (cu) Object.assign(cu, m); else S.ds.push(m);
    await ghiMoc(cu || m);
    S.dlg.daLuu = true; $("mc-dlg").close();
    veLai();
    S.h.toast(cu ? `Đã lưu mốc ${ten}` : `Đã thêm mốc ${ten}`);
    if (!cu) moPopup(m.id, true);
  }
  async function dongDlg() {
    // mốc mới chưa lưu mà đã chụp ảnh → bỏ ảnh
    if (S.dlg && S.dlg.moi && !S.dlg.daLuu) for (const id of S.dlg.anh) { await xoaAnhDb(id).catch(() => {}); boUrl(id); }
    S.dlg = null;
  }
  function layGps() {
    if (!navigator.geolocation) { S.h.toast("Thiết bị không có định vị"); return; }
    $("mc-doi").textContent = "Đang lấy vị trí GPS… (đứng yên tại mốc, chờ vài giây)";
    navigator.geolocation.getCurrentPosition((p) => {
      const c = p.coords;
      dienGoc({ he: "wgs84", lat: c.latitude, lon: c.longitude, h: c.altitude == null ? null : c.altitude }); datHe("wgs84");
      S.dlg.sua = true;
      batNguon(`GPS thiết bị ±${Math.round(c.accuracy)} m, ${new Date(p.timestamp || Date.now()).toLocaleString("vi-VN")}`, true);
      xemDoi();
      if (c.accuracy > 10) S.h.toast(`GPS sai số ±${Math.round(c.accuracy)} m — chỉ để tham khảo; nên đo RTK cho mốc`);
    }, (err) => { $("mc-doi").textContent = "⚠ Không lấy được vị trí: " + ((err && err.message) || "bị từ chối"); },
    { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 });
  }

  // ---- chọn vị trí bằng tâm chữ thập (như App ĐĐBĐ: rê màn hình rồi chốt)
  function batTam(xong) {
    if (VN.dangVe || VN.dangGhim) { S.h.toast("Đang vẽ hình / đặt ghim thửa — xong việc đó trước"); return false; }
    S.tam = { xong };
    $("mc-tam-chu").hidden = false; $("mc-thanh").hidden = false;
    S.map.on("move", capNhatTam); capNhatTam();
    // điện thoại: bản đồ ở đầu trang — đang cuộn xuống khung mốc thì cuộn lên cho thấy bản đồ
    const mw = S.map.getContainer().closest(".map-wrap") || S.map.getContainer(), r = mw.getBoundingClientRect();
    if (r.top < -40 || r.top > root.innerHeight - 120) mw.scrollIntoView({ block: "start", behavior: "smooth" });
    return true;
  }
  function capNhatTam() {
    const c = S.map.getCenter(), k = lon0Nay();
    let t = `WGS84 ${c.lat.toFixed(7)}, ${c.lng.toFixed(7)}`;
    if (coSo(k)) { const [x, y] = VN.wgs84ToVn2000(c.lat, c.lng, 0, k); t = `X ${so(x, 2)} · Y ${so(y, 2)} (KTT ${kttChu(k)})<br>` + t; }
    $("mc-thanh-td").innerHTML = t;
  }
  function xongTam(ok) {
    if (!S.tam) return;
    const cb = S.tam.xong, c = S.map.getCenter();
    S.map.off("move", capNhatTam);
    $("mc-tam-chu").hidden = true; $("mc-thanh").hidden = true; S.tam = null;
    cb(ok ? { lat: c.lat, lon: c.lng } : null);
  }
  const nguonTam = () => `Chọn trên bản đồ (tâm chữ thập, nền ${BIEN[S.h.store.get("base", "osm")] || "bản đồ"}, zoom ${S.map.getZoom().toFixed(1)}) — độ chính xác theo nền`;

  // ---- ảnh
  function chonAnh(mocId, chup) {
    S.anhCho = mocId;
    const inp = $(chup ? "mc-in-chup" : "mc-in-anh");
    inp.value = ""; inp.click();
  }
  // mốc để in lên ảnh: mốc đã lưu, hoặc đang sửa trong hộp
  function mocIn(mocId) {
    if (S.dlg && S.dlg.id === mocId) {
      const g = gocDlg(), w = g.loi ? null : mocWgs(g);
      return { ten: $("mc-ten").value.trim() || "?", loai: $("mc-loai").value.trim(), goc: g.loi ? null : g, lat: w ? w.lat : NaN, lon: w ? w.lon : NaN };
    }
    return tim(mocId);
  }
  async function xuLyAnh(files) {
    const mocId = S.anhCho; S.anhCho = null;
    if (!mocId || !files.length) return;
    const inAnh = S.h.store.get("mcInAnh", "1") === "1";
    let them = 0;
    for (const f of files) {
      S.h.toast(files.length > 1 ? `Đang xử lý ảnh ${them + 1}/${files.length}…` : "Đang xử lý ảnh…");
      try {
        const a = await taoAnh(f, mocIn(mocId), inAnh);
        a.moc = mocId; await ghiAnh(a);
        const dangDlg = S.dlg && S.dlg.id === mocId, m = tim(mocId);
        if (dangDlg) S.dlg.anh.push(a.id);
        if (m) { m.anh = dangDlg ? S.dlg.anh.slice() : (m.anh || []).concat(a.id); m.sua = Date.now(); await ghiMoc(m); }
        them++;
      } catch (err) { S.h.toast("Không đọc được ảnh " + f.name + ": " + ((err && err.message) || err)); }
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (S.dlg && S.dlg.id === mocId) veAnhDlg();
    veLai();
    if (them) S.h.toast(`Đã gắn ${them} ảnh vào mốc`);
  }
  const MAX_ANH = 2048;
  async function taoAnh(file, m, inAnh) {
    const buf = await file.arrayBuffer(), ex = VN.docExif ? VN.docExif(buf) : null;
    const url = URL.createObjectURL(file), img = new Image(); img.src = url;
    try { await img.decode(); } finally { URL.revokeObjectURL(url); }
    const k = Math.min(1, MAX_ANH / Math.max(img.naturalWidth, img.naturalHeight));
    const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d"); c.drawImage(img, 0, 0, W, H);
    const luc = ex && ex.time ? ex.time : new Date(file.lastModified || Date.now());
    if (inAnh && m) inChu(c, W, H, m, luc);
    const blob0 = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.86));
    const lat = ex && isFinite(ex.lat) ? ex.lat : NaN, lon = ex && isFinite(ex.lon) ? ex.lon : NaN;
    let du = await blob0.arrayBuffer();
    if (VN.ghiExif) du = VN.ghiExif(du, { lat, lon, alt: ex ? ex.alt : NaN, time: luc, mota: boDau(`Moc ${m ? m.ten : ""}`) });
    const sach = String(m ? m.ten : "moc").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 40) || "moc";
    return { id: taoId(), ten: `${sach}_${file.name.replace(/\.[^.]+$/, "").slice(0, 40)}.jpg`, blob: new Blob([du], { type: "image/jpeg" }), w: W, h: H,
      luc: luc.getTime(), lat, lon, tao: Date.now() };
  }
  function inChu(c, W, H, m, luc) {
    const k = lon0Nay(), L = [`Mốc ${m.ten}` + (m.loai ? ` · ${m.loai}` : "")];
    if (m.goc && coSo(k)) { const [x, y] = mocVn(m, k); if (coSo(x)) L.push(`VN-2000 KTT ${kttChu(k)}: X = ${so(x, 3)}  Y = ${so(y, 3)}`); }
    if (coSo(m.lat)) L.push(`WGS84: ${m.lat.toFixed(7)}, ${m.lon.toFixed(7)}`);
    L.push(luc.toLocaleString("vi-VN"));
    const fs = Math.max(14, Math.round(Math.min(W, H) / 34)), pad = Math.round(fs * 0.6), lh = Math.round(fs * 1.3), bh = L.length * lh + pad * 2;
    c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(0, H - bh, W, bh);
    c.font = `600 ${fs}px Arial, "Segoe UI", sans-serif`; c.fillStyle = "#fff"; c.textBaseline = "top";
    L.forEach((t, i) => c.fillText(t, pad, H - bh + pad + i * lh, W - pad * 2));
  }
  // xem ảnh lớn: trước / sau, tải, xoá (thấy ảnh rồi mới xoá)
  async function xemAnh(mocId, ids, i) {
    S.xem = { mocId, ids, i };
    await veXem();
    const d = $("mc-xem-dlg"); if (!d.open) d.showModal();
  }
  async function veXem() {
    const x = S.xem; if (!x || !x.ids.length) { $("mc-xem-dlg").close(); return; }
    x.i = Math.max(0, Math.min(x.ids.length - 1, x.i));
    const id = x.ids[x.i], a = await docAnh(id), u = await urlAnh(id), m = mocIn(x.mocId) || {};
    $("mc-xem-img").src = u || "";
    $("mc-xem-ten").textContent = `Mốc ${m.ten || ""}`;
    $("mc-xem-so").textContent = ` · ảnh ${x.i + 1}/${x.ids.length}`;
    const L = [];
    if (a) {
      L.push(`${a.ten}${a.w ? ` · ${a.w}×${a.h}` : ""} · chụp ${new Date(a.luc || a.tao).toLocaleString("vi-VN")}`);
      if (coSo(a.lat)) L.push(`GPS trong ảnh: ${a.lat.toFixed(7)}, ${a.lon.toFixed(7)}` + (coSo(m.lat) ? ` — cách mốc ${so(VN.geodesicDistance(a.lat, a.lon, m.lat, m.lon), 1)} m` : ""));
    }
    $("mc-xem-tt").textContent = L.join("\n");
    const tai = $("mc-xem-tai"); tai.href = u || "#"; tai.download = a ? a.ten : "anh.jpg";
    $("mc-xem-truoc").disabled = x.i === 0; $("mc-xem-sau").disabled = x.i >= x.ids.length - 1;
  }
  async function xoaAnhDangXem() {
    const x = S.xem; if (!x) return;
    const id = x.ids[x.i], m = tim(x.mocId), ten = (mocIn(x.mocId) || {}).ten || "";
    if (!confirm(`Xoá ảnh ${x.i + 1}/${x.ids.length} khỏi mốc ${ten}? Không khôi phục được.`)) return;
    await xoaAnhDb(id).catch(() => {}); boUrl(id);
    const dangDlg = S.dlg && S.dlg.id === x.mocId;
    if (dangDlg) { S.dlg.anh = S.dlg.anh.filter((v) => v !== id); veAnhDlg(); }
    if (m) { m.anh = (m.anh || []).filter((v) => v !== id); m.sua = Date.now(); await ghiMoc(m); }
    x.ids = dangDlg ? S.dlg.anh : m ? m.anh : x.ids.filter((v) => v !== id);
    veLai(); S.h.toast("Đã xoá ảnh");
    if (!x.ids.length) { $("mc-xem-dlg").close(); return; }
    veXem();
  }
  async function xoaMoc(id) {
    const m = tim(id); if (!m) return;
    const na = (m.anh || []).length;
    if (!confirm(`Xoá mốc “${m.ten}”${na ? ` và ${na} ảnh của mốc` : ""} khỏi máy này? Không khôi phục được.`)) return;
    for (const a of m.anh || []) { await xoaAnhDb(a).catch(() => {}); boUrl(a); }
    await xoaMocDb(id).catch(() => {});
    S.ds = S.ds.filter((x) => x.id !== id);
    if (S.dlg && S.dlg.id === id) { S.dlg.daLuu = true; $("mc-dlg").close(); }
    if (S.chon === id && S.popup) S.popup.remove();
    veLai(); S.h.toast(`Đã xoá mốc ${m.ten}`);
  }

  // ---- nhập
  const tinhChon = (selId, inpId) => {
    const sel = $(selId), inp = $(inpId);
    if (!sel.options.length) {
      sel.innerHTML = `<option value="">— Nhập tay —</option>` + Object.keys(VN.LON0_BY_PROVINCE).sort((a, b) => a.localeCompare(b, "vi"))
        .map((t) => `<option value="${e(t)}">${e(t)} (${VN.LON0_BY_PROVINCE[t]}°)</option>`).join("");
      sel.addEventListener("change", () => { if (sel.value) { inp.value = VN.LON0_BY_PROVINCE[sel.value]; inp.dispatchEvent(new Event("input")); } });
      inp.addEventListener("input", () => { if (sel.value && Number(inp.value) !== VN.LON0_BY_PROVINCE[sel.value]) sel.value = ""; });
    }
    const k = lon0Nay(); inp.value = coSo(k) ? k : 105.5;
    const tinhTren = $("province"); sel.value = tinhTren && tinhTren.value && VN.LON0_BY_PROVINCE[tinhTren.value] === Number(inp.value) ? tinhTren.value : "";
  };
  function moNhap() {
    S.nhap = null;
    tinhChon("mc-nhap-tinh", "mc-nhap-ktt");
    const kq = S.h.getKq ? S.h.getKq() : null, n = kq && kq.rows ? kq.rows.length : 0;
    $("mc-nhap-kq").disabled = !n; $("mc-nhap-kq-so").textContent = n ? `(${n} điểm)` : "(trống)";
    $("mc-nhap-xem").innerHTML = ""; $("mc-nhap-ok").disabled = true;
    $("mc-nhap-dlg").showModal();
  }
  async function docFileNhap(f) {
    const ten = f.name, duoi = (ten.match(/\.([^.]+)$/) || [, ""])[1].toLowerCase();
    try {
      const buf = await f.arrayBuffer();
      if (duoi === "kmz") {
        const z = await zipDoc(buf), kml = [...z.keys()].find((k) => /(^|\/)doc\.kml$/i.test(k)) || [...z.keys()].find((k) => /\.kml$/i.test(k));
        if (!kml) throw new Error("Trong file KMZ không có file .kml");
        S.nhap = { ten, loai: "kml", text: new TextDecoder().decode(z.get(kml)), zip: z };
      } else if (duoi === "kml") S.nhap = { ten, loai: "kml", text: new TextDecoder().decode(buf) };
      else if (duoi === "xlsx" && VN.docBangTinh) {
        const bang = await VN.docBangTinh(buf, ten);
        S.nhap = { ten, loai: "bang", bang: (bang.find((t) => mocBangDoc(t.hang, {})) || bang[0] || { hang: [] }).hang };
      } else {
        let text = new TextDecoder("utf-8").decode(buf);
        if (text.includes("�")) { try { text = new TextDecoder("windows-1258").decode(buf); } catch (_) { /* giữ utf-8 */ } }
        S.nhap = { ten, loai: "chu", text };
      }
      xemNhap();
    } catch (err) { $("mc-nhap-xem").innerHTML = `<p class="gd-canh">⚠ ${e((err && err.message) || err)}</p>`; $("mc-nhap-ok").disabled = true; }
  }
  function docNhap() {
    const n = S.nhap; if (!n) return null;
    const k = Number($("mc-nhap-ktt").value), he = $("mc-nhap-he").value, loai = $("mc-nhap-loai").value.trim();
    if (n.loai === "kq") return n.kq;
    if (n.loai !== "kml" && he !== "wgs84" && !(k >= 102 && k <= 110)) throw new Error("Kinh tuyến trục của file phải trong khoảng 102°–110°");
    const nguon = `File ${n.ten}`;
    const kq = n.loai === "kml" ? mocKmlDoc(n.text, { nguon, loai })
      : n.loai === "bang" ? mocBangDoc(n.bang, { lon0: k, he, loai, nguon }) || { ds: [], loi: [["", "Không thấy dòng tiêu đề có cột X, Y (hoặc Vĩ độ, Kinh độ)"]] }
        : mocChuDoc(n.text, { lon0: k, he, loai, nguon });
    // nguồn mặc định ghi rõ hệ toạ độ đã hiểu: File a.txt (VN-2000, KTT 106°15')
    for (const m of kq.ds) if (m.nguon === nguon) m.nguon += m.goc.he === "vn2000" ? ` (VN-2000, KTT ${kttChu(m.goc.lon0)})` : " (WGS84)";
    return kq;
  }
  function xemNhap() {
    const o = $("mc-nhap-xem");
    let kq;
    try { kq = docNhap(); } catch (err) { o.innerHTML = `<p class="gd-canh">⚠ ${e(err.message)}</p>`; $("mc-nhap-ok").disabled = true; return; }
    if (!kq) return;
    const trung = kq.ds.filter((m) => S.ds.some((x) => chuan(x.ten) === chuan(m.ten))).length;
    const anh = kq.ds.reduce((s, m) => s + ((m.anhRef || []).filter((r) => S.nhap.zip && S.nhap.zip.has(r)).length), 0);
    const k = lon0Nay();
    o.innerHTML = `<p><b>${e(S.nhap.ten)}</b>: đọc được <b>${kq.ds.length}</b> mốc` + (anh ? `, <b>${anh}</b> ảnh` : "") +
      (kq.he ? ` · toạ độ ${kq.he === "vn2000" ? "VN-2000" : "WGS84"}` : "") + (kq.tieuDe ? " · có dòng tiêu đề" : "") +
      (trung ? ` · <span class="gd-canh" style="display:inline">${trung} mốc trùng tên mốc đã có</span>` : "") + `</p>` +
      (kq.ds.length ? `<table class="mc-xem-bang"><tr><th>Tên</th><th>Toạ độ gốc</th><th>X, Y theo KTT ${coSo(k) ? kttChu(k) : "?"}</th></tr>` +
        kq.ds.slice(0, 6).map((m) => { const w = mocWgs(m.goc); const [x, y] = coSo(k) && w ? mocVn({ ...m, ...w }, k) : [NaN, NaN];
          return `<tr><td>${e(m.ten)}</td><td>${e(gocChu(m.goc))}</td><td>${so(x, 3)} · ${so(y, 3)}</td></tr>`; }).join("") +
        (kq.ds.length > 6 ? `<tr><td colspan="3" class="muted">… ${kq.ds.length - 6} mốc nữa</td></tr>` : "") + `</table>` : "") +
      (kq.loi.length ? `<details><summary class="gd-canh">${kq.loi.length} dòng bỏ qua</summary><ul>${kq.loi.slice(0, 30).map(([d, l]) => `<li>${e(String(d).slice(0, 80))}: ${e(l)}</li>`).join("")}</ul></details>` : "");
    $("mc-nhap-ok").disabled = !kq.ds.length;
  }
  function tuKetQua() {
    const kq = S.h.getKq && S.h.getKq(); if (!kq || !kq.rows || !kq.rows.length) return;
    const vn = kq.dir !== "wgs2vn", loai = $("mc-nhap-loai").value.trim();
    const ds = kq.rows.map((r) => ({ ten: String(r.name), loai, cap: "", tt: "chua", gc: "",
      nguon: vn ? `Bảng Kết quả — nhập VN-2000 KTT ${kttChu(kq.lon0)}` : "Bảng Kết quả — nhập WGS84",
      goc: vn ? { he: "vn2000", x: r.x, y: r.y, h: coSo(r.h) ? r.h : null, lon0: kq.lon0 } : { he: "wgs84", lat: r.lat, lon: r.lon, h: coSo(r.hw) ? r.hw : null } }));
    S.nhap = { ten: "bảng Kết quả", loai: "kq", kq: { ds, loi: [], he: vn ? "vn2000" : "wgs84" } };
    xemNhap();
  }
  async function nhap() {
    let kq; try { kq = docNhap(); } catch (err) { S.h.toast(err.message); return; }
    if (!kq || !kq.ds.length) return;
    const trung = $("mc-nhap-trung").value, z = S.nhap.zip, now = Date.now();
    let them = 0, cap = 0, bo = 0, soAnh = 0;
    $("mc-nhap-ok").disabled = true;
    for (let i = 0; i < kq.ds.length; i++) {
      const r = kq.ds[i], w = mocWgs(r.goc); if (!w) { bo++; continue; }
      let m = trung !== "moi" ? S.ds.find((x) => chuan(x.ten) === chuan(r.ten)) : null;
      if (m && trung === "bo") { bo++; continue; }
      const mocId = m ? m.id : taoId(), anhMoi = [];
      if (z) for (const ref of r.anhRef || []) {                // ảnh trong KMZ (files/…)
        const du = z.get(ref); if (!du) continue;
        const ex = VN.docExif ? VN.docExif(du) : null, id = taoId();
        await ghiAnh({ id, moc: mocId, ten: ref.split("/").pop(), blob: new Blob([du], { type: /\.png$/i.test(ref) ? "image/png" : "image/jpeg" }), w: 0, h: 0,
          luc: ex && ex.time ? ex.time.getTime() : now, lat: ex && isFinite(ex.lat) ? ex.lat : NaN, lon: ex && isFinite(ex.lon) ? ex.lon : NaN, tao: now });
        anhMoi.push(id); soAnh++;
      }
      const { anhRef, ...gon } = r;
      if (m) { Object.assign(m, { ...gon, lat: w.lat, lon: w.lon, anh: (m.anh || []).concat(anhMoi), sua: now }); cap++; }
      else { m = { ...gon, id: mocId, lat: w.lat, lon: w.lon, anh: anhMoi, tao: now + i, sua: now }; S.ds.push(m); them++; }
      await ghiMoc(m);
    }
    $("mc-nhap-dlg").close();
    veLai(); phongTatCa();
    S.h.toast(`Đã nhập ${them} mốc` + (cap ? `, cập nhật ${cap}` : "") + (bo ? `, bỏ qua ${bo}` : "") + (soAnh ? `, ${soAnh} ảnh` : "") + ` từ ${S.nhap.ten}`);
  }
  function phongTatCa() {
    const ds = dsLoc().map((x) => x.m).filter((m) => coSo(m.lat)); if (!ds.length) return;
    const b = new root.maplibregl.LngLatBounds(); ds.forEach((m) => b.extend([m.lon, m.lat]));
    S.map.fitBounds(b, { padding: 60, maxZoom: 17, duration: 500 });
  }

  // ---- xuất (các mốc đang lọc)
  function moXuat() {
    tinhChon("mc-xuat-tinh", "mc-xuat-ktt");
    $("mc-xuat-dem").textContent = `${dsLoc().length} mốc`;
    $("mc-xuat-tt").textContent = "";
    $("mc-xuat-dlg").showModal();
  }
  const sach = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50) || "moc";
  async function xuat(kieu) {
    const ds = dsLoc().map((x) => x.m), k = Number($("mc-xuat-ktt").value), tt = $("mc-xuat-tt");
    if (!ds.length) { tt.textContent = "⚠ Không có mốc nào để xuất"; return; }
    if (!(k >= 102 && k <= 110)) { tt.textContent = "⚠ Kinh tuyến trục phải trong khoảng 102°–110°"; return; }
    const d = new Date(), p2 = (n) => String(n).padStart(2, "0"), ngay = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
    const goc = ds.length === 1 ? sach(ds[0].ten) : `so_moc_${ds.length}moc_${ngay}`, kt = `KTT${String(k).replace(".", "d")}`;
    if (kieu === "txt") { VN.download(`${goc}_${kt}.txt`, mocTxt(ds, k), "text/plain"); tt.textContent = `Đã xuất TXT (Tên X Y H), VN-2000 KTT ${kttChu(k)}.`; }
    else if (kieu === "csv") { VN.download(`${goc}_${kt}.csv`, mocCsv(ds, k), "text/csv"); tt.textContent = `Đã xuất CSV (mở bằng Excel), VN-2000 KTT ${kttChu(k)} + WGS84 + toạ độ gốc.`; }
    else if (kieu === "dxf") { VN.download(`${goc}_${kt}.dxf`, mocDxf(ds, k), "application/dxf"); tt.textContent = `Đã xuất DXF: lớp MOC (tam giác), TEN_MOC — VN-2000 KTT ${kttChu(k)}.`; }
    else if (kieu === "kml") { VN.download(`${goc}.kml`, mocKml(ds, { lon0: k, ten: "Sổ mốc — VN2000 ⇄ WGS84" }), "application/vnd.google-earth.kml+xml"); tt.textContent = "Đã xuất KML (WGS84) — mở bằng Google Earth."; }
    else if (kieu === "kmz") {
      tt.textContent = "Đang gói ảnh…";
      const tep = [], duong = new Map(), dung = new Set();
      for (const m of ds) {
        const L = [];
        for (const id of m.anh || []) {
          const a = await docAnh(id); if (!a || !a.blob) continue;
          const tg = sach(boDau(m.ten));                     // tên file trong KMZ không dấu (Google Earth bản cũ)
          let ten = `files/${tg}_${L.length + 1}.jpg`, n = 2;
          while (dung.has(ten)) ten = `files/${tg}_${L.length + 1}_${n++}.jpg`;
          dung.add(ten); L.push(ten); tep.push({ ten, du: new Uint8Array(await a.blob.arrayBuffer()) });
        }
        duong.set(m.id, L);
      }
      const kml = mocKml(ds, { lon0: k, ten: "Sổ mốc — VN2000 ⇄ WGS84", anh: (m) => duong.get(m.id) });
      const z = zipGhi([{ ten: "doc.kml", du: new TextEncoder().encode(kml) }, ...tep]);
      VN.download(`${goc}.kmz`, z, "application/vnd.google-earth.kmz");
      tt.textContent = `Đã xuất KMZ: ${ds.length} mốc, ${tep.length} ảnh — mở bằng Google Earth, hoặc nhập lại vào ứng dụng (máy khác) đủ thông tin và ảnh.`;
    } else if (kieu === "dgn") {
      if (!VN.xuatDgnKetQua) { tt.textContent = "⚠ Trình duyệt chưa nạp được công cụ xuất DGN"; return; }
      const rows = ds.map((m) => { const [x, y] = mocVn(m, k); return { name: m.ten, x, y }; }).filter((r) => coSo(r.x));
      $("mc-xuat-dlg").close();
      VN.xuatDgnKetQua({ rows, ten: `${goc}_${kt}_V8.dgn`, lon0: k, noi: false, canh: false, moTa: `${rows.length} mốc · toạ độ VN-2000 theo KTT ${kttChu(k)} (Quản lý mốc)` });
    } else if (kieu === "chep") { await chep(ds.map((m) => mocChu(m, k)).join("\n\n")); tt.textContent = `Đã sao chép ${ds.length} mốc.`; }
  }

  // ---- khởi tạo
  async function init(map, helpers) {
    S.map = map; S.h = helpers;
    if (!$("mc-card")) return;
    S.hien = helpers.store.get("mcHien", "1") === "1";
    $("mc-hien").setAttribute("aria-pressed", String(S.hien));
    $("mc-loai-ds").innerHTML = LOAI.map((l) => `<option value="${e(l)}"></option>`).join("");
    $("mc-tt").innerHTML = Object.entries(TT).map(([k, v]) => `<option value="${k}">${e(v)}</option>`).join("");
    try {                                              // bản đồ giả lập khi kiểm thử có thể thiếu hàm → bỏ phần vẽ
    veKyHieu();
    map.addSource("mc", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addSource("mc-vong", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({ id: "mc-vong", type: "line", source: "mc-vong", paint: { "line-color": "#1c7ed6", "line-width": 2, "line-dasharray": [3, 2] } });
    map.addLayer({ id: "mc-chon", type: "circle", source: "mc", filter: ["==", ["get", "id"], ""],
      paint: { "circle-radius": 17, "circle-color": "rgba(255,212,59,.35)", "circle-stroke-color": "#fab005", "circle-stroke-width": 2.5 } });
    map.addLayer({ id: "mc-kh", type: "symbol", source: "mc",
      layout: { "icon-image": ["concat", "mc-", ["get", "tt"]], "icon-allow-overlap": true, "icon-ignore-placement": true } });
    // bấm mốc: mở sau các ô thông tin khác (giá đất, quy hoạch… cùng chỗ) để ô của mốc là ô hiện ra
    map.on("click", "mc-kh", (ev) => {
      if (VN.dangGhim || VN.dangVe || S.tam) return;
      const f = ev.features && ev.features[0]; if (f) setTimeout(() => moPopup(f.properties.id, false), 0);
    });
    map.on("mouseenter", "mc-kh", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "mc-kh", () => { map.getCanvas().style.cursor = ""; });
    map.on("moveend", veNhan);
    } catch (_) { S.khongBD = true; }

    try { S.db = await moDb(); S.ds = (await lam("moc", "readonly", (s) => s.getAll())) || []; }
    catch (_) { S.db = null; helpers.toast("Trình duyệt không cho lưu dữ liệu trên máy — mốc chỉ giữ đến khi đóng trang"); }

    // khung
    $("mc-them").addEventListener("click", () => moDlg(null));
    $("mc-chon-bd").addEventListener("click", () => batTam((c) => { if (c) moDlg(null, { goc: { he: "wgs84", lat: c.lat, lon: c.lon, h: null }, nguon: nguonTam() }); }));
    $("mc-nhap").addEventListener("click", moNhap);
    $("mc-hien").addEventListener("click", () => {
      S.hien = !S.hien; helpers.store.set("mcHien", S.hien ? "1" : "0");
      $("mc-hien").setAttribute("aria-pressed", String(S.hien)); veBanDo();
      if (!S.hien && S.popup) S.popup.remove();
    });
    let hen = 0;
    $("mc-tim").addEventListener("input", () => { clearTimeout(hen); hen = setTimeout(() => { S.loc.tim = $("mc-tim").value; veDs(); veBanDo(); }, 150); });
    $("mc-sap").addEventListener("change", () => { S.loc.sap = $("mc-sap").value; if (S.loc.sap === "gan") tamLoc(true); veDs(); veBanDo(); });
    $("mc-bk").addEventListener("change", () => { S.loc.bk = Number($("mc-bk").value) || 0; if (S.loc.bk) tamLoc(true); veDs(); veBanDo(); if (S.loc.bk) phongTatCa(); });
    $("mc-ds").addEventListener("click", (ev) => {
      const li = ev.target.closest("[data-mc-id]"); if (!li) return;
      const id = li.dataset.mcId;
      if (ev.target.closest("[data-mc-sua]")) moDlg(id);
      else if (ev.target.closest("[data-mc-toi]")) { moPopup(id, true); veDs(); }
    });
    $("mc-xuat-nut").addEventListener("click", moXuat);
    $("mc-phong").addEventListener("click", phongTatCa);

    // hộp sửa
    document.querySelectorAll("[data-mc-he]").forEach((b) => b.addEventListener("click", () => doiHe(b.dataset.mcHe)));
    for (const id of ["mc-x", "mc-y", "mc-h", "mc-ktt", "mc-lat", "mc-lon", "mc-hw"]) $(id).addEventListener("input", () => {
      S.dlg.sua = true; batNguon("Nhập tay"); xemDoi(); $("mc-loi").hidden = true;
    });
    $("mc-nguon").addEventListener("input", () => { S.dlg.nguonTu = false; });
    $("mc-lay-gps").addEventListener("click", layGps);
    $("mc-lay-tam").addEventListener("click", () => {
      const d = $("mc-dlg"), giu = S.dlg;
      const g = gocDlg(); if (!g.loi) { const w = mocWgs(g); S.map.jumpTo({ center: [w.lon, w.lat], zoom: Math.max(S.map.getZoom(), 18) }); }
      giu.tamCho = true; d.close();
      batTam((c) => {
        S.dlg = giu; giu.tamCho = false;
        if (c) { dienGoc({ he: "wgs84", lat: c.lat, lon: c.lon, h: null }); datHe("wgs84"); giu.sua = true; batNguon(nguonTam(), true); xemDoi(); }
        d.showModal();
      });
      if (!S.tam) { giu.tamCho = false; d.showModal(); }        // không vào được chế độ chọn (đang vẽ hình…)
    });
    $("mc-luu").addEventListener("click", luuDlg);
    $("mc-huy").addEventListener("click", () => $("mc-dlg").close());
    $("mc-xoa").addEventListener("click", () => xoaMoc(S.dlg.id));
    $("mc-dlg").addEventListener("close", () => { if (S.dlg && !S.dlg.tamCho) dongDlg(); });
    $("mc-ten").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); luuDlg(); } });
    $("mc-inanh").addEventListener("change", () => helpers.store.set("mcInAnh", $("mc-inanh").checked ? "1" : "0"));
    $("mc-chup").addEventListener("click", () => chonAnh(S.dlg.id, true));
    $("mc-chonanh").addEventListener("click", () => chonAnh(S.dlg.id, false));
    for (const id of ["mc-in-chup", "mc-in-anh"]) $(id).addEventListener("change", (ev) => { const fs = Array.from(ev.target.files || []); ev.target.value = ""; xuLyAnh(fs); });

    // thanh tâm chữ thập
    $("mc-tam-ok").addEventListener("click", () => xongTam(true));
    $("mc-tam-huy").addEventListener("click", () => xongTam(false));
    $("mc-tam-gps").addEventListener("click", () => {
      const g = helpers.viTri && helpers.viTri();
      if (g && coSo(g.lat)) S.map.easeTo({ center: [g.lon, g.lat], zoom: Math.max(S.map.getZoom(), 18) });
      else helpers.toast("Chưa có vị trí — bấm nút ◎ trên bản đồ để bật định vị");
    });
    document.addEventListener("keydown", (ev) => {
      if (!S.tam) return;
      const go = ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName);
      if (ev.key === "Escape") { ev.preventDefault(); xongTam(false); } else if (ev.key === "Enter" && !go) { ev.preventDefault(); xongTam(true); }
    });

    // xem ảnh
    $("mc-xem-dong").addEventListener("click", () => $("mc-xem-dlg").close());
    $("mc-xem-truoc").addEventListener("click", () => { S.xem.i--; veXem(); });
    $("mc-xem-sau").addEventListener("click", () => { S.xem.i++; veXem(); });
    $("mc-xem-xoa").addEventListener("click", xoaAnhDangXem);
    $("mc-xem-dlg").addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowLeft" && S.xem && S.xem.i > 0) { S.xem.i--; veXem(); }
      else if (ev.key === "ArrowRight" && S.xem && S.xem.i < S.xem.ids.length - 1) { S.xem.i++; veXem(); }
    });
    $("mc-xem-dlg").addEventListener("close", () => { S.xem = null; });

    // nhập
    $("mc-nhap-file").addEventListener("click", () => { $("mc-nhap-in").value = ""; $("mc-nhap-in").click(); });
    $("mc-nhap-in").addEventListener("change", (ev) => { const f = ev.target.files && ev.target.files[0]; if (f) docFileNhap(f); });
    $("mc-nhap-kq").addEventListener("click", tuKetQua);
    for (const id of ["mc-nhap-he", "mc-nhap-ktt", "mc-nhap-tinh", "mc-nhap-loai"]) $(id).addEventListener(id === "mc-nhap-ktt" || id === "mc-nhap-loai" ? "input" : "change", () => { if (S.nhap && S.nhap.loai !== "kq") xemNhap(); });
    $("mc-nhap-ok").addEventListener("click", nhap);
    $("mc-nhap-huy").addEventListener("click", () => $("mc-nhap-dlg").close());

    // xuất
    document.querySelectorAll("[data-mc-xuat]").forEach((b) => b.addEventListener("click", () => xuat(b.dataset.mcXuat)));
    $("mc-xuat-dong").addEventListener("click", () => $("mc-xuat-dlg").close());

    // đổi kinh tuyến trục ở trên → X, Y trong danh sách / ô thông tin đổi theo
    const lon0 = $("lon0"); if (lon0) lon0.addEventListener("input", () => { veDs(); lamMoiPopup(); });
    const tinh = $("province"); if (tinh) tinh.addEventListener("change", () => { veDs(); lamMoiPopup(); });

    veLai();
  }
  // điểm trong bảng Kết quả → mốc (nút trong ô thông tin của điểm, app.js)
  function themTuDiem(r, lon0, dir) {
    const vn = dir !== "wgs2vn";
    moDlg(null, { ten: String(r.name), tt: "tot",
      nguon: vn ? `Bảng Kết quả — nhập VN-2000 KTT ${kttChu(lon0)}` : "Bảng Kết quả — nhập WGS84",
      goc: vn ? { he: "vn2000", x: r.x, y: r.y, h: coSo(r.h) ? r.h : null, lon0 } : { he: "wgs84", lat: r.lat, lon: r.lon, h: coSo(r.hw) ? r.hw : null } });
  }
  Object.assign(VN, { mocDoInit: init, mocDoDs: () => S.ds, mocThemTuDiem: themTuDiem });
})(typeof window !== "undefined" ? window : globalThis);
