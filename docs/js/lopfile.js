/*
 * Lớp từ file của người dùng: KML / KMZ (WGS84), DXF (AutoCAD), DGN V7 và V8 (MicroStation) — toạ độ
 * VN-2000 đổi sang WGS84 bằng đúng hàm chuyển đổi của ứng dụng (VN.vn2000ToWgs84), kinh tuyến trục do
 * người dùng chọn mỗi lần mở file.
 *
 * File chỉ đọc trong trình duyệt, không gửi đi đâu. DGN V8 không có tài liệu công khai: bộ đọc ở đây tự giải mã
 * từ file mẫu (xem parseDgnV8). DWG đọc bằng LibreDWG (WebAssembly, tải từ CDN khi cần — xem dwgToDxf).
 *
 * Phần phân tích file (parseKml, parseDxf, parseDgn, …) là hàm thuần, chạy được trong Node để kiểm thử.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};

  // ===================================================================== tiện ích chung
  const RAD = Math.PI / 180;

  function arcPts(cx, cy, rx, ry, rotDeg, a0Deg, sweepDeg, n) {
    // điểm trên cung elip tâm (cx, cy), bán trục rx, ry, xoay rotDeg, từ góc a0 quét sweep (độ, ngược kim đồng hồ)
    const out = [], cr = Math.cos(rotDeg * RAD), sr = Math.sin(rotDeg * RAD);
    const k = n || Math.max(8, Math.min(96, Math.ceil(Math.abs(sweepDeg) / 6)));
    for (let i = 0; i <= k; i++) {
      const t = (a0Deg + (sweepDeg * i) / k) * RAD;
      const x = rx * Math.cos(t), y = ry * Math.sin(t);
      out.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return out;
  }

  // Cung theo "bulge" của polyline AutoCAD giữa p1 và p2 (bỏ điểm đầu, giữ điểm cuối)
  function bulgePts(p1, p2, b) {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], d = Math.hypot(dx, dy);
    if (!b || d === 0) return [p2];
    const h = (d / 2) * (1 - b * b) / (2 * b);
    const cx = (p1[0] + p2[0]) / 2 - (h * dy) / d, cy = (p1[1] + p2[1]) / 2 + (h * dx) / d;
    const r = Math.hypot(p1[0] - cx, p1[1] - cy);
    const a0 = Math.atan2(p1[1] - cy, p1[0] - cx) / RAD, sweep = (4 * Math.atan(b)) / RAD;
    return arcPts(cx, cy, r, r, 0, a0, sweep).slice(1);
  }

  // Chữ tiếng Việt mã TCVN3 (ABC, font .VnTime…) — phổ biến trong bản đồ địa chính DGN/DXF cũ → Unicode.
  // Chỉ đổi khi chuỗi có ký tự vùng 0xA1–0xFE và chưa có chữ Việt Unicode.
  const TCVN3 = {161:"Ă",162:"Â",163:"Ê",164:"Ô",165:"Ơ",166:"Ư",167:"Đ",168:"ă",169:"â",170:"ê",171:"ô",172:"ơ",173:"ư",174:"đ",181:"à",182:"ả",183:"ã",184:"á",185:"ạ",187:"ằ",188:"ẳ",189:"ẵ",190:"ắ",198:"ặ",199:"ầ",200:"ẩ",201:"ẫ",202:"ấ",203:"ậ",204:"è",206:"ẻ",207:"ẽ",208:"é",209:"ẹ",210:"ề",211:"ể",212:"ễ",213:"ế",214:"ệ",215:"ì",216:"ỉ",220:"ĩ",221:"í",222:"ị",223:"ò",225:"ỏ",226:"õ",227:"ó",228:"ọ",229:"ồ",230:"ổ",231:"ỗ",232:"ố",233:"ộ",234:"ờ",235:"ở",236:"ỡ",237:"ớ",238:"ợ",239:"ù",241:"ủ",242:"ũ",243:"ú",244:"ụ",245:"ừ",246:"ử",247:"ữ",248:"ứ",249:"ự",250:"ỳ",251:"ỷ",252:"ỹ",253:"ý",254:"ỵ"};
  function tcvn3(s) {
    if (!/[\xa1-\xfe]/.test(s) || /[\u0100-\u01b0\u1ea0-\u1ef9]/.test(s) || /[^\x00-\xff]/.test(s)) return s;
    const r = s.replace(/[\xa1-\xfe]/g, (c) => TCVN3[c.charCodeAt(0)] || c);
    // font chữ hoa (.VnTimeH…) dùng mã chữ thường: chuỗi có chữ cái ASCII toàn chữ hoa → viết hoa cả chuỗi
    const ascii = s.replace(/[^A-Za-z]/g, "");
    return ascii.length >= 2 && ascii === ascii.toUpperCase() ? r.toUpperCase() : r;
  }

  // ===================================================================== KML / KMZ
  function kmlColor(s) {           // KML: aabbggrr → ["#rrggbb", độ mờ]
    const m = /^\s*([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\s*$/i.exec(s || "");
    if (!m) return null;
    return ["#" + m[4] + m[3] + m[2], parseInt(m[1], 16) / 255];
  }

  function parseKml(text, DOMParserImpl) {
    const DP = DOMParserImpl || root.DOMParser;
    const doc = new DP().parseFromString(text, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("File KML không đúng định dạng XML");
    const all = (el, tag) => Array.from(el.getElementsByTagNameNS ? el.getElementsByTagNameNS("*", tag) : el.getElementsByTagName(tag));
    const kids = (el, tag) => Array.from(el.childNodes).filter((n) => n.nodeType === 1 && (n.localName || n.nodeName.replace(/^.*:/, "")) === tag);
    const first = (el, tag) => all(el, tag)[0];
    const txt = (el, tag) => { const e = el && first(el, tag); return e ? e.textContent.trim() : ""; };

    // Kiểu (Style / StyleMap) → màu đường, màu vùng
    const styles = {};
    for (const s of all(doc, "Style")) {
      const id = s.getAttribute("id"); if (!id) continue;
      const ls = first(s, "LineStyle"), ps = first(s, "PolyStyle"), is = first(s, "IconStyle");
      styles[id] = {
        line: ls && kmlColor(txt(ls, "color")), width: ls && Number(txt(ls, "width")) || null,
        fill: ps && kmlColor(txt(ps, "color")), noFill: ps && txt(ps, "fill") === "0",
        icon: is && kmlColor(txt(is, "color")),
      };
    }
    for (const m of all(doc, "StyleMap")) {
      const id = m.getAttribute("id"); if (!id) continue;
      for (const p of all(m, "Pair")) if (txt(p, "key") === "normal") styles[id] = styles[txt(p, "styleUrl").replace(/^.*#/, "")];
    }

    const coordsOf = (el) => txt(el, "coordinates").split(/\s+/).filter(Boolean)
      .map((t) => t.split(",").map(Number)).filter((c) => c.length >= 2 && isFinite(c[0]) && isFinite(c[1]))
      .map((c) => [c[0], c[1]]);
    function geoms(el) {
      const out = [];
      for (const c of Array.from(el.childNodes)) {
        if (c.nodeType !== 1) continue;
        const t = c.localName || c.nodeName.replace(/^.*:/, "");
        if (t === "Point") { const p = coordsOf(c)[0]; if (p) out.push({ type: "Point", coordinates: p }); }
        else if (t === "LineString") { const l = coordsOf(c); if (l.length > 1) out.push({ type: "LineString", coordinates: l }); }
        else if (t === "LinearRing") { const l = coordsOf(c); if (l.length > 2) out.push({ type: "Polygon", coordinates: [l] }); }
        else if (t === "Polygon") {
          const rings = [];
          for (const b of kids(c, "outerBoundaryIs").concat(kids(c, "innerBoundaryIs"))) {
            const r = all(b, "LinearRing")[0]; if (r) { const l = coordsOf(r); if (l.length > 2) rings.push(l); }
          }
          if (rings.length) out.push({ type: "Polygon", coordinates: rings });
        } else if (t === "MultiGeometry") out.push(...geoms(c));
      }
      return out;
    }

    const features = [];
    for (const pm of all(doc, "Placemark")) {
      const props = { name: txt(pm, "name") || "" };
      const desc = kids(pm, "description")[0];
      if (desc) props.description = desc.textContent.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
      for (const d of all(pm, "Data")) { const v = txt(d, "value"); if (v) props[d.getAttribute("name") || "?"] = v; }
      for (const d of all(pm, "SimpleData")) { const v = d.textContent.trim(); if (v) props[d.getAttribute("name") || "?"] = v; }
      const su = kids(pm, "styleUrl")[0];
      let st = su ? styles[su.textContent.trim().replace(/^.*#/, "")] : null;
      const inl = kids(pm, "Style")[0];
      if (inl) {
        const ls = first(inl, "LineStyle"), ps = first(inl, "PolyStyle");
        st = Object.assign({}, st, ls ? { line: kmlColor(txt(ls, "color")) } : {}, ps ? { fill: kmlColor(txt(ps, "color")) } : {});
      }
      if (st) {
        if (st.line) props.stroke = st.line[0];
        if (st.fill && !st.noFill) { props.fill = st.fill[0]; props.fillOpacity = Math.min(0.6, st.fill[1]); }
        if (st.noFill) props.fillOpacity = 0;
        if (st.icon) props.marker = st.icon[0];
      }
      for (const g of geoms(pm)) features.push({ type: "Feature", geometry: g, properties: { ...props, kind: g.type === "Point" && props.name ? "label" : "" } });
    }
    const name = txt(first(doc, "Document") || doc, "name");
    return { name, features };
  }

  // KMZ = ZIP chứa doc.kml (giải nén bằng DecompressionStream có sẵn trong trình duyệt)
  async function unzipKml(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("File KMZ hỏng (không phải ZIP)");
    const n = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const entries = [];
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      const off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      entries.push({ name, method, size, off });
      p += 46 + nl + xl + cl;
    }
    const kmls = entries.filter((e) => /\.kml$/i.test(e.name));
    const e = kmls.find((x) => /(^|\/)doc\.kml$/i.test(x.name)) || kmls[0];
    if (!e) throw new Error("Trong file KMZ không có file .kml");
    const lo = e.off, start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    const data = u8.subarray(start, start + e.size);
    if (e.method === 0) return new TextDecoder().decode(data);
    if (e.method !== 8) throw new Error("KMZ nén kiểu chưa hỗ trợ");
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new TextDecoder().decode(await new Response(ds).arrayBuffer());
  }

  // ===================================================================== DXF (AutoCAD)
  function dxfDecode(buf) {
    const u8 = new Uint8Array(buf);
    const head = new TextDecoder("latin1").decode(u8.subarray(0, Math.min(u8.length, 20000)));
    const ver = (/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*AC(\d+)/.exec(head) || [])[1];
    if (ver && Number(ver) >= 1021) return new TextDecoder("utf-8").decode(u8);      // AutoCAD 2007+: UTF-8
    try { return new TextDecoder("utf-8", { fatal: true }).decode(u8); } catch (_) { /* không phải UTF-8 → mã trang */ }
    const cp = (/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n\s*ANSI_(\d+)/i.exec(head) || [])[1];
    try { return new TextDecoder(cp ? "windows-" + cp : "windows-1252").decode(u8); }
    catch (_) { return new TextDecoder("latin1").decode(u8); }
  }

  function dxfText(s) {
    // bỏ mã định dạng MTEXT trước, rồi mới đổi TCVN3 (tên font trong mã định dạng làm sai phép đoán chữ hoa)
    const t = String(s || "")
      .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\P/g, "\n")
      .replace(/\\S([^;]*);/g, (_, x) => x.replace(/[\^#/]/g, "").trim() === "2" ? "²" : x.replace(/[\^#/]/g, " ").trim())
      .replace(/\\[ACFHQTWfLlOoKk][^;\\]*;?/g, "").replace(/[{}]/g, "").replace(/\\~/g, " ");
    return tcvn3(t)
      .replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°").replace(/%%[pP]/g, "±").replace(/%%[uUoO]/g, "").trim();
  }

  const JUST_DXF = (h, v) => {   // TEXT: 72 (0 trái, 1 giữa, 2 phải, 4 giữa), 73 (0/1 đáy, 2 giữa, 3 đỉnh)
    const hh = h === 1 || h === 4 ? "" : h === 2 ? "right" : "left";
    const vv = h === 4 || v === 2 ? "" : v === 3 ? "top" : "bottom";
    return (vv && hh ? vv + "-" + hh : vv || hh || "center");
  };
  const JUST_MTEXT = ["top-left", "top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"];

  // ---------------------------------------------------------------- màu, kiểu nét, lực nét như AutoCAD
  // Bảng màu chỉ số ACI → RGB. 1–249: bảng của ezdxf (MIT, © Manfred Moitzi), khớp hộp chọn màu AutoCAD (vd 42 = 165,124,0);
  // 250–255 (dãy xám): 51 / 91 / 132 / 173 / 214 / 255 như hộp chọn màu AutoCAD trên nền đen.
  const ACI = "0,ff0000,ffff00,ff00,ffff,ff,ff00ff,ffffff,808080,c0c0c0,ff0000,ff7f7f,a50000,a55252,7f0000,7f3f3f,4c0000,4c2626,260000,261313,ff3f00,ff9f7f,a52900,a56752,7f1f00,7f4f3f,4c1300,4c2f26,260900,261713,ff7f00,ffbf7f,a55200,a57c52,7f3f00,7f5f3f,4c2600,4c3926,261300,261c13,ffbf00,ffdf7f,a57c00,a59152,7f5f00,7f6f3f,4c3900,4c4226,261c00,262113,ffff00,ffff7f,a5a500,a5a552,7f7f00,7f7f3f,4c4c00,4c4c26,262600,262613,bfff00,dfff7f,7ca500,91a552,5f7f00,6f7f3f,394c00,424c26,1c2600,212613,7fff00,bfff7f,52a500,7ca552,3f7f00,5f7f3f,264c00,394c26,132600,1c2613,3fff00,9fff7f,29a500,67a552,1f7f00,4f7f3f,134c00,2f4c26,92600,172613,ff00,7fff7f,a500,52a552,7f00,3f7f3f,4c00,264c26,2600,132613,ff3f,7fff9f,a529,52a567,7f1f,3f7f4f,4c13,264c2f,2609,135817,ff7f,7fffbf,a552,52a57c,7f3f,3f7f5f,4c26,264c39,2613,13581c,ffbf,7fffdf,a57c,52a591,7f5f,3f7f6f,4c39,264c42,261c,135858,ffff,7fffff,a5a5,52a5a5,7f7f,3f7f7f,4c4c,264c4c,2626,135858,bfff,7fdfff,7ca5,5291a5,5f7f,3f6f7f,394c,26427e,1c26,135858,7fff,7fbfff,52a5,527ca5,3f7f,3f5f7f,264c,26397e,1326,131c58,3fff,7f9fff,29a5,5267a5,1f7f,3f4f7f,134c,262f7e,926,131758,ff,7f7fff,a5,5252a5,7f,3f3f7f,4c,26267e,26,131358,3f00ff,9f7fff,2900a5,6752a5,1f007f,4f3f7f,13004c,2f267e,90026,171358,7f00ff,bf7fff,5200a5,7c52a5,3f007f,5f3f7f,26004c,39267e,130026,1c1358,bf00ff,df7fff,7c00a5,9152a5,5f007f,6f3f7f,39004c,42264c,1c0026,581358,ff00ff,ff7fff,a500a5,a552a5,7f007f,7f3f7f,4c004c,4c264c,260026,581358,ff00bf,ff7fdf,a5007c,a55291,7f005f,7f3f6f,4c0039,4c2642,26001c,581358,ff007f,ff7fbf,a50052,a5527c,7f003f,7f3f5f,4c0026,4c2639,260013,58131c,ff003f,ff7f9f,a50029,a55267,7f001f,7f3f4f,4c0013,4c262f,260009,581317,333333,5b5b5b,848484,adadad,d6d6d6,ffffff".split(",").map((h) => parseInt(h, 16));
  const hex6 = (n) => "#" + ((n >>> 0) & 0xffffff).toString(16).padStart(6, "0");
  const rgbChu = (n) => `RGB ${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  // màu chỉ số → { m: "#rrggbb" } hoặc { m7: 1 } (màu 7: trắng trên nền tối, đen trên nền sáng) + mô tả gốc
  const mauAci = (c) => (c === 7 ? { m7: 1, goc: "màu 7" } : { m: hex6(ACI[c] == null ? 0xffffff : ACI[c]), goc: "màu " + c });

  // OCS → WCS (Arbitrary Axis Algorithm, DXF Reference). Khối lật gương (pháp tuyến 0,0,−1) — hay gặp ở bản vẽ
  // chuyển từ MicroStation — có trục x ngược chiều. null = OCS trùng WCS.
  function ocsFn(nx, ny, nz) {
    if (Math.abs(nx) < 1e-12 && Math.abs(ny) < 1e-12 && nz > 0) return null;
    const n = Math.hypot(nx, ny, nz); if (!n) return null;
    const z = [nx / n, ny / n, nz / n];
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let ax = Math.abs(z[0]) < 1 / 64 && Math.abs(z[1]) < 1 / 64 ? cr([0, 1, 0], z) : cr([0, 0, 1], z);
    const m = Math.hypot(ax[0], ax[1], ax[2]); ax = ax.map((v) => v / m);
    const ay = cr(z, ax);
    return (p) => [p[0] * ax[0] + p[1] * ay[0], p[0] * ax[1] + p[1] * ay[1]];
  }

  function polyBulge(pts, bul, closed) {
    if (!bul.some((b) => b)) return pts;
    const o = [pts[0]], n = pts.length;
    for (let k = 0; k < n - 1 + (closed ? 1 : 0); k++) o.push(...bulgePts(pts[k], pts[(k + 1) % n], bul[k] || 0));
    if (closed && bul[n - 1]) o.pop();           // điểm cuối trùng điểm đầu
    return o;
  }

  // HATCH: đọc tuần tự (thứ tự mã quyết định ý nghĩa). Trả { pat, solid, loops: [[x, y]…], defs: [{ang, b, o, dash}] }
  function hatchDoc(g) {
    let i = 0;
    const co = (c) => i < g.length && g[i][0] === c;
    const lay = (c, d = 0) => { if (!co(c)) return d; const v = parseFloat(g[i++][1]); return isFinite(v) ? v : d; };
    const toi = (c) => { while (i < g.length && g[i][0] !== c) i++; };
    const cung = (cx, cy, rx, ry, rot, a0, a1, ccw) => {
      // cạnh cung / elip của HATCH: chiều kim đồng hồ ghi góc bù (360 − góc) — DXF Reference, ezdxf
      let sw;
      if (ccw) { sw = a1 - a0; if (sw <= 0) sw += 360; } else { a0 = -a0; a1 = -a1; sw = a1 - a0; if (sw >= 0) sw -= 360; }
      return arcPts(cx, cy, rx, ry, rot, a0, sw);
    };
    toi(2); const pat = i < g.length ? g[i++][1].trim() : "";
    const solid = lay(70) === 1;
    toi(91); const nVong = lay(91);
    const loops = [];
    for (let l = 0; l < nVong && i < g.length; l++) {
      toi(92); const flag = lay(92); let pts = [];
      const noi = (q) => { pts = pts.length ? pts.concat(q.slice(1)) : q.slice(); };
      if (flag & 2) {                                     // biên đa tuyến
        const coB = lay(72); lay(73); const nv = lay(93), P = [], B = [];
        for (let k = 0; k < nv && i < g.length; k++) { P.push([lay(10), lay(20)]); B.push(coB ? lay(42) : 0); }
        pts = polyBulge(P, B, true);
      } else {                                            // biên gồm các cạnh
        const ne = lay(93);
        for (let k = 0; k < ne && i < g.length; k++) {
          const et = lay(72);
          if (et === 1) { const a = [lay(10), lay(20)], b = [lay(11), lay(21)]; noi([a, b]); }
          else if (et === 2) { const cx = lay(10), cy = lay(20), r = lay(40), a0 = lay(50), a1 = lay(51); noi(cung(cx, cy, r, r, 0, a0, a1, lay(73))); }
          else if (et === 3) {
            const cx = lay(10), cy = lay(20), mx = lay(11), my = lay(21), ra = lay(40), a0 = lay(50), a1 = lay(51);
            const R = Math.hypot(mx, my); noi(cung(cx, cy, R, R * ra, Math.atan2(my, mx) / RAD, a0, a1, lay(73)));
          } else if (et === 4) {                          // spline: lấy điểm khớp, không có thì điểm điều khiển (gần đúng)
            lay(94); lay(73); lay(74); const nk = lay(95), nc = lay(96), ctl = [], fit = [];
            for (let q = 0; q < nk; q++) lay(40);
            for (let q = 0; q < nc; q++) { ctl.push([lay(10), lay(20)]); lay(42); }
            while (co(42)) i++;
            if (co(97) && g[i + 1] && (g[i + 1][0] === 11 || g[i + 1][0] === 12)) { const nf = lay(97); for (let q = 0; q < nf; q++) fit.push([lay(11), lay(21)]); }
            lay(12); lay(22); lay(13); lay(23);
            noi(fit.length > 1 ? fit : ctl);
          } else break;
        }
      }
      if (co(97)) { const ns = lay(97); for (let q = 0; q < ns; q++) lay(330); }
      if (pts.length > 2) loops.push(pts);
    }
    const defs = [];
    if (!solid) {
      toi(75); lay(75); lay(76); lay(52); lay(41); lay(73); lay(77);
      const nl = lay(78);
      for (let l = 0; l < nl && i < g.length; l++) {
        const d = { ang: lay(53), b: [lay(43), lay(44)], o: [lay(45), lay(46)], dash: [] };
        const nd = lay(79); for (let k = 0; k < nd; k++) d.dash.push(lay(49));
        defs.push(d);
      }
    }
    return { pat, solid, loops, defs };
  }

  // Khoảng cách nhỏ nhất giữa hai đường mẫu hatch (đơn vị bản vẽ) — để biết khi nào nét đủ thưa mà vẽ
  function hatchKhoang(defs) {
    let s = Infinity;
    for (const d of defs) {
      const a = d.ang * RAD, sp = Math.abs(-d.o[0] * Math.sin(a) + d.o[1] * Math.cos(a));
      if (sp > 1e-9) s = Math.min(s, sp);
    }
    return isFinite(s) ? s : 0;
  }

  // Sinh nét hatch đúng như CAD: mỗi đường mẫu là một họ đường song song (gốc b, bước o, góc ang, mẫu nét dash) cắt
  // với biên theo luật chẵn–lẻ (vùng trong lỗ để trống), rồi áp mẫu nét. opt: { khung: [x0, y0, x1, y1] chỉ sinh trong
  // khung, maxDuong: tối đa số đường mỗi họ, maxDoan: tối đa số đoạn } → [[p, q]…] hoặc null nếu vượt giới hạn.
  function hatchNet(loops, defs, opt = {}) {
    const out = [], maxDoan = opt.maxDoan || 200000, kh = opt.khung;
    for (const d of defs) {
      const ux = Math.cos(d.ang * RAD), uy = Math.sin(d.ang * RAD), nx = -uy, ny = ux;
      const sp = d.o[0] * nx + d.o[1] * ny, sh = d.o[0] * ux + d.o[1] * uy;
      if (Math.abs(sp) < 1e-9) continue;
      const v0 = d.b[0] * nx + d.b[1] * ny, u0 = d.b[0] * ux + d.b[1] * uy;
      let vmin = Infinity, vmax = -Infinity;
      for (const r of loops) for (const p of r) { const v = p[0] * nx + p[1] * ny; if (v < vmin) vmin = v; if (v > vmax) vmax = v; }
      let umin = -Infinity, umax = Infinity;
      if (kh) {                                           // chỉ phần trong khung nhìn
        const cs = [[kh[0], kh[1]], [kh[2], kh[1]], [kh[0], kh[3]], [kh[2], kh[3]]];
        const vs = cs.map((p) => p[0] * nx + p[1] * ny), us = cs.map((p) => p[0] * ux + p[1] * uy);
        vmin = Math.max(vmin, Math.min(...vs)); vmax = Math.min(vmax, Math.max(...vs));
        umin = Math.min(...us); umax = Math.max(...us);
        if (vmin > vmax) continue;
      }
      let k0 = Math.ceil((vmin - v0) / sp), k1 = Math.floor((vmax - v0) / sp);
      if (k0 > k1) [k0, k1] = [k1, k0];
      if (k1 - k0 > (opt.maxDuong || 5000)) return null;
      // các cạnh biên, tính sẵn toạ độ v
      const E = [];
      for (const r of loops) for (let j = 0; j < r.length; j++) {
        const a = r[j], b = r[(j + 1) % r.length];
        E.push([a[0] * nx + a[1] * ny, b[0] * nx + b[1] * ny, a[0] * ux + a[1] * uy, b[0] * ux + b[1] * uy]);
      }
      const P = d.dash.reduce((s, x) => s + Math.abs(x), 0);
      const dot = P * 0.02;
      for (let k = k0; k <= k1; k++) {
        const v = v0 + k * sp, us = [];
        for (const [va, vb, ua, ub] of E) {
          if ((va > v) === (vb > v)) continue;
          us.push(ua + ((v - va) / (vb - va)) * (ub - ua));
        }
        if (us.length < 2) continue;
        us.sort((a, b) => a - b);
        const org = u0 + k * sh;
        const Q = (u) => [u * ux + v * nx, u * uy + v * ny];
        for (let j = 0; j + 1 < us.length; j += 2) {
          const a = Math.max(us[j], umin), b = Math.min(us[j + 1], umax);
          if (a >= b) continue;
          if (!(P > 0)) { out.push([Q(a), Q(b)]); if (out.length > maxDoan) return null; continue; }
          let u = org + Math.floor((a - org) / P) * P;
          while (u < b) {
            for (const ds of d.dash) {
              const L = Math.abs(ds), s = u, e = ds === 0 ? u + dot : u + L;
              if (ds >= 0 && e > a && s < b) { out.push([Q(Math.max(s, a)), Q(Math.min(e, b))]); if (out.length > maxDoan) return null; }
              u += L || 0;
              if (u >= b) break;
            }
            if (!(P > 0)) break;
          }
        }
      }
    }
    return out;
  }

  // Cắt đường theo mẫu kiểu nét (đơn vị bản vẽ, đã nhân tỉ lệ): số dương = nét, âm = khoảng hở, 0 = chấm
  function catNet(pts, dash, max = 50000) {
    const P = dash.reduce((a, b) => a + Math.abs(b), 0); if (!(P > 0)) return null;
    let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    if ((len / P) * dash.length > max) return null;
    const dot = Math.min(...dash.filter((x) => x !== 0).map(Math.abs).concat([P])) * 0.2;
    const segs = []; let k = 1, di = 0, rem = Math.abs(dash[0]) || dot, cur = dash[0] >= 0 ? [pts[0]] : null, a = pts[0];
    while (k < pts.length) {
      const b = pts[k], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= rem) { rem -= d; if (cur) cur.push(b); a = b; k++; continue; }
      const t = rem / d, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (cur) { cur.push(p); segs.push(cur); }
      di = (di + 1) % dash.length; rem = Math.abs(dash[di]) || dot; cur = dash[di] >= 0 ? [p] : null; a = p;
    }
    if (cur && cur.length > 1) segs.push(cur);
    return segs;
  }

  // Các vòng biên → đa giác có lỗ (vòng nằm trong số lẻ vòng khác là lỗ) — toạ độ phẳng
  function nhomVong(rings) {
    const dt = (r) => { let s = 0; for (let k = 0, n = r.length; k < n; k++) { const a = r[k], b = r[(k + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); };
    const trong = (p, r) => {
      let c = false;
      for (let k = 0, j = r.length - 1; k < r.length; j = k++) {
        const a = r[k], b = r[j];
        if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
      }
      return c;
    };
    const ds = rings.filter((r) => r.length > 2).map((r) => ({ r, s: dt(r), cha: null, sau: 0 })).sort((a, b) => b.s - a.s);
    for (let k = 0; k < ds.length; k++) {
      for (let j = k - 1; j >= 0; j--) if (trong(ds[k].r[0], ds[j].r)) { ds[k].cha = ds[j]; ds[k].sau = ds[j].sau + 1; break; }
    }
    const polys = [];
    for (const v of ds) {
      if (v.sau % 2 === 0) { v.pg = [v.r]; polys.push(v.pg); }
      else v.cha.pg.push(v.r);
    }
    return polys;
  }

  // ---------------------------------------------------------------- bộ đọc DXF
  // Trả mảng đối tượng (toạ độ bản vẽ): { t: "line" | "point" | "text", layer, pts, closed, text, h, rot, anchor,
  //   m ("#rrggbb") | m7 (màu 7), mc (mô tả màu), lw (lực nét 1/100 mm), lt (kiểu nét), dash (mẫu nét, đơn vị bản vẽ),
  //   fill + rings + solid + pat + hl (HATCH / SOLID: mặt tô) }. Mảng có thêm .cad = { lop: {tên: {...}}, hdr }.
  // Luật màu như AutoCAD: ByLayer → màu lớp; ByBlock → màu của khối chèn; đối tượng lớp "0" trong khối mang lớp
  // của khối chèn; màu thật (420) ưu tiên hơn màu chỉ số; lớp tắt / đóng băng ghi lại để ẩn ban đầu.
  function parseDxf(text) {
    const L = text.split(/\r?\n/);
    const blocks = {}, ents = [], layers = {}, layU = {}, ltypes = {};
    const hdr = { LTSCALE: 1, LWDISPLAY: 0, PDMODE: 0 };
    let section = "", table = "", target = ents, blk = null, poly = null, lastIns = null;
    let i = 0;
    while (i < L.length - 1) {
      const code = parseInt(L[i], 10), val = L[i + 1];
      i += 2;
      if (code !== 0) continue;
      const type = val.trim();
      const g = [];                                  // nhóm mã của thực thể
      while (i < L.length - 1 && parseInt(L[i], 10) !== 0) { g.push([parseInt(L[i], 10), L[i + 1]]); i += 2; }
      if (section === "OBJECTS" || section === "CLASSES" || section === "THUMBNAILIMAGE" || section === "ACDSDATA") {
        if (type === "ENDSEC") section = "";
        continue;
      }
      const dau = {};                                // giá trị đầu tiên của mỗi mã
      for (const [c, v] of g) if (!(c in dau)) dau[c] = v;
      const get = (c, d) => (c in dau ? dau[c] : d);
      const num = (c, d = 0) => { const v = parseFloat(dau[c]); return isFinite(v) ? v : d; };
      const ten = (c, d) => String(get(c, d) || d).trim();

      if (type === "SECTION") {
        section = ten(2, "");
        if (section === "HEADER") for (let k = 0; k + 1 < g.length; k++) if (g[k][0] === 9) {
          const nm = g[k][1].trim().slice(1), v = parseFloat(g[k + 1][1]);
          if (nm in hdr && isFinite(v)) hdr[nm] = v;
        }
        continue;
      }
      if (type === "ENDSEC") { section = ""; continue; }
      if (section === "TABLES") {
        if (type === "TABLE") table = ten(2, "");
        else if (type === "LAYER" && table === "LAYER") {
          const c = num(62, 7), fl = num(70), nm = ten(2, "0");
          const l = { c: Math.abs(c) || 7, tc: 420 in dau ? num(420) : null, off: c < 0, frozen: !!(fl & 1),
            lt: ten(6, "CONTINUOUS").toUpperCase(), lw: num(370, -3) };
          layers[nm] = l; layU[nm.toUpperCase()] = l;
        } else if (type === "LTYPE" && table === "LTYPE") {
          ltypes[ten(2, "").toUpperCase()] = g.filter((x) => x[0] === 49).map((x) => parseFloat(x[1])).filter(isFinite);
        }
        continue;
      }
      if (section === "BLOCKS") {
        if (type === "BLOCK") { blk = { name: ten(2, ""), base: [num(10), num(20)], ents: [] }; target = blk.ents; continue; }
        if (type === "ENDBLK") { if (blk) blocks[blk.name] = blk; blk = null; target = ents; continue; }
      } else if (section !== "ENTITIES") continue;

      if (poly && type !== "VERTEX" && type !== "SEQEND") { target.push(poly); poly = null; }
      if (num(60) === 1) continue;                   // đối tượng ẩn
      const P = { layer: ten(8, "0"), c: num(62, 256), tc: 420 in dau ? num(420) : null, lt: ten(6, "BYLAYER").toUpperCase(),
        lw: num(370, -1), lts: num(48, 1) };
      const O = ocsFn(num(210, 0), num(220, 0), num(230, 1));
      const add = (o) => { const e = Object.assign(P, o); target.push(e); return e; };
      switch (type) {
        case "LINE":
          add({ t: "line", pts: [[num(10), num(20)], [num(11), num(21)]] }); break;
        case "LWPOLYLINE": {
          const pts = [], bul = [];
          for (const [c, v] of g) {
            if (c === 10) { pts.push([parseFloat(v), 0]); bul.push(0); }
            else if (c === 20 && pts.length) pts[pts.length - 1][1] = parseFloat(v);
            else if (c === 42 && pts.length) bul[bul.length - 1] = parseFloat(v);
          }
          const closed = (num(70) & 1) === 1;
          add({ t: "line", O, pts: polyBulge(pts, bul, closed), closed }); break;
        }
        case "POLYLINE": {
          const f = num(70);
          poly = (f & 16) || (f & 64) ? null : Object.assign(P, { t: "line", O: f & 8 ? null : O, pts: [], bul: [], closed: (f & 1) === 1 });
          break;
        }
        case "VERTEX":
          if (poly && !(num(70) & 128)) { poly.pts.push([num(10), num(20)]); poly.bul.push(num(42)); }
          break;
        case "SEQEND":
          if (poly) { poly.pts = polyBulge(poly.pts, poly.bul, poly.closed); delete poly.bul; target.push(poly); }
          poly = null; break;
        case "CIRCLE": {
          const r = num(40);
          add({ t: "line", O, closed: true, pts: arcPts(num(10), num(20), r, r, 0, 0, 360, 64).slice(0, -1) }); break;
        }
        case "ARC": {
          const r = num(40), a0 = num(50); let sw = num(51) - a0; if (sw <= 0) sw += 360;
          add({ t: "line", O, pts: arcPts(num(10), num(20), r, r, 0, a0, sw) }); break;
        }
        case "ELLIPSE": {
          const mx = num(11), my = num(21), ra = Math.hypot(mx, my), rot = Math.atan2(my, mx) / RAD;
          const t0 = num(41, 0) / RAD, t1 = num(42, 2 * Math.PI) / RAD; let sw = t1 - t0; if (sw <= 0) sw += 360;
          add({ t: "line", closed: sw >= 359.9, pts: arcPts(num(10), num(20), ra, ra * num(40, 1), rot, t0, sw) }); break;
        }
        case "SPLINE": {                             // điểm khớp (fit), không có thì điểm điều khiển — gần đúng
          const xs = (cx, cy) => { const X = g.filter((x) => x[0] === cx), Y = g.filter((x) => x[0] === cy); return X.map((x, k) => [parseFloat(x[1]), parseFloat((Y[k] || [0, 0])[1])]); };
          const fit = xs(11, 21), pts = fit.length > 1 ? fit : xs(10, 20);
          if (pts.length > 1) add({ t: "line", closed: (num(70) & 1) === 1, pts });
          break;
        }
        case "LEADER": {
          const X = g.filter((x) => x[0] === 10), Y = g.filter((x) => x[0] === 20);
          if (X.length > 1) add({ t: "line", pts: X.map((x, k) => [parseFloat(x[1]), parseFloat((Y[k] || [0, 0])[1])]) });
          break;
        }
        case "SOLID": case "TRACE": {                // đỉnh 1-2-4-3
          const p = [[num(10), num(20)], [num(11), num(21)], [num(13), num(23)], [num(12), num(22)]];
          add({ t: "fill", O, rings: [p], solid: true }); break;
        }
        case "HATCH": {
          const H = hatchDoc(g);
          if (H.loops.length) add({ t: "fill", O, rings: H.loops, solid: H.solid || !H.defs.length, pat: H.pat, defs: H.defs });
          break;
        }
        case "POINT":
          add({ t: "point", pts: [[num(10), num(20)]] }); break;
        case "TEXT": case "ATTRIB": {
          const h72 = num(72), v73 = num(type === "ATTRIB" ? 74 : 73);
          const al = (h72 || v73) && 11 in dau;
          const s = dxfText(get(1, ""));
          if (s && !(type === "ATTRIB" && (num(70) & 1))) add({ t: "text", O, text: s, h: num(40, 1), rot: num(50),
            anchor: JUST_DXF(h72, v73), pts: [al ? [num(11), num(21)] : [num(10), num(20)]], cha: type === "ATTRIB" ? lastIns : null });
          break;
        }
        case "MTEXT": {
          const s = dxfText(g.filter((x) => x[0] === 3).map((x) => x[1]).join("") + get(1, ""));
          let rot = num(50);
          if (11 in dau) rot = Math.atan2(num(21), num(11)) / RAD;
          if (s) add({ t: "text", text: s, h: num(40, 1), rot, anchor: JUST_MTEXT[num(71, 1)] || "top-left", pts: [[num(10), num(20)]] });
          break;
        }
        case "INSERT":
          lastIns = add({ t: "insert", O, name: ten(2, ""), at: [num(10), num(20)], sx: num(41, 1), sy: num(42, 1), rot: num(50) });
          break;
        case "DIMENSION":                            // hình vẽ kích thước nằm trong khối ẩn danh (mã 2)
          add({ t: "insert", O, name: ten(2, ""), at: [0, 0], sx: 1, sy: 1, rot: 0, dim: true }); break;
        default: break;
      }
    }
    if (poly) { poly.pts = polyBulge(poly.pts, poly.bul, poly.closed); delete poly.bul; ents.push(poly); }

    // ---- giải màu / kiểu nét / lực nét, bung khối: p' = điểm chèn + R(góc) · (tỉ lệ · (p − gốc khối)), rồi OCS của khối
    const LAY = (n) => layers[n] || layU[n.toUpperCase()] || null;
    const mauLop = (n) => {
      const l = LAY(n);
      if (!l) return { m7: 1, goc: "màu 7" };
      return l.tc != null ? { m: hex6(l.tc), goc: rgbChu(l.tc) } : mauAci(l.c);
    };
    const mauCua = (e, lay, ctx) => {
      if (e.tc != null) return { m: hex6(e.tc), goc: rgbChu(e.tc), mc: rgbChu(e.tc) };
      if (e.c === 0) { const b = ctx ? ctx.mau : { m7: 1, goc: "màu 7" }; return { m: b.m, m7: b.m7, goc: b.goc, mc: "theo khối · " + b.goc }; }
      if (!(e.c >= 1 && e.c <= 255)) { const b = mauLop(lay); return { m: b.m, m7: b.m7, goc: b.goc, mc: "theo lớp · " + b.goc }; }
      const b = mauAci(e.c); return { m: b.m, m7: b.m7, goc: b.goc, mc: b.goc };
    };
    const out = [];
    function expand(list, tf, depth, ctx, sc) {
      let mauIns = null;
      for (const e of list) {
        const lay = e.layer === "0" && ctx ? ctx.layer : e.layer;
        let mau = mauCua(e, lay, ctx);
        if (e.cha && e.c === 0 && mauIns) mau = { m: mauIns.m, m7: mauIns.m7, goc: mauIns.goc, mc: "theo khối · " + mauIns.goc };
        const L0 = LAY(lay);
        const lt = e.lt === "BYLAYER" ? (L0 ? L0.lt : "CONTINUOUS") : e.lt === "BYBLOCK" ? (ctx ? ctx.lt : "CONTINUOUS") : e.lt;
        let lw = e.lw === -1 ? (L0 ? L0.lw : -3) : e.lw === -2 ? (ctx ? ctx.lw : -3) : e.lw;
        if (!(lw >= 0)) lw = 25;
        const M = e.O ? (p) => tf(e.O(p)) : tf;
        if (e.t === "insert") {
          mauIns = mau;
          const b = blocks[e.name];
          if (!b || depth > 8) continue;
          const c = Math.cos(e.rot * RAD), s = Math.sin(e.rot * RAD);
          const inner = (p) => {
            const x = (p[0] - b.base[0]) * e.sx, y = (p[1] - b.base[1]) * e.sy;
            return M([e.at[0] + x * c - y * s, e.at[1] + x * s + y * c]);
          };
          expand(b.ents, inner, depth + 1, { layer: lay, mau, lt, lw }, sc * Math.abs(e.sx || 1));
          continue;
        }
        const o = { t: e.t === "fill" ? "line" : e.t, layer: lay, pts: null, lw, lt, mc: mau.mc };
        if (mau.m7) o.m7 = 1; else o.m = mau.m;
        if (e.t === "fill") {
          const rings = e.rings.map((r) => r.map(M));
          Object.assign(o, { closed: true, fill: true, solid: !!e.solid, pts: rings[0], rings });
          if (e.pat) o.pat = e.pat;
          if (!e.solid && e.defs && e.defs.length) {
            // nét hatch sinh khi cần (theo khung nhìn): giữ biên + mẫu ở toạ độ cục bộ và phép biến đổi
            o.hl = { rings: e.rings, defs: e.defs, map: M, wcs: !e.O && !depth };
            o.sp = hatchKhoang(e.defs) * sc;
          }
        } else {
          o.pts = e.pts.map(M);
          if (e.closed) o.closed = true;
          if (e.t === "text") {
            let rot = e.rot;
            if (e.O || depth) {                      // hướng chữ sau khi bung khối / lật OCS
              const p = e.pts[0], a = e.rot * RAD, A = M(p), B = M([p[0] + Math.cos(a), p[1] + Math.sin(a)]);
              rot = Math.atan2(B[1] - A[1], B[0] - A[0]) / RAD;
            }
            Object.assign(o, { text: e.text, h: e.h * sc, rot, anchor: e.anchor });
          } else if (e.t === "line") {
            const pat = ltypes[lt];
            if (pat && pat.length > 1 && pat.some((x) => x < 0)) o.dash = pat.map((d) => d * hdr.LTSCALE * e.lts * sc);
          }
        }
        out.push(o);
      }
    }
    expand(ents, (p) => p, 0, null, 1);
    const res = out.filter((e) => e.pts && e.pts.length && e.pts.every((p) => isFinite(p[0]) && isFinite(p[1])));
    const lop = {};
    for (const [nm, l] of Object.entries(layers)) {
      const b = l.tc != null ? { m: hex6(l.tc), goc: rgbChu(l.tc) } : mauAci(l.c);
      lop[nm] = { m: b.m, m7: b.m7, goc: b.goc, off: l.off, frozen: l.frozen, lt: l.lt, lw: l.lw };
    }
    res.cad = { lop, hdr };
    return res;
  }

  // ===================================================================== DGN V7 (MicroStation, ISFF)
  // Theo mô tả định dạng công khai của GDAL/OGR dgnlib (Frank Warmerdam): số nguyên 32 bit thứ tự VAX
  // (từ cao trước, mỗi từ little-endian), số thực VAX D-float, đơn vị UOR quy về master unit qua TCB.
  function dgnInt32(u8, o) {
    return (u8[o + 2] | (u8[o + 3] << 8) | (u8[o] << 16) | (u8[o + 1] << 24));
  }
  function vaxDouble(u8, o) {
    const w = (k) => u8[o + 2 * k] | (u8[o + 2 * k + 1] << 8);
    const w0 = w(0), e = (w0 >> 7) & 0xff;
    if (e === 0) return 0;
    const f = (((w0 & 0x7f) * 65536 + w(1)) * 65536 + w(2)) * 65536 + w(3);   // 55 bit phần định trị
    const v = (1 + f / 2 ** 55) * 2 ** (e - 129);
    return w0 & 0x8000 ? -v : v;
  }

  function dgnKind(u8) {
    if (u8.length >= 8 && u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0) return "v8";
    if (u8.length >= 4 && u8[0] === 0x41 && u8[1] === 0x43 && u8[2] === 0x31) return "dwg";   // "AC1…"
    if (u8.length >= 4 && (u8[1] & 0x7f) === 9 && (u8[0] & 0x3f) === 8) return "v7";
    return "";
  }

  // ---------------------------------------------------------------- màu, lực nét, kiểu nét DGN (MicroStation)
  // Bảng màu mặc định (file không có bảng màu): abyDefaultPCT của GDAL dgnlib (dgnhelp.cpp, MIT, © 2000 Avenza Systems).
  const DGN_PCT = "ffffff,ff,ff00,ff0000,ffff00,ff00ff,ff7f00,ffff,404040,c0c0c0,fe0060,a0e000,fea0,8000a0,b0b0b0,f0f0,f0f0f0,f0,f000,f00000,f0f000,f000f0,f07a00,f0f0,f0f0f0,f0,f000,f00000,f0f000,f000f0,f07a00,e1e1,e1e1e1,e1,e100,e10000,e1e100,e100e1,e17500,e1e1,e1e1e1,e1,e100,e10000,e1e100,e100e1,e17500,d2d2,d2d2d2,d2,d200,d20000,d2d200,d200d2,d27000,d2d2,d2d2d2,d2,d200,d20000,d2d200,d200d2,d27000,c3c3,c3c3c3,c3,c300,c30000,c3c300,c300c3,c36b00,c3c3,c3c3c3,c3,c300,c30000,c3c300,c300c3,c36b00,b4b4,b4b4b4,b4,b400,b40000,b4b400,b400b4,b46600,b4b4,b4b4b4,b4,b400,b40000,b4b400,b400b4,b46600,a5a5,a5a5a5,a5,a500,a50000,a5a500,a500a5,a56100,a5a5,a5a5a5,a5,a500,a50000,a5a500,a500a5,a56100,9696,969696,96,9600,960000,969600,960096,965c00,9696,969696,96,9600,960000,969600,960096,965c00,8787,878787,87,8700,870000,878700,870087,875700,8787,878787,87,8700,870000,878700,870087,875700,7878,787878,78,7800,780000,787800,780078,785200,7878,787878,78,7800,780000,787800,780078,785200,6969,696969,69,6900,690000,696900,690069,694d00,6969,696969,69,6900,690000,696900,690069,694d00,5a5a,5a5a5a,5a,5a00,5a0000,5a5a00,5a005a,5a4800,5a5a,5a5a5a,5a,5a00,5a0000,5a5a00,5a005a,5a4800,4b4b,4b4b4b,4b,4b00,4b0000,4b4b00,4b004b,4b4300,4b4b,4b4b4b,4b,4b00,4b0000,4b4b00,4b004b,4b4300,3c3c,3c3c3c,3c,3c00,3c0000,3c3c00,3c003c,3c3e00,3c3c,3c3c3c,3c,3c00,3c0000,3c3c00,3c003c,3c3e00,2d2d,2d2d2d,2d,2d00,2d0000,2d2d00,2d002d,2d3900,2d2d,2d2d2d,2d,2d00,2d0000,2d2d00,2d002d,2d3900,1e1e,1e1e1e,1e,1e00,1e0000,1e1e00,1e001e,1e3400,1e1e,1e1e1e,1e,1e00,1e0000,1e1e00,1e001e,c0c0c0,1c0064".split(",").map((h) => parseInt(h, 16));
  // 8 kiểu nét chuẩn (line code 0–7) — tính theo điểm ảnh màn hình, không theo tỉ lệ bản vẽ (Bentley)
  const DGN_KIEU = ["liền", "chấm (1)", "gạch vừa (2)", "gạch dài (3)", "chấm gạch (4)", "gạch ngắn (5)", "gạch hai chấm (6)", "gạch dài – gạch ngắn (7)"];
  // màu chỉ số → { m } hoặc { m7 } (trắng / đen thuần đổi theo nền như màu 7 AutoCAD — MicroStation nền đen vẽ màu 0 trắng)
  function mauDgn(bang, c) {
    const v = (bang || DGN_PCT)[c];
    if (v == null) return null;
    return v === 0xffffff || v === 0 ? { m7: 1, goc: "màu " + c } : { m: hex6(v), goc: "màu " + c };
  }
  // liên kết tô vùng 0x0041: màu tô ở byte 8 (GDAL DGNGetShapeFillInfo) — dùng chung V7 và V8
  function dgnMauTo(u8, a0, a1) {
    for (let k = a0; k + 4 <= a1;) {
      const w0 = u8[k] | (u8[k + 1] << 8);
      if (!(w0 & 0x1000)) break;
      const sz = ((w0 & 0xff) + 1) * 2, id = u8[k + 2] | (u8[k + 3] << 8);
      if (id === 0x41 && sz >= 10) return u8[k + 8];
      k += sz;
    }
    return null;
  }
  // gắn màu (chỉ số ci, tiền tố mô tả), lực nét wt (0–31), kiểu nét st, màu tô fi vào đối tượng — giải màu khi đã có bảng màu
  function ganKyHieuDgn(e, bang) {
    if (!e || e.ci == null) return e;
    const m = mauDgn(bang, e.ci);
    if (m) { if (m.m7) e.m7 = 1; else e.m = m.m; e.mc = (e.mcTruoc || "") + m.goc; }
    else e.mc = (e.mcTruoc || "") + "màu mở rộng " + e.ci;
    if (e.fi != null) {
      const t = mauDgn(bang, e.fi);
      if (t) { if (t.m7) e.fm7 = 1; else e.fm = t.m; e.fmc = "tô · " + t.goc; }
      Object.assign(e, { fill: true, solid: true, vien: true, rings: [e.pts] });
    }
    if (e.stg >= 1 && e.stg <= 7) { e.st = e.stg; e.lt = DGN_KIEU[e.stg]; }
    else if (e.stg && e.stg !== 0) e.lt = "kiểu nét riêng " + e.stg;
    delete e.ci; delete e.fi; delete e.stg; delete e.mcTruoc;
    return e;
  }

  function parseDgn(buf) {
    const u8 = new Uint8Array(buf);
    const kind = dgnKind(u8);
    if (kind === "v8") throw Object.assign(new Error("DGN V8"), { code: "dgn-v8" });
    if (kind !== "v7") throw new Error("Không nhận ra file DGN (không phải MicroStation V7)");
    let scale = 1, ox = 0, oy = 0, dim = 2;
    const ents = [];
    let o = 0, complexLeft = 0, complex = null, boQua = false, coTcb = false, bangMau = null;
    const pt = (p) => [dgnInt32(u8, p) * scale - ox, dgnInt32(u8, p + 4) * scale - oy];
    const flushComplex = () => { if (complex && complex.pts.length > 1) ents.push(complex); complex = null; complexLeft = 0; };
    while (o + 4 <= u8.length) {
      if (u8[o] === 0xff && u8[o + 1] === 0xff) break;
      const level = u8[o] & 0x3f, isCx = (u8[o] & 0x80) !== 0, type = u8[o + 1] & 0x7f, deleted = (u8[o + 1] & 0x80) !== 0;
      const size = (u8[o + 2] | (u8[o + 3] << 8)) * 2 + 4;
      if (size < 4 || o + size > u8.length) break;
      const b = o; o += size;
      if (type === 34) { boQua = true; continue; }      // định nghĩa shared cell: toạ độ tương đối, bỏ qua
      if (boQua) { if (isCx) continue; boQua = false; }
      if (type === 9 && !deleted && !coTcb) {           // TCB: đơn vị và gốc toạ độ (lấy TCB đầu tiên)
        coTcb = true;
        dim = u8[b + 1214] & 0x40 ? 3 : 2;
        const spm = dgnInt32(u8, b + 1112), ups = dgnInt32(u8, b + 1116);
        if (spm && ups) scale = 1 / (spm * ups);
        ox = vaxDouble(u8, b + 1240) * scale; oy = vaxDouble(u8, b + 1248) * scale;
        continue;
      }
      if (type === 9) continue;
      if (deleted) { if (complexLeft) complexLeft--; continue; }
      if (type === 5 && level === 1 && size >= 41 + 765) {   // bảng màu (GDAL dgnread.cpp): màu 255 ở byte 38, 0–254 từ byte 41
        bangMau = [];
        for (let k = 0; k < 255; k++) bangMau.push((u8[b + 41 + 3 * k] << 16) | (u8[b + 42 + 3 * k] << 8) | u8[b + 43 + 3 * k]);
        bangMau.push((u8[b + 38] << 16) | (u8[b + 39] << 8) | u8[b + 40]);
        continue;
      }
      // ký hiệu (GDAL dgnread.cpp): kiểu nét = byte 34 & 7, lực nét = byte 34 >> 3, màu = byte 35; liên kết từ 32 + 2 × chỉ số @30
      const kh = { ci: u8[b + 35], wt: u8[b + 34] >> 3, stg: u8[b + 34] & 7 };
      if (size > 36) { const fi = dgnMauTo(u8, b + 32 + 2 * (u8[b + 30] | (u8[b + 31] << 8)), b + size); if (fi != null && (type === 6 || type === 14 || type === 15)) kh.fi = fi; }
      if (complexLeft && !isCx) flushComplex();
      const layer = "Level " + level;
      const P = dim * 4;                                // byte / điểm nguyên
      let e = null;
      if (type === 3) e = { t: "line", layer, pts: [pt(b + 36), pt(b + 36 + P)] };
      else if (type === 4 || type === 6 || type === 11 || type === 21) {
        const n = u8[b + 36] | (u8[b + 37] << 8), pts = [];
        for (let k = 0; k < n && b + 38 + k * P + 8 <= b + size; k++) pts.push(pt(b + 38 + k * P));
        e = { t: "line", layer, pts, closed: type === 6 };
      } else if (type === 12 || type === 14) {          // chuỗi / hình phức: gộp các thành phần đi sau
        flushComplex();
        complexLeft = u8[b + 38] | (u8[b + 39] << 8);
        complex = Object.assign({ t: "line", layer, pts: [], closed: type === 14 }, kh);
        continue;
      } else if (type === 15 || type === 16) {          // elip / cung
        const arc = type === 16, d0 = arc ? 44 : 36;
        const ra = vaxDouble(u8, b + d0) * scale, rb = vaxDouble(u8, b + d0 + 8) * scale;
        let a0 = 0, sw = 360, rot = 0, cx, cy;
        if (arc) {
          a0 = dgnInt32(u8, b + 36) / 360000;
          const s = (u8[b + 40] | (u8[b + 41] << 8)) * 65536 + (u8[b + 42] | (u8[b + 43] << 8));   // thứ tự VAX
          sw = s >= 0x80000000 ? -(s - 0x80000000) / 360000 : s === 0 ? 360 : s / 360000;
        }
        if (dim === 2) {
          rot = dgnInt32(u8, b + d0 + 16) / 360000;
          cx = vaxDouble(u8, b + d0 + 20) * scale - ox; cy = vaxDouble(u8, b + d0 + 28) * scale - oy;
        } else {
          cx = vaxDouble(u8, b + d0 + 32) * scale - ox; cy = vaxDouble(u8, b + d0 + 40) * scale - oy;
        }
        if (isFinite(cx) && isFinite(cy) && ra > 0) {
          const pts = arcPts(cx, cy, ra, rb || ra, rot, a0, sw);
          e = { t: "line", layer, pts: Math.abs(sw) >= 359.9 ? pts.slice(0, -1) : pts, closed: Math.abs(sw) >= 359.9 };
        }
      } else if (type === 17) {                         // chữ
        const just = u8[b + 37];
        const h = (dgnInt32(u8, b + 42) * scale * 6) / 1000;
        let rot = 0, po, nc, to;
        if (dim === 2) { rot = dgnInt32(u8, b + 46) / 360000; po = b + 50; nc = u8[b + 58]; to = b + 60; }
        else { po = b + 62; nc = u8[b + 74]; to = b + 76; }
        let s;
        if (u8[to] === 0xff && u8[to + 1] === 0xfd) {   // chữ Unicode (UTF-16LE)
          s = new TextDecoder("utf-16le").decode(u8.subarray(to + 2, Math.min(b + size, to + 2 + nc * 2))).replace(/\0.*$/, "");
        } else s = new TextDecoder("latin1").decode(u8.subarray(to, Math.min(b + size, to + nc))).replace(/\0.*$/, "");
        const hj = just >= 12 ? "right" : just >= 6 ? "" : "left", vj = [ "top", "", "bottom" ][just % 6] ?? "bottom";
        s = tcvn3(s).trim();
        if (s) e = { t: "text", layer, text: s, h, rot, anchor: vj && hj ? vj + "-" + hj : vj || hj || "center", pts: [pt(po)] };
      }
      if (e && !(complexLeft && isCx)) Object.assign(e, kh);
      if (complexLeft && isCx) {
        complexLeft--;
        if (e && e.t === "line") complex.pts.push(...(complex.pts.length ? e.pts.slice(1) : e.pts));
        if (!complexLeft) flushComplex();
        continue;
      }
      if (e) ents.push(e);
    }
    flushComplex();
    const out = ents.filter((e) => e.pts.length && e.pts.every((p) => isFinite(p[0]) && isFinite(p[1])));
    for (const e of out) { if (!(e.fi != null && e.closed && e.pts.length > 2)) delete e.fi; ganKyHieuDgn(e, bangMau); }
    return out;
  }

  // ===================================================================== DGN V8 (MicroStation V8 / V8i / CONNECT)
  // Định dạng V8 không công bố. Cấu trúc dưới đây do ứng dụng này tự giải mã từ các file mẫu (đối chiếu với DXF
  // xuất từ chính file đó: 3 386/3 386 đoạn thẳng và 342/342 chữ khớp đến 1 cm):
  //  - vỏ: OLE Compound File (như .doc cũ); mô hình mặc định ở "Dgn-Md/#000000";
  //  - "Dgn~Mh" (nén zlib): đơn vị UOR / m tại byte 4196, gốc toạ độ toàn cục (UOR) tại 4212, 4220;
  //  - "Dgn^G/$1…$n": 16 byte đầu (số phần tử …) + khối zlib chứa các phần tử nối tiếp;
  //  - phần tử: kiểu ở byte 4, cờ 16 bit ở byte 6 (0x4000 = thành phần của phần tử phức), độ dài phần tử =
  //    4 + 2 × (UInt32 ở byte 8), hết dữ liệu hình học = 4 + 2 × (UInt32 ở byte 12), level ở byte 16;
  //    toạ độ là số thực IEEE (UOR) từ byte 108 (đường, chuỗi đường, elip, cung, chữ — 2D).
  function cfbRead(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const u32 = (o) => dv.getUint32(o, true);
    const ss = 1 << dv.getUint16(0x1e, true), mss = 1 << dv.getUint16(0x20, true);
    const off = (sec) => (sec + 1) * ss;
    const END = 0xfffffffa;
    const difat = [];
    for (let i = 0; i < 109; i++) difat.push(u32(0x4c + 4 * i));
    let sec = u32(0x44);
    for (let k = u32(0x48); k > 0 && sec < END; k--) {
      for (let i = 0; i < ss / 4 - 1; i++) difat.push(u32(off(sec) + 4 * i));
      sec = u32(off(sec) + ss - 4);
    }
    const fat = [];
    for (const f of difat.slice(0, u32(0x2c))) if (f < END) for (let i = 0; i < ss / 4; i++) fat.push(u32(off(f) + 4 * i));
    const chain = (start, max) => {
      const parts = []; let n = 0;
      for (let s = start; s < END && n < 1e6 && (max == null || n * ss < max); s = fat[s], n++) parts.push(u8.subarray(off(s), off(s) + ss));
      const out = new Uint8Array(parts.length * ss); parts.forEach((p, i) => out.set(p, i * ss));
      return out;
    };
    const dirs = chain(u32(0x30)), ent = [];
    for (let i = 0; i + 128 <= dirs.length; i += 128) {
      const d = new DataView(dirs.buffer, dirs.byteOffset + i, 128), nl = d.getUint16(0x40, true);
      ent.push({ name: new TextDecoder("utf-16le").decode(dirs.subarray(i, i + Math.max(0, nl - 2))), type: dirs[i + 0x42],
        left: d.getInt32(0x44, true), right: d.getInt32(0x48, true), child: d.getInt32(0x4c, true),
        start: d.getUint32(0x74, true), size: d.getUint32(0x78, true) });
    }
    const cutoff = u32(0x38), root = ent[0];
    const mini = root ? chain(root.start).subarray(0, root.size) : new Uint8Array(0);
    const mfStart = u32(0x3c), mfat = [];
    if (mfStart < END) { const m = chain(mfStart); for (let i = 0; i + 4 <= m.length; i += 4) mfat.push(new DataView(m.buffer, m.byteOffset).getUint32(i, true)); }
    const read = (e) => {
      if (e.size < cutoff) {
        const out = new Uint8Array(e.size); let p = 0;
        for (let s = e.start; s < END && p < e.size; s = mfat[s]) { const n = Math.min(mss, e.size - p); out.set(mini.subarray(s * mss, s * mss + n), p); p += n; }
        return out;
      }
      return chain(e.start, e.size).subarray(0, e.size);
    };
    const paths = new Map();                          // "/Dgn-Md/#000000/Dgn^G/$1" → mục
    const walk = (i, base, seen) => {
      if (i < 0 || i >= ent.length || seen.has(i)) return; seen.add(i);
      const e = ent[i]; walk(e.left, base, seen);
      const p = base + "/" + e.name; paths.set(p, e);
      if (e.type === 1 || e.type === 5) walk(e.child, p, seen);
      walk(e.right, base, seen);
    };
    if (root) walk(root.child, "", new Set());
    return { paths, read };
  }

  async function inflateZlib(u8) {                   // dữ liệu zlib (78 xx …) → Uint8Array
    if (root.DecompressionStream) {
      const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream("deflate"));
      return new Uint8Array(await new Response(ds).arrayBuffer());
    }
    return new Uint8Array(require("zlib").inflateSync(u8));    // Node (kiểm thử)
  }

  function dgnV8Text(b) {
    if (b[0] === 0xff && b[1] === 0xfe) {
      if (b[2] === 0x01 && b[3] === 0x00) return tcvn3(new TextDecoder("latin1").decode(b.subarray(4)));   // chữ 8 bit (TCVN3…)
      return new TextDecoder("utf-16le").decode(b.subarray(2, 2 + ((b.length - 2) & ~1)));                    // Unicode
    }
    return tcvn3(new TextDecoder("latin1").decode(b));
  }

  async function parseDgnV8(buf, inflate) {
    const inf = inflate || inflateZlib;
    const u8 = new Uint8Array(buf), cf = cfbRead(u8);
    const models = [...cf.paths.keys()].map((p) => (/^\/Dgn-Md\/(#[0-9a-fA-F]+)$/.exec(p) || [])[1]).filter(Boolean).sort();
    if (!models.length) throw new Error("File DGN V8 không có mô hình (model) nào");
    const md = models.includes("#000000") ? "#000000" : models[0];
    const mhE = cf.paths.get(`/Dgn-Md/${md}/Dgn~Mh`);
    let uor = 1, ox = 0, oy = 0;
    if (mhE) {
      const mh = await inf(cf.read(mhE)), v = new DataView(mh.buffer, mh.byteOffset, mh.byteLength);
      if (mh.length >= 4236) {
        const u = v.getFloat64(4196, true), x = v.getFloat64(4212, true), y = v.getFloat64(4220, true);
        if (u > 0 && u < 1e9 && isFinite(x) && isFinite(y)) { uor = u; ox = x; oy = y; }
      }
    }
    const streams = [...cf.paths.entries()].map(([p, e]) => [(new RegExp(`^/Dgn-Md/${md}/Dgn\\^G/\\$(\\d+)$`).exec(p) || [])[1], e])
      .filter(([k]) => k).sort((a, b) => a[0] - b[0]);
    // Bảng trong Dgn^Nm (tự giải mã, đối chiếu file MicroStation V8i — xem xuatdgn.js):
    //  · level: kiểu 95 nhóm 1 — ID @36, kiểu nét i32 @68, lực nét @72, màu @76, tên trong liên kết 0x56D2;
    //  · bảng tên: kiểu 95 nhóm 19 — số thứ tự @36 (trạng thái level trong view ghi theo số này);
    //  · bảng màu: kiểu 5 — RGB 256 màu từ byte 41;
    //  · view: kiểu 98, ngay sau là kiểu 99 (mặt nạ level): bit (ID − 1) từ byte 56 (số bit @52) và liên kết 0x5710
    //    (2 bit / ô theo số thứ tự tên: 01 hiện, 00 ẩn). View đầu tiên = View 1.
    const tenLv = new Map(), lvKH = new Map(), soTen = new Map();
    let bangMau = null, view = null;
    const nmDs = [...cf.paths.entries()].map(([p, e]) => [(/^\/Dgn\^Nm\/\$(\d+)$/.exec(p) || [])[1], e]).filter(([k]) => k).sort((x, y) => x[0] - y[0]);
    for (const [, e] of nmDs) {
      try {
        const st = cf.read(e); if (st.length <= 18 || st[16] !== 0x78) continue;
        const raw = await inf(st.subarray(16)), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
        let truoc = 0;
        for (let o = 0; o + 20 <= raw.length;) {
          const sw = dv.getUint32(o + 8, true), n = 4 + 2 * sw; if (!sw || o + n > raw.length) break;
          const t = raw[o + 4], nhom = t === 95 && n >= 40 ? dv.getUint32(o + 16, true) : 0;
          if ((nhom === 1 && n >= 100) || nhom === 19) {
            let ten = "";
            for (let k = o + 4 + 2 * dv.getUint32(o + 12, true); k + 12 <= o + n; k += 2) {
              if (dv.getUint16(k + 2, true) !== 0x56d2) continue;
              const m = dv.getUint32(k + 8, true);
              if (m > 0 && m < 256 && k + 12 + m <= o + n) ten = new TextDecoder("latin1").decode(raw.subarray(k + 12, k + 12 + m)).replace(/\0.*$/s, "").trim();
              break;
            }
            const id = dv.getUint32(o + 36, true);
            if (nhom === 1) {
              if (ten) tenLv.set(id, ten);
              lvKH.set(id, { st: dv.getInt32(o + 68, true), w: dv.getUint32(o + 72, true), c: dv.getUint32(o + 76, true) });
            } else if (ten) soTen.set(ten, id);
          } else if (t === 5 && !bangMau && n >= 41 + 768) {
            bangMau = [];
            for (let k = 0; k < 256; k++) bangMau.push((raw[o + 41 + 3 * k] << 16) | (raw[o + 42 + 3 * k] << 8) | raw[o + 43 + 3 * k]);
          } else if (t === 99 && truoc === 98 && !view && n >= 60) {
            const nb = dv.getUint32(o + 52, true);
            view = { nb, bits: nb > 0 && 56 + Math.ceil(nb / 8) <= n ? raw.slice(o + 56, o + 56 + Math.ceil(nb / 8)) : null, o2: null, so: 0 };
            for (let k = o + 4 + 2 * dv.getUint32(o + 12, true); k + 20 <= o + n; k += 2) {
              if (dv.getUint16(k + 2, true) !== 0x5710) continue;
              const bits = dv.getUint32(k + 8, true), so = dv.getUint32(k + 12, true);
              if (bits === 2 && k + 20 + Math.ceil(so / 4) <= o + n) { view.o2 = raw.slice(k + 20, k + 20 + Math.ceil(so / 4)); view.so = so; }
              break;
            }
          }
          truoc = t; o += n;
        }
      } catch (_) { /* bảng hỏng: dùng "Level <ID>", màu mặc định */ }
    }
    const hienV1 = (id) => {
      if (!view) return true;
      const m = soTen.get(tenLv.get(id));
      if (view.o2 && m >= 1 && m <= view.so) return ((view.o2[(m - 1) >> 2] >> (((m - 1) & 3) * 2)) & 3) !== 0;
      if (view.bits && id >= 1 && id <= view.nb) return !!(view.bits[(id - 1) >> 3] & (1 << ((id - 1) & 7)));
      return true;
    };
    // ký hiệu phần tử (byte 48 kiểu nét, 52 lực nét, 56 màu); 0xFFFFFFFF / 0x7FFFFFFF = theo level (ByLevel)
    const kyHieu = (dv, b, lvId, u8, end, n, type) => {
      const L = lvKH.get(lvId) || { c: 0, w: 0, st: 0 };
      let c = dv.getUint32(b + 56, true), w = dv.getUint32(b + 52, true), s = dv.getInt32(b + 48, true), mcTruoc = "";
      if (c === 0xffffffff) { c = L.c; mcTruoc = "theo level · "; }
      if (w === 0xffffffff) w = L.w;
      if (s === 0x7fffffff) s = L.st < 0 ? 0 : L.st;
      const kh = { ci: c, mcTruoc, wt: w <= 31 ? w : 0, stg: s };
      if (type === 6 || type === 14 || type === 15) { const fi = dgnMauTo(u8, end, b + n); if (fi != null) kh.fi = fi; }
      return kh;
    };
    const ents = [], boQua = {};
    let cx = null, left = 0;
    const flush = () => { if (cx && cx.pts.length > 1) ents.push(cx); cx = null; left = 0; };
    for (const [, e] of streams) {
      const st = cf.read(e);
      if (st.length <= 18 || st[16] !== 0x78) continue;
      const raw = await inf(st.subarray(16)), dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
      const d = (o) => dv.getFloat64(o, true);
      for (let o = 0; o + 20 <= raw.length;) {
        const sw = dv.getUint32(o + 8, true), n = 4 + 2 * sw;
        if (!sw || o + n > raw.length) break;
        const b = o; o += n;
        const type = raw[b + 4], fl = dv.getUint16(b + 6, true), end = b + 4 + 2 * dv.getUint32(b + 12, true);
        const comp = (fl & 0x4000) !== 0, cls = raw[b + 44] & 0x0f;
        if (cx && (!comp || left <= 0)) flush();
        const lvId = dv.getUint32(b + 16, true), layer = tenLv.get(lvId) || "Level " + lvId;
        const kh = kyHieu(dv, b, lvId, raw, end, n, type);
        const P = (k) => [(d(k) - ox) / uor, (d(k + 8) - oy) / uor];
        let el = null;
        if (type === 3) {
          if (end - b - 108 === 32) el = { t: "line", layer, pts: [P(b + 108), P(b + 124)] };
          else if (end - b - 108 === 48) el = { t: "line", layer, pts: [P(b + 108), P(b + 132)] };            // 3D: bỏ z
        } else if (type === 4 || type === 6 || type === 11) {
          const nv = dv.getUint32(b + 108, true), stp = nv ? (end - b - 116) / nv : 0;
          if (stp === 16 || stp === 24) { const pts = []; for (let k = 0; k < nv; k++) pts.push(P(b + 116 + k * stp)); el = { t: "line", layer, pts, closed: type === 6 }; }
        } else if (type === 12 || type === 14) {
          flush(); left = dv.getUint32(b + 108, true); cx = Object.assign({ t: "line", layer, pts: [], closed: type === 14 }, kh); continue;
        } else if ((type === 15 && end - b === 148) || (type === 16 && end - b === 164)) {
          let a0 = 0, sw2 = 2 * Math.PI, ra, rb, rot, c;
          if (type === 15) { ra = d(b + 108); rb = d(b + 116); rot = d(b + 124); c = P(b + 132); }
          else { a0 = d(b + 108); sw2 = d(b + 116); ra = d(b + 124); rb = d(b + 132); rot = d(b + 140); c = P(b + 148); }
          const full = Math.abs(sw2) >= 2 * Math.PI - 1e-9;
          const pts = arcPts(c[0], c[1], ra / uor, (rb || ra) / uor, rot / RAD, a0 / RAD, sw2 / RAD);
          el = { t: "line", layer, pts: full ? pts.slice(0, -1) : pts, closed: full };
        } else if (type === 17 && end - b >= 174 && cls !== 1) {               // cls 1 = phần tử điều khiển mẫu tô
          const nb = dv.getUint16(b + 114, true), txt = dgnV8Text(raw.subarray(b + 174, Math.min(end, b + 174 + nb))).replace(/\0.*$/s, "").trim();
          const o0 = P(b + 156);
          // "Pattern Control Element": phần tử ẩn điều khiển mẫu tô, nằm ở gốc toạ độ → bỏ
          // gốc @156 là điểm căn lề (mã @112: LT 0, LC 1, LB 2, CT 6, CC 7, CB 8, RT 12, RC 13, RB 14) — đối chiếu DC56.dxf
          const jc = raw[b + 112], ah = ["left", "", "right"][Math.floor(jc / 6)] ?? "left", av = ["top", "", "bottom"][jc % 6] ?? "bottom";
          const anchor = [av, ah].filter(Boolean).join("-") || "center";
          if (txt && txt !== "Pattern Control Element" && (o0[0] || o0[1])) el = { t: "text", layer, text: txt, h: d(b + 140) / uor, rot: d(b + 148) / RAD, anchor, pts: [o0] };
        } else if (![2, 7, 12, 14, 15, 16, 17].includes(type)) boQua[type] = (boQua[type] || 0) + 1;
        if (!el) continue;
        if (cx && comp && left > 0) {
          left--;
          if (el.t === "line") cx.pts.push(...(cx.pts.length ? el.pts.slice(1) : el.pts));
          if (!left) flush();
          continue;
        }
        ents.push(Object.assign(el, kh));
      }
    }
    flush();
    const out = ents.filter((x) => x.pts.length && x.pts.every((p) => isFinite(p[0]) && isFinite(p[1])));
    for (const e of out) { if (!(e.fi != null && e.closed && e.pts.length > 2)) delete e.fi; ganKyHieuDgn(e, bangMau); }
    out.v8 = { model: md, models: models.length, uor, boQua };
    // bảng level cho danh sách lớp: màu level, ẩn ở View 1
    const lop = {};
    for (const [id, L] of lvKH) {
      const ten = tenLv.get(id) || "Level " + id, m = L.c <= 255 ? mauDgn(bangMau, L.c) : null, an = !hienV1(id);
      lop[ten] = Object.assign({ goc: m ? m.goc : "", off: an, tt: an ? "ẩn ở View 1" : "", wt: L.w <= 31 ? L.w : 0 }, m && m.m7 ? { m7: 1 } : m ? { m: m.m } : {});
    }
    out.cad = { lop, hdr: { LWDISPLAY: 1 } };
    return out;
  }

  // ===================================================================== DWG (AutoCAD) — qua LibreDWG
  // DWG là định dạng đóng của Autodesk; dùng LibreDWG (GNU, GPL) bản WebAssembly của @mlightcad/libredwg-web,
  // tải từ CDN jsDelivr CHỈ khi người dùng mở file .dwg (~8 MB, trình duyệt lưu đệm cho lần sau).
  // LibreDWG đổi DWG → DXF trong bộ nhớ, rồi dùng chính bộ đọc DXF ở trên.
  const DWG_LIB = "https://cdn.jsdelivr.net/npm/@mlightcad/libredwg-web@0.9.4/";
  let dwgLib = null;
  function napLibreDwg() {
    if (!dwgLib) {
      dwgLib = import(DWG_LIB + "dist/libredwg-web.js")
        .then((m) => m.LibreDwg.create(DWG_LIB + "wasm"))
        .catch((e) => { dwgLib = null; throw new Error("Không tải được bộ đọc DWG (LibreDWG) — kiểm tra kết nối mạng. " + (e && e.message || "")); });
    }
    return dwgLib;
  }
  async function dwgToDxf(buf) {
    const L = await napLibreDwg(), W = L.wasmInstance;
    const vao = "vn_in.dwg", ra = "vn_out.dxf";
    try {
      W.FS.writeFile(vao, new Uint8Array(buf));
      const loi = W.dwg_write_dxf(vao, ra);                    // mã lỗi < 128: cảnh báo, vẫn có kết quả
      const co = W.FS.analyzePath(ra, false).exists;
      const out = co ? W.FS.readFile(ra) : null;
      if (!out || !out.length || (loi & 128 && out.length < 100)) throw new Error("LibreDWG không đọc được file DWG này (mã lỗi " + loi + ")");
      return dxfDecode(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength));
    } finally {
      for (const f of [vao, ra]) try { if (W.FS.analyzePath(f, false).exists) W.FS.unlink(f); } catch (_) { /* bỏ qua */ }
    }
  }

  // ===================================================================== CAD → GeoJSON
  function extent(ents) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
    for (const e of ents) for (const [x, y] of e.pts) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; n++;
    }
    return n ? [x0, y0, x1, y1] : null;
  }

  // Đoán hệ toạ độ từ phạm vi: "wgs84" (độ), "vn2000" (x Đông, y Bắc), "vn2000-dao" (x Bắc, y Đông), "" (không rõ)
  function guessCrs(ext) {
    if (!ext) return "";
    const [x0, y0, x1, y1] = ext;
    const isE = (a, b) => a > 1e5 && b < 9e5, isN = (a, b) => a > 8e5 && b < 2.7e6;
    if (x0 >= 100 && x1 <= 120 && y0 >= 5 && y1 <= 25) return "wgs84";
    if (isE(x0, x1) && isN(y0, y1)) return "vn2000";
    if (isN(x0, x1) && isE(y0, y1)) return "vn2000-dao";
    return "";
  }

  // Hàm đổi toạ độ bản vẽ → [kinh độ, vĩ độ] theo hệ người dùng chọn (dùng đúng VN.vn2000ToWgs84 của ứng dụng)
  function cadChuyen(opt, toWgs) {
    const conv = toWgs || root.VN.vn2000ToWgs84;
    return opt.crs === "wgs84" ? (p) => [p[0], p[1]]
      : opt.crs === "vn2000-dao" ? (p) => { const r = conv(p[0], p[1], 0, opt.lon0); return [r[1], r[0]]; }
        : (p) => { const r = conv(p[1], p[0], 0, opt.lon0); return [r[1], r[0]]; };
  }

  // Bản vẽ hay có khung tên, chú giải, bảng biểu vẽ ở toạ độ riêng (gần gốc 0,0) cạnh bản đồ VN-2000 → đoán hệ toạ độ theo
  // đa số đối tượng (điểm đầu của mỗi đối tượng), phạm vi chỉ tính các đối tượng thuộc hệ đó.
  function phanLoaiHe(ents) {
    const dem = {}, lop = ents.map((e) => { const p = e.pts[0]; const k = guessCrs([p[0], p[1], p[0], p[1]]); dem[k] = (dem[k] || 0) + 1; return k; });
    let doan = "", n = 0;
    for (const [k, v] of Object.entries(dem)) if (k && v > n) { doan = k; n = v; }
    if (!doan || n < ents.length / 2) { const ext = extent(ents); return { doan: guessCrs(ext), ext, ngoai: 0 }; }
    return { doan, ext: extent(ents.filter((_, i) => lop[i] === doan)), ngoai: ents.length - n };
  }
  // giữ đối tượng có mọi điểm nằm trong phạm vi hệ toạ độ đã chọn; nếu phải bỏ quá nửa thì giữ nguyên (người dùng chọn hệ khác)
  function locPhamVi(ents, crs) {
    const hop = (p) => guessCrs([p[0], p[1], p[0], p[1]]) === crs;
    const giu = ents.filter((e) => e.pts.every(hop));
    if (giu.length === ents.length || giu.length < ents.length / 2) return { ents, bo: 0 };
    giu.cad = ents.cad;
    return { ents: giu, bo: ents.length - giu.length };
  }

  // ents (toạ độ CAD) → GeoJSON WGS84. opt: { crs: "vn2000" | "vn2000-dao" | "wgs84", lon0 }. Thuộc tính: layer; màu m / m7 (màu 7), mc (mô tả), lw (lực nét 1/100 mm), w (hệ số
  // bề rộng nét), lt (kiểu nét); mặt tô HATCH / SOLID: kind "to", hp = 1 nếu là hatch mẫu (hi: chỉ số trong ents, sp: bước mẫu).
  function cadToGeojson(ents, opt, toWgs) {
    const f = cadChuyen(opt, toWgs);
    const features = [];
    let ngan = 0;                                        // tổng số đoạn nét đứt (giới hạn để bản đồ không quá nặng)
    ents.forEach((e, idx) => {
      const props = { layer: e.layer };
      if (e.m) props.m = e.m;
      if (e.m7) props.m7 = 1;
      if (e.mc) props.mc = e.mc;
      if (e.lw != null) { props.lw = e.lw; if (e.lw > 25) props.w = Math.round((e.lw / 25) * 10) / 10; }
      if (e.wt != null) { props.wt = e.wt; if (e.wt > 0) props.w = 1 + 0.5 * e.wt; }   // lực nét MicroStation 0–31
      if (e.st) props.st = e.st;                                                         // kiểu nét chuẩn DGN 1–7
      if (e.lt && e.lt !== "CONTINUOUS") props.lt = e.lt;
      if (e.fill && e.rings) {
        const polys = nhomVong(e.rings).map((pg) => pg.map((r) => { const c = r.map(f); c.push(c[0]); return c; }));
        if (!polys.length) return;
        if (e.vien) {                                    // DGN: vùng tô (màu tô riêng) + đường viền theo màu phần tử
          const c = e.pts.map(f); c.push(c[0]);
          features.push({ type: "Feature", geometry: { type: "LineString", coordinates: c }, properties: Object.assign({}, props) });
          if (e.fm || e.fm7) { delete props.m; delete props.m7; if (e.fm7) props.m7 = 1; else props.m = e.fm; props.mc = e.fmc; }
        }
        props.kind = "to";
        if (e.pat) props.pat = e.pat;
        if (!e.solid) { props.hp = 1; props.hi = idx; if (e.sp) props.sp = e.sp; }
        features.push({ type: "Feature", properties: props,
          geometry: polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : { type: "MultiPolygon", coordinates: polys } });
        return;
      }
      const c = e.pts.map(f);
      if (e.t === "text") features.push({ type: "Feature", geometry: { type: "Point", coordinates: c[0] },
        properties: Object.assign(props, { kind: "text", text: e.text, h: e.h || 0, rot: e.rot || 0, anchor: e.anchor || "bottom-left" }) });
      else if (e.t === "point") features.push({ type: "Feature", geometry: { type: "Point", coordinates: c[0] }, properties: props });
      else {
        const vung = e.closed && c.length > 2;
        if (e.dash && ngan < 400000) {
          const segs = catNet(e.closed ? e.pts.concat([e.pts[0]]) : e.pts, e.dash);
          if (segs && segs.length) {
            ngan += segs.length;
            features.push({ type: "Feature", geometry: { type: "MultiLineString", coordinates: segs.map((sg) => sg.map(f)) }, properties: props });
            // vùng khép kín nét đứt: giữ thêm mặt (để tô / đo diện tích), không vẽ viền liền
            if (vung) features.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [c.concat([c[0]])] }, properties: Object.assign({}, props, { kv: 1 }) });
            return;
          }
        }
        if (vung) features.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [c.concat([c[0]])] }, properties: props });
        else if (c.length > 1) features.push({ type: "Feature", geometry: { type: "LineString", coordinates: c }, properties: props });
      }
    });
    return features;
  }

  Object.assign(root.VN, { tcvn3, cfbRead, parseDgnV8, dgnV8Text, dwgToDxf, parseKml, unzipKml, parseDxf, dxfDecode, dxfText, parseDgn, dgnKind, vaxDouble, dgnInt32,
    bulgePts, arcPts, cadExtent: extent, guessCrs, phanLoaiHe, locPhamVi, cadToGeojson, cadChuyen, hatchDoc, hatchNet, hatchKhoang, catNet, nhomVong, ocsFn, mauDgn, dgnMauTo, ganKyHieuDgn, aciHex: (c) => hex6(ACI[c]) });

  if (typeof document === "undefined") return;   // chạy trong Node (kiểm thử) → chỉ xuất hàm

  // ===================================================================== giao diện
  const MAU = ["#e6194b", "#0082c8", "#3cb44b", "#f58231", "#911eb4", "#008080", "#d2a000", "#f032e6", "#7a4b00", "#000075"];
  const S = { map: null, h: null, files: [], seq: 0, markers: [], nen: "osm" };

  function init(map, helpers) {
    S.map = map; S.h = helpers;
    const inp = document.getElementById("lf-input");
    document.getElementById("lf-add").addEventListener("click", () => { CHO.t = Date.now(); inp.click(); });
    // Điện thoại (Android) chép cả file vào trình duyệt trước khi báo đã chọn (sự kiện change) — file lớn trên USB OTG /
    // thẻ nhớ / Google Drive mất vài phút → khi quay lại trang mà chưa có change thì báo ngay "đang lấy file…"
    const quayLai = () => {
      if (!CHO.t || document.visibilityState === "hidden") return;
      clearTimeout(CHO.hen);
      CHO.hen = setTimeout(() => { if (CHO.t && !TD.dangMo && !TD.xuat) hienCho(); }, 700);
    };
    root.addEventListener("focus", quayLai);
    document.addEventListener("visibilitychange", quayLai);
    inp.addEventListener("cancel", boCho);
    inp.addEventListener("change", () => { boCho(); moFiles([...inp.files]); inp.value = ""; });
    const nutTat = document.getElementById("lf-xuat-tat");
    if (nutTat) nutTat.addEventListener("click", () => xuatGoi(null));
    const zone = map.getContainer();
    zone.addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); zone.classList.add("lf-drop"); } });
    zone.addEventListener("dragleave", () => zone.classList.remove("lf-drop"));
    zone.addEventListener("drop", (e) => {
      zone.classList.remove("lf-drop");
      if (!e.dataTransfer || !e.dataTransfer.files.length) return;
      e.preventDefault(); moFiles([...e.dataTransfer.files]);
    });
    S.nen = helpers.nen ? helpers.nen() : "osm";
    map.getContainer().classList.toggle("lf-nen-toi", nenToi());
    map.on("moveend", () => { veChu(); veHatchTatCa(); });
    map.on("click", onClick);
  }

  // Ảnh bay / ảnh trực giao (docs/js/anhbay.js): ảnh + file world / .prj cùng tên chọn cùng lúc
  const ANH = /\.(tif|tiff|jpe?g|png)$/i, PHU = /\.(tfw|tifw|tiffw|jgw|jpgw|jpegw|pgw|pngw|wld|prj|ovr)$/i, GOI = /\.pmtiles$/i;
  const tenGoc = (n) => n.replace(/\.[^.]+$/, "").toLowerCase();
  async function moFiles(files) {
    const phu = files.filter((f) => PHU.test(f.name));
    if (phu.length && !files.some((f) => ANH.test(f.name)))
      S.h.toast("Chọn cùng lúc cả file ảnh (.tif, .jpg…) và file world (.tfw, .jgw…) cùng tên", 5000);
    // nhiều ảnh cùng hệ toạ độ ghi trong file (vd bộ TC-0-0 … TC-2-1) → hỏi kinh tuyến trục một lần cho cả lần chọn
    const nhoHe = new Map(), nhieuAnh = files.filter((f) => ANH.test(f.name)).length > 1;
    const ds = files.filter((f) => !PHU.test(f.name));
    if (!ds.length) return;
    TD.n = ds.length; TD.dangMo = true; TD.loi = 0;
    for (let i = 0; i < ds.length; i++) {
      const f = ds[i];
      TD.i = i; TD.ten = f.name;
      const td = (pct, buoc) => tienDo(pct, buoc);
      td(0, "bắt đầu…");
      await nhuong();
      try {
        if (GOI.test(f.name)) await moGoi(f, td);
        else if (/\.(las|laz)$/i.test(f.name) && root.VN.mayDiemThem) {
          // đám mây điểm → hiện ngay trên bản đồ vệ tinh 3D cùng các lớp khác; không có toạ độ VN-2000 → khung riêng (maydiem.js); nút 📐 ở dòng lớp mở sang mục Trắc địa
          td(0.3, "đang đọc phần đầu file…");
          const r = await root.VN.mayDiemThem(f);
          themMay(r); if (r.bb) r.tren(); else r.xem();
        }
        else if (/\.(las|laz|ply)$/i.test(f.name)) {
          // đám mây điểm → mục 📐 Trắc địa (dựng bề mặt, tính khối lượng — tracdia.js)
          if (!root.VN.tdgMoTepDiem) throw new Error("Chưa nạp công cụ trắc địa");
          await root.VN.tdgMoTepDiem(f);
        }
        else if (ANH.test(f.name)) {
          const kem = phu.filter((p) => tenGoc(p.name) === tenGoc(f.name) || tenGoc(p.name) === f.name.toLowerCase());
          await moAnh(f, { world: kem.find((p) => !/\.(prj|ovr)$/i.test(p.name)), prj: kem.find((p) => /\.prj$/i.test(p.name)),
            ovr: kem.find((p) => /\.ovr$/i.test(p.name)) }, { nhoHe, nhieuAnh }, td);
        } else await moFile(f, td);
        td(1, "xong");
      }
      catch (err) {
        TD.loi++;
        if (err && err.code === "dgn-v8") S.h.toast(`${f.name}: DGN MicroStation V8 — chưa đọc được, xem hướng dẫn bên dưới`, 5000);
        else S.h.toast(`${f.name}: ${err && err.message ? err.message : err}`, 4000);
        hienLoi(f.name, err);
      }
    }
    TD.dangMo = false;
    TD.i = TD.n - 1;
    tienDo(1, TD.loi ? `xong (${TD.loi} file lỗi — xem bên dưới)` : "xong", true);
    clearTimeout(TD.hen);
    TD.hen = setTimeout(anTienDo, TD.loi ? 4000 : 1500);
  }

  // ---------- thanh tiến trình thêm file (dưới nút "Thêm file…") ----------
  const TD = { n: 0, i: 0, ten: "", dangMo: false, loi: 0, hen: 0, ve: null, xuat: false };
  // nhường luồng để trình duyệt kịp vẽ thanh tiến trình trước bước nặng
  const nhuong = () => new Promise((r) => { let x = false; const f = () => { if (!x) { x = true; setTimeout(r, 0); } };
    requestAnimationFrame(f); setTimeout(f, 60); });
  // pct: 0–1 của tệp đang mở (null = chưa biết, thanh chạy liên tục); buoc: đang làm gì
  function tienDo(pct, buoc, cuoi) {
    const el = document.getElementById("lf-tien"); if (!el) return;
    clearTimeout(TD.hen);
    el.hidden = false;
    const tong = pct == null ? null : TD.n > 1 ? (TD.i + pct) / TD.n : pct;
    el.querySelector(".lf-tien-chu").textContent = (TD.n > 1 && !cuoi ? `Tệp ${TD.i + 1}/${TD.n} · ` : TD.n > 1 ? `${TD.n} tệp · ` : "") +
      (cuoi && TD.n > 1 ? "" : TD.ten + " — ") + buoc;
    el.querySelector(".lf-tien-pt").textContent = tong == null ? "" : Math.round(tong * 100) + "%";
    const thanh = el.querySelector(".lf-tien-thanh");
    thanh.classList.toggle("vo-dinh", tong == null);
    thanh.firstElementChild.style.width = tong == null ? "" : (tong * 100).toFixed(1) + "%";
    el.setAttribute("aria-valuenow", tong == null ? "" : String(Math.round(tong * 100)));
  }
  function anTienDo() { const el = document.getElementById("lf-tien"); if (el && !TD.dangMo && !TD.ve && !TD.xuat && !CHO.hien) { el.hidden = true; nutTien(null); } }
  // nút nhỏ bên phải thanh tiến trình ("Huỷ" khi xuất gói ảnh, "Ẩn" khi chờ điện thoại chép file); null = ẩn nút
  function nutTien(chu, fn) {
    const b = document.querySelector("#lf-tien .lf-tien-nut"); if (!b) return;
    b.hidden = !chu; b.textContent = chu || ""; b.onclick = chu ? fn : null;
  }
  // ---------- chờ điện thoại chép file vừa chọn ----------
  const CHO = { t: 0, hen: 0, dem: 0, hien: false };
  function hienCho() {
    const el = document.getElementById("lf-tien"); if (!el) return;
    CHO.hien = true; clearTimeout(TD.hen);
    el.hidden = false;
    el.querySelector(".lf-tien-pt").textContent = "";
    const thanh = el.querySelector(".lf-tien-thanh");
    thanh.classList.add("vo-dinh"); thanh.firstElementChild.style.width = "";
    nutTien("Ẩn", boCho);
    const viet = () => {
      if (!CHO.hien) return;
      const s = Math.round((Date.now() - CHO.t) / 1000), dh = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      el.querySelector(".lf-tien-chu").textContent = `Đang lấy file từ bộ nhớ của máy (${dh})… Điện thoại phải chép xong file (từ USB, thẻ nhớ, Google Drive…) mới mở được — file lớn có thể mất vài phút.` +
        (s >= 20 ? " Mẹo: chép ảnh vào bộ nhớ trong của điện thoại, hoặc trên máy tính bấm 📦 để xuất gói ảnh .pmtiles nhẹ hơn rồi mở gói đó trên điện thoại." : "");
    };
    viet(); clearInterval(CHO.dem); CHO.dem = setInterval(viet, 1000);
  }
  function boCho() {
    CHO.t = 0; clearTimeout(CHO.hen); clearInterval(CHO.dem);
    if (!CHO.hien) return;
    CHO.hien = false;
    if (!TD.dangMo && !TD.xuat) { nutTien(null); anTienDo(); }
  }
  // vẽ ô ảnh trực giao (anhbay.js báo số ô đã vẽ / đang chờ) — bước tốn thời gian nhất với ảnh lớn
  function tienDoVe(xong, tong) {
    if (TD.dangMo || TD.xuat || CHO.hien) return;         // đang mở / xuất file: thanh đó ưu tiên
    const el = document.getElementById("lf-tien"); if (!el) return;
    if (xong >= tong) { TD.ve = null; clearTimeout(TD.hen); TD.hen = setTimeout(anTienDo, 500); return; }
    TD.ve = { xong, tong }; clearTimeout(TD.hen);
    el.hidden = false;
    el.querySelector(".lf-tien-chu").textContent = `Đang vẽ ảnh trực giao lên bản đồ — ${xong}/${tong} ô`;
    el.querySelector(".lf-tien-pt").textContent = Math.round((100 * xong) / tong) + "%";
    const thanh = el.querySelector(".lf-tien-thanh");
    thanh.classList.remove("vo-dinh");
    thanh.firstElementChild.style.width = ((100 * xong) / tong).toFixed(1) + "%";
  }
  root.VN.anhBayTienDo = tienDoVe;

  // đọc file có báo % (luồng đọc từng đoạn)
  async function docFile(file, cb) {
    if (!file.stream || !file.size) return file.arrayBuffer();
    const out = new Uint8Array(file.size), rd = file.stream().getReader();
    let o = 0, t = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      out.set(value, o); o += value.length;
      const now = performance.now();
      if (now - t > 80) { t = now; cb(o / file.size); }
    }
    return out.buffer;
  }

  function hienLoi(name, err) {
    const box = document.getElementById("lf-loi");
    const e = S.h.escapeHtml;
    let msg = e(err && err.message ? err.message : String(err));
    if (err && err.code === "dgn-v8") msg = `là <b>DGN MicroStation V8</b> — định dạng đóng của Bentley, trình duyệt chưa đọc được. ` +
      `Trong MicroStation: <i>File › Export › DWG/DXF</i> (chọn <b>DXF</b>) hoặc <i>File › Save As</i> chọn kiểu <b>MicroStation V7 DGN</b>, rồi mở file mới tại đây.`;
    if (/\.dwg$/i.test(name) && !(err && err.code)) msg += ` — có thể mở file trong AutoCAD, <i>Save As</i> kiểu <b>AutoCAD DXF</b> rồi mở file .dxf tại đây.`;
    box.hidden = false;
    box.innerHTML = `<b>${e(name)}</b> ${msg}`;
  }

  // san: {he: {crs, lon0}} — biết sẵn hệ toạ độ (vd mục 🗺 Bình đồ của Trắc địa) → không hỏi;
  //      {lon0, thay, phong, duoi} — bản vẽ do MicroStation đang mở (microstation.js): tự nhận hệ, thay lớp cũ, không báo
  async function moFile(file, td = () => {}, san = null) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    td(0, "đang đọc file…");
    const buf = await docFile(file, (p) => td(p * 0.5, "đang đọc file…"));
    const u8 = new Uint8Array(buf);
    const lk = !!(san && san.lon0);
    if (!lk) document.getElementById("lf-loi").hidden = true;
    td(0.5, "đang phân tích nội dung…");
    await nhuong();
    let features, loai, cad = null;
    if (ext === "kml" || ext === "kmz" || (u8[0] === 0x50 && u8[1] === 0x4b && ext !== "dxf")) {
      const text = u8[0] === 0x50 && u8[1] === 0x4b ? await unzipKml(buf) : new TextDecoder().decode(u8);
      features = parseKml(text).features; loai = ext === "kmz" ? "KMZ" : "KML";
    } else {
      const k = dgnKind(u8);
      let ents;
      if (k === "dwg" || ext === "dwg") {
        if (!dwgLib) td(null, "đang tải bộ đọc DWG (LibreDWG ~8 MB, chỉ lần đầu)…");
        const ver = new TextDecoder("latin1").decode(u8.subarray(0, 6));
        const dxf = await dwgToDxf(buf);
        td(0.6, "đang đọc bản vẽ DWG…"); await nhuong();
        ents = parseDxf(dxf); loai = "DWG " + ver;
      } else if (k === "v8") {
        ents = await parseDgnV8(buf); loai = "DGN V8";
        const bq = Object.values(ents.v8.boQua).reduce((x, y) => x + y, 0);
        if (bq) loai += ` · bỏ qua ${bq} phần tử chưa hỗ trợ`;
        if (ents.v8.models > 1 && !lk) S.h.toast(`File có ${ents.v8.models} model — đang mở model đầu tiên (Default)`);
      } else if (ext === "dgn" || k === "v7") { ents = parseDgn(buf); loai = "DGN V7"; }
      else if (ext === "dxf") { ents = parseDxf(dxfDecode(buf)); loai = "DXF"; }
      else throw new Error("Chỉ mở được file .kml, .kmz, .dxf, .dgn, .dwg");
      if (!ents.length) throw new Error("Không có đối tượng vẽ được (đường, vùng, điểm, chữ)");
      td(0.7, `chờ chọn hệ toạ độ (${ents.length.toLocaleString("vi-VN")} đối tượng)…`);
      const opt = lk ? { crs: phanLoaiHe(ents).doan, lon0: san.lon0 } : san && san.he ? san.he : await hoiHeToaDo(file.name, ents);
      if (!opt) { td(1, "đã huỷ"); return; }             // người dùng huỷ
      if (!opt.crs) throw Object.assign(new Error("Bản vẽ không ở toạ độ VN-2000 nên không đặt được lên bản đồ"), { code: "he" });
      const lpv = locPhamVi(ents, opt.crs);
      ents = lpv.ents;
      td(0.75, "đang chuyển toạ độ…"); await nhuong();
      features = cadToGeojson(ents, opt);
      cad = { ents, opt };                               // giữ toạ độ gốc để xuất lại DGN không qua WGS84 (docs/js/xuatdgn.js)
      loai += opt.crs === "wgs84" ? " · WGS84" : ` · VN-2000 KTT ${opt.lon0}°`;
      if (lpv.bo) loai += ` · bỏ ${lpv.bo.toLocaleString("vi-VN")} đối tượng ngoài phạm vi (khung tên, chú giải…)`;
    }
    if (!features.length) throw new Error("Không có đối tượng vẽ được");
    td(0.9, "đang vẽ lên bản đồ…"); await nhuong();
    return themLop(file.name, loai + (lk ? san.duoi || "" : ""), features, cad, lk ? san : null);
  }

  async function moAnh(file, kem, lo, td = () => {}) {
    if (!root.VN.anhBayMo) throw new Error("Thiếu bộ đọc ảnh (anhbay.js)");
    document.getElementById("lf-loi").hidden = true;
    const co = file.size >= 1048576 ? (file.size / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 0 }) + " MB"
      : Math.max(1, Math.round(file.size / 1024)) + " KB";
    td(0.1, `đang đọc cấu trúc ảnh (${co})…`);
    const hoi = async (name, ents, goiY) => {
      const khoa = lo && goiY && goiY.tuFile ? goiY.crs + "|" + (goiY.lon0 || "") : null;
      if (khoa && lo.nhoHe.has(khoa)) { td(0.6, "đang thêm ảnh…"); return lo.nhoHe.get(khoa); }
      td(0.4, "chờ chọn hệ toạ độ…");
      const g = khoa && lo.nhieuAnh ? { ...goiY, moTa: goiY.moTa + " — Áp dụng luôn cho các ảnh khác cùng hệ toạ độ trong lần chọn này." } : goiY;
      const kq = await hoiHeToaDo(name, ents, g);
      if (kq && khoa) lo.nhoHe.set(khoa, kq);
      td(0.6, kq ? "đang thêm ảnh…" : "đã huỷ");
      return kq;
    };
    const r = await root.VN.anhBayMo(file, kem, { map: S.map, h: S.h, hoiHeToaDo: hoi });
    if (!r) return;                                      // người dùng huỷ
    themAnh(r, r.zMin > 12 ? " — ảnh không có overview: phóng to để thấy ảnh, xa hơn chỉ hiện khung" : "");
  }
  // gói ảnh .pmtiles (docs/js/goianh.js): ô ảnh đã vẽ sẵn → không hỏi hệ toạ độ, hiện ngay
  async function moGoi(file, td) {
    if (!root.VN.goiAnh) throw new Error("Thiếu bộ đọc gói ảnh (goianh.js)");
    document.getElementById("lf-loi").hidden = true;
    td(0.3, "đang đọc gói ảnh…");
    themAnh(await root.VN.goiAnh.mo(file, { map: S.map, h: S.h }), "");
  }
  function themMay(r) {
    S.files.push({ id: r.id, name: r.ten, loai: r.loai, kind: "anh", anh: r, bb: r.bb, visible: true, op: 100, n: 0, nVung: 0, chu: [], mau: "#ff7a6b" });
    danhSach();
  }
  function themAnh(r, them) {
    const lop = { id: r.id, name: r.ten, loai: r.loai, kind: "anh", anh: r, bb: r.bb, visible: true, op: 100,
      n: 0, nVung: 0, chu: [], mau: "#ff7a00" };
    S.files.push(lop);
    S.map.fitBounds([[r.bb[0], r.bb[1]], [r.bb[2], r.bb[3]]], { padding: 30, maxZoom: 19, duration: 600 });
    S.h.toast(r.dem ? `Đã thêm DEM ${r.ten} — bấm ⛰ Xem 3D (hoặc nút 3D trên bản đồ) để xem ảnh bay phủ lên địa hình` + them
      : `Đã thêm ${r.goi ? "gói ảnh" : "ảnh"} ${r.ten}` + them, 6000);
    danhSach();
  }

  // ---------- xuất gói ảnh .pmtiles cho điện thoại (docs/js/goianh.js) ----------
  const coMB = (b) => b >= 1073741824 ? (b / 1073741824).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + " GB"
    : Math.max(1, Math.round(b / 1048576)).toLocaleString("vi-VN") + " MB";
  const thoiGian = (s) => s < 60 ? `${Math.max(5, Math.round(s / 5) * 5)} giây` : s < 3600 ? `${Math.round(s / 60)} phút` : `${(s / 3600).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} giờ`;
  // fChon: dòng ảnh bấm 📦 (chỉ ảnh đó được chọn sẵn); null = nút "Xuất tất cả" (chọn sẵn mọi ảnh). Nhiều ảnh → gộp 1 gói
  async function xuatGoi(fChon) {
    const G = root.VN.goiAnh;
    if (!G) { S.h.toast("Thiếu bộ xuất gói ảnh (goianh.js)"); return; }
    if (TD.xuat) { S.h.toast("Đang xuất một gói ảnh khác — chờ xong hoặc bấm Huỷ"); return; }
    const dsAnh = S.files.filter((x) => x.kind === "anh" && x.anh.xuat);
    if (!dsAnh.length) return;
    const dlg = document.getElementById("ga-dlg"), box = document.getElementById("ga-muc"), uoc = document.getElementById("ga-uoc");
    const boxAnh = document.getElementById("ga-anh"), ok = document.getElementById("ga-ok"), e = S.h.escapeHtml;
    const chonSan = new Set(fChon ? [fChon.id] : dsAnh.map((x) => x.id));
    boxAnh.hidden = dsAnh.length < 2;
    boxAnh.innerHTML = `<legend class="small">Ảnh đưa vào gói — chọn nhiều ảnh thì gộp thành 1 file, chỗ giáp nhau ghép liền</legend>
      <div class="ga-anh-nut"><button type="button" class="btn small ghost" data-chon="1">Chọn tất cả</button><button type="button" class="btn small ghost" data-chon="0">Bỏ chọn</button></div>` +
      dsAnh.map((x) => `<label><input type="checkbox" value="${e(x.id)}" ${chonSan.has(x.id) ? "checked" : ""}><span>${e(x.name)}</span></label>`).join("");
    const dangChon = () => [...boxAnh.querySelectorAll("input:checked")].map((i) => dsAnh.find((x) => x.id === i.value)).filter(Boolean);
    let acUoc = null, hen = 0, cac = [];
    const uocLai = () => {
      if (acUoc) acUoc.abort();
      acUoc = new AbortController();
      const sig = acUoc.signal, ds = dangChon();
      box.innerHTML = '<legend class="small">Mức chi tiết (áp dụng cho cả gói)</legend>'; ok.disabled = true; cac = [];
      document.getElementById("ga-ten").textContent = ds.length === 1 ? ds[0].name : ds.length ? `${ds.length} ảnh → 1 gói: ${G.tenGoi(ds.map((x) => x.id))}.pmtiles` : "";
      if (!ds.length) { uoc.textContent = "Chọn ít nhất 1 ảnh."; return; }
      uoc.textContent = `Đang vẽ thử vài ô${ds.length > 1 ? " trên từng ảnh" : ""} để ước tính dung lượng và thời gian…`;
      G.uocTinh(ds.map((x) => x.id), sig).then((u) => {
        if (sig.aborted) return;
        const T = u.T;
        cac = u.cac.map((z) => G.uocMuc(u, z));
        if (!cac.length) { uoc.textContent = "Không có mức zoom nào chung cho các ảnh đã chọn."; return; }
        // nên chọn: mức gọn nhất mà điểm ảnh ô vẫn ≤ 1,25 lần điểm ảnh gốc nét nhất (giữ đủ chi tiết), file ≤ 2 GB
        let nen = -1;
        cac.forEach((c, i) => { if (c.tiLe <= 1.25) nen = i; });
        if (nen < 0) nen = 0;
        while (nen < cac.length - 1 && cac[nen].byte > 2 * 1073741824) nen++;
        const goc = ds.length > 1 ? "ảnh gốc nét nhất" : "ảnh gốc";
        const ten = (c, i) => c.tiLe <= 1.25 ? (i === nen ? `Giữ đủ chi tiết của ${goc} (nên chọn)` : `Nét hơn ${goc} — file lớn hơn nhưng không rõ thêm`)
          : c.tiLe <= 2.5 ? "Gọn hơn khoảng 4 lần — hơi mờ khi phóng thật sát" : "Gọn hơn nhiều — để xem tổng quan";
        box.innerHTML = '<legend class="small">Mức chi tiết (áp dụng cho cả gói)</legend>' + cac.map((c, i) => `<label><input type="radio" name="ga-z" value="${c.z}" ${i === nen ? "checked" : ""}>
          <span><b>${ten(c, i)}</b><small>Zoom ${c.z} · ${c.cm.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} cm/điểm ảnh · ~${c.nLa.toLocaleString("vi-VN")} ô · ~${coMB(c.byte)} · ~${thoiGian(c.giay)}</small></span></label>`).join("");
        uoc.innerHTML = `Ước tính từ ${e(u.dd.ten)} chất lượng 85%, ${goc} ${(T.gsd * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} cm/điểm ảnh — số thật có thể khác.` +
          (ds.length > 1 ? " Chỗ các ảnh chồng nhau, ảnh đứng sau trong danh sách lớp nằm trên." : "") +
          (u.dd.ten === "PNG" ? " Trình duyệt này không tạo được WebP nên gói sẽ lớn hơn — nên dùng Chrome / Edge trên máy tính." : "");
        ok.disabled = false;
      }).catch((err) => { if (err && err.name === "AbortError") return; uoc.textContent = "Không ước tính được: " + (err && err.message ? err.message : err); });
    };
    boxAnh.onchange = () => { clearTimeout(hen); hen = setTimeout(uocLai, 300); };
    boxAnh.onclick = (ev) => {
      const b = ev.target.closest("[data-chon]"); if (!b) return;
      boxAnh.querySelectorAll("input[type=checkbox]").forEach((i) => { i.checked = b.dataset.chon === "1"; });
      clearTimeout(hen); hen = setTimeout(uocLai, 300);
    };
    const chon = new Promise((resolve) => {
      ok.onclick = () => { const r = box.querySelector("input:checked"); resolve(r ? Number(r.value) : null); };
      document.getElementById("ga-huy").onclick = () => resolve(null);
      dlg.oncancel = () => resolve(null);
    });
    dlg.showModal();
    uocLai();
    const z = await chon;
    clearTimeout(hen);
    if (acUoc) acUoc.abort();
    const ds = dangChon();
    if (z == null || !ds.length) { dlg.close(); return; }
    const ids = ds.map((x) => x.id), nhan = ds.length === 1 ? ds[0].name : `${ds.length} ảnh`;
    // chọn nơi lưu ngay lúc bấm (Chrome / Edge máy tính); trình duyệt khác tải về thư mục Tải xuống khi xong
    const tenFile = G.tenGoi(ids) + `_z${z}.pmtiles`;
    let noiLuu = null;
    if (root.showSaveFilePicker) {
      try { noiLuu = await root.showSaveFilePicker({ suggestedName: tenFile, types: [{ description: "Gói ảnh PMTiles", accept: { "application/octet-stream": [".pmtiles"] } }] }); }
      catch (err) { if (err && err.name === "AbortError") { dlg.close(); return; } noiLuu = null; }
    }
    dlg.close();
    const ac = new AbortController(), el = document.getElementById("lf-tien"), t0 = performance.now();
    TD.xuat = true; clearTimeout(TD.hen); boCho();
    el.hidden = false;
    nutTien("Huỷ", () => ac.abort());
    let lan = 0;
    const bao = (xong, tong, buoc, byte) => {
      const now = performance.now(); if (now - lan < 150 && xong < tong) return; lan = now;
      const pt = tong ? Math.min(1, xong / tong) : 0, giay = (now - t0) / 1000;
      const con = pt > 0.03 && xong < tong ? ` · còn ~${thoiGian((giay / pt) * (1 - pt))}` : "";
      el.querySelector(".lf-tien-chu").textContent = `Xuất gói ảnh ${nhan} — ${buoc} · ${xong.toLocaleString("vi-VN")}/${tong.toLocaleString("vi-VN")} ô · ${coMB(byte)}${con}`;
      el.querySelector(".lf-tien-pt").textContent = Math.round(pt * 100) + "%";
      const thanh = el.querySelector(".lf-tien-thanh");
      thanh.classList.remove("vo-dinh"); thanh.firstElementChild.style.width = (pt * 100).toFixed(1) + "%";
    };
    try {
      const r = await G.xuat(ids, z, { signal: ac.signal, tienDo: bao });
      el.querySelector(".lf-tien-chu").textContent = `Đang lưu ${tenFile} (${coMB(r.byte)})…`;
      if (noiLuu) { const w = await noiLuu.createWritable(); await w.write(r.blob); await w.close(); }
      else {
        const a = document.createElement("a"); a.href = URL.createObjectURL(r.blob); a.download = tenFile;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 120000);
      }
      bao(1, 1, "xong", r.byte);
      S.h.toast(`Đã xuất ${tenFile}${r.soAnh > 1 ? ` (gộp ${r.soAnh} ảnh)` : ""}: ${r.soO.toLocaleString("vi-VN")} ô, ${coMB(r.byte)}, zoom ${r.minZ}–${r.maxZ}, mất ${thoiGian((performance.now() - t0) / 1000)}. ` +
        "Chép file này sang điện thoại rồi mở trong Lớp từ file.", 9000);
    } catch (err) {
      if (err && err.name === "AbortError") S.h.toast("Đã huỷ xuất gói ảnh");
      else { S.h.toast("Xuất gói ảnh lỗi: " + (err && err.message ? err.message : err), 6000); hienLoi(nhan, err); }
    } finally {
      TD.xuat = false; nutTien(null);
      clearTimeout(TD.hen); TD.hen = setTimeout(anTienDo, 2500);
    }
  }

  // Hộp thoại chọn hệ toạ độ + kinh tuyến trục cho file CAD / ảnh (mỗi lần mở file).
  // goiY (ảnh): { ext, crs, lon0, moTa } — phạm vi, hệ đoán được, KTT đọc trong file, mô tả
  function hoiHeToaDo(name, ents, goiY) {
    return new Promise((resolve) => {
      const dlg = document.getElementById("lf-dlg");
      const pl = goiY ? null : phanLoaiHe(ents);
      const ext = goiY ? goiY.ext : pl.ext, doan = goiY ? goiY.crs : pl.doan;
      const e = S.h.escapeHtml, f = (v) => S.h.fmt(v, Math.abs(v) < 1000 ? 5 : 0);
      document.getElementById("lf-dlg-ten").textContent = name;
      document.getElementById("lf-dlg-pv").innerHTML = (goiY && goiY.moTa ? e(goiY.moTa) + "<br>" : "") + (ext
        ? `Phạm vi toạ độ trong file: x ${f(ext[0])} – ${f(ext[2])}; y ${f(ext[1])} – ${f(ext[3])}` + (ents ? ` · ${ents.length} đối tượng` : "") +
          (doan === "vn2000-dao" ? `<br><b>x giống toạ độ Bắc (X), y giống toạ độ Đông (Y)</b> — đã chọn sẵn "đảo X/Y".` : "") +
          (doan === "" ? `<br><b>Phạm vi không giống VN-2000 hay độ WGS84</b> — kiểm tra lại file.` : "") +
          (pl && pl.ngoai ? `<br>${pl.ngoai.toLocaleString("vi-VN")} đối tượng nằm ngoài phạm vi này (khung tên, chú giải, bảng biểu vẽ ở toạ độ riêng) — sẽ không đưa lên bản đồ.` : "")
        : "");
      const sel = document.getElementById("lf-dlg-crs");
      sel.value = doan === "wgs84" ? "wgs84" : doan === "vn2000-dao" ? "vn2000-dao" : "vn2000";
      const tinh = document.getElementById("lf-dlg-tinh"), ktt = document.getElementById("lf-dlg-ktt");
      if (!tinh.options.length) {
        tinh.add(new Option("— Nhập tay —", ""));
        Object.keys(S.h.provinces).sort((a, b) => a.localeCompare(b, "vi"))
          .forEach((t) => tinh.add(new Option(`${t} (${S.h.provinces[t]}°)`, t)));
        tinh.addEventListener("change", () => { if (tinh.value) ktt.value = S.h.provinces[tinh.value]; });
        ktt.addEventListener("input", () => { tinh.value = ""; });
      }
      let lon0 = 105.5; try { lon0 = S.h.getLon0(); } catch (_) { /* giữ mặc định */ }
      ktt.value = lon0; tinh.value = S.h.provinceValue() || "";
      if (goiY && goiY.lon0) {                           // KTT ghi trong file ảnh → chọn sẵn, vẫn cho sửa
        ktt.value = goiY.lon0;
        if (!tinh.value || S.h.provinces[tinh.value] !== goiY.lon0) tinh.value = "";
      }
      const capNhat = () => { document.getElementById("lf-dlg-kttrow").hidden = sel.value === "wgs84"; };
      sel.onchange = capNhat; capNhat();
      const done = (ok) => {
        dlg.close();
        if (!ok) { resolve(null); return; }
        const v = Number(ktt.value);
        if (sel.value !== "wgs84" && !(v >= 100 && v <= 120)) { S.h.toast("Kinh tuyến trục không hợp lệ"); resolve(null); return; }
        resolve({ crs: sel.value, lon0: v });
      };
      document.getElementById("lf-dlg-ok").onclick = () => done(true);
      document.getElementById("lf-dlg-huy").onclick = () => done(false);
      dlg.oncancel = () => done(false);
      dlg.showModal();
      void e;
    });
  }

  function bbox(features) {
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    const walk = (c) => { if (typeof c[0] === "number") { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); } else c.forEach(walk); };
    features.forEach((f) => walk(f.geometry.coordinates));
    return [x0, y0, x1, y1];
  }

  // ---------------------------------------------------------------- màu / lớp của bản vẽ CAD
  // Màu theo bản vẽ (như AutoCAD) dùng thuộc tính m / m7 do parseDxf giải; màu 7 trắng trên nền tối (ảnh vệ tinh),
  // đen trên nền sáng (OSM). Trạng thái lớp (ẩn, màu đổi, chế độ) nhớ theo tên file trong localStorage.
  const LOP_KHOA = "vn_lf_lop";
  const nenToi = () => S.nen === "sat" || S.nen === "gsat";
  const mau7 = () => (nenToi() ? "#ffffff" : "#000000");
  const boDau = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
  // khung của phần chính bản vẽ: cụm nhiều đối tượng nhất (ô ~0,005° ≈ 500 m, nối ô kề nhau) — bản vẽ hay có vài đối tượng lạc rất xa
  function khungChinh(features) {
    const o = new Map(), L = 0.005; let nhat = null;
    for (const f of features) { let c = f.geometry.coordinates; while (typeof c[0] !== "number") c = c[0]; const k = Math.floor(c[0] / L) + "," + Math.floor(c[1] / L); if (!o.has(k)) o.set(k, []); o.get(k).push(f); }
    const da = new Set();
    for (const k0 of o.keys()) {
      if (da.has(k0)) continue; da.add(k0); const ds = [], cho = [k0];
      while (cho.length) { const k = cho.pop(), [x, y] = k.split(",").map(Number); for (const f of o.get(k)) ds.push(f); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = x + i + "," + (y + j); if (o.has(q) && !da.has(q)) { da.add(q); cho.push(q); } } }
      if (!nhat || ds.length > nhat.length) nhat = ds;
    }
    return bbox(nhat || features);
  }
  function hslHex(h, s, l) {
    const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return "#" + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  const mauTuDong = (k) => hslHex((k * 137.508) % 360, 0.75, 0.45);   // "mỗi lớp một màu": góc vàng, các màu xa nhau

  function lopTrangThai() { try { return JSON.parse(root.localStorage.getItem(LOP_KHOA) || "{}"); } catch (_) { return {}; } }
  function luuLop(f) {
    if (!f.lop) return;
    try {
      const all = lopTrangThai();
      all[f.khoa] = { an: [...f.an], doi: f.doi, cd: f.cd, hm: f.hm, lw: f.lwOn, t: Date.now() };
      const ds = Object.entries(all).sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).slice(0, 30);
      root.localStorage.setItem(LOP_KHOA, JSON.stringify(Object.fromEntries(ds)));
    } catch (_) { /* hết chỗ / chế độ riêng tư: bỏ qua */ }
  }

  // màu hiển thị của một lớp (ô màu trong danh sách) và của một đối tượng (chữ HTML)
  function mauLopHien(f, l) {
    if (f.doi[l.ten]) return f.doi[l.ten];
    if (f.cd === "mot") return f.mau;
    if (f.cd === "lop") return l.tu;
    return l.m7 ? mau7() : l.m || f.mau;
  }
  function mauDoiTuong(f, p) {
    if (!f.lop) return f.mau;
    if (f.doi[p.layer]) return f.doi[p.layer];
    if (f.cd === "mot") return f.mau;
    if (f.cd === "lop") { const l = f.lopMap.get(p.layer); return l ? l.tu : f.mau; }
    return p.m7 ? mau7() : p.m || f.mau;
  }
  function mauExpr(f) {
    let e;
    if (f.cd === "mot") e = f.mau;
    else if (f.cd === "lop") {
      const cap = []; for (const l of f.lop) if (l.n) cap.push(l.ten, l.tu);
      e = cap.length ? ["match", ["get", "layer"], ...cap, f.mau] : f.mau;
    } else e = ["case", ["==", ["get", "m7"], 1], mau7(), ["coalesce", ["get", "m"], f.mau]];
    const doi = Object.entries(f.doi).filter(([k]) => f.lopMap.has(k));
    if (doi.length) e = ["match", ["get", "layer"], ...doi.flat(), e];
    return e;
  }
  // kiểu nét chuẩn DGN 1–7 (theo điểm ảnh, như MicroStation): mẫu gạch theo bội bề rộng nét (line-dasharray của MapLibre)
  const DGN_GACH = { 1: [1, 2.5], 2: [5, 3], 3: [10, 4], 4: [8, 3, 1, 3], 5: [2.5, 2.5], 6: [8, 3, 1, 3, 1, 3], 7: [10, 3, 4, 3] };
  const locLop = (f, base) => (f.an && f.an.size ? ["all", base, ["!", ["in", ["get", "layer"], ["literal", [...f.an]]]]] : base);
  const LOC = {
    fill: ["==", ["geometry-type"], "Polygon"],
    line: ["all", ["!=", ["geometry-type"], "Point"], ["!=", ["get", "kind"], "to"], ["!=", ["get", "kv"], 1]],
    pt: ["all", ["==", ["geometry-type"], "Point"], ["!=", ["get", "kind"], "text"]],
  };
  function apMau(f) {
    if (!f.lop) return;
    const m = mauExpr(f), map = S.map;
    map.setPaintProperty(f.id + "-fill", "fill-color", m);
    for (const n of f.netLop) map.setPaintProperty(n.id, "line-color", m);
    map.setPaintProperty(f.id + "-pt", "circle-color", m);
    if (map.getLayer(f.id + "-hn")) map.setPaintProperty(f.id + "-hn", "line-color", m);
  }
  function apLoc(f) {
    if (!f.lop) return;
    for (const k of ["fill", "pt"]) S.map.setFilter(f.id + "-" + k, locLop(f, LOC[k]));
    for (const n of f.netLop) S.map.setFilter(n.id, locLop(f, n.loc));
    if (S.map.getLayer(f.id + "-hn")) S.map.setFilter(f.id + "-hn", locLop(f, ["has", "layer"]));
  }
  function apNet(f) {
    if (!f.lop) return;
    const W = f.lwOn ? ["coalesce", ["get", "w"], 1] : 1;
    for (const n of f.netLop) S.map.setPaintProperty(n.id, "line-width", ["interpolate", ["linear"], ["zoom"], 10, ["*", 1, W], 18, ["*", 2.2, W]]);
  }

  function themLop(name, loai, features, cad, lk) {
    const id = "lf" + (++S.seq), mau = MAU[(S.seq - 1) % MAU.length];
    const map = S.map, src = { type: "FeatureCollection", features };
    if (cad) features.forEach((ft, k) => { ft.id = k; });   // số hiệu đối tượng: để đánh dấu hatch đang vẽ nét (feature-state)
    const coHatch = !!cad && features.some((ft) => ft.properties.hp);
    map.addSource(id, { type: "geojson", data: src });
    map.addLayer({ id: id + "-fill", type: "fill", source: id, filter: LOC.fill,
      paint: { "fill-color": ["coalesce", ["get", "fill"], mau], "fill-opacity": 0 } });
    if (coHatch) {
      map.addSource(id + "-hn", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: id + "-hn", type: "line", source: id + "-hn", paint: { "line-color": mau, "line-width": 1 } });
    }
    // DGN kiểu nét 1–7: mỗi kiểu một lớp vẽ (MapLibre 4.7 chưa cho line-dasharray theo thuộc tính)
    const kieu = cad ? [...new Set(features.map((ft) => ft.properties.st).filter((k) => DGN_GACH[k]))].sort() : [];
    const locLine = kieu.length ? ["all", LOC.line, ["!", ["in", ["coalesce", ["get", "st"], 0], ["literal", kieu]]]] : LOC.line;
    map.addLayer({ id: id + "-line", type: "line", source: id, filter: locLine,
      paint: { "line-color": ["coalesce", ["get", "stroke"], mau], "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 18, 2.2] } });
    const netLop = [{ id: id + "-line", loc: locLine }];
    for (const k of kieu) {
      const loc = ["all", LOC.line, ["==", ["get", "st"], k]];
      map.addLayer({ id: id + "-ls" + k, type: "line", source: id, filter: loc, paint: { "line-color": mau, "line-width": 1, "line-dasharray": DGN_GACH[k] } });
      netLop.push({ id: id + "-ls" + k, loc });
    }
    map.addLayer({ id: id + "-pt", type: "circle", source: id, filter: LOC.pt,
      paint: { "circle-radius": 4, "circle-color": ["coalesce", ["get", "marker"], mau], "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } });
    const bb = bbox(features);
    const ngoai = bb[1] < 7 || bb[3] > 24 || bb[0] < 101 || bb[2] > 118;
    const chu = features.filter((f) => f.properties.kind === "text" || f.properties.kind === "label");
    const nVung = features.filter((f) => f.geometry.type === "Polygon" && f.properties.kind !== "to").length;
    // Chế độ màu vùng: "none" = chỉ vẽ viền; "overlay" = phủ màu với độ mờ chọn được.
    // KML thường đã có màu vùng → mặc định phủ màu; bản vẽ CAD (DXF, DGN, DWG) → mặc định không tô.
    const kml = /^KM[LZ]/.test(loai);
    const lop = { id, name, loai, mau, n: features.length - chu.length, chu, bb, visible: true, nVung,
      mode: kml ? "overlay" : "none", op: kml ? 40 : 30, feats: features, cad: cad || null, netLop };
    if (cad) {
      khoiTaoLop(lop, features, cad);
      // điểm CAD (POINT) nhỏ như trong phần mềm, không viền trắng dày
      map.setPaintProperty(id + "-pt", "circle-radius", ["interpolate", ["linear"], ["zoom"], 14, 1.5, 20, 3]);
      map.setPaintProperty(id + "-pt", "circle-stroke-width", 0);
    }
    // bản vẽ đang nối với MicroStation: lần cập nhật sau giữ nguyên những gì người dùng đã chỉnh ở lớp cũ
    const cu = lk && S.files.includes(lk.thay) ? lk.thay : null;
    if (cu) {
      for (const k of ["visible", "mode", "op", "mau", "cd", "hm", "lwOn", "doi", "moLop", "tim", "hienTrong"]) if (cu[k] !== undefined) lop[k] = cu[k];
      if (lop.lop && cu.an && [...cu.an].sort().join("\n") !== cu.anGoc) lop.an = new Set([...cu.an].filter((t) => lop.lopMap.has(t)));
      S.files[S.files.indexOf(cu)] = lop;
    } else S.files.push(lop);
    apDungTo(lop); apMau(lop); apLoc(lop); apNet(lop);
    if (lk) {
      if (!lop.visible) for (const i of lopCuaFile(lop)) map.setLayoutProperty(i, "visibility", "none");
      if (cu) goLopVe(cu);
      const c = (lop.khung = khungChinh(features)); if (lk.phong) map.fitBounds([[c[0], c[1]], [c[2], c[3]]], { padding: 40, maxZoom: 19, duration: 600 });
      danhSach(); veChu(); if (coHatch) map.once("idle", () => veHatch(lop));
      return lop;
    }
    map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: 40, maxZoom: 18, duration: 600 });
    const anSan = lop.lop ? lop.lop.filter((l) => l.n && lop.an.has(l.ten)).length : 0;
    if (ngoai) S.h.toast("Toạ độ nằm ngoài Việt Nam — kiểm tra lại hệ toạ độ / kinh tuyến trục", 5000);
    else if (anSan) S.h.toast(`Đã thêm ${name} — ${anSan} lớp đang tắt / ẩn trong bản vẽ nên chưa hiện (bật trong ☰ Lớp)`, 6000);
    else if (lop.anBoQua && lop.anBoQua.length) S.h.toast(`Đã thêm ${name} — bản vẽ đang ẩn ${lop.anBoQua.join(", ")} (chứa phần lớn đối tượng) nên ứng dụng vẫn hiện; tắt trong ☰ Lớp nếu muốn`, 8000);
    else S.h.toast(`Đã thêm ${name}`);
    danhSach(); veChu();
    if (coHatch) map.once("idle", () => veHatch(lop));
    return lop;
  }
  function goLopVe(f) {                                      // gỡ mọi lớp + nguồn của một bản vẽ khỏi bản đồ
    for (const i of lopCuaFile(f)) S.map.removeLayer(i);
    S.map.removeSource(f.id);
    if (S.map.getSource(f.id + "-hn")) S.map.removeSource(f.id + "-hn");
  }

  // Danh sách lớp (DXF/DWG: bảng LAYER; DGN: level) + trạng thái đã nhớ
  function khoiTaoLop(f, features, cad) {
    const dem = new Map();
    for (const ft of features) { const k = ft.properties.layer; if (k != null) dem.set(k, (dem.get(k) || 0) + 1); }
    const bang = (cad.ents && cad.ents.cad && cad.ents.cad.lop) || {};
    const ten = new Set([...dem.keys(), ...Object.keys(bang)]);
    f.lop = [...ten].map((t) => Object.assign({ ten: t, n: dem.get(t) || 0 }, bang[t] || {}))
      .sort((a, b) => a.ten.localeCompare(b.ten, "vi", { numeric: true }));
    f.lop.forEach((l, k) => { l.tu = mauTuDong(k); });
    f.lopMap = new Map(f.lop.map((l) => [l.ten, l]));
    f.coMau = features.some((ft) => ft.properties.m || ft.properties.m7);
    f.coHatch = features.some((ft) => ft.properties.hp);
    f.coLw = features.some((ft) => ft.properties.w > 1);
    f.khoa = f.name + "|" + features.length;
    const nho = lopTrangThai()[f.khoa];
    f.an = new Set(nho ? nho.an.filter((t) => f.lopMap.has(t)) : f.lop.filter((l) => l.off || l.frozen).map((l) => l.ten));
    // lớp tắt trong bản vẽ chứa quá nửa số đối tượng (vd View 1 của DGN đang ẩn level chính) → vẫn hiện, chỉ báo
    f.anBoQua = [];
    if (!nho) {
      const nAn = f.lop.filter((l) => f.an.has(l.ten)).reduce((s, l) => s + l.n, 0);
      if (nAn > features.length / 2) { f.anBoQua = [...f.an].filter((t) => f.lopMap.get(t).n); f.an = new Set(); }
    }
    f.anGoc = [...f.an].sort().join("\n");
    f.doi = (nho && nho.doi) || {};
    f.cd = (nho && nho.cd) || (f.coMau ? "cad" : "mot");
    if (f.cd === "cad" && !f.coMau) f.cd = "mot";
    f.hm = (nho && nho.hm) || "net";
    f.lwOn = nho && nho.lw != null ? !!nho.lw : !!(cad.ents.cad && cad.ents.cad.hdr && cad.ents.cad.hdr.LWDISPLAY);
    f.moLop = false; f.tim = ""; f.hienTrong = false;
    // hatch mẫu: sinh nét khi phóng tới (veHatch)
    f.hatch = features.filter((ft) => ft.properties.hp).map((ft) => {
      const b = bbox([ft]);
      return { fid: ft.id, e: cad.ents[ft.properties.hi], layer: ft.properties.layer, sp: ft.properties.sp || 0, bb: b };
    }).filter((h) => h.e && h.e.hl);
    f.hnDa = [];
  }

  // Khung nhìn hiện tại → khung toạ độ bản vẽ (dùng VN.wgs84ToVn2000 của ứng dụng)
  function khungBanVe(f) {
    const b = S.map.getBounds(), opt = f.cad.opt;
    const goc = [[b.getWest(), b.getSouth()], [b.getEast(), b.getSouth()], [b.getWest(), b.getNorth()], [b.getEast(), b.getNorth()]];
    const pts = goc.map(([lon, lat]) => {
      if (opt.crs === "wgs84") return [lon, lat];
      const r = root.VN.wgs84ToVn2000(lat, lon, 0, opt.lon0);
      return opt.crs === "vn2000-dao" ? [r[0], r[1]] : [r[1], r[0]];
    });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const dx = (Math.max(...xs) - Math.min(...xs)) * 0.05, dy = (Math.max(...ys) - Math.min(...ys)) * 0.05;
    return [Math.min(...xs) - dx, Math.min(...ys) - dy, Math.max(...xs) + dx, Math.max(...ys) + dy];
  }

  // Nét hatch như CAD: chỉ sinh cho hatch trong khung nhìn, khi bước mẫu ≥ 3 điểm ảnh (thưa hơn thì để mặt tô màu);
  // tối đa ~150 000 đoạn mỗi lần. Hatch đã có nét → feature-state net = true (mặt tô nhạt đi).
  const HN_MAX = 150000;
  function veHatch(f) {
    if (!f.hatch || !f.hatch.length) return;
    const map = S.map, src = map.getSource(f.id + "-hn"); if (!src) return;
    for (const fid of f.hnDa) map.setFeatureState({ source: f.id, id: fid }, { net: false });
    f.hnDa = []; f.hnThieu = 0;
    if (!f.visible || f.hm !== "net") { src.setData({ type: "FeatureCollection", features: [] }); capNhatGhiChu(f); return; }
    const b = map.getBounds(), vb = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    const mpp = (78271.517 * Math.cos(map.getCenter().lat * RAD)) / 2 ** map.getZoom();
    let khung = null; try { khung = khungBanVe(f); } catch (_) { khung = null; }
    const conv = cadChuyen(f.cad.opt), feats = [];
    let tong = 0;
    for (const h of f.hatch) {
      if (f.an.has(h.layer)) continue;
      if (h.bb[2] < vb[0] || h.bb[0] > vb[2] || h.bb[3] < vb[1] || h.bb[1] > vb[3]) continue;
      if (!(h.sp / mpp >= 3)) continue;
      if (tong >= HN_MAX) { f.hnThieu++; continue; }
      const hl = h.e.hl;
      const segs = hatchNet(hl.rings, hl.defs, { khung: hl.wcs ? khung : null, maxDuong: 3000, maxDoan: HN_MAX - tong });
      if (!segs) { f.hnThieu++; continue; }
      tong += segs.length;
      if (segs.length) {
        const p = { layer: h.e.layer }; if (h.e.m) p.m = h.e.m; if (h.e.m7) p.m7 = 1;
        feats.push({ type: "Feature", properties: p, geometry: { type: "MultiLineString",
          coordinates: segs.map(([a, c]) => [conv(hl.map(a)), conv(hl.map(c))]) } });
      }
      f.hnDa.push(h.fid); map.setFeatureState({ source: f.id, id: h.fid }, { net: true });
    }
    src.setData({ type: "FeatureCollection", features: feats });
    capNhatGhiChu(f);
  }
  function capNhatGhiChu(f) {
    const el = document.querySelector(`#lf-ds li[data-id="${f.id}"] .lf-hn-gc`); if (!el) return;
    el.textContent = f.hm === "net" && f.hnThieu ? `${f.hnThieu} hatch chưa vẽ nét (quá nhiều) — phóng gần hơn` : "";
  }
  let henHatch = 0;
  function veHatchTatCa() { clearTimeout(henHatch); henHatch = setTimeout(() => { for (const f of S.files) if (f.coHatch) veHatch(f); }, 200); }

  function apDungTo(f) {
    // vùng KML ghi rõ "không tô" (fillOpacity 0) giữ nguyên không tô; mặt tô CAD (kind "to"): SOLID / hatch đặc gần đục,
    // hatch mẫu tô nhạt (đậm hơn khi chưa vẽ nét)
    const op = f.mode === "overlay" ? f.op / 100 : 0, hm = f.hm || "net";
    const opHatch = hm === "an" ? 0 : hm === "to" ? 0.45 : ["case", ["boolean", ["feature-state", "net"], false], 0.08, 0.35];
    S.map.setPaintProperty(f.id + "-fill", "fill-opacity", ["case",
      ["==", ["get", "kind"], "to"], ["case", ["==", ["get", "hp"], 1], opHatch, hm === "an" ? 0 : 0.85],
      ["==", ["get", "fillOpacity"], 0], 0, op]);
  }

  const lopCuaFile = (f) => ["-fill", "-hn", "-line", "-pt"].map((s) => f.id + s).concat((f.netLop || []).map((n) => n.id))
    .filter((i, k, a) => a.indexOf(i) === k && S.map.getLayer(i));

  function htmlLop(f) {
    const e = S.h.escapeHtml, q = boDau(f.tim);
    const nTrong = f.lop.filter((l) => !l.n).length;
    const rows = f.lop.filter((l) => l.n || f.hienTrong).map((l) => {
      const an = f.an.has(l.ten), mau = mauLopHien(f, l);
      const tt = l.tt ? ` <em>${e(l.tt)}</em>` : l.frozen ? " <em>đóng băng</em>" : l.off ? " <em>tắt</em>" : "";
      const tit = (l.goc ? `Màu trong bản vẽ: ${l.goc}${l.m7 ? " (trắng trên nền tối, đen trên nền sáng)" : ""}. ` : "") + "Bấm để đổi màu hiển thị";
      return `<li data-lop="${e(l.ten)}" ${q && !boDau(l.ten).includes(q) ? "hidden" : ""}>
        <input type="checkbox" data-act="lan" ${an ? "" : "checked"} ${l.n ? "" : "disabled"} title="Hiện / ẩn lớp" aria-label="Hiện lớp ${e(l.ten)}">
        <input type="color" data-act="lmau" value="${mau}" title="${e(tit)}" aria-label="Màu lớp ${e(l.ten)}">
        <span class="lf-lop-ten" title="${e(l.ten)}">${e(l.ten)}${tt}</span><small>${l.n.toLocaleString("vi-VN")}</small>
        ${f.doi[l.ten] ? `<button type="button" class="btn small ghost" data-act="lgoc" title="Trả lại màu theo bản vẽ">↺</button>` : ""}
        <button type="button" class="btn small ghost" data-act="lchi" title="Chỉ hiện lớp này (bấm lần nữa: hiện lại tất cả)" ${l.n ? "" : "disabled"}>◎</button>
        <button type="button" class="btn small ghost" data-act="lzoom" title="Phóng tới lớp" ${l.n ? "" : "disabled"}>⤢</button></li>`;
    }).join("");
    return `<div class="lf-lop">
      <div class="lf-lop-dau"><input type="search" data-act="ltim" placeholder="Tìm lớp…" value="${e(f.tim)}" aria-label="Tìm lớp">
        <button type="button" class="btn small ghost" data-act="lbat">Bật hết</button>
        <button type="button" class="btn small ghost" data-act="ltat">Tắt hết</button>
        ${nTrong ? `<label class="small" title="Lớp có trong bảng lớp của bản vẽ nhưng không có đối tượng"><input type="checkbox" data-act="ltrong" ${f.hienTrong ? "checked" : ""}> Lớp trống (${nTrong})</label>` : ""}</div>
      <ul class="lf-lop-ds">${rows}</ul></div>`;
  }
  const demLop = (f) => { const dung = f.lop.filter((l) => l.n); return `${dung.filter((l) => !f.an.has(l.ten)).length}/${dung.length}`; };

  function htmlCad(f) {
    if (!f.lop) return "";
    const sel = (v, x) => (v === x ? "selected" : "");
    return `<div class="lf-to lf-cad">
        <label>Màu <select data-act="cd" title="Cách tô màu bản vẽ">
          ${f.coMau ? `<option value="cad" ${sel(f.cd, "cad")}>Theo bản vẽ (như CAD)</option>` : ""}
          <option value="mot" ${sel(f.cd, "mot")}>Một màu cho cả file</option>
          <option value="lop" ${sel(f.cd, "lop")}>Mỗi lớp một màu</option></select></label>
        ${f.coHatch ? `<label>Hatch <select data-act="hm" title="Mặt tô hatch mẫu">
          <option value="net" ${sel(f.hm, "net")}>Nét như CAD</option>
          <option value="to" ${sel(f.hm, "to")}>Tô màu</option>
          <option value="an" ${sel(f.hm, "an")}>Không hiện</option></select></label>` : ""}
        ${f.coLw ? `<label title="Bề rộng nét theo lực nét (lineweight) trong bản vẽ"><input type="checkbox" data-act="lw" ${f.lwOn ? "checked" : ""}> Lực nét</label>` : ""}
        <button type="button" class="btn small ghost lf-lop-nut" data-act="lop" aria-expanded="${f.moLop}" title="Danh sách lớp / level: bật tắt, đổi màu, chỉ hiện một lớp">☰ Lớp&nbsp;<b>${demLop(f)}</b></button>
        <small class="muted lf-hn-gc"></small>
      </div>${f.moLop ? htmlLop(f) : ""}`;
  }

  function danhSach() {
    const ul = document.getElementById("lf-ds"), e = S.h.escapeHtml;
    // DEM: cách tô, thang màu độ cao, nút xem 3D (docs/js/diahinh3d.js)
    const htmlDem = (f) => {
      const d = f.anh.dem, so = (v) => (isFinite(v) ? v.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : "?");
      const grad = d.thang.map(([t, r, g, b]) => `rgb(${r},${g},${b}) ${Math.round(t * 100)}%`).join(",");
      const che = f.anh.che;
      return `<div class="lf-dem">
        <label>Hiển thị <select data-act="dche" title="Cách tô DEM trên bản đồ (mặt 3D luôn dùng DEM)">
          <option value="mau" ${che === "mau" ? "selected" : ""}>Màu độ cao + bóng đổ</option>
          <option value="bong" ${che === "bong" ? "selected" : ""}>Bóng đổ (xám)</option>
          <option value="thang" ${che === "thang" ? "selected" : ""}>Chỉ màu độ cao</option>
          <option value="an" ${che === "an" ? "selected" : ""}>Ẩn — chỉ dùng cho 3D</option></select></label>
        <button type="button" class="btn small lf-dem-3d" data-act="d3d" title="Xem 3D: ảnh bay phủ lên mặt địa hình của DEM">⛰ ${root.VN.dh3dDangBat && root.VN.dh3dDangBat() ? "Tắt 3D" : "Xem 3D"}</button>
        <div class="lf-dem-thang" title="Thang màu độ cao (phân vị 1 % – 99 %; thấp nhất ${so(d.min)} m, cao nhất ${so(d.max)} m)">
          <span>${so(d.lo)} m</span><i style="background:linear-gradient(90deg,${grad})"></i><span>${so(d.hi)} m</span></div></div>`;
    };
    ul.innerHTML = S.files.map((f) => f.kind === "anh" ? `<li data-id="${f.id}">
        <div class="lf-hang">
        <label class="lf-ten"><input type="checkbox" ${f.visible ? "checked" : ""} data-act="an">
          <span class="lf-sw lf-sw-anh" aria-hidden="true">${f.anh.may ? "☁" : f.anh.dem ? "⛰" : "🖼"}</span><span><b>${e(f.name)}</b>
          <small class="muted">${e(f.loai)}</small></span></label>
        ${f.anh.xuat ? `<button type="button" class="btn small ghost" data-act="goi" title="Xuất gói ảnh .pmtiles (vẽ sẵn, nhẹ) để mở nhanh trên điện thoại — trong hộp thoại chọn thêm ảnh khác để gộp chung 1 file">📦</button>` : ""}
        <button type="button" class="btn small ghost" data-act="zoom" title="Phóng tới ảnh">⤢</button>
        <button type="button" class="btn small ghost" data-act="xoa" title="Gỡ ảnh khỏi bản đồ">×</button></div>
        ${f.anh.may ? `<div class="lf-may">${f.bb ? `<button type="button" class="btn small primary" data-act="maybd" title="Bay tới đám mây điểm trên bản đồ vệ tinh 3D, cùng ảnh trực giao, bản vẽ CAD, ranh thửa, Vẽ hình">🗺 Trên bản đồ 3D</button>` : ""}
          <button type="button" class="btn small${f.bb ? "" : " primary"}" data-act="may3d" title="Mở khung riêng: đọc toạ độ từng điểm, đo, vẽ hình, lưu ảnh">☁ Khung riêng</button>
          <button type="button" class="btn small" data-act="maykl" title="Dựng bề mặt trong mục Trắc địa để tính khối lượng (LAS trên 30 triệu điểm tự lấy thưa đều; LAZ ≤ 30 triệu điểm)">📐 Tính khối lượng</button></div>
        ${f.bb ? `<div class="lf-to"><label>Màu <select data-act="maymau" title="Màu điểm trên bản đồ">${f.anh.cacMau.map(([v, t]) => `<option value="${v}" ${f.anh.mau() === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="lf-op" title="Độ rõ của đám mây điểm trên bản đồ (giảm để thấy lớp bên dưới)">Độ rõ <input type="range" min="10" max="100" step="5" value="${f.op}" data-act="op"> <b>${f.op}%</b></label></div>
        <small class="muted lf-may-tt" id="md-tt-${f.id}">${e(f.anh.tt())}</small>` : ""}</li>` : `${f.anh.dem ? htmlDem(f) : ""}
        <div class="lf-to"><label class="lf-op" title="Độ rõ của ảnh (giảm để thấy nền bên dưới)">Độ rõ
          <input type="range" min="10" max="100" step="5" value="${f.op}" data-act="op"> <b>${f.op}%</b></label></div></li>`}` : `<li data-id="${f.id}">
        <div class="lf-hang">
        <label class="lf-ten"><input type="checkbox" ${f.visible ? "checked" : ""} data-act="an">
          <span class="lf-sw" style="background:${f.lop && f.cd !== "mot" ? "conic-gradient(#e6194b 0 25%, #3cb44b 0 50%, #0082c8 0 75%, #d2a000 0)" : f.mau}"></span><span><b>${e(f.name)}</b>
          <small class="muted">${e(f.loai)} · ${f.n} đối tượng${f.nVung ? ` (${f.nVung} vùng)` : ""}${f.chu.length ? ` · ${f.chu.length} chữ` : ""}</small></span></label>
        <button type="button" class="btn small ghost" data-act="zoom" title="Phóng tới lớp">⤢</button>
        <button type="button" class="btn small ghost" data-act="xoa" title="Gỡ lớp khỏi bản đồ">×</button></div>
        ${f.nVung ? `<div class="lf-to">
          <label>Màu vùng <select data-act="mode" title="Chế độ màu của các vùng khép kín">
            <option value="none" ${f.mode === "none" ? "selected" : ""}>Không tô (none)</option>
            <option value="overlay" ${f.mode === "overlay" ? "selected" : ""}>Phủ màu (overlay)</option></select></label>
          <label class="lf-op" ${f.mode === "overlay" ? "" : "hidden"} title="Độ đậm của màu phủ">
            <input type="range" min="5" max="100" step="5" value="${f.op}" data-act="op"> <b>${f.op}%</b></label>
        </div>` : ""}${htmlCad(f)}</li>`).join("");
    ul.hidden = !S.files.length;
    for (const f of S.files) if (f.lop) capNhatGhiChu(f);
    const nutDgn = document.getElementById("lf-dgn"), soVe = S.files.filter((x) => x.kind !== "anh").length;
    if (nutDgn) { nutDgn.hidden = !soVe; nutDgn.textContent = `⬇ Xuất ${soVe} lớp ra DGN V8 (theo file seed)…`; }
    const nutTat = document.getElementById("lf-xuat-tat"), soAnh = S.files.filter((x) => x.kind === "anh" && x.anh.xuat).length;
    if (nutTat) { nutTat.hidden = soAnh < 2; nutTat.textContent = `📦 Xuất ${soAnh} ảnh thành 1 gói .pmtiles…`; }
    const lopCua = (el) => S.files.find((x) => x.id === el.closest("li[data-id]").dataset.id);
    const tenLop = (el) => { const r = el.closest("[data-lop]"); return r ? r.dataset.lop : null; };
    // đổi trạng thái lớp mà không vẽ lại cả danh sách (giữ chỗ cuộn, ô tìm)
    const sauDoiLop = (f) => {
      apLoc(f); veChu(); veHatch(f); luuLop(f);
      const li = document.querySelector(`#lf-ds li[data-id="${f.id}"]`);
      if (!li) return;
      const b = li.querySelector(".lf-lop-nut b"); if (b) b.textContent = demLop(f);
      li.querySelectorAll("[data-lop]").forEach((r) => { const c = r.querySelector("[data-act=lan]"); if (c) c.checked = !f.an.has(r.dataset.lop); });
    };
    ul.onclick = (ev) => {
      const b = ev.target.closest("[data-act]"); if (!b) return;
      const f = lopCua(b); if (!f) return;
      const act = b.dataset.act;
      if (act === "maybd") { if (!f.visible) { f.visible = true; danhSach(); } f.anh.tren(); }
      else if (act === "may3d") { try { f.anh.xem(); } catch (e) { S.h.toast(e.message, 5000); } }
      else if (act === "maykl") root.VN.tdgMoTepDiem(f.anh.may.file).catch((e) => S.h.toast(e.message, 6000));
      else if (act === "zoom" && !f.bb) S.h.toast("File không có toạ độ VN-2000 nên không đặt được lên bản đồ — bấm Xem 3D");
      else if (act === "zoom") S.map.fitBounds([[f.bb[0], f.bb[1]], [f.bb[2], f.bb[3]]], { padding: 40, maxZoom: 18 });
      else if (act === "goi") xuatGoi(f);
      else if (act === "d3d") {
        const dang = root.VN.dh3dDangBat && root.VN.dh3dDangBat();
        if (root.VN.dh3dBat) root.VN.dh3dBat(!dang, true);
        danhSach();
      }
      else if (act === "xoa") {
        if (f.kind === "anh") f.anh.go();
        else goLopVe(f);
        S.files = S.files.filter((x) => x !== f); danhSach(); veChu();
      } else if (act === "lop") { f.moLop = !f.moLop; danhSach(); }
      else if (act === "lbat" || act === "ltat") {
        f.an = act === "lbat" ? new Set() : new Set(f.lop.filter((l) => l.n).map((l) => l.ten));
        sauDoiLop(f);
      } else if (act === "lchi") {
        const t = tenLop(b), khac = f.lop.filter((l) => l.n && l.ten !== t);
        const dangChi = !f.an.has(t) && khac.every((l) => f.an.has(l.ten));
        f.an = dangChi ? new Set() : new Set(khac.map((l) => l.ten));
        sauDoiLop(f);
      } else if (act === "lzoom") {
        const t = tenLop(b), bb = bbox(f.feats.filter((ft) => ft.properties.layer === t));
        if (bb[0] <= bb[2]) S.map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: 40, maxZoom: 19 });
      } else if (act === "lgoc") {
        delete f.doi[tenLop(b)]; apMau(f); veChu(); luuLop(f); danhSach();
      }
    };
    ul.onchange = (ev) => {
      const b = ev.target.closest("[data-act]"); if (!b) return;
      const f = lopCua(b); if (!f) return;
      const act = b.dataset.act;
      if (act === "an") {
        f.visible = b.checked;
        if (f.kind === "anh") f.anh.hien(f.visible);
        else for (const i of lopCuaFile(f)) S.map.setLayoutProperty(i, "visibility", f.visible ? "visible" : "none");
        veChu(); if (f.coHatch) veHatch(f);
      } else if (act === "dche") {
        f.anh.datChe(b.value);
      } else if (act === "maymau") {
        f.anh.datMau(b.value);
      } else if (act === "mode") {
        f.mode = b.value;
        b.closest("li[data-id]").querySelector(".lf-op").hidden = f.mode !== "overlay";
        apDungTo(f);
      } else if (act === "lan") {
        const t = tenLop(b); if (b.checked) f.an.delete(t); else f.an.add(t);
        sauDoiLop(f);
      } else if (act === "lmau") { luuLop(f); danhSach(); }
      else if (act === "cd") { f.cd = b.value; apMau(f); veChu(); luuLop(f); danhSach(); }
      else if (act === "hm") { f.hm = b.value; apDungTo(f); veHatch(f); luuLop(f); }
      else if (act === "lw") { f.lwOn = b.checked; apNet(f); luuLop(f); }
      else if (act === "ltrong") { f.hienTrong = b.checked; danhSach(); }
    };
    ul.oninput = (ev) => {
      const b = ev.target.closest("[data-act]"); if (!b) return;
      const f = lopCua(b); if (!f) return;
      const act = b.dataset.act;
      if (act === "op") {
        f.op = Number(b.value);
        b.parentElement.querySelector("b").textContent = f.op + "%";
        if (f.kind === "anh") f.anh.datDoRo(f.op / 100); else apDungTo(f);
      } else if (act === "lmau") {                       // kéo chọn màu: thấy ngay, thả mới lưu
        f.doi[tenLop(b)] = b.value; apMau(f); veChuSau();
      } else if (act === "ltim") {
        f.tim = b.value; const q = boDau(f.tim);
        b.closest(".lf-lop").querySelectorAll("[data-lop]").forEach((r) => { r.hidden = !!q && !boDau(r.dataset.lop).includes(q); });
      }
    };
  }
  let henChu = 0;
  function veChuSau() { clearTimeout(henChu); henChu = setTimeout(veChu, 120); }

  // Chữ trong file CAD: vẽ bằng nhãn HTML, cỡ chữ theo chiều cao thật (m) ở mức zoom hiện tại; tối đa 400 nhãn trong khung nhìn.
  // MapLibre dùng ô 512 điểm ảnh: m/điểm ảnh = 78 271,517 · cos φ / 2^z. Chiều cao chữ CAD là chiều cao chữ hoa
  // (≈ 0,72 cỡ chữ CSS).
  function veChu() {
    const map = S.map;
    for (const m of S.markers) m.remove();
    S.markers = [];
    const b = map.getBounds(), z = map.getZoom(), lat = map.getCenter().lat;
    const mpp = (78271.517 * Math.cos(lat * RAD)) / 2 ** z;       // mét / điểm ảnh
    let dem = 0;
    for (const f of S.files) {
      if (!f.visible) continue;
      for (const c of f.chu) {
        if (dem >= 400) return;
        const [lon, la] = c.geometry.coordinates;
        if (!b.contains([lon, la])) continue;
        const p = c.properties;
        if (f.an && f.an.has(p.layer)) continue;
        let px;
        if (p.kind === "label") { if (z < 12) continue; px = 12; }
        else { px = (p.h || 1) / mpp / 0.72; if (px < 6) continue; px = Math.min(px, 96); }
        const el = document.createElement("div");
        el.className = "lf-chu";
        const sp = document.createElement("span");
        sp.textContent = p.kind === "label" ? p.name : p.text;
        sp.style.fontSize = px.toFixed(1) + "px";
        sp.style.color = p.kind === "label" ? "#222" : mauDoiTuong(f, p);
        const anchor = p.kind === "label" ? "left" : p.anchor || "bottom-left";
        if (p.rot) {
          const ox = /left/.test(anchor) ? "0%" : /right/.test(anchor) ? "100%" : "50%";
          const oy = /top/.test(anchor) ? "0%" : /bottom/.test(anchor) ? "100%" : "50%";
          sp.style.transformOrigin = ox + " " + oy;
          sp.style.transform = `rotate(${-p.rot}deg)`;
        }
        if (p.kind === "label") el.style.paddingLeft = "7px";
        el.appendChild(sp);
        S.markers.push(new root.maplibregl.Marker({ element: el, anchor }).setLngLat([lon, la]).addTo(map));
        dem++;
      }
    }
  }

  function onClick(ev) {
    if (root.VN.dangGhim || root.VN.dangVe) return; // đang đặt ghim thửa mới (thuadat.js) / đang vẽ hình (hinhve.js)
    const ids = [];
    for (const f of S.files) if (f.visible && f.kind !== "anh") ids.push(f.id + "-pt", ...(f.netLop || [{ id: f.id + "-line" }]).map((n) => n.id), f.id + "-fill");
    if (!ids.length) return;
    const fs = S.map.queryRenderedFeatures([[ev.point.x - 4, ev.point.y - 4], [ev.point.x + 4, ev.point.y + 4]], { layers: ids.filter((i) => S.map.getLayer(i)) });
    if (!fs.length) return;
    const ft = fs[0], f = S.files.find((x) => ft.layer.id.startsWith(x.id + "-")), e = S.h.escapeHtml;
    const p = ft.properties, g = ft.geometry;
    const AN = ["kind", "stroke", "fill", "fillOpacity", "marker", "h", "rot", "anchor", "m", "m7", "mc", "lw", "w", "lt", "hp", "hi", "sp", "kv", "pat", "wt", "st"];
    const rows = Object.entries(p).filter(([k, v]) => !AN.includes(k) && v !== "" && v != null)
      .map(([k, v]) => `<tr><th>${e(k === "layer" ? "Lớp" : k === "name" ? "Tên" : k === "description" ? "Mô tả" : k === "text" ? "Chữ" : k)}</th><td>${e(String(v))}</td></tr>`).join("");
    let cad = "";
    if (f && f.lop) {
      const mau = mauDoiTuong(f, p);
      cad += `<tr><th>Màu</th><td><span class="lf-pop-mau" style="background:${mau}"></span>${e(p.mc || "")}${f.cd !== "cad" || f.doi[p.layer] ? " <small class=\"muted\">(đang hiện màu khác)</small>" : ""}</td></tr>`;
      if (p.pat) cad += `<tr><th>Hatch</th><td>${e(p.pat)}${p.hp ? "" : " (tô đặc)"}</td></tr>`;
      else if (p.kind === "to") cad += `<tr><th>Mặt tô</th><td>tô đặc</td></tr>`;
      if (p.lt) cad += `<tr><th>Kiểu nét</th><td>${e(p.lt)}</td></tr>`;
      if (p.wt != null && p.kind !== "text") cad += `<tr><th>Lực nét</th><td>${p.wt} (MicroStation)</td></tr>`;
      else if (p.lw != null && p.kind !== "text") cad += `<tr><th>Lực nét</th><td>${S.h.fmt(p.lw / 100, 2)} mm</td></tr>`;
    }
    let do_ = "";
    if (g.type === "Polygon" && root.VN.geodesicArea) {
      const a = Math.abs(root.VN.geodesicArea(g.coordinates[0].slice(0, -1).map(([x, y]) => [y, x])));
      do_ = `<div>Diện tích: <b>${S.h.fmt(a, 1)} m²</b> (${S.h.fmt(a / 10000, 4)} ha)</div>`;
    } else if (g.type === "LineString" && root.VN.geodesicDistance) {
      let d = 0; const c = g.coordinates;
      for (let k = 1; k < c.length; k++) d += root.VN.geodesicDistance(c[k - 1][1], c[k - 1][0], c[k][1], c[k][0]);
      do_ = `<div>Chiều dài: <b>${S.h.fmt(d, 1)} m</b></div>`;
    }
    const el = document.createElement("div");
    el.className = "lf-pop";
    el.innerHTML = `<b>${e(f ? f.name : "")}</b><table>${rows}${cad}</table>${do_}
        <small class="muted">Hình đo trên mặt elipxoit WGS84 — chỉ để tham khảo.</small>
        ${f && f.lop && p.layer != null ? `<div class="lf-pop-nut"><button type="button" class="btn small ghost" data-p="an">Ẩn lớp này</button>
          <button type="button" class="btn small ghost" data-p="chi">Chỉ hiện lớp này</button></div>` : ""}`;
    const pop = new root.maplibregl.Popup({ maxWidth: "320px" }).setLngLat(ev.lngLat).setDOMContent(el).addTo(S.map);
    el.addEventListener("click", (x) => {
      const b = x.target.closest("[data-p]"); if (!b || !f || !f.lop) return;
      if (b.dataset.p === "an") f.an.add(p.layer);
      else f.an = new Set(f.lop.filter((l) => l.n && l.ten !== p.layer).map((l) => l.ten));
      apLoc(f); veChu(); veHatch(f); luuLop(f); danhSach(); pop.remove();
      S.h.toast(b.dataset.p === "an" ? `Đã ẩn lớp ${p.layer} — bật lại trong ☰ Lớp` : `Chỉ hiện lớp ${p.layer} — bấm ◎ lần nữa trong ☰ Lớp để hiện lại tất cả`, 4000);
    });
  }

  // nền bản đồ đổi (app.js setBase): màu 7 / viền chữ theo nền sáng – tối
  function doiNen(b) {
    S.nen = b;
    if (!S.map) return;
    S.map.getContainer().classList.toggle("lf-nen-toi", nenToi());
    for (const f of S.files) if (f.lop) apMau(f);
    veChu();
    if (S.files.some((f) => f.lop && f.moLop)) danhSach();
  }
  root.VN.lopFileNen = doiNen;
  root.VN.lopFileMau = mauDoiTuong;                 // màu đang hiện của một đối tượng (xuatdgn.js giữ màu khi xuất)

  root.VN.lopFileInit = init;
  // mở một bản vẽ CAD đã biết hệ toạ độ (tracdia.js — bình đồ: hiện giao thông, thuỷ hệ… đè lên bề mặt)
  root.VN.lopFileMoCad = async (file, he) => {
    TD.n = 1; TD.i = 0; TD.ten = file.name; TD.dangMo = true; TD.loi = 0;
    try { await moFile(file, (pct, buoc) => tienDo(pct, buoc), { he }); tienDo(1, "xong", true); return true; }
    catch (err) { TD.loi++; S.h.toast(`${file.name}: ${err && err.message ? err.message : err}`, 4000); hienLoi(file.name, err); return false; }
    finally { TD.dangMo = false; clearTimeout(TD.hen); TD.hen = setTimeout(anTienDo, TD.loi ? 4000 : 1500); }
  };
  // bản vẽ đang mở trong MicroStation (microstation.js): file, {lon0, thay: lớp cũ, phong, duoi} → lớp mới; lỗi thì ném, lớp cũ còn nguyên
  root.VN.lopFileKhung = khungChinh;
  root.VN.lopFileLienKet = (file, o) => moFile(file, () => {}, o);
  root.VN.lopFileMoLop = (f) => { f.moLop = true; danhSach(); const li = document.querySelector(`#lf-ds li[data-id="${f.id}"]`); if (li) setTimeout(() => li.scrollIntoView({ block: "nearest" }), 100); };
  root.VN.lopFileGo = (f) => { if (!S.files.includes(f)) return; goLopVe(f); S.files = S.files.filter((x) => x !== f); danhSach(); veChu(); };
  root.VN.lopFileDs = () => S.files;                    // cho nút Xuất DGN (docs/js/xuatdgn.js)
})(typeof window !== "undefined" ? window : globalThis);
