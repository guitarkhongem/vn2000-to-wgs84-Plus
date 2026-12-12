/*
 * Ghi lộ trình (tracklog) bằng GPS của thiết bị — đi bộ quanh thửa / theo tuyến, ứng dụng ghi đường đi.
 *  · Bắt đầu / tạm dừng / tiếp tục / kết thúc / huỷ ở thanh nổi trên bản đồ; nút ● trên bản đồ để bắt đầu nhanh.
 *  · Lọc điểm: bỏ điểm sai số lớn (ngưỡng chọn được), chỉ ghi khi đi được ≥ N m, bỏ điểm "nhảy" bất thường.
 *  · Giữ màn hình sáng khi ghi (Screen Wake Lock nếu trình duyệt có); lộ trình đang ghi lưu dần vào máy
 *    (localStorage) — tải lại trang vẫn tiếp tục được.
 *  · Kết thúc → lộ trình lưu trong danh sách (IndexedDB) và ô thông tin ở cột trái (khungtrai.js) hiện thời gian,
 *    chiều dài, số điểm, DIỆN TÍCH (nối điểm cuối về điểm đầu; mặt phẳng VN-2000 theo kinh tuyến trục đang chọn — đổi
 *    bằng VN.wgs84ToVn2000 của ứng dụng — và trên elipxoit WGS84), kèm 2 lựa chọn:
 *      💾 Lưu file vào máy (KML, GPX, CSV, ảnh sơ đồ PNG)   ·   📤 Gửi Gmail / Zalo.
 *    Gửi trên điện thoại: bảng chia sẻ của máy (ảnh sơ đồ + file + nội dung) — chọn Gmail hoặc Zalo; trình duyệt không
 *    tự mở thẳng Gmail / Zalo kèm file được. Trên máy tính: Gmail mở thư mới có sẵn nội dung + tải file KML để đính kèm;
 *    Zalo chép ảnh sơ đồ + nội dung vào bộ nhớ tạm (dán vào Zalo) + tải file KML.
 * Nhập file GPX / KML (📂): lộ trình ghi bằng ứng dụng khác chạy được khi tắt màn hình — file "Export GPX" của Strava,
 * GPSLogger, OsmAnd, Google Earth… — thành lộ trình đã lưu, có diện tích và đủ các cách lưu / gửi như trên.
 * Toạ độ chỉ nằm trên máy này; chỉ ra ngoài khi người dùng bấm Gửi (qua ứng dụng họ chọn).
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;

  // ===================================================================== hàm thuần (kiểm thử trong tests.html)
  // điểm: [kinh độ, vĩ độ, cao GPS (m) | null, sai số (m), thời điểm (ms), 1 = đầu đoạn mới (sau tạm dừng / mất GPS)]
  // lộ trình: { id, ten, bd, kt (ms), tg (thời gian đã ghi, ms), pts, bo (số điểm bỏ vì sai số lớn), an (tắt trên bản đồ) }
  const coSo = (v) => typeof v === "number" && isFinite(v);
  const xmlEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  const so = (v, n) => (coSo(v) ? Number(v).toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n }) : "—");
  const p2 = (n) => String(n).padStart(2, "0");
  const ngayGio = (t) => { const d = new Date(t); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const gioPhut = (t) => { const d = new Date(t); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  function dongHo(ms) {
    const s = Math.max(0, Math.round((ms || 0) / 1000));
    return `${p2(Math.floor(s / 3600))}:${p2(Math.floor((s % 3600) / 60))}:${p2(s % 60)}`;
  }
  const kttChu = (k) => (VN.mocKttChu ? VN.mocKttChu(k) : `${k}°`);
  // có ghi điểm GPS mới này không? cuoi: điểm đã ghi sau cùng (null = điểm đầu / đầu đoạn mới), p: { lon, lat, acc, t }
  function nhanDiem(cuoi, p, opt) {
    const o = { cach: 2, acc: 30, vMax: 60, ...opt };
    if (!coSo(p.lat) || !coSo(p.lon)) return { nhan: false, ly: "loi" };
    if (!(p.acc <= o.acc)) return { nhan: false, ly: "sai" };
    if (!cuoi) return { nhan: true, d: 0 };
    const d = VN.geodesicDistance(cuoi[1], cuoi[0], p.lat, p.lon), dt = Math.max(0.5, (p.t - cuoi[4]) / 1000);
    if (d > 30 && d / dt > o.vMax) return { nhan: false, ly: "nhay" };        // > 60 m/s: GPS nhảy
    if (d < o.cach) return { nhan: false, ly: "gan" };
    return { nhan: true, d };
  }
  // thống kê: chiều dài (trắc địa, không tính đoạn nối qua chỗ tạm dừng), diện tích khi nối điểm cuối về điểm đầu
  // (mặt phẳng VN-2000 theo lon0 và elipxoit WGS84), chu vi khép kín (mặt phẳng), khoảng hở cuối–đầu, sai số GPS trung bình
  function thongKe(pts, lon0) {
    const n = pts.length;
    let dai = 0, acc = 0, na = 0;
    for (let i = 1; i < n; i++) if (!pts[i][5]) dai += VN.geodesicDistance(pts[i - 1][1], pts[i - 1][0], pts[i][1], pts[i][0]);
    for (const p of pts) if (coSo(p[3])) { acc += p[3]; na++; }
    let dt = 0, dtW = 0, chuVi = 0, hoKin = NaN;
    if (n >= 3 && coSo(lon0)) {
      const P = pts.map((p) => VN.wgs84ToVn2000(p[1], p[0], 0, lon0));
      dt = VN.shoelaceArea(P.map((q) => [q[1], q[0]]));
      dtW = VN.geodesicArea(pts.map((p) => [p[1], p[0]]));
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; chuVi += Math.hypot(b[0] - a[0], b[1] - a[1]); }
      hoKin = Math.hypot(P[n - 1][0] - P[0][0], P[n - 1][1] - P[0][1]);
    } else if (n === 2) hoKin = VN.geodesicDistance(pts[0][1], pts[0][0], pts[1][1], pts[1][0]);
    return { soDiem: n, dai, dt, dtW, chuVi, hoKin, accTB: na ? acc / na : NaN, bd: n ? pts[0][4] : NaN, kt: n ? pts[n - 1][4] : NaN };
  }
  // các đoạn liền (tách ở điểm đánh dấu đầu đoạn mới)
  function doan(pts) {
    const out = [];
    pts.forEach((p, i) => { if (i === 0 || p[5]) out.push([]); out[out.length - 1].push(p); });
    return out;
  }
  function tomTat(lt, lon0) {
    const t = thongKe(lt.pts, lon0), L = [lt.ten];
    if (t.soDiem && lt.coGio !== false) L.push(`Thời gian: ${ngayGio(t.bd)} – ${gioPhut(t.kt)} (đã ghi ${dongHo(lt.tg)})`);
    L.push(`Chiều dài: ${so(t.dai, 1)} m · ${t.soDiem} điểm` + (coSo(t.accTB) ? ` · GPS trung bình ±${so(t.accTB, 1)} m` : ""));
    if (t.soDiem >= 3) {
      L.push(`Diện tích: ${so(t.dt, 1)} m² (${so(t.dt / 10000, 4)} ha) — mặt phẳng VN-2000 KTT ${kttChu(lon0)}; chu vi ${so(t.chuVi, 1)} m`);
      if (t.hoKin > 5) L.push(`(diện tích tính khi nối điểm cuối về điểm đầu, cách nhau ${so(t.hoKin, 1)} m)`);
    }
    if (t.soDiem) L.push(`Điểm đầu: https://www.google.com/maps?q=${lt.pts[0][1].toFixed(7)},${lt.pts[0][0].toFixed(7)}`);
    if (lt.nguon) L.push(`Nguồn: nhập từ file ${lt.nguon}`);
    L.push("Ghi bằng GPS điện thoại — chỉ để tham khảo, không thay số liệu đo đạc địa chính.");
    L.push("Ứng dụng VN2000 ⇄ WGS84: https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/");
    return L.join("\n");
  }
  const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
  // GPX 1.1 (ứng dụng GPS, Garmin, OsmAnd…): mỗi đoạn một trkseg
  function ltGpx(lt) {
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<gpx version="1.1" creator="VN2000-WGS84" xmlns="http://www.topografix.com/GPX/1/1">',
      `  <metadata><name>${xmlEsc(lt.ten)}</name>${lt.pts.length ? `<time>${iso(lt.pts[0][4])}</time>` : ""}</metadata>`, `  <trk><name>${xmlEsc(lt.ten)}</name>`];
    for (const d of doan(lt.pts)) {
      out.push("    <trkseg>");
      for (const p of d) out.push(`      <trkpt lat="${p[1].toFixed(8)}" lon="${p[0].toFixed(8)}">` + (coSo(p[2]) ? `<ele>${p[2].toFixed(1)}</ele>` : "") + `<time>${iso(p[4])}</time></trkpt>`);
      out.push("    </trkseg>");
    }
    out.push("  </trk>", "</gpx>");
    return out.join("\n");
  }
  // KML (Google Earth): đường đi (MultiGeometry các đoạn) + vùng khép kín kèm diện tích
  function ltKml(lt, lon0) {
    const t = thongKe(lt.pts, lon0), c = (p) => `${p[0].toFixed(8)},${p[1].toFixed(8)},0`;
    const mota = xmlEsc(tomTat(lt, lon0)).replace(/\n/g, "<br>");
    const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<kml xmlns="http://www.opengis.net/kml/2.2">', "<Document>", `  <name>${xmlEsc(lt.ten)}</name>`,
      '  <Style id="duong"><LineStyle><color>ff3131e0</color><width>4</width></LineStyle></Style>',
      '  <Style id="vung"><LineStyle><color>ff2b8af0</color><width>2</width></LineStyle><PolyStyle><color>403131e0</color></PolyStyle></Style>',
      "  <Placemark>", `    <name>${xmlEsc(lt.ten)}</name>`, `    <description><![CDATA[${mota}]]></description>`, "    <styleUrl>#duong</styleUrl>", "    <MultiGeometry>"];
    for (const d of doan(lt.pts)) if (d.length >= 2) out.push(`      <LineString><tessellate>1</tessellate><coordinates>${d.map(c).join(" ")}</coordinates></LineString>`);
    out.push("    </MultiGeometry>", "  </Placemark>");
    if (t.soDiem >= 3) {
      out.push("  <Placemark>", `    <name>Diện tích ${xmlEsc(so(t.dt, 1))} m² (${xmlEsc(so(t.dt / 10000, 4))} ha)</name>`, "    <styleUrl>#vung</styleUrl>",
        `    <Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${lt.pts.concat([lt.pts[0]]).map(c).join(" ")}</coordinates></LinearRing></outerBoundaryIs></Polygon>`,
        "  </Placemark>");
    }
    out.push("</Document>", "</kml>");
    return out.join("\n");
  }
  // CSV (Excel): từng điểm, kèm X, Y VN-2000 theo lon0
  function ltCsv(lt, lon0) {
    const head = ["STT", "Thời gian", "Vĩ độ", "Kinh độ", "Cao GPS (m)", "Sai số GPS (m)", `X VN-2000 KTT ${lon0} (m)`, `Y VN-2000 KTT ${lon0} (m)`, "Đầu đoạn mới"];
    const rows = lt.pts.map((p, i) => {
      const [x, y] = VN.wgs84ToVn2000(p[1], p[0], 0, lon0), d = new Date(p[4]);
      return [i + 1, `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`,
        p[1].toFixed(8), p[0].toFixed(8), coSo(p[2]) ? p[2].toFixed(1) : "", coSo(p[3]) ? p[3].toFixed(1) : "", x.toFixed(3), y.toFixed(3), p[5] ? 1 : ""].join(",");
    });
    return "﻿" + [head.join(","), ...rows].join("\r\n") + "\r\n";
  }
  // Đọc file GPX 1.0/1.1 (trk/trkseg/trkpt; không có thì rte/rtept) hoặc KML (Placemark có LineString / gx:Track)
  // → [{ ten, pts }] theo định dạng điểm lộ trình. Mỗi trk (GPX) / Placemark (KML) là một lộ trình; trkseg / LineString
  // sau thì điểm đầu đánh dấu đầu đoạn mới. Điểm thiếu giờ: thời điểm = NaN (bên gọi gán).
  function docTep(text, tenFile) {
    const doc = new root.DOMParser().parseFromString(String(text || "").replace(/^\uFEFF/, ""), "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("File không đúng định dạng XML (GPX / KML)");
    const goc = doc.documentElement, ten0 = String(tenFile || "Lộ trình").replace(/\.[^.]+$/, "");
    const con = (el, tag) => Array.from(el.getElementsByTagNameNS("*", tag));
    const conTrucTiep = (el, tag) => Array.from(el.children).filter((c) => c.localName === tag);
    const chu = (el, tag) => { const x = conTrucTiep(el, tag)[0]; return x ? x.textContent.trim() : ""; };
    const so = (s) => { const v = parseFloat(s); return isFinite(v) ? v : null; };
    const out = [];
    if (goc.localName === "gpx") {
      const diem = (pt, dau) => {
        const lat = so(pt.getAttribute("lat")), lon = so(pt.getAttribute("lon"));
        if (lat == null || lon == null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
        const t = Date.parse(chu(pt, "time"));
        return [lon, lat, so(chu(pt, "ele")), null, isFinite(t) ? t : NaN, dau ? 1 : 0];
      };
      con(goc, "trk").forEach((trk, k) => {
        const pts = [];
        conTrucTiep(trk, "trkseg").forEach((sg, i) => {
          let dau = i > 0;
          conTrucTiep(sg, "trkpt").forEach((pt) => { const p = diem(pt, dau && pts.length > 0); if (p) { pts.push(p); dau = false; } });
        });
        if (pts.length >= 2) out.push({ ten: chu(trk, "name") || (k ? `${ten0} (${k + 1})` : ten0), pts });
      });
      if (!out.length) con(goc, "rte").forEach((rte, k) => {
        const pts = conTrucTiep(rte, "rtept").map((pt) => diem(pt, false)).filter(Boolean);
        if (pts.length >= 2) out.push({ ten: chu(rte, "name") || (k ? `${ten0} (${k + 1})` : ten0), pts });
      });
    } else if (goc.localName === "kml") {
      con(goc, "Placemark").forEach((pm, k) => {
        const pts = [];
        con(pm, "LineString").forEach((ls) => {
          const c = con(ls, "coordinates")[0];
          let dau = pts.length > 0;
          (c ? c.textContent.trim().split(/\s+/) : []).forEach((s) => {
            const [lon, lat, h] = s.split(",").map(Number);
            if (!isFinite(lon) || !isFinite(lat)) return;
            pts.push([lon, lat, isFinite(h) && h !== 0 ? h : null, null, NaN, dau ? 1 : 0]); dau = false;
          });
        });
        con(pm, "Track").forEach((tr) => {                     // gx:Track: <when> + <gx:coord>"kinh vĩ cao"
          const w = con(tr, "when").map((x) => Date.parse(x.textContent.trim()));
          let dau = pts.length > 0;
          con(tr, "coord").forEach((c, j) => {
            const [lon, lat, h] = c.textContent.trim().split(/\s+/).map(Number);
            if (!isFinite(lon) || !isFinite(lat)) return;
            pts.push([lon, lat, isFinite(h) ? h : null, null, isFinite(w[j]) ? w[j] : NaN, dau ? 1 : 0]); dau = false;
          });
        });
        if (pts.length >= 2) out.push({ ten: chu(pm, "name") || (k ? `${ten0} (${k + 1})` : ten0), pts });
      });
    } else throw new Error("Chỉ nhận file GPX hoặc KML");
    return out;
  }
  // tạo bản ghi lộ trình từ kết quả docTep; tLuc: thời điểm dùng khi file không có giờ (giờ sửa file)
  function ltTuTep(tr, tenFile, tLuc, id) {
    const coGio = tr.pts.every((p) => isFinite(p[4]));
    const pts = coGio ? tr.pts : tr.pts.map((p) => { const q = p.slice(); q[4] = tLuc; return q; });
    let tg = 0;
    if (coGio) for (const d of doan(pts)) tg += Math.max(0, d[d.length - 1][4] - d[0][4]);
    return { id, ten: tr.ten, bd: pts[0][4], kt: pts[pts.length - 1][4], tg, pts, bo: 0, an: false, nguon: tenFile, coGio };
  }
  const tenTep = (lt) => { const d = new Date(lt.bd || Date.now()); return `lo_trinh_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}`; };

  Object.assign(VN, { ltNhanDiem: nhanDiem, ltThongKe: thongKe, ltDoan: doan, ltTomTat: tomTat, ltGpx, ltKml, ltCsv, ltDongHo: dongHo, ltTenTep: tenTep,
    ltDocTep: docTep, ltTuTep: ltTuTep });

  if (typeof document === "undefined") return;

  // ===================================================================== giao diện
  const KHOA_DANG = "vn_ltDang";                     // lộ trình đang ghi (localStorage) — tải lại trang vẫn tiếp tục
  const S = { map: null, h: null, ds: [], db: null, ghi: null, mo: null, popup: null, khoa: null, nhip: 0, hen: 0, henLuu: 0, anLuc: 0, anh: null, khongBD: false };
  const $ = (id) => document.getElementById(id);
  const e = (s) => S.h.escapeHtml(s);
  const tim = (id) => S.ds.find((x) => x.id === id);
  const taoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const lon0Nay = () => { try { return S.h.getLon0(); } catch (_) { return 105.5; } };
  const caiDat = () => ({ cach: Number(S.h.store.get("ltCach", "2")) || 2, acc: Number(S.h.store.get("ltAcc", "30")) || 30 });

  // ---- IndexedDB: kho "lt"
  function moDb() {
    return new Promise((res, rej) => {
      if (!root.indexedDB) { rej(new Error("không có IndexedDB")); return; }
      const r = indexedDB.open("vn_lotrinh", 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("lt")) r.result.createObjectStore("lt", { keyPath: "id" }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  function lam(che, fn) {
    if (!S.db) return Promise.resolve(undefined);
    return new Promise((res, rej) => {
      const t = S.db.transaction("lt", che), r = fn(t.objectStore("lt"));
      t.oncomplete = () => res(r && "result" in r ? r.result : undefined);
      t.onerror = t.onabort = () => rej(t.error || new Error("IndexedDB lỗi"));
    });
  }
  const ghiLt = (lt) => lam("readwrite", (s) => s.put(lt)).catch(() => S.h.toast("Không lưu được lộ trình trên máy này (bộ nhớ trình duyệt đầy?)"));
  const xoaLtDb = (id) => lam("readwrite", (s) => s.delete(id)).catch(() => {});

  // ---- lộ trình đang ghi: lưu dần vào localStorage
  function luuDang() {
    clearTimeout(S.henLuu); S.henLuu = 0;
    const g = S.ghi; if (!g) { try { localStorage.removeItem(KHOA_DANG); } catch (_) { /* bỏ qua */ } return; }
    const tg = g.tg + (g.batLuc ? Date.now() - g.batLuc : 0);
    try { localStorage.setItem(KHOA_DANG, JSON.stringify({ ten: g.ten, bd: g.bd, pts: g.pts, tg, bo: g.bo })); } catch (_) { /* đầy: vẫn ghi trong phiên */ }
  }
  const luuDangHen = () => { if (!S.henLuu) S.henLuu = setTimeout(luuDang, 4000); };

  // ---- ghi
  function batDau() {
    if (S.ghi) { S.h.toast("Đang ghi lộ trình — dùng thanh ở đầu bản đồ để tạm dừng / kết thúc"); return; }
    if (!navigator.geolocation) { S.h.toast("Thiết bị không có định vị GPS"); return; }
    const now = Date.now();
    S.ghi = { ten: `Lộ trình ${ngayGio(now)}`, bd: now, pts: [], tg: 0, batLuc: now, bo: 0, viTri: null, loi: "", ngat: false, watch: null };
    S.theo = true;
    chayGps(); giuManHinh(); hienThanh(); luuDang(); veDang();
    S.h.toast("Bắt đầu ghi lộ trình — giữ màn hình mở, đi theo ranh / tuyến cần ghi");
  }
  function chayGps() {
    const g = S.ghi; if (!g || g.watch != null) return;
    g.watch = navigator.geolocation.watchPosition(nhanViTri, loiGps, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  }
  function dungGps() { const g = S.ghi; if (g && g.watch != null) { navigator.geolocation.clearWatch(g.watch); g.watch = null; } }
  function nhanViTri(pos) {
    const g = S.ghi; if (!g || !g.batLuc) return;
    const c = pos.coords, p = { lon: c.longitude, lat: c.latitude, alt: c.altitude, acc: c.accuracy, t: pos.timestamp || Date.now() };
    const dau = !g.viTri;
    g.viTri = p; g.loi = "";
    theoToi(p, dau);
    const cuoi = g.pts[g.pts.length - 1], k = nhanDiem(g.ngat || !cuoi ? null : cuoi, p, caiDat());
    if (k.nhan) {
      g.pts.push([+p.lon.toFixed(8), +p.lat.toFixed(8), coSo(p.alt) ? +p.alt.toFixed(1) : null, coSo(p.acc) ? +p.acc.toFixed(1) : null, p.t, g.ngat && cuoi ? 1 : 0]);
      g.ngat = false; luuDangHen();
    } else if (k.ly === "sai") g.bo++;
    if (!S.hen) S.hen = requestAnimationFrame(() => { S.hen = 0; veDang(); capNhatThanh(); });
  }
  // bản đồ đi theo vị trí khi đang ghi (người dùng kéo bản đồ thì thôi, bấm ⌖ ở thanh để theo lại)
  function theoToi(p, dau) {
    if (S.khongBD || !S.theo || !p) return;
    try {
      if (dau) { S.map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(S.map.getZoom(), 18), duration: 600 }); return; }
      const c = S.map.getContainer(), pt = S.map.project([p.lon, p.lat]), w = c.clientWidth, h = c.clientHeight;
      if (pt.x < w * 0.2 || pt.x > w * 0.8 || pt.y < h * 0.3 || pt.y > h * 0.85) S.map.easeTo({ center: [p.lon, p.lat], duration: 500 });
    } catch (_) { /* bản đồ chưa sẵn */ }
  }
  function loiGps(err) {
    const g = S.ghi; if (!g) return;
    g.loi = err && err.code === 1 ? "Trình duyệt chưa được phép dùng vị trí — cho phép rồi bấm ▶ Tiếp tục" : "Chưa nhận được GPS — ra chỗ thoáng, chờ vài giây";
    if (err && err.code === 1) tamDung();
    capNhatThanh();
  }
  function tamDung() {
    const g = S.ghi; if (!g || !g.batLuc) return;
    g.tg += Date.now() - g.batLuc; g.batLuc = null; g.ngat = true;
    dungGps(); thaManHinh(); luuDang(); capNhatThanh(); veDang();
  }
  function tiepTuc() {
    const g = S.ghi; if (!g || g.batLuc) return;
    g.batLuc = Date.now(); g.ngat = g.pts.length > 0; g.loi = ""; S.theo = true;
    chayGps(); giuManHinh(); capNhatThanh();
  }
  async function ketThuc() {
    const g = S.ghi; if (!g) return;
    if (g.batLuc) { g.tg += Date.now() - g.batLuc; g.batLuc = null; }
    dungGps(); thaManHinh();
    if (g.pts.length < 2) {
      if (!confirm(`Lộ trình mới có ${g.pts.length} điểm (cần ít nhất 2 điểm). Bỏ lộ trình này?`)) { capNhatThanh(); return; }
      S.ghi = null; luuDang(); anThanh(); veDang(); return;
    }
    const lt = { id: taoId(), ten: g.ten, bd: g.bd, kt: g.pts[g.pts.length - 1][4], tg: g.tg, pts: g.pts, bo: g.bo, an: false };
    S.ds.push(lt); await ghiLt(lt);
    S.ghi = null; luuDang(); anThanh(); veDang(); veDs();
    moO(lt.id, true);
  }
  function huyGhi() {
    const g = S.ghi; if (!g) return;
    if (g.pts.length && !confirm(`Huỷ lộ trình đang ghi (${g.pts.length} điểm)? Không khôi phục được.`)) return;
    dungGps(); thaManHinh(); S.ghi = null; luuDang(); anThanh(); veDang();
    S.h.toast("Đã huỷ lộ trình đang ghi");
  }
  // giữ màn hình sáng khi ghi (tắt màn hình thì trình duyệt ngừng nhận GPS)
  async function giuManHinh() {
    try { if (navigator.wakeLock && !S.khoa && document.visibilityState === "visible") { S.khoa = await navigator.wakeLock.request("screen"); S.khoa.addEventListener("release", () => { S.khoa = null; }); } }
    catch (_) { /* không hỗ trợ / bị từ chối */ }
  }
  function thaManHinh() { if (S.khoa) { S.khoa.release().catch(() => {}); S.khoa = null; } }

  // ---- thanh trên bản đồ
  function hienThanh() {
    $("lt-thanh").hidden = false;
    document.querySelectorAll(".lt-ctl button").forEach((b) => b.classList.add("lt-dang-ghi"));
    clearInterval(S.nhip); S.nhip = setInterval(capNhatThanh, 1000);
    capNhatThanh();
  }
  function anThanh() {
    $("lt-thanh").hidden = true;
    document.querySelectorAll(".lt-ctl button").forEach((b) => b.classList.remove("lt-dang-ghi"));
    clearInterval(S.nhip); S.nhip = 0;
  }
  function capNhatThanh() {
    const g = S.ghi; if (!g) return;
    const k = lon0Nay(), t = thongKe(g.pts, k), cd = caiDat(), dang = !!g.batLuc;
    $("lt-thanh-tieu").textContent = dang ? "● Đang ghi lộ trình" : "⏸ Đang tạm dừng";
    $("lt-thanh").classList.toggle("lt-thanh-dung", !dang);
    $("lt-thanh-gio").textContent = dongHo(g.tg + (dang ? Date.now() - g.batLuc : 0));
    const L = [`${t.soDiem} điểm · dài <b>${so(t.dai, 1)}&nbsp;m</b>` + (t.soDiem >= 3 ? ` · diện tích <b>${so(t.dt, 1)}&nbsp;m²</b>` : "")];
    const v = g.viTri;
    if (g.loi) L.push(`<span class="lt-canh">⚠ ${e(g.loi)}</span>`);
    else if (dang && !v) L.push(`<span class="muted">Đang chờ GPS…</span>`);
    else if (dang && v && !(v.acc <= cd.acc)) L.push(`<span class="lt-canh">⚠ GPS yếu ±${so(v.acc, 0)} m — chưa ghi (ngưỡng ${cd.acc} m)</span>`);
    else if (v) L.push(`<span class="muted">GPS ±${so(v.acc, 0)} m` + (g.bo ? ` · bỏ ${g.bo} điểm sai số lớn` : "") + `</span>`);
    $("lt-thanh-do").innerHTML = L.join("<br>");
    $("lt-dung").textContent = dang ? "⏸ Tạm dừng" : "▶ Tiếp tục";
    $("lt-theo").hidden = S.theo || !dang;
  }

  // ---- bản đồ
  function fcLt() {
    const F = [];
    for (const lt of S.ds) {
      if (lt.an && lt.id !== S.mo) continue;
      const dd = doan(lt.pts).filter((d) => d.length >= 2).map((d) => d.map((p) => [p[0], p[1]]));
      if (dd.length) F.push({ type: "Feature", properties: { id: lt.id, mo: lt.id === S.mo ? 1 : 0 }, geometry: { type: "MultiLineString", coordinates: dd } });
      if (lt.id === S.mo && lt.pts.length >= 3) F.push({ type: "Feature", properties: { id: lt.id, mo: 1 }, geometry: { type: "Polygon", coordinates: [lt.pts.concat([lt.pts[0]]).map((p) => [p[0], p[1]])] } });
    }
    return { type: "FeatureCollection", features: F };
  }
  function veLt() { if (S.khongBD) return; const s = S.map.getSource("lt"); if (s) s.setData(fcLt()); }
  function veDang() {
    if (S.khongBD) return;
    const s = S.map.getSource("lt-dang"); if (!s) return;
    const g = S.ghi, F = [];
    if (g) {
      const dd = doan(g.pts).filter((d) => d.length >= 2).map((d) => d.map((p) => [p[0], p[1]]));
      if (dd.length) F.push({ type: "Feature", properties: { k: "duong" }, geometry: { type: "MultiLineString", coordinates: dd } });
      if (g.pts.length >= 3) F.push({ type: "Feature", properties: { k: "vung" }, geometry: { type: "Polygon", coordinates: [g.pts.concat([g.pts[0]]).map((p) => [p[0], p[1]])] } });
      if (g.pts.length) F.push({ type: "Feature", properties: { k: "dau" }, geometry: { type: "Point", coordinates: [g.pts[0][0], g.pts[0][1]] } });
      if (g.viTri) F.push({ type: "Feature", properties: { k: "vt" }, geometry: { type: "Point", coordinates: [g.viTri.lon, g.viTri.lat] } });
    }
    s.setData({ type: "FeatureCollection", features: F });
  }

  // ---- ảnh sơ đồ PNG (dán Zalo, đính kèm thư): đường đi + vùng trên mặt phẳng VN-2000, thước tỉ lệ, hướng Bắc
  const tron = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; };
  function veAnh(lt, k) {
    const t = thongKe(lt.pts, k), W = 1080, H = 1350, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d"), F = (w, n) => `${w} ${n}px Arial, "Segoe UI", sans-serif`, rong = W - 96;
    c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
    c.textBaseline = "alphabetic";
    c.fillStyle = "#16181d"; c.font = F(700, 44); c.fillText(lt.ten, 48, 80, rong);
    c.fillStyle = "#5d6470"; c.font = F(400, 30);
    if (t.soDiem) c.fillText((lt.coGio === false ? `File ${lt.nguon}` : `${ngayGio(t.bd)} – ${gioPhut(t.kt)} · đã ghi ${dongHo(lt.tg)}`) + ` · ${t.soDiem} điểm` + (coSo(t.accTB) ? ` · GPS ±${so(t.accTB, 1)} m` : ""), 48, 128, rong);
    c.fillStyle = "#16181d"; c.font = F(600, 36); c.fillText(`Chiều dài ${so(t.dai, 1)} m`, 48, 184, rong);
    if (t.soDiem >= 3) {
      c.fillStyle = "#c92a2a"; c.font = F(700, 56); c.fillText(`Diện tích ${so(t.dt, 1)} m²`, 48, 256, rong);
      c.fillStyle = "#5d6470"; c.font = F(400, 30); c.fillText(`${so(t.dt / 10000, 4)} ha · chu vi ${so(t.chuVi, 1)} m · mặt phẳng VN-2000 KTT ${kttChu(k)}`, 48, 302, rong);
    }
    const x0 = 48, y0 = 330, w = W - 96, h = H - y0 - 100;
    c.strokeStyle = "#dee2e6"; c.lineWidth = 2; c.strokeRect(x0, y0, w, h);
    if (!t.soDiem) return cv;
    const P = lt.pts.map((p) => VN.wgs84ToVn2000(p[1], p[0], 0, k));          // [X Bắc, Y Đông]
    let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
    for (const q of P) { minE = Math.min(minE, q[1]); maxE = Math.max(maxE, q[1]); minN = Math.min(minN, q[0]); maxN = Math.max(maxN, q[0]); }
    const dE = Math.max(maxE - minE, 5), dN = Math.max(maxN - minN, 5), s = Math.min((w - 140) / dE, (h - 160) / dN);
    const cE = (minE + maxE) / 2, cN = (minN + maxN) / 2, X = (q) => x0 + w / 2 + (q[1] - cE) * s, Y = (q) => y0 + h / 2 - (q[0] - cN) * s;
    if (P.length >= 3) {
      c.beginPath(); P.forEach((q, i) => (i ? c.lineTo(X(q), Y(q)) : c.moveTo(X(q), Y(q)))); c.closePath();
      c.fillStyle = "rgba(224,49,49,.12)"; c.fill();
      c.setLineDash([14, 10]); c.strokeStyle = "#868e96"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(X(P[P.length - 1]), Y(P[P.length - 1])); c.lineTo(X(P[0]), Y(P[0])); c.stroke(); c.setLineDash([]);
    }
    c.strokeStyle = "#e03131"; c.lineWidth = 6; c.lineJoin = "round"; c.lineCap = "round";
    let vt = 0;
    for (const d of doan(lt.pts)) {
      c.beginPath();
      d.forEach((_, i) => { const q = P[vt + i]; if (i) c.lineTo(X(q), Y(q)); else c.moveTo(X(q), Y(q)); });
      c.stroke(); vt += d.length;
    }
    const a = P[0], b = P[P.length - 1];
    c.fillStyle = "#2f9e44"; c.beginPath(); c.arc(X(a), Y(a), 13, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#c92a2a"; c.fillRect(X(b) - 11, Y(b) - 11, 22, 22);
    c.font = F(700, 28); c.fillStyle = "#2f9e44"; c.fillText("Đầu", X(a) + 18, Y(a) - 14);
    c.fillStyle = "#c92a2a"; c.fillText("Cuối", X(b) + 18, Y(b) + 32);
    // hướng Bắc
    const nx = x0 + w - 56, ny = y0 + 34;
    c.fillStyle = "#16181d"; c.beginPath(); c.moveTo(nx, ny); c.lineTo(nx - 16, ny + 46); c.lineTo(nx, ny + 36); c.lineTo(nx + 16, ny + 46); c.closePath(); c.fill();
    c.font = F(700, 26); c.textAlign = "center"; c.fillText("B", nx, ny + 76); c.textAlign = "left";
    // thước tỉ lệ
    const L = tron(Math.max(dE, dN) / 4), px = L * s, sx = x0 + 30, sy = y0 + h - 34;
    c.fillStyle = "#16181d"; c.fillRect(sx, sy, px, 8); c.fillRect(sx, sy - 10, 3, 18); c.fillRect(sx + px - 3, sy - 10, 3, 18);
    c.font = F(600, 26); c.fillText(`${so(L, L < 1 ? 1 : 0)} m`, sx + px + 12, sy + 10);
    c.fillStyle = "#868e96"; c.font = F(400, 26);
    c.fillText("Ghi bằng GPS điện thoại — chỉ để tham khảo, không thay đo đạc địa chính · VN2000 ⇄ WGS84", 48, H - 52, rong);
    return cv;
  }
  const anhBlob = (lt, k) => new Promise((r) => veAnh(lt, k).toBlob(r, "image/png"));
  // ảnh chuẩn bị sẵn khi mở ô thông tin — lúc bấm Gửi gọi được bảng chia sẻ ngay (iOS cần còn trong thao tác bấm)
  function chuanBiAnh(lt, k) {
    if (S.anh && S.anh.id === lt.id && S.anh.k === k && S.anh.ten === lt.ten) return;
    const o = { id: lt.id, k, ten: lt.ten, blob: null };
    S.anh = o;
    anhBlob(lt, k).then((b) => { o.blob = b; });
  }

  // ---- ô thông tin lộ trình (cột trái, khungtrai.js) — 2 lựa chọn: lưu vào máy / gửi Gmail, Zalo
  function moO(id, bay) {
    const lt = tim(id); if (!lt || !lt.pts.length) return;
    if (S.popup) S.popup.remove();
    S.mo = id;
    const p = new root.maplibregl.Popup({ offset: 10, maxWidth: "340px" }).setLngLat(tamCua(lt)).setDOMContent(noiDung(lt));
    p.on("close", () => { if (S.popup === p) { S.popup = null; S.mo = null; veLt(); veDs(); } });
    S.popup = p; p.addTo(S.map);
    veLt(); veDs();
    if (bay) phongToi(lt);
  }
  function tamCua(lt) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const p of lt.pts) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }
    return [(a + b) / 2, (c + d) / 2];
  }
  function phongToi(lt) {
    if (S.khongBD) return;
    const bb = new root.maplibregl.LngLatBounds(); lt.pts.forEach((p) => bb.extend([p[0], p[1]]));
    S.map.fitBounds(bb, { padding: 60, maxZoom: 19, duration: 500 });
  }
  function noiDung(lt) {
    const k = lon0Nay(), t = thongKe(lt.pts, k), dd = S.h.store.get("ltDinhDang", "kml");
    const el = document.createElement("div");
    el.className = "lt-pop";
    el.innerHTML = `<div class="lt-pop-dau">🛰 <input type="text" class="lt-ten" data-lt-ten maxlength="80" value="${e(lt.ten)}" aria-label="Tên lộ trình"></div>` +
      `<table class="lt-bang">` +
        (lt.coGio === false ? "" : `<tr><th>Thời gian</th><td>${ngayGio(t.bd)} – ${gioPhut(t.kt)} · đã ghi ${dongHo(lt.tg)}</td></tr>`) +
        (lt.nguon ? `<tr><th>Nguồn</th><td>file ${e(lt.nguon)}</td></tr>` : "") +
        `<tr><th>Chiều dài</th><td><b>${so(t.dai, 1)} m</b></td></tr>` +
        `<tr><th>Số điểm</th><td>${t.soDiem}${lt.bo ? ` <span class="muted">(bỏ ${lt.bo} điểm sai số lớn)</span>` : ""}</td></tr>` +
        (coSo(t.accTB) ? `<tr><th>GPS</th><td>±${so(t.accTB, 1)} m trung bình</td></tr>` : "") +
      `</table>` +
      (t.soDiem >= 3 ? `<div class="lt-dt">Diện tích <b>${so(t.dt, 1)} m²</b> <span>${so(t.dt / 10000, 4)} ha</span></div>` +
        `<div class="lt-dong">Mặt phẳng VN-2000 KTT ${kttChu(k)} (đang chọn) · trên elipxoit WGS84 ${so(t.dtW, 1)} m² · chu vi ${so(t.chuVi, 1)} m</div>` +
        (t.hoKin > 10 ? `<div class="lt-canh">⚠ Điểm cuối cách điểm đầu ${so(t.hoKin, 1)} m — diện tích tính như đã nối thẳng điểm cuối về điểm đầu.</div>` : "")
        : `<div class="lt-dong">Chưa đủ 3 điểm để tính diện tích.</div>`) +
      `<div class="lt-dong">GPS điện thoại sai số vài mét — số đo chỉ để tham khảo, không thay đo đạc địa chính.</div>` +
      `<div class="lt-chon">` +
        `<div class="lt-chon-o"><b>💾 Lưu vào máy</b><div class="lt-chon-nut">` +
          `<select data-lt-dd aria-label="Định dạng file">` +
            [["kml", "KML — Google Earth"], ["gpx", "GPX — ứng dụng GPS"], ["csv", "CSV — Excel"], ["png", "Ảnh sơ đồ PNG"]].map(([v, n]) => `<option value="${v}" ${v === dd ? "selected" : ""}>${n}</option>`).join("") +
          `</select><button type="button" class="btn small primary" data-lt-luu>Lưu file</button></div></div>` +
        `<div class="lt-chon-o"><b>📤 Gửi</b><div class="lt-chon-nut">` +
          `<button type="button" class="btn small lt-gmail" data-lt-gmail>✉ Gmail</button>` +
          `<button type="button" class="btn small lt-zalo" data-lt-zalo>💬 Zalo</button></div></div>` +
      `</div>` +
      `<div class="lt-pop-phu"><span class="muted">Đã lưu trong mục <i>Ghi lộ trình</i> của ứng dụng.</span> <button type="button" class="link" data-lt-xoa>Xoá lộ trình</button></div>`;
    const ten = el.querySelector("[data-lt-ten]");
    ten.addEventListener("change", () => { const v = ten.value.trim(); if (!v) { ten.value = lt.ten; return; } lt.ten = v; ghiLt(lt); veDs(); chuanBiAnh(lt, lon0Nay()); });
    ten.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); ten.blur(); } });
    el.querySelector("[data-lt-dd]").addEventListener("change", (ev) => S.h.store.set("ltDinhDang", ev.target.value));
    el.querySelector("[data-lt-luu]").addEventListener("click", () => luuFile(lt, el.querySelector("[data-lt-dd]").value));
    el.querySelector("[data-lt-gmail]").addEventListener("click", () => gui(lt, "gmail"));
    el.querySelector("[data-lt-zalo]").addEventListener("click", () => gui(lt, "zalo"));
    el.querySelector("[data-lt-xoa]").addEventListener("click", () => xoaLt(lt.id));
    chuanBiAnh(lt, k);
    return el;
  }
  async function luuFile(lt, kieu) {
    const k = lon0Nay(), ten = tenTep(lt);
    if (kieu === "gpx") VN.download(ten + ".gpx", ltGpx(lt), "application/gpx+xml");
    else if (kieu === "csv") VN.download(ten + ".csv", ltCsv(lt, k), "text/csv");
    else if (kieu === "png") VN.download(ten + ".png", await anhBlob(lt, k), "image/png");
    else VN.download(ten + ".kml", ltKml(lt, k), "application/vnd.google-earth.kml+xml");
    S.h.toast(`Đã lưu ${ten}.${kieu === "png" ? "png" : kieu} vào máy (thư mục Tải về / Downloads)`);
  }
  const laDienThoai = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || !!(navigator.userAgentData && navigator.userAgentData.mobile);
  async function gui(lt, kenh) {
    const k = lon0Nay(), ten = tenTep(lt), text = tomTat(lt, k), title = lt.ten, noi = kenh === "gmail" ? "Gmail" : "Zalo";
    const kml = () => new File([ltKml(lt, k)], ten + ".kml", { type: "application/vnd.google-earth.kml+xml" });
    if (laDienThoai() && navigator.share) {
      // bảng chia sẻ của máy: chọn Gmail / Zalo. Chrome Android không chia sẻ được .kml → thử bớt dần loại file
      const anh = S.anh && S.anh.id === lt.id && S.anh.k === k && S.anh.blob ? S.anh.blob : await anhBlob(lt, k);
      const png = new File([anh], ten + ".png", { type: "image/png" }), csv = new File([ltCsv(lt, k)], ten + ".csv", { type: "text/csv" });
      for (const files of [[png, kml(), csv], [png, csv], [png], null]) {
        const d = files ? { files, title, text } : { title, text };
        if (files && !(navigator.canShare && navigator.canShare(d))) continue;
        S.h.toast(`Chọn ${noi} trong bảng chia sẻ`);
        try { await navigator.share(d); } catch (err) { if (err && err.name !== "AbortError") S.h.toast("Không chia sẻ được: " + (err.message || err)); }
        return;
      }
      return;
    }
    // máy tính
    if (kenh === "gmail") {
      // mở trong thao tác bấm (trước mọi await) để trình duyệt không chặn cửa sổ
      root.open(`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(title)}&body=${encodeURIComponent(text + `\n\nĐính kèm: ${ten}.kml (vừa tải về thư mục Tải về / Downloads)`)}`, "_blank", "noopener");
      VN.download(ten + ".kml", ltKml(lt, k), "application/vnd.google-earth.kml+xml");
      S.h.toast("Đã mở thư mới trong Gmail (có sẵn tiêu đề, nội dung) và tải file KML — kéo file vào thư để đính kèm");
      return;
    }
    let chep = "";
    try {
      const anh = S.anh && S.anh.id === lt.id && S.anh.k === k && S.anh.blob ? S.anh.blob : await anhBlob(lt, k);
      await navigator.clipboard.write([new root.ClipboardItem({ "image/png": anh })]); chep = "ảnh sơ đồ";
    } catch (_) {
      try { await navigator.clipboard.writeText(text); chep = "nội dung"; } catch (_) { /* bị chặn */ }
    }
    VN.download(ten + ".kml", ltKml(lt, k), "application/vnd.google-earth.kml+xml");
    S.h.toast(chep ? `Đã chép ${chep} — mở Zalo, dán (Ctrl+V); file KML đã tải về để gửi kèm` : "Đã tải file KML — mở Zalo rồi gửi file này");
  }
  async function xoaLt(id) {
    const lt = tim(id); if (!lt) return;
    if (!confirm(`Xoá “${lt.ten}” khỏi máy này? Không khôi phục được.`)) return;
    await xoaLtDb(id);
    S.ds = S.ds.filter((x) => x.id !== id);
    if (S.mo === id && S.popup) S.popup.remove();
    veLt(); veDs(); S.h.toast("Đã xoá lộ trình");
  }

  // ---- nhập file GPX / KML
  async function nhapTep(files) {
    const moi = [], loi = [];
    for (const f of files) {
      try {
        const ds = docTep(await f.text(), f.name);
        if (!ds.length) { loi.push(`${f.name}: không có đường đi (cần ≥ 2 điểm)`); continue; }
        ds.forEach((tr) => moi.push(ltTuTep(tr, f.name, f.lastModified || Date.now(), taoId())));
      } catch (err) { loi.push(`${f.name}: ${err.message || err}`); }
    }
    for (const lt of moi) { S.ds.push(lt); await ghiLt(lt); }
    veDs(); veLt();
    if (moi.length) moO(moi[moi.length - 1].id, true);
    if (loi.length) S.h.toast("Không nhập được " + loi.join("; "));
    else if (moi.length) S.h.toast(`Đã nhập ${moi.length} lộ trình từ file`);
  }

  // ---- danh sách trong khung
  function veDs() {
    const ul = $("lt-ds"), k = lon0Nay(), ds = S.ds.slice().sort((a, b) => b.bd - a.bd);
    $("lt-dem").textContent = ds.length ? `(${ds.length})` : "";
    ul.hidden = !ds.length;
    ul.innerHTML = ds.map((lt) => {
      const t = thongKe(lt.pts, k);
      return `<li class="lt-hang${lt.id === S.mo ? " lt-dang-mo" : ""}${lt.an ? " lt-tat" : ""}" data-lt-id="${e(lt.id)}">` +
        `<input type="checkbox" data-lt-bat ${lt.an ? "" : "checked"} title="Hiện / ẩn trên bản đồ" aria-label="Hiện ${e(lt.ten)} trên bản đồ">` +
        `<button type="button" class="lt-hang-chinh" data-lt-mo title="Xem diện tích, lưu, gửi"><b>${e(lt.ten)}</b>` +
        `<small>${lt.coGio === false ? "📂 " + e(lt.nguon) : ngayGio(t.bd) + " · " + dongHo(lt.tg)} · ${so(t.dai, 1)} m${t.soDiem >= 3 ? ` · <b>${so(t.dt, 1)} m²</b>` : ""}</small></button></li>`;
    }).join("");
  }

  // ---- khởi tạo
  async function init(map, helpers) {
    S.map = map; S.h = helpers;
    if (!$("lt-card")) return;
    const cd = caiDat(); $("lt-cach").value = String(cd.cach); $("lt-acc").value = String(cd.acc);
    try {
      map.addSource("lt", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addSource("lt-dang", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "lt-nen", type: "fill", source: "lt", filter: ["==", "$type", "Polygon"], paint: { "fill-color": "#7048e8", "fill-opacity": 0.15 } });
      map.addLayer({ id: "lt-duong", type: "line", source: "lt", filter: ["==", "$type", "LineString"], layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#7048e8", "line-width": ["case", ["==", ["get", "mo"], 1], 4.5, 3], "line-opacity": 0.9 } });
      map.addLayer({ id: "lt-dang-nen", type: "fill", source: "lt-dang", filter: ["==", ["get", "k"], "vung"], paint: { "fill-color": "#e03131", "fill-opacity": 0.12 } });
      map.addLayer({ id: "lt-dang-duong", type: "line", source: "lt-dang", filter: ["==", ["get", "k"], "duong"], layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#e03131", "line-width": 4 } });
      map.addLayer({ id: "lt-dang-dau", type: "circle", source: "lt-dang", filter: ["==", ["get", "k"], "dau"],
        paint: { "circle-radius": 6, "circle-color": "#2f9e44", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
      map.addLayer({ id: "lt-dang-vt", type: "circle", source: "lt-dang", filter: ["==", ["get", "k"], "vt"],
        paint: { "circle-radius": 8, "circle-color": "#1c7ed6", "circle-stroke-color": "#fff", "circle-stroke-width": 3 } });
      map.on("click", "lt-duong", (ev) => {
        if (VN.dangGhim || VN.dangVe) return;
        const f = ev.features && ev.features[0]; if (f) setTimeout(() => moO(f.properties.id, false), 0);
      });
      map.on("mouseenter", "lt-duong", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "lt-duong", () => { map.getCanvas().style.cursor = ""; });
      // nút ● trên bản đồ: bắt đầu ghi nhanh (điện thoại: bản đồ ở trên)
      class NutGhi {
        onAdd() {
          const d = document.createElement("div");
          d.className = "maplibregl-ctrl maplibregl-ctrl-group lt-ctl";
          d.innerHTML = `<button type="button" title="Ghi lộ trình (tracklog) bằng GPS" aria-label="Ghi lộ trình">` +
            `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="2.5 3" d="M4 19c3-1 4-5 7-6s5 2 9-3"/><circle cx="4" cy="19" r="2.2" fill="currentColor"/><circle cx="19.5" cy="9.5" r="3.2" fill="#e03131"/></svg></button>`;
          d.querySelector("button").addEventListener("click", batDau);
          return d;
        }
        onRemove() {}
      }
      map.addControl(new NutGhi(), "top-right");
    } catch (_) { S.khongBD = true; }

    $("lt-batdau").addEventListener("click", batDau);
    if ($("lt-nhap")) {
      $("lt-nhap").addEventListener("click", () => $("lt-tep").click());
      $("lt-tep").addEventListener("change", () => { const fs = Array.from($("lt-tep").files || []); $("lt-tep").value = ""; if (fs.length) nhapTep(fs); });
    }
    $("lt-cach").addEventListener("change", () => helpers.store.set("ltCach", $("lt-cach").value));
    $("lt-acc").addEventListener("change", () => { helpers.store.set("ltAcc", $("lt-acc").value); capNhatThanh(); });
    $("lt-dung").addEventListener("click", () => { if (S.ghi && S.ghi.batLuc) tamDung(); else tiepTuc(); });
    $("lt-xong").addEventListener("click", ketThuc);
    $("lt-huy").addEventListener("click", huyGhi);
    $("lt-theo").addEventListener("click", () => { S.theo = true; const g = S.ghi; if (g && g.viTri) theoToi(g.viTri, true); capNhatThanh(); });
    if (!S.khongBD) S.map.on("dragstart", () => { if (S.ghi && S.ghi.batLuc && S.theo) { S.theo = false; capNhatThanh(); } });
    $("lt-ds").addEventListener("change", (ev) => {
      const li = ev.target.closest("[data-lt-id]"); if (!li || !ev.target.matches("[data-lt-bat]")) return;
      const lt = tim(li.dataset.ltId); if (!lt) return;
      lt.an = !ev.target.checked; ghiLt(lt); veLt(); veDs();
    });
    $("lt-ds").addEventListener("click", (ev) => {
      const li = ev.target.closest("[data-lt-id]"); if (!li || !ev.target.closest("[data-lt-mo]")) return;
      moO(li.dataset.ltId, true);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") { S.anLuc = Date.now(); if (S.ghi) luuDang(); return; }
      if (S.ghi && S.ghi.batLuc) { giuManHinh(); if (S.anLuc && Date.now() - S.anLuc > 30000 && S.ghi.pts.length) S.ghi.ngat = true; }
    });
    root.addEventListener("pagehide", () => { if (S.ghi) luuDang(); });
    // đổi kinh tuyến trục → diện tích VN-2000 đổi theo
    const lon0 = $("lon0"); if (lon0) lon0.addEventListener("input", () => { veDs(); if (S.popup && tim(S.mo)) S.popup.setDOMContent(noiDung(tim(S.mo))); });

    try { S.db = await moDb(); S.ds = (await lam("readonly", (s) => s.getAll())) || []; }
    catch (_) { S.db = null; }
    veDs(); veLt();
    // lộ trình đang ghi dở (tải lại trang, trình duyệt bị đóng): khôi phục ở trạng thái tạm dừng
    try {
      const cu = JSON.parse(localStorage.getItem(KHOA_DANG) || "null");
      if (cu && Array.isArray(cu.pts)) {
        S.ghi = { ten: cu.ten, bd: cu.bd, pts: cu.pts, tg: cu.tg || 0, batLuc: null, bo: cu.bo || 0, viTri: null, loi: "", ngat: cu.pts.length > 0, watch: null };
        hienThanh(); veDang();
        helpers.toast(`Có lộ trình đang ghi dở (${cu.pts.length} điểm) — bấm ▶ Tiếp tục hoặc ⏹ Kết thúc`);
      }
    } catch (_) { /* bỏ qua */ }
  }
  Object.assign(VN, { loTrinhInit: init, loTrinhDs: () => S.ds, loTrinhDangGhi: () => S.ghi });
})(typeof window !== "undefined" ? window : globalThis);
