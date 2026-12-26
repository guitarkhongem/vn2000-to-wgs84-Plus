/*
 * Thửa đất của tôi — chế độ ẩn, chỉ chủ ứng dụng thấy (cùng cờ quản trị với Thống kê: mở trang 1 lần bằng
 * ?thongke hoặc ?thuadat trên máy đó; thoát chế độ quản trị trong hộp Thống kê).
 *
 * Giao diện: nút "Thửa đất" trong khung "Lớp bản đồ" (chỉ máy đã bật chế độ quản trị thấy) — bấm lần đầu tự đăng nhập
 * Google và tải, sau đó bật / tắt chấm thửa; ô nhỏ dưới nút: số thửa, giờ cập nhật, ⟳ cập nhật, tìm kiếm.
 * Tìm kiếm lọc như AppSheet: bản đồ chỉ hiện các thửa khớp, ẩn thửa khác, tự phóng vừa khít; "✕ Bỏ lọc" hiện lại tất cả.
 * Bảng tính gắn sẵn trong thuadat-config.js (VN_THUADAT_BANG; bảng để chế độ "Bị hạn chế" nên lộ link cũng không đọc được).
 *
 * Đọc dữ liệu AppSheet nằm trong Google Sheets bằng chính tài khoản Google của người dùng
 * (Google Identity Services, quyền CHỈ ĐỌC spreadsheets.readonly; mã khách OAuth ở thuadat-config.js — mã này công khai,
 * không phải bí mật). Mỗi bảng (tab) có cột toạ độ dạng "vĩ độ, kinh độ" (kiểu LatLong của AppSheet) hoặc 2 cột
 * vĩ độ / kinh độ → chấm vị trí thửa lên bản đồ (gom cụm khi thu nhỏ), bấm xem toàn bộ thông tin dòng đó;
 * sau mỗi lần chuyển toạ độ gợi ý các thửa trong dữ liệu ở gần (app.js gọi VN.thuaDatRows).
 *
 * Chỉ đường: nút 🚗 trong ô thông tin thửa mở Google Maps dẫn đường tới vị trí thửa (như AppSheet); nút 🔗 Chia sẻ gửi vị trí
 * thửa kèm link Google Maps chỉ đường (VN.chiaSeViTri ở app.js — bảng chia sẻ của máy: Zalo, tin nhắn…).
 * Thêm mới: nút "＋ Thêm thửa mới" (ô dưới nút Thửa đất, trong "Thửa đất gần đây", và trong ô của từng điểm vừa chuyển — cạnh
 * "Vòng tròn bán kính", app.js gọi VN.thuaDatThem([lat, lon])) → hiện GHIM vàng như Google Earth: kéo ghim / chạm bản đồ /
 * "Vị trí của tôi", thanh dưới bản đồ báo toạ độ WGS84 + VN-2000 (thuật toán của ứng dụng) → "Chốt vị trí" → form
 * theo đúng các cột của bảng → thêm 1 dòng cuối Google Sheets (ID tự cấp, cột công thức tự tính).
 * Sửa / bổ sung: nút ✏️ trong ô thông tin thửa → hộp sửa mọi cột (ô có công thức bị khoá) → ghi thẳng vào Google Sheets
 * (xin thêm quyền "spreadsheets" khi bấm Lưu lần đầu; tìm lại dòng theo cột ID; không ghi đè ô vừa bị sửa trên AppSheet).
 *
 * Dữ liệu chỉ đi giữa trình duyệt và Google, không qua máy chủ nào khác, không nằm trong mã nguồn. Lưu tạm trên
 * máy đang dùng (IndexedDB "vn_thuadat") để lần sau mở nhanh / không cần mạng; nút "Xoá khỏi máy" xoá hẳn.
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  const SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";
  const SCOPE_GHI = "https://www.googleapis.com/auth/spreadsheets";   // chỉ xin khi bấm "Lưu" lần đầu (sửa thông tin thửa)
  // an: ẩn riêng dữ liệu Google Sheets (chấm, cụm, danh sách gần đây, tìm) — hình thửa / bảng Excel vẫn hiện theo nút Thửa đất
  const S = { map: null, h: null, bang: [], diem: [], luc: 0, token: null, het: 0, ghi: false, popup: null, so: new Map(), rows: [], hien: true, an: false, bk: 300, dang: "" };
  const coGs = () => S.hien && !S.an && S.diem.length > 0;   // đang hiện dữ liệu Google Sheets trên bản đồ
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem("vn_td_" + k); return v == null ? d : v; } catch (_) { return d; } },
    set: (k, v) => { try { if (v == null) localStorage.removeItem("vn_td_" + k); else localStorage.setItem("vn_td_" + k, v); } catch (_) { /* bỏ qua */ } },
  };
  const laQuanTri = () => { try { return localStorage.getItem("vn_tk_admin") === "1"; } catch (_) { return false; } };
  const maKhach = () => String(root.VN_GOOGLE_CLIENT_ID || "").trim();
  const $ = (id) => document.getElementById(id);
  const boDau = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

  // ======================================================================= đọc toạ độ, nhận cột
  // "16.7258, 106.7212" (LatLong của AppSheet), "16,7258; 106,7212", link Google Maps ?q=…/@lat,lng; tự đảo nếu ghi kinh độ trước
  function docLatLon(s) {
    s = String(s == null ? "" : s).trim();
    if (!s) return null;
    let m = /[?&](?:q|ll|query|center)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/.exec(s) || /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(s)
      || /^\(?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*\)?$/.exec(s);
    if (!m) { const n = /^\(?\s*(-?\d+(?:,\d+)?)\s*[;\s]\s*(-?\d+(?:,\d+)?)\s*\)?$/.exec(s); if (n) m = [n[0], n[1].replace(",", "."), n[2].replace(",", ".")]; }
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2]);
    if (a >= 8 && a <= 24 && b >= 102 && b <= 110) return [a, b];
    if (b >= 8 && b <= 24 && a >= 102 && a <= 110) return [b, a];
    return null;
  }
  const soThuc = (s) => { const t = String(s == null ? "" : s).trim().replace(/\s/g, ""); const v = Number(/^-?\d+,\d+$/.test(t) ? t.replace(",", ".") : t); return t && isFinite(v) ? v : NaN; };
  // vai trò cột theo tên cột (bỏ dấu, chữ thường)
  const VAI = {
    ten: /^(ho (va )?ten|ho ten|ten chu|chu su dung|nguoi su dung|ten nguoi su dung|chu ho|ten)\b/,
    toThua: /so to.*so thua|^to\W+thua$/,
    to: /^(so )?to( ban do)?( so)?$|^so to ban do$|^so to$/,
    thua: /^(so )?thua( dat)?( so)?$|^so thua$/,
    loai: /loai dat|muc dich/,
    dt: /dien tich/,
    id: /^(id|ma|ma ho so|stt)$/,
    xa: /^(xa|ten xa|xa phuong|phuong xa|don vi hanh chinh)$/,
  };
  // values: mảng dòng (dòng 1 = tên cột) → { header, rows, cot } hoặc null nếu bảng không có toạ độ
  function phanTich(values) {
    if (!values || values.length < 2) return null;
    const header = values[0].map((h, j) => String(h == null || h === "" ? `Cột ${j + 1}` : h).trim());
    const rows = values.slice(1).map((r) => r || []);        // giữ cả dòng trống để số dòng khớp bảng tính
    if (!rows.some((r) => r.some((v) => String(v == null ? "" : v).trim() !== ""))) return null;
    const nCot = Math.max(header.length, ...rows.slice(0, 200).map((r) => r.length));
    let tot = -1, totDem = 0;
    for (let j = 0; j < nCot; j++) {
      let dem = 0, co = 0;
      for (const r of rows) { const v = r[j]; if (v == null || String(v).trim() === "") continue; co++; if (docLatLon(v)) dem++; }
      if (dem > totDem && dem >= Math.max(1, co * 0.2)) { tot = j; totDem = dem; }
    }
    const tenCot = header.map(boDau);
    const cot = { ll: tot, lat: -1, lon: -1 };
    if (tot < 0) {
      cot.lat = tenCot.findIndex((t) => /^(vi do|lat|latitude|y wgs84)$/.test(t));
      cot.lon = tenCot.findIndex((t) => /^(kinh do|lon|lng|long|longitude|x wgs84)$/.test(t));
      if (cot.lat < 0 || cot.lon < 0) return null;
      if (!rows.some((r) => soThuc(r[cot.lat]) >= 8 && soThuc(r[cot.lat]) <= 24 && soThuc(r[cot.lon]) >= 102 && soThuc(r[cot.lon]) <= 110)) return null;
    }
    for (const [k, re] of Object.entries(VAI)) cot[k] = tenCot.findIndex((t, j) => j !== cot.ll && re.test(t));
    return { header, rows, cot };
  }
  function viTri(b, r) {
    const c = b.cot;
    if (c.ll >= 0) return docLatLon(r[c.ll]);
    const la = soThuc(r[c.lat]), lo = soThuc(r[c.lon]);
    return la >= 8 && la <= 24 && lo >= 102 && lo <= 110 ? [la, lo] : null;
  }
  const o = (r, j) => (j >= 0 && r[j] != null ? String(r[j]).trim() : "");
  // tờ / thửa / xã của một chấm (cột Tờ + Thửa, hoặc cột gộp "Số tờ, số thửa": "Tờ 12 thửa 34", "12/34")
  function toThuaDiem(d) {
    const b = S.bang[d.b], r = b.rows[d.r], c = b.cot;
    let to = o(r, c.to), thua = o(r, c.thua);
    if ((!to || !thua) && c.toThua >= 0) {
      const s = boDau(o(r, c.toThua)), mt = /to\D*?(\d+)/.exec(s), mh = /thua\D*?(\d+)/.exec(s), m = /^(\d+)\s*\/\s*(\d+)$/.exec(s.trim());
      if (mt && mh) { to = mt[1]; thua = mh[1]; } else if (m) { to = m[1]; thua = m[2]; }
    }
    return { to, thua, xa: o(r, c.xa) };
  }
  // hồ sơ Trợ lý hồ sơ khớp chấm này (mã xã + tờ + thửa; docs/js/trolyhoso.js) — nhớ trên chấm, xoá khi Trợ lý / hình thửa đổi
  const tlDiem = (d) => { if (d.tl === undefined) d.tl = VN.tlChoDiem ? VN.tlChoDiem(toThuaDiem(d), d.lat, d.lon) : null; return d.tl; };
  function tieuDe(d) {
    const b = S.bang[d.b], r = b.rows[d.r], c = b.cot;
    const ten0 = o(r, c.ten) || o(r, c.id) || "(không có tên)", tl = tlDiem(d);
    const ten = tl && tl[0].chu ? tl[0].chu : ten0;     // tên chủ trong Trợ lý hồ sơ được ưu tiên (cập nhật sau cùng)
    const tt = o(r, c.toThua) || [o(r, c.to) && `Tờ ${o(r, c.to)}`, o(r, c.thua) && `thửa ${o(r, c.thua)}`].filter(Boolean).join(", ");
    const phu = [tt, o(r, c.loai), o(r, c.dt) && `${o(r, c.dt)} m²`].filter(Boolean).join(" · ");
    return { ten, phu, tl, ten0 };
  }
  function lapDiem() {
    S.diem = [];
    S.bang.forEach((b, bi) => b.rows.forEach((r, ri) => { const p = viTri(b, r); if (p) S.diem.push({ b: bi, r: ri, lat: p[0], lon: p[1], tim: null }); }));
  }

  // ======================================================================= Google: đăng nhập + đọc bảng tính
  let gisHua = null;
  function napGis() {
    if (root.google && root.google.accounts && root.google.accounts.oauth2) return Promise.resolve();
    if (gisHua) return gisHua;
    gisHua = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = () => res(); s.onerror = () => { gisHua = null; rej(new Error("Không tải được thư viện đăng nhập Google (cần mạng)")); };
      document.head.appendChild(s);
    });
    return gisHua;
  }
  // ghi = true: xin thêm quyền sửa bảng tính (Google hỏi đồng ý 1 lần); mã có quyền sửa cũng dùng để đọc
  async function layToken(ghi) {
    if (S.token && Date.now() < S.het - 60000 && (!ghi || S.ghi)) return S.token;
    if (!maKhach()) throw new Error("Chưa cài mã đăng nhập Google (VN_GOOGLE_CLIENT_ID trong js/thuadat-config.js)");
    await napGis();
    return new Promise((res, rej) => {
      const tc = root.google.accounts.oauth2.initTokenClient({
        client_id: maKhach(), scope: ghi ? `${SCOPE} ${SCOPE_GHI}` : SCOPE, include_granted_scopes: true, hint: LS.get("email", "") || undefined,
        callback: (r) => {
          if (!r || r.error) { rej(new Error(r && (r.error_description || r.error) || "Đăng nhập Google lỗi")); return; }
          const co = String(r.scope || "").split(/\s+/);
          if (ghi && r.scope && !co.includes(SCOPE_GHI)) { rej(new Error("Chưa cho phép quyền sửa bảng tính — bấm Lưu lại và đánh dấu cho phép “xem, chỉnh sửa… bảng tính”")); return; }
          S.token = r.access_token; S.het = Date.now() + (Number(r.expires_in) || 3600) * 1000;
          S.ghi = co.includes(SCOPE_GHI) || (ghi && !r.scope); res(S.token);
        },
        error_callback: (e) => rej(new Error(e && e.type === "popup_closed" ? "Đã đóng cửa sổ đăng nhập Google"
          : e && e.type === "popup_failed_to_open" ? "Trình duyệt chặn cửa sổ đăng nhập — cho phép cửa sổ bật lên rồi bấm lại" : "Đăng nhập Google lỗi")),
      });
      tc.requestAccessToken({ prompt: "" });
    });
  }
  async function api(url, than) {
    const r = await fetch(url, than ? { method: "POST", headers: { Authorization: "Bearer " + S.token, "Content-Type": "application/json" }, body: JSON.stringify(than) }
      : { headers: { Authorization: "Bearer " + S.token } });
    if (r.status === 401) { S.token = null; S.ghi = false; throw new Error("Phiên đăng nhập Google đã hết — bấm lại"); }
    if (r.status === 403) throw new Error(than ? "Tài khoản Google này không có quyền sửa bảng tính (cần quyền Người chỉnh sửa)"
      : "Tài khoản Google này không có quyền xem bảng tính (hoặc dự án chưa bật Google Sheets API)");
    if (r.status === 404) throw new Error("Không tìm thấy bảng tính — kiểm tra lại link");
    if (!r.ok) throw new Error(`Google Sheets trả lỗi ${r.status}`);
    return r.json();
  }
  const maBang = (s) => { const m = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/.exec(s) || /^\s*([a-zA-Z0-9_-]{30,})\s*$/.exec(s); return m ? m[1] : null; };
  async function docBangTinh(id) {
    const m = await api(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=properties.title,sheets.properties(title,sheetType)`);
    const tabs = (m.sheets || []).map((s) => s.properties).filter((p) => !p.sheetType || p.sheetType === "GRID").map((p) => p.title);
    if (!tabs.length) return [];
    const q = tabs.map((t) => "ranges=" + encodeURIComponent(`'${t.replace(/'/g, "''")}'`)).join("&");
    const v = await api(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values:batchGet?${q}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`);
    return (v.valueRanges || []).map((vr, i) => ({ id, nguon: (m.properties && m.properties.title) || id, bang: tabs[i], values: vr.values || [] }));
  }

  // ======================================================================= lưu tạm trên máy (IndexedDB)
  function moDb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("vn_thuadat", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function dbLam(che, fn) {
    const db = await moDb();
    try {
      return await new Promise((res, rej) => {
        const t = db.transaction("kv", che), q = fn(t.objectStore("kv"));
        t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
      });
    } finally { db.close(); }
  }
  const dbLuu = (v) => dbLam("readwrite", (s) => s.put(v, "dulieu"));
  const dbDoc = () => dbLam("readonly", (s) => s.get("dulieu"));
  const dbXoa = () => new Promise((res) => { const r = indexedDB.deleteDatabase("vn_thuadat"); r.onsuccess = r.onerror = r.onblocked = () => res(); });

  // ======================================================================= bản đồ
  function geojson() {
    return { type: "FeatureCollection", features: S.diem.map((d, i) => ({ type: "Feature", properties: { i }, geometry: { type: "Point", coordinates: [d.lon, d.lat] } })) };
  }
  function veLop() {
    const map = S.map; if (!map) return;
    const co = coGs();
    if (VN.hinhThuaHien) VN.hinhThuaHien(S.hien);       // hình thửa (docs/js/hinhthua.js) bật / tắt theo nút Thửa đất
    if (!co) {
      for (const id of ["td-diem", "td-cum"]) if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource("td")) map.removeSource("td");
      veLoc(); return;
    }
    if (map.getSource("td")) map.getSource("td").setData(geojson());
    else {
      map.addSource("td", { type: "geojson", data: geojson(), cluster: true, clusterRadius: 44, clusterMaxZoom: 16,
        attribution: "Thửa đất: dữ liệu AppSheet riêng của chủ ứng dụng (Google Sheets)" });
      map.addLayer({ id: "td-cum", type: "circle", source: "td", filter: ["has", "point_count"],
        paint: { "circle-color": "#c1121f", "circle-opacity": 0.88, "circle-stroke-color": "#fff", "circle-stroke-width": 2,
          "circle-radius": ["step", ["get", "point_count"], 13, 10, 16, 100, 20, 1000, 25] } });
      map.addLayer({ id: "td-diem", type: "circle", source: "td", filter: ["!", ["has", "point_count"]],
        paint: { "circle-color": "#e63946", "circle-stroke-color": "#fff", "circle-stroke-width": 1.5,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 4, 16, 6.5, 20, 9] } });
    }
    veLoc();                                             // đang tìm → chỉ hiện thửa khớp
  }
  // số trên mỗi cụm (bản đồ nền không có font chữ cho lớp symbol → dùng nhãn HTML cho các cụm đang thấy)
  function veSo() {
    const map = S.map, moi = new Map();
    if (map && map.getLayer && map.getLayer("td-cum")) {
      let fs = [];
      try { fs = map.queryRenderedFeatures({ layers: ["td-cum"] }); } catch (_) { fs = []; }
      for (const f of fs.slice(0, 400)) {
        const id = f.properties.cluster_id;
        if (moi.has(id)) continue;
        let mk = S.so.get(id);
        if (!mk) {
          const el = document.createElement("div"); el.className = "td-so";
          mk = new root.maplibregl.Marker({ element: el }).setLngLat(f.geometry.coordinates).addTo(map);
        } else mk.setLngLat(f.geometry.coordinates);
        mk.getElement().textContent = f.properties.point_count_abbreviated;
        moi.set(id, mk);
      }
    }
    for (const [id, mk] of S.so) if (!moi.has(id)) mk.remove();
    S.so = moi;
  }
  const lienKet = (v) => /^https?:\/\/\S+$/i.test(v) ? `<a href="${S.h.escapeHtml(v)}" target="_blank" rel="noopener">${S.h.escapeHtml(v.length > 48 ? v.slice(0, 45) + "…" : v)}</a>` : S.h.escapeHtml(v);
  // Google Maps URLs (developers.google.com/maps/documentation/urls): mở ứng dụng Google Maps trên điện thoại, chỉ đường từ vị trí
  // hiện tại tới thửa (dir_action=navigate bắt đầu dẫn đường; không ghi travelmode để Google Maps chọn theo thói quen: xe máy, ô tô…)
  const chiDuong = (d) => `https://www.google.com/maps/dir/?api=1&destination=${d.lat.toFixed(7)},${d.lon.toFixed(7)}&dir_action=navigate`;
  function popupHtml(i) {
    const d = S.diem[i], b = S.bang[d.b], r = b.rows[d.r], e = S.h.escapeHtml, t = tieuDe(d);
    const dong = b.header.map((h, j) => [h, o(r, j)]).filter(([, v]) => v);
    return `<div class="td-pop"><b>${t.tl ? "👤 " : ""}${e(t.ten)}</b>${t.phu ? `<div class="muted">${e(t.phu)}</div>` : ""}` +
      `<table>${t.tl && VN.tlKhoi ? VN.tlKhoi(t.tl, [["AppSheet", t.ten0]]) : ""}${dong.map(([h, v]) => `<tr><th>${e(h)}</th><td>${lienKet(v)}</td></tr>`).join("")}</table>` +
      `<small class="muted">Nguồn: Google Sheets “${e(b.nguon)}” › ${e(b.bang)}, dòng ${d.r + 2} · đọc lúc ${e(gio(S.luc))}` +
      (t.tl && VN.tlNguon ? `. Tên chủ 👤: ${e(VN.tlNguon())} (ghép theo mã xã + tờ + thửa)` : "") + `</small>` +
      `<div class="td-pop-nut"><a href="${e(chiDuong(d))}" target="_blank" rel="noopener" title="Mở Google Maps chỉ đường từ vị trí hiện tại tới thửa này">🚗 Chỉ đường</a>` +
      (VN.chiaSeViTri ? `<button type="button" data-share="${i}" title="Gửi vị trí thửa (Zalo, tin nhắn…) — người nhận bấm là Google Maps chỉ đường">🔗 Chia sẻ</button>` : "") +
      `<button type="button" data-sua="${i}">✏️ Sửa / bổ sung</button></div></div>`;
  }
  function moThua(i, bay) {
    const d = S.diem[i]; if (!d || !S.map) return;
    if (bay) S.map.flyTo({ center: [d.lon, d.lat], zoom: Math.max(S.map.getZoom(), 18) });
    if (S.popup) S.popup.remove();
    S.popup = new root.maplibregl.Popup({ offset: 8, maxWidth: "360px" }).setLngLat([d.lon, d.lat]).setHTML(popupHtml(i)).addTo(S.map);
    const el = S.popup.getElement && S.popup.getElement();
    if (el) el.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-sua]"); if (b) moSua(Number(b.dataset.sua));
      const c = ev.target.closest("[data-share]");
      if (c && VN.chiaSeViTri) { const x = S.diem[Number(c.dataset.share)], t = tieuDe(x); VN.chiaSeViTri(`Thửa đất: ${t.ten}`, x.lat, x.lon, t.phu); }
    });
  }

  // ======================================================================= sửa / bổ sung thông tin (ghi thẳng vào Google Sheets)
  // An toàn: lấy dòng mới nhất trước khi sửa; tìm lại dòng theo cột ID nếu bảng đã thêm / xoá dòng; ô có công thức không cho sửa;
  // trước khi ghi kiểm tra ô cần sửa chưa bị ai đổi trên AppSheet trong lúc đang sửa; chỉ ghi các ô đã đổi.
  const cotChu = (j) => { let t = "", n = j + 1; while (n > 0) { const m = (n - 1) % 26; t = String.fromCharCode(65 + m) + t; n = Math.floor((n - 1) / 26); } return t; };
  const tenTab = (t) => `'${String(t).replace(/'/g, "''")}'`;
  const URL_GS = "https://sheets.googleapis.com/v4/spreadsheets/";
  async function docDong(b, so, nCot, che) {
    const rg = encodeURIComponent(`${tenTab(b.bang)}!A${so}:${cotChu(nCot - 1)}${so}`);
    const v = await api(`${URL_GS}${b.id}/values/${rg}?majorDimension=ROWS&valueRenderOption=${che}`);
    return (v.values && v.values[0]) || [];
  }
  const giong = (x, y, n) => { for (let j = 0; j < n; j++) if (o(x, j) !== o(y, j)) return false; return true; };
  // số dòng hiện tại trên bảng tính của bản ghi d (dòng có thể đã dịch nếu AppSheet thêm / xoá dòng phía trên)
  async function timDong(d) {
    const b = S.bang[d.b], r = b.rows[d.r], nCot = Math.max(b.header.length, r.length), idj = b.cot.id, id = o(r, idj);
    let so = d.r + 2, moi = await docDong(b, so, nCot, "FORMATTED_VALUE");
    if (idj >= 0 && id) {
      if (o(moi, idj) !== id) {
        const v = await api(`${URL_GS}${b.id}/values/${encodeURIComponent(`${tenTab(b.bang)}!${cotChu(idj)}:${cotChu(idj)}`)}?majorDimension=COLUMNS`);
        const cot = (v.values && v.values[0]) || [], k = cot.findIndex((x, i) => i > 0 && String(x).trim() === id);
        if (k < 0) throw new Error(`Không thấy thửa ID ${id} trên bảng tính nữa (có thể đã bị xoá) — bấm ⟳ để cập nhật`);
        so = k + 1; moi = await docDong(b, so, nCot, "FORMATTED_VALUE");
      }
    } else if (!giong(moi, r, nCot)) throw new Error("Dòng này trên Google Sheets đã thay đổi — bấm ⟳ cập nhật rồi sửa lại");
    return { so, moi, nCot };
  }
  const SUA = { che: "sua", i: -1, d: null, so: 0, moi: null, nCot: 0, cong: [], bi: -1, vt: null };
  async function moSua(i) {
    const d = S.diem[i]; if (!d) return;
    const b = S.bang[d.b], dlg = $("td-dlg"), form = $("td-dlg-form"), tt = $("td-dlg-tt"), luu = $("td-dlg-luu"), e = S.h.escapeHtml;
    Object.assign(SUA, { che: "sua", i, d, so: 0, moi: null });
    $("td-dlg-tieude").textContent = `Sửa thông tin — ${tieuDe(d).ten}`;
    form.innerHTML = ""; luu.disabled = true;
    tt.textContent = "Đang lấy dữ liệu mới nhất từ Google Sheets…";
    if (!dlg.open) dlg.showModal();
    try {
      await layToken();
      const { so, moi, nCot } = await timDong(d);
      const cong = await docDong(b, so, nCot, "FORMULA");
      const cuDoi = !giong(moi, b.rows[d.r], nCot);
      Object.assign(SUA, { so, moi, nCot, cong: cong.map((v) => typeof v === "string" && v.startsWith("=")) });
      const ll = b.cot.ll;
      form.innerHTML = Array.from({ length: Math.max(nCot, b.header.length) }, (_, j) => {
        const h = b.header[j] || `Cột ${cotChu(j)}`, v = o(moi, j), laId = j === b.cot.id, khoa = SUA.cong[j] || laId, dai = v.length > 60;
        const o2 = `id="td-o-${j}" data-j="${j}" ${khoa ? "disabled" : ""} value="${e(v)}"`;
        return `<label for="td-o-${j}" title="Cột ${cotChu(j)}">${e(h)}</label>` +
          (dai && !khoa ? `<textarea id="td-o-${j}" data-j="${j}" rows="3">${e(v)}</textarea>` : `<input type="text" ${o2}>`) +
          (laId ? `<small class="td-goi">Mã dòng (khoá của AppSheet) — không sửa</small>` : khoa ? `<small class="td-goi">Ô có công thức — sửa trong Google Sheets</small>` : j === ll ? `<small class="td-goi">Vĩ độ, kinh độ (WGS84) — vd 16.6124, 106.5925</small>` : "");
      }).join("");
      tt.innerHTML = `Google Sheets “${e(b.nguon)}” › ${e(b.bang)}, dòng ${so}${so !== d.r + 2 ? " (dòng đã dịch so với lúc tải)" : ""}.` +
        (cuDoi ? " <b>Dữ liệu vừa được cập nhật theo bản mới nhất trên Google Sheets.</b>" : "") + " Chỉ những ô anh đổi mới được ghi.";
      luu.disabled = false;
    } catch (err) { tt.textContent = err && err.message ? err.message : String(err); }
  }
  async function luuSua() {
    const { d } = SUA; if (!d || !SUA.moi) return;
    const b = S.bang[d.b], tt = $("td-dlg-tt"), luu = $("td-dlg-luu");
    const doi = [...$("td-dlg-form").querySelectorAll("[data-j]:not([disabled])")]
      .map((el) => [Number(el.dataset.j), el.value.trim()]).filter(([j, v]) => v !== o(SUA.moi, j));
    if (!doi.length) { $("td-dlg").close(); S.h.toast("Không có gì thay đổi"); return; }
    if (b.cot.ll >= 0) { const m = doi.find(([j]) => j === b.cot.ll); if (m && m[1] && !docLatLon(m[1])) { tt.textContent = "Toạ độ không đúng dạng “vĩ độ, kinh độ” (trong Việt Nam) — sửa lại rồi lưu."; return; } }
    luu.disabled = true;
    try {
      tt.textContent = "Đang xin quyền sửa bảng tính…";
      await layToken(true);
      tt.textContent = "Đang kiểm tra dòng trên Google Sheets…";
      const hienTai = await docDong(b, SUA.so, SUA.nCot, "FORMATTED_VALUE");
      if (b.cot.id >= 0 && o(hienTai, b.cot.id) !== o(SUA.moi, b.cot.id)) throw new Error("Dòng trên bảng tính vừa bị dịch — đóng hộp sửa, bấm ✏️ lại");
      const vuaDoi = doi.filter(([j]) => o(hienTai, j) !== o(SUA.moi, j));
      if (vuaDoi.length) throw new Error(`Ô “${vuaDoi.map(([j]) => b.header[j] || cotChu(j)).join("”, “")}” vừa được sửa trên AppSheet — đóng hộp sửa, bấm ✏️ để lấy bản mới rồi sửa lại`);
      tt.textContent = "Đang lưu vào Google Sheets…";
      // giá trị bắt đầu bằng = + - @ sẽ thành công thức → thêm ' để giữ nguyên là chữ (trừ số âm)
      const giuChu = (v) => (/^[=+@]/.test(v) || (/^-/.test(v) && !/^-\d+([.,]\d+)?$/.test(v)) ? "'" + v : v);
      await api(`${URL_GS}${b.id}/values:batchUpdate`, { valueInputOption: "USER_ENTERED",
        data: doi.map(([j, v]) => ({ range: `${tenTab(b.bang)}!${cotChu(j)}${SUA.so}`, values: [[giuChu(v)]] })) });
      const moi = await docDong(b, SUA.so, SUA.nCot, "FORMATTED_VALUE");
      b.rows[d.r] = moi;
      const i = SUA.i, p = viTri(b, moi);
      if (p) { d.lat = p[0]; d.lon = p[1]; }
      d.tim = null;
      veLop(); capNhatGan(S.rows);
      try { await dbLuu({ bang: S.bang, luc: S.luc }); } catch (_) { /* bỏ qua */ }
      $("td-dlg").close();
      moThua(i, !!p);
      S.h.toast(`Đã lưu ${doi.length} ô vào Google Sheets — AppSheet thấy sau khi đồng bộ`, 5000);
    } catch (err) { tt.textContent = err && err.message ? err.message : String(err); luu.disabled = false; }
  }
  const gio = (t) => t ? new Date(t).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "";
  // gọn: trong ngày chỉ giờ, ngày khác thêm ngày/tháng
  const gioNgan = (t) => { if (!t) return ""; const d = new Date(t), h = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    return d.toDateString() === new Date().toDateString() ? h : `${h} ${d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })}`; };

  // ======================================================================= gợi ý thửa gần các điểm vừa chuyển
  function capNhatGan(rows) {
    S.rows = rows || [];
    const box = $("td-gan"); if (!box) return;
    const xem = VN.diemTrongKhung ? VN.diemTrongKhung() : S.rows;   // chỉ các điểm trong khung bản đồ đang xem
    const ht = laQuanTri() && VN.hinhThuaGan ? VN.hinhThuaGan(xem) : "";   // điểm nằm trong thửa nào (hình thửa VBDLIS)
    const gs = S.diem.length > 0 && !S.an;                 // dữ liệu Google Sheets đang ẩn → chỉ còn phần hình thửa
    if (!laQuanTri() || (!gs && !ht) || !S.rows.length || !xem.length) { box.hidden = true; return; }
    if (!gs) { box.innerHTML = ht; box.hidden = false; return; }
    const pts = xem.map((r) => [r.lat, r.lon]);
    if (pts.length >= 3 && xem.length === S.rows.length) pts.push([pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]);
    const k = Math.cos((pts[0][0] * Math.PI) / 180) * 111320, R = S.bk, gan = [];
    S.diem.forEach((d, i) => {
      let m = Infinity;
      for (const p of pts) { const dx = (d.lon - p[1]) * k, dy = (d.lat - p[0]) * 110574; const v = dx * dx + dy * dy; if (v < m) m = v; }
      m = Math.sqrt(m);
      if (m <= R) gan.push([m, i]);
    });
    gan.sort((a, b) => a[0] - b[0]);
    const e = S.h.escapeHtml;
    const chon = [100, 300, 500, 1000].map((v) => `<option value="${v}"${v === R ? " selected" : ""}>${v < 1000 ? v + " m" : "1 km"}</option>`).join("");
    let html = ht + `<div class="td-dau"><strong>Thửa đất gần đây</strong><label>trong <select data-bk>${chon}</select></label></div>`;
    if (gan.length) {
      html += `<ul class="gd-list td-list">${gan.slice(0, 8).map(([m, i]) => { const t = tieuDe(S.diem[i]);
        return `<li data-i="${i}"><span class="sw td-sw"></span><div><b>${e(t.ten)}</b> <small class="muted">· ${S.h.fmt(m, 0)} m</small>${t.phu ? `<div class="muted">${e(t.phu)}</div>` : ""}</div></li>`; }).join("")}</ul>`;
      if (gan.length > 8) html += `<small class="muted">và ${gan.length - 8} thửa khác.</small>`;
    } else html += `<div class="muted">Không có thửa nào trong phạm vi này.</div>`;
    html += `<button type="button" class="td-them-day" data-them>＋ Thêm thửa mới tại vị trí này</button>`;
    html += `<small class="muted td-chu">Theo vị trí ghim trong dữ liệu (${e(nguonNgan())}, cập nhật ${e(gioNgan(S.luc))}), không phải ranh thửa.</small>`;
    box.innerHTML = html; box.hidden = false;
  }

  // ======================================================================= tìm trong dữ liệu
  // Lọc như AppSheet: khi ô tìm có chữ, bản đồ CHỈ hiện các thửa khớp (lớp td-loc, không gom cụm), ẩn mọi thửa khác
  // (td-cum, td-diem, số trên cụm) và tự thu / phóng bản đồ vừa khít các thửa tìm được (1 thửa → bay tới + mở thông tin).
  // Xoá chữ trong ô hoặc bấm "✕ Bỏ lọc" → hiện lại toàn bộ.
  const LOC = { ds: null, khoa: "" };
  const SO_DS = 50;                                      // số dòng tối đa trong danh sách (bản đồ vẫn hiện đủ mọi thửa khớp)
  function veLoc() {
    const map = S.map; if (!map || !map.getLayer) return;
    const co = coGs() && !!LOC.ds;
    for (const id of ["td-diem", "td-cum"]) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", co ? "none" : "visible");
    if (!co) {
      if (map.getLayer("td-loc")) map.removeLayer("td-loc");
      if (map.getSource("td-loc")) map.removeSource("td-loc");
      veSo(); return;
    }
    const data = { type: "FeatureCollection", features: LOC.ds.map((i) => ({ type: "Feature", properties: { i },
      geometry: { type: "Point", coordinates: [S.diem[i].lon, S.diem[i].lat] } })) };
    if (map.getSource("td-loc")) map.getSource("td-loc").setData(data);
    else {
      map.addSource("td-loc", { type: "geojson", data, attribution: "Thửa đất: dữ liệu AppSheet riêng của chủ ứng dụng (Google Sheets)" });
      map.addLayer({ id: "td-loc", type: "circle", source: "td-loc",
        paint: { "circle-color": "#e63946", "circle-stroke-color": "#fff", "circle-stroke-width": 2.5,
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 6, 16, 8, 20, 11] } });
    }
    veSo();                                              // td-cum đang ẩn → gỡ các số trên cụm
  }
  function khitBanDo(ds) {
    if (!S.map || !ds.length) return;
    if (ds.length === 1) { moThua(ds[0], true); return; }
    let w = 180, s = 90, e = -180, n = -90;
    for (const i of ds) { const d = S.diem[i]; w = Math.min(w, d.lon); e = Math.max(e, d.lon); s = Math.min(s, d.lat); n = Math.max(n, d.lat); }
    S.map.fitBounds([[w, s], [e, n]], { padding: 60, maxZoom: 17, duration: 800 });
  }
  // khung "Kết quả tìm thửa" ngay dưới thanh tìm ở đầu bản đồ (#td-thanh): hiện khi có kết quả tìm (#td-kq) hoặc kết quả
  // lọc tờ / thửa (#ht-lt-kq); có nút thu gọn để thấy bản đồ — kết quả mới thì tự mở lại
  function thuKq(thu) {
    const the = $("td-kq-the"), nut = $("td-kq-thu"); if (!the) return;
    the.classList.toggle("thu", thu);
    if (nut) { nut.textContent = thu ? "▾ Mở danh sách" : "▴ Thu gọn"; nut.setAttribute("aria-expanded", String(!thu)); }
  }
  function theKq(cuon) {
    const the = $("td-kq-the"); if (!the) return;
    const truoc = the.hidden, lt = $("ht-lt-kq");
    the.hidden = $("td-kq").hidden && (!lt || lt.hidden);
    if (!the.hidden && (truoc || cuon)) thuKq(false);
  }
  const noiKq = () => "dưới ô tìm";
  // bay: được dời bản đồ khi kết quả đổi; ep: dời cả khi kết quả không đổi (bấm Enter)
  function timKiem(bay = true, ep = false) {
    const kq = $("td-kq"), tom = $("td-kq-tom"), q = boDau($("td-tim").value.trim());
    if (q.length < 2) {
      kq.innerHTML = ""; kq.hidden = true; if (tom) tom.hidden = true;
      if (LOC.ds) { LOC.ds = null; LOC.khoa = ""; veLoc(); }
      if (VN.hinhThuaTim) VN.hinhThuaTim("");
      theKq();
      return;
    }
    const tu = q.split(/\s+/).filter(Boolean), out = [];
    for (let i = 0; i < (S.an ? 0 : S.diem.length); i++) {      // dữ liệu Google Sheets đang ẩn → không tìm trong đó
      const d = S.diem[i];
      if (d.tim == null) {
        const b = S.bang[d.b], tl = tlDiem(d);
        d.tim = boDau(b.rows[d.r].join(" ") + (tl ? " " + tl.map((x) => `${x.chu} ${x.vo_chong} ${x.sbn}`).join(" ") : ""));
      }
      if (tu.every((t) => d.tim.includes(t))) out.push(i);
    }
    const khoa = out.join(","), doi = khoa !== LOC.khoa;
    LOC.ds = out; LOC.khoa = khoa;
    if (doi && S.popup) { S.popup.remove(); S.popup = null; }
    veLoc();
    if (bay && (doi || ep)) khitBanDo(out);
    const e = S.h.escapeHtml;
    kq.hidden = false;
    // hình thửa VBDLIS (docs/js/hinhthua.js): tô viền đỏ các thửa khớp; tự dời bản đồ khi dữ liệu AppSheet không có thửa nào khớp
    const ht = VN.hinhThuaTim ? VN.hinhThuaTim($("td-tim").value, bay && (doi || ep) && !out.length) : "";
    const dau = `<div class="td-kq-dau"><span>${out.length ? `Tìm thấy <b>${out.length.toLocaleString("vi-VN")}</b> thửa — bản đồ chỉ hiện các thửa này`
      : S.an && S.diem.length ? "Dữ liệu Google Sheets đang ẩn — bấm 🙈 để hiện lại và tìm trong đó"
      : ht ? "Dữ liệu AppSheet: không có thửa khớp" : "Không thấy thửa nào — bản đồ đang ẩn mọi thửa"}</span><button type="button" data-bo-loc title="Xoá tìm kiếm, hiện lại mọi thửa">✕ Bỏ lọc</button></div>`;
    kq.innerHTML = ((S.diem.length && !S.an) || !ht ? dau + (out.length ? `<ul class="td-list">${out.slice(0, SO_DS).map((i) => { const t = tieuDe(S.diem[i]);
      return `<li data-i="${i}"><b>${e(t.ten)}</b>${t.phu ? `<small>${e(t.phu)}</small>` : ""}</li>`; }).join("")}</ul>` : "") +
      (out.length > SO_DS ? `<small class="muted">và ${(out.length - SO_DS).toLocaleString("vi-VN")} thửa khác (có trên bản đồ) — gõ thêm để thu hẹp.</small>` : "") : "") + ht;
    if (tom) {
      const nHt = VN.hinhThuaSoLoc ? VN.hinhThuaSoLoc() : 0, phan = [];
      if (out.length) phan.push(`${out.length.toLocaleString("vi-VN")} thửa Google Sheets`);
      if (nHt) phan.push(`${nHt.toLocaleString("vi-VN")} hình thửa`);
      tom.textContent = phan.length ? `🔎 ${phan.join(" · ")} — danh sách ở khung ${noiKq()}` : (S.an && S.diem.length && !nHt ? "Dữ liệu Google Sheets đang ẩn" : "Không thấy thửa nào");
      tom.hidden = false;
    }
    theKq(bay && ep);
  }

  // ======================================================================= tải / hiện dữ liệu
  // bảng tính: gắn sẵn trong thuadat-config.js (VN_THUADAT_BANG); bản cũ còn link dán tay trong máy thì dùng thêm
  function dsBang() {
    const ch = [].concat(root.VN_THUADAT_BANG || []), cu = LS.get("link", "");
    return [...new Set(ch.concat(cu.split(/[\n\s]+/)).map(maBang).filter(Boolean))];
  }
  const nguonNgan = () => [...new Set(S.bang.map((b) => b.nguon))].join(", ") || "Google Sheets";
  function giaoDien() {
    const nut = $("td-toggle"), hop = $("td-hop");
    const bat = S.hien && (S.diem.length > 0 || (VN.hinhThuaSo ? VN.hinhThuaSo() : 0) > 0);
    nut.setAttribute("aria-pressed", bat ? "true" : "false");
    nut.classList.toggle("dang", S.dang);
    hop.hidden = !bat && !S.dang;
    const thanh = $("td-thanh"); if (thanh) thanh.hidden = hop.hidden;   // ô tìm tên, tờ / thửa ở đầu bản đồ
    const tt = $("td-tt"), an = $("td-an");
    if (S.dang) tt.textContent = S.dang;
    else if (S.diem.length) {
      tt.textContent = `${S.diem.length.toLocaleString("vi-VN")} thửa${S.an ? " (đang ẩn)" : ""} · cập nhật ${gioNgan(S.luc)}`;
      tt.title = `Nguồn: Google Sheets ${[...new Set(S.bang.map((b) => `“${b.nguon}” › ${b.bang}`))].join("; ")} (dữ liệu AppSheet)`;
    } else tt.textContent = "";
    tt.classList.toggle("td-tt-an", S.an && S.diem.length > 0);
    if (an) {
      an.hidden = !S.diem.length;
      an.textContent = S.an ? "🙈" : "👁";
      an.setAttribute("aria-pressed", S.an ? "true" : "false");
      an.title = S.an ? "Hiện lại các thửa từ Google Sheets (chấm đỏ, danh sách gần đây, tìm kiếm)"
        : "Ẩn các thửa từ Google Sheets (chấm đỏ, số cụm, danh sách gần đây) — hình thửa vẫn hiện";
    }
    $("td-capnhat").disabled = !!S.dang;
  }
  function apDung(dl) {
    S.bang = (dl && dl.bang) || []; S.luc = (dl && dl.luc) || 0;
    lapDiem(); veLop(); giaoDien(); capNhatGan(S.rows);
    if ($("td-tim").value) timKiem(false);
  }
  async function taiVe() {
    if (S.dang) return;
    const ids = dsBang();
    if (!ids.length) { S.h.toast("Chưa gắn bảng tính dữ liệu thửa đất (VN_THUADAT_BANG trong thuadat-config.js)"); return; }
    S.dang = "Đang đăng nhập Google…"; giaoDien();
    try {
      await layToken();
      const bang = [];
      for (const id of ids) {
        S.dang = "Đang đọc dữ liệu…"; giaoDien();
        for (const t of await docBangTinh(id)) { const p = phanTich(t.values); if (p) bang.push({ id: t.id, nguon: t.nguon, bang: t.bang, ...p }); }
      }
      if (!bang.length) throw new Error("Không thấy bảng nào có cột toạ độ (dạng “vĩ độ, kinh độ” hoặc 2 cột Vĩ độ / Kinh độ)");
      const dl = { bang, luc: Date.now() };
      S.dang = ""; S.hien = true; LS.set("hien", "1");
      apDung(dl);
      try { await dbLuu(dl); } catch (_) { /* không lưu được thì vẫn dùng trong phiên này */ }
      S.h.toast(`Đã cập nhật ${S.diem.length.toLocaleString("vi-VN")} thửa đất`);
    } catch (err) {
      S.dang = ""; giaoDien();
      S.h.toast(err && err.message ? err.message : String(err), 7000);
    }
  }

  // ======================================================================= thêm thửa mới (thêm 1 dòng cuối bảng)
  // Một lần ghi spreadsheets.batchUpdate (cả gói thành công hoặc không có gì): chèn 1 dòng sau dòng cuối (giữ định dạng),
  // chép công thức của dòng cuối xuống (cột tự tính theo công thức vẫn tự tính), rồi điền từng ô của form; ID tự cấp
  // (số lớn nhất + 1 nếu cột ID toàn số, không thì mã ngẫu nhiên 8 ký tự chưa có).
  const bangThem = () => S.bang.map((b, i) => [b, i]).filter(([b]) => b.cot.ll >= 0 || (b.cot.lat >= 0 && b.cot.lon >= 0));
  // vị trí gợi ý: tâm / điểm vừa chuyển toạ độ, không có thì giữa màn hình bản đồ
  function viTriGoiY() {
    if (S.rows.length) { const n = S.rows.length; return [S.rows.reduce((a, r) => a + r.lat, 0) / n, S.rows.reduce((a, r) => a + r.lon, 0) / n]; }
    const c = S.map.getCenter(); return [c.lat, c.lng];
  }
  // ghi toạ độ theo đúng kiểu đang có trong cột (dấu cách sau dấu phẩy, số chữ số thập phân)
  function vietLatLon(b, lat, lon) {
    const mau = b.rows.map((r) => o(r, b.cot.ll)).find((v) => docLatLon(v)) || "";
    const so = Math.min(12, Math.max(7, ((/\.(\d+)/.exec(mau) || [, ""])[1]).length || 9));
    return `${lat.toFixed(so)}${/,\s/.test(mau) ? ", " : ","}${lon.toFixed(so)}`;
  }
  function veFormThem() {
    const b = S.bang[SUA.bi], e = S.h.escapeHtml, [lat, lon] = SUA.vt, nCot = SUA.nCot;
    $("td-dlg-form").innerHTML = (bangThem().length > 1
      ? `<label for="td-them-bang">Thêm vào bảng</label><select id="td-them-bang">${bangThem().map(([x, i]) => `<option value="${i}"${i === SUA.bi ? " selected" : ""}>${e(x.nguon)} › ${e(x.bang)}</option>`).join("")}</select>` : "") +
      Array.from({ length: nCot }, (_, j) => {
        const h = b.header[j] || `Cột ${cotChu(j)}`, laId = j === b.cot.id, khoa = SUA.cong[j] || laId;
        const laVt = j === b.cot.ll || j === b.cot.lat || j === b.cot.lon;
        const v = j === b.cot.ll ? vietLatLon(b, lat, lon) : j === b.cot.lat ? lat.toFixed(9) : j === b.cot.lon ? lon.toFixed(9) : "";
        return `<label for="td-o-${j}" title="Cột ${cotChu(j)}">${e(h)}</label><input type="text" id="td-o-${j}" data-j="${j}" ${khoa ? "disabled" : ""}${laVt ? " readonly class=\"td-vt\"" : ""} value="${e(v)}"` +
          ` placeholder="${laId ? "tự cấp khi lưu" : khoa ? "tự tính theo công thức" : ""}">` +
          (laId ? `<small class="td-goi">Mã dòng tự cấp (số tiếp theo) để AppSheet nhận dòng mới</small>`
            : khoa ? `<small class="td-goi">Cột có công thức — tự tính như các dòng khác</small>`
            : laVt && j !== b.cot.lon ? `<small class="td-goi">📍 Vị trí đã chốt trên bản đồ · <button type="button" class="td-chon-lai" data-chon-lai>Chọn lại vị trí</button></small>` : "");
      }).join("");
  }
  async function chuanBiThem(bi) {
    const b = S.bang[bi], tt = $("td-dlg-tt"), luu = $("td-dlg-luu");
    Object.assign(SUA, { bi, cong: [], nCot: b.header.length });
    luu.disabled = true; $("td-dlg-form").innerHTML = "";
    tt.textContent = "Đang đọc cấu trúc bảng trên Google Sheets…";
    try {
      await layToken();
      const { cuoi, nCot } = await dongCuoi(b);
      const cong = cuoi > 1 ? await docDong(b, cuoi, nCot, "FORMULA") : [];
      SUA.nCot = nCot; SUA.cong = Array.from({ length: nCot }, (_, j) => typeof cong[j] === "string" && cong[j].startsWith("="));
      veFormThem();
      const e = S.h.escapeHtml;
      tt.innerHTML = `Thêm 1 dòng mới vào cuối Google Sheets “${e(b.nguon)}” › ${e(b.bang)} (sau dòng ${cuoi}). Điền các ô cần thiết rồi bấm Save.`;
      luu.disabled = false;
    } catch (err) { tt.textContent = err && err.message ? err.message : String(err); }
  }
  // dòng cuối có dữ liệu (theo cột ID / toạ độ / cột A) và số cột của bảng
  async function dongCuoi(b) {
    const cot = [...new Set([b.cot.id, b.cot.ll, b.cot.lat, 0].filter((j) => j >= 0))];
    const v = await api(`${URL_GS}${b.id}/values:batchGet?${cot.map((j) => "ranges=" + encodeURIComponent(`${tenTab(b.bang)}!${cotChu(j)}:${cotChu(j)}`)).join("&")}&majorDimension=COLUMNS`);
    const ds = (v.valueRanges || []).map((x) => (x.values && x.values[0]) || []);
    const hdr = await api(`${URL_GS}${b.id}/values/${encodeURIComponent(`${tenTab(b.bang)}!1:1`)}?majorDimension=ROWS`);
    const nCot = Math.max(b.header.length, ((hdr.values && hdr.values[0]) || []).length);
    return { cuoi: Math.max(1, ...ds.map((c) => c.length)), nCot, ds, cot };
  }
  // ---------- đặt ghim vị trí thửa mới (như ghim của Google Earth): kéo ghim / chạm bản đồ / vị trí của tôi → Chốt ----------
  const GHIM = { mk: null, nghe: null };
  const SVG_GHIM = `<svg width="40" height="54" viewBox="0 0 40 54" aria-hidden="true">
    <line x1="20" y1="22" x2="20" y2="53" stroke="#4a4f57" stroke-width="3" stroke-linecap="round"/>
    <circle cx="20" cy="13" r="11.5" fill="#fdd835" stroke="#8d6e00" stroke-width="1.6"/>
    <circle cx="16" cy="9" r="3.6" fill="#fff8b0"/></svg>`;
  function batDauGhim(vt) {
    if (!bangThem().length) { S.h.toast("Chưa có dữ liệu thửa đất — bấm nút Thửa đất để tải trước"); return; }
    if (S.popup) S.popup.remove();
    boGhim();
    const map = S.map, p = vt || viTriGoiY(), el = document.createElement("div");
    el.className = "td-pin"; el.innerHTML = SVG_GHIM; el.title = "Kéo để đặt vị trí thửa";
    GHIM.mk = new root.maplibregl.Marker({ element: el, anchor: "bottom", draggable: true }).setLngLat([p[1], p[0]]).addTo(map);
    GHIM.mk.on("drag", hienGhim); GHIM.mk.on("dragend", hienGhim);
    GHIM.nghe = (ev) => { GHIM.mk.setLngLat(ev.lngLat); hienGhim(); };
    map.on("click", GHIM.nghe);
    VN.dangGhim = true;                                   // app.js / giadat.js / lopfile.js không mở ô thông tin khi đang đặt ghim
    map.getCanvas().style.cursor = "crosshair";
    map.easeTo({ center: [p[1], p[0]], zoom: Math.max(map.getZoom(), 17) });
    $("td-ghim").hidden = false; hienGhim();
  }
  function hienGhim() {
    if (!GHIM.mk) return;
    const p = GHIM.mk.getLngLat(), e = S.h.escapeHtml;
    let vn = "";
    try {
      const l0 = S.h.getLon0 && S.h.getLon0();
      if (l0 != null) { const [x, y] = VN.wgs84ToVn2000(p.lat, p.lng, 0, l0); vn = `<br>VN-2000: X ${S.h.fmt(x, 3)} · Y ${S.h.fmt(y, 3)} <small>(KTT ${e(String(l0))}°)</small>`; }
    } catch (_) { vn = ""; }
    $("td-ghim-td").innerHTML = `${p.lat.toFixed(8)}, ${p.lng.toFixed(8)}${vn}`;
  }
  // bỏ chế độ đặt ghim; giu = giữ ghim trên bản đồ (đang mở form thêm thông tin)
  function boGhim(giu) {
    const map = S.map;
    if (GHIM.nghe) { map.off("click", GHIM.nghe); GHIM.nghe = null; }
    VN.dangGhim = false;
    if (map && map.getCanvas) map.getCanvas().style.cursor = "";
    $("td-ghim").hidden = true;
    if (!giu && GHIM.mk) { GHIM.mk.remove(); GHIM.mk = null; }
    if (giu && GHIM.mk) GHIM.mk.setDraggable(false);
  }
  function chotGhim() {
    if (!GHIM.mk) return;
    const p = GHIM.mk.getLngLat();
    boGhim(true);
    moThem([p.lat, p.lng]);
  }
  function viTriCuaToi() {
    if (!navigator.geolocation) { S.h.toast("Thiết bị không cho lấy vị trí"); return; }
    const nut = $("td-ghim-gps"); nut.disabled = true;
    navigator.geolocation.getCurrentPosition((pos) => {
      nut.disabled = false;
      if (!GHIM.mk) return;
      const c = [pos.coords.longitude, pos.coords.latitude];
      GHIM.mk.setLngLat(c); S.map.easeTo({ center: c, zoom: Math.max(S.map.getZoom(), 18) }); hienGhim();
      S.h.toast(`Đã đặt ghim theo vị trí của máy (sai số khoảng ±${Math.round(pos.coords.accuracy)} m)`);
    }, (err) => { nut.disabled = false; S.h.toast(err && err.code === 1 ? "Chưa cho phép lấy vị trí" : "Không lấy được vị trí"); },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 });
  }

  function moThem(vt) {
    const ds = bangThem();
    if (!ds.length) { S.h.toast("Chưa có dữ liệu thửa đất — bấm nút Thửa đất để tải trước"); return; }
    if (S.popup) S.popup.remove();
    const nhieu = ds.slice().sort((a, b) => b[0].rows.length - a[0].rows.length)[0][1];
    Object.assign(SUA, { che: "them", vt: vt || viTriGoiY(), d: null, moi: null });
    $("td-dlg-tieude").textContent = "Thêm thửa mới";
    if (!$("td-dlg").open) $("td-dlg").showModal();
    chuanBiThem(SUA.bi >= 0 && ds.some(([, i]) => i === SUA.bi) ? SUA.bi : nhieu);
  }
  async function luuThem() {
    const b = S.bang[SUA.bi], tt = $("td-dlg-tt"), luu = $("td-dlg-luu");
    const gt = new Map([...$("td-dlg-form").querySelectorAll("[data-j]:not([disabled])")].map((el) => [Number(el.dataset.j), el.value.trim()]));
    if (b.cot.ll >= 0 && !docLatLon(gt.get(b.cot.ll))) { tt.textContent = "Toạ độ không đúng dạng “vĩ độ, kinh độ” (trong Việt Nam) — sửa lại rồi bấm Save."; return; }
    if (b.cot.ll < 0 && !viTri(b, Object.assign([], { [b.cot.lat]: gt.get(b.cot.lat), [b.cot.lon]: gt.get(b.cot.lon) }))) { tt.textContent = "Vĩ độ / kinh độ không hợp lệ."; return; }
    luu.disabled = true;
    try {
      tt.textContent = "Đang xin quyền sửa bảng tính…";
      await layToken(true);
      tt.textContent = "Đang thêm dòng mới…";
      const m = await api(`${URL_GS}${b.id}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`);
      const tab = (m.sheets || []).map((x) => x.properties).find((p) => p.title === b.bang);
      if (!tab) throw new Error(`Không thấy tab “${b.bang}” trên bảng tính nữa`);
      const { cuoi, nCot, ds, cot } = await dongCuoi(b);
      // ID mới
      let idMoi = "";
      if (b.cot.id >= 0 && !SUA.cong[b.cot.id]) {
        const ids = (ds[cot.indexOf(b.cot.id)] || []).slice(1).map((x) => String(x).trim()).filter(Boolean);
        if (ids.length && ids.every((x) => /^\d+$/.test(x))) idMoi = String(Math.max(...ids.map(Number)) + 1);
        else { const co = new Set(ids); do { idMoi = Math.random().toString(16).slice(2, 10); } while (co.has(idMoi)); }
      }
      const sheetId = tab.sheetId, R = cuoi;                // dòng mới: chỉ số 0-based = cuoi (ngay sau dòng cuối)
      const cong = cuoi > 1 ? (await docDong(b, cuoi, nCot, "FORMULA")).map((v) => typeof v === "string" && v.startsWith("=")) : [];
      const giaTri = (v) => v === "" ? {} : /^-?\d+(\.\d+)?$/.test(v) && !/^0\d/.test(v) ? { userEnteredValue: { numberValue: Number(v) } } : { userEnteredValue: { stringValue: v } };
      const soDongLuoi = (tab.gridProperties && tab.gridProperties.rowCount) || 0;
      const req = [R < soDongLuoi ? { insertDimension: { range: { sheetId, dimension: "ROWS", startIndex: R, endIndex: R + 1 }, inheritFromBefore: R > 1 } }
        : { appendDimension: { sheetId, dimension: "ROWS", length: 1 } }];
      if (cong.some(Boolean)) req.push({ copyPaste: { source: { sheetId, startRowIndex: R - 1, endRowIndex: R, startColumnIndex: 0, endColumnIndex: nCot },
        destination: { sheetId, startRowIndex: R, endRowIndex: R + 1, startColumnIndex: 0, endColumnIndex: nCot }, pasteType: "PASTE_FORMULA" } });
      for (let j = 0; j < nCot; j++) {
        if (cong[j]) continue;                              // cột công thức: giữ công thức vừa chép xuống
        const v = j === b.cot.id ? idMoi : gt.has(j) ? gt.get(j) : "";
        req.push({ updateCells: { start: { sheetId, rowIndex: R, columnIndex: j }, rows: [{ values: [giaTri(v)] }], fields: "userEnteredValue" } });
      }
      await api(`${URL_GS}${b.id}:batchUpdate`, { requests: req });
      const moi = await docDong(b, R + 1, nCot, "FORMATTED_VALUE");
      while (b.rows.length < R - 1) b.rows.push([]);
      b.rows[R - 1] = moi;
      lapDiem(); veLop(); giaoDien(); capNhatGan(S.rows);
      try { await dbLuu({ bang: S.bang, luc: S.luc }); } catch (_) { /* bỏ qua */ }
      $("td-dlg").close();
      const i = S.diem.findIndex((x) => x.b === SUA.bi && x.r === R - 1);
      if (i >= 0) moThua(i, true);
      S.h.toast(`Đã thêm thửa mới${idMoi ? ` (ID ${idMoi})` : ""} vào dòng ${R + 1} — AppSheet thấy sau khi đồng bộ`, 6000);
    } catch (err) { tt.textContent = err && err.message ? err.message : String(err); luu.disabled = false; }
  }

  function init(map, helpers) {
    S.map = map; S.h = helpers;
    const q = new URLSearchParams(location.search);
    if (q.has("thuadat") || /thuadat/.test(location.hash)) { try { localStorage.setItem("vn_tk_admin", "1"); } catch (_) { /* bỏ qua */ } }
    const nut = $("td-toggle");
    if (!nut || !laQuanTri()) return;                    // người dùng thường: không hiện gì, không tải gì
    nut.hidden = false;
    S.hien = LS.get("hien", "1") === "1"; S.an = LS.get("an", "0") === "1"; S.bk = Number(LS.get("bk", "300")) || 300;
    nut.addEventListener("click", () => {
      if (S.dang) return;
      if (!S.diem.length && !(VN.hinhThuaSo && VN.hinhThuaSo())) { taiVe(); return; }   // chưa có dữ liệu trên máy: đăng nhập + tải
      S.hien = !S.hien; LS.set("hien", S.hien ? "1" : "0");
      veLop(); giaoDien();
    });
    $("td-capnhat").addEventListener("click", taiVe);
    $("td-an").addEventListener("click", () => {          // ẩn / hiện riêng dữ liệu Google Sheets, nhớ trên máy này
      S.an = !S.an; LS.set("an", S.an ? "1" : "0");
      if (S.an && S.popup) { S.popup.remove(); S.popup = null; }
      veLop(); giaoDien(); capNhatGan(S.rows);
      if ($("td-tim").value) timKiem(false);
    });
    $("td-dlg-luu").addEventListener("click", () => (SUA.che === "them" ? luuThem() : luuSua()));
    $("td-dlg-form").addEventListener("change", (ev) => { if (ev.target.id === "td-them-bang") chuanBiThem(Number(ev.target.value)); });
    $("td-them").addEventListener("click", () => batDauGhim());
    $("td-ghim-chot").addEventListener("click", chotGhim);
    $("td-ghim-huy").addEventListener("click", () => boGhim());
    $("td-ghim-gps").addEventListener("click", viTriCuaToi);
    $("td-dlg").addEventListener("close", () => { if (SUA.che === "them" && !GHIM.nghe) boGhim(); });
    $("td-dlg-form").addEventListener("click", (ev) => {
      if (!ev.target.closest("[data-chon-lai]")) return;
      const vt = SUA.vt; SUA.che = "";                    // đóng form (không xoá ghim ở sự kiện close) rồi đặt ghim lại
      $("td-dlg").close(); SUA.che = "them"; batDauGhim(vt);
    });
    $("td-dlg-huy").addEventListener("click", () => $("td-dlg").close());
    let hen = 0;
    $("td-tim").addEventListener("input", () => { clearTimeout(hen); hen = setTimeout(() => timKiem(), 300); });
    $("td-tim").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); clearTimeout(hen); timKiem(true, true); } });
    $("td-kq").addEventListener("click", (ev) => { if (ev.target.closest("[data-bo-loc]")) { $("td-tim").value = ""; timKiem(); } });
    $("td-kq-dong").addEventListener("click", () => { $("td-tim").value = ""; timKiem(); if (VN.hinhThuaBoLoc) VN.hinhThuaBoLoc(); theKq(); });
    if ($("td-kq-thu")) $("td-kq-thu").addEventListener("click", () => thuKq(!$("td-kq-the").classList.contains("thu")));
    $("td-xoa").addEventListener("click", async () => {
      await dbXoa(); S.token = null; S.hien = false; LS.set("hien", "0"); LS.set("link", null);
      $("td-tim").value = ""; timKiem(); apDung(null);
      S.h.toast("Đã xoá dữ liệu thửa đất khỏi máy này");
    });
    $("td-gan").addEventListener("change", (ev) => {
      if (!ev.target.matches("[data-bk]")) return;
      S.bk = Number(ev.target.value) || 300; LS.set("bk", String(S.bk)); capNhatGan(S.rows);
    });
    for (const id of ["td-kq", "td-gan"]) $(id).addEventListener("click", (ev) => {
      const li = ev.target.closest("li[data-i]"); if (li) moThua(Number(li.dataset.i), true);
      const lh = ev.target.closest("li[data-ht]"); if (lh && VN.hinhThuaMo) VN.hinhThuaMo(Number(lh.dataset.ht));   // hình thửa
    });
    $("td-gan").addEventListener("click", (ev) => { if (ev.target.closest("[data-them]")) batDauGhim(); });
    map.on("click", "td-loc", (ev) => { if (VN.dangGhim || VN.dangVe) return; const f = ev.features && ev.features[0]; if (f) moThua(f.properties.i, false); });
    map.on("click", "td-diem", (ev) => { if (VN.dangGhim || VN.dangVe) return; const f = ev.features && ev.features[0]; if (f) moThua(f.properties.i, false); });
    map.on("click", "td-cum", async (ev) => {
      if (VN.dangGhim || VN.dangVe) return;
      const f = ev.features && ev.features[0]; if (!f) return;
      try { const z = await map.getSource("td").getClusterExpansionZoom(f.properties.cluster_id); map.easeTo({ center: f.geometry.coordinates, zoom: z }); }
      catch (_) { map.easeTo({ center: f.geometry.coordinates, zoom: map.getZoom() + 2 }); }
    });
    for (const l of ["td-diem", "td-cum", "td-loc"]) {
      map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
    }
    map.on("moveend", veSo);
    map.on("sourcedata", (ev) => { if (ev.sourceId === "td" && ev.isSourceLoaded) veSo(); });
    if (maKhach()) napGis().catch(() => {});             // nạp sẵn để cửa sổ đăng nhập mở ngay khi bấm (trình duyệt không chặn)
    giaoDien();
    dbDoc().then((dl) => apDung(dl)).catch(() => apDung(null));
  }

  Object.assign(VN, { thuaDatInit: init, thuaDatRows: capNhatGan,
    thuaDatHien: () => S.hien, tdTheKq: theKq, tdNoiKq: noiKq,
    thuaDatLamMoi: () => { giaoDien(); capNhatGan(S.rows); if ($("td-tim") && $("td-tim").value) timKiem(false); },   // hình thửa vừa nạp / xoá
    // Trợ lý hồ sơ vừa đọc / gỡ, hoặc hình thửa đổi (xã của chấm): ghép lại tên chủ cho các chấm Google Sheets
    tdTroLy: () => { for (const d of S.diem) { d.tl = undefined; d.tim = null; } if (!S.map) return; capNhatGan(S.rows); if ($("td-tim") && $("td-tim").value) timKiem(false); },
    thuaDatBat: () => { if (!S.hien) { S.hien = true; LS.set("hien", "1"); veLop(); } giaoDien(); },
    thuaDatCo: () => laQuanTri() && !!$("td-toggle") && !$("td-toggle").hidden,     // máy này đang dùng chế độ Thửa đất
    thuaDatThem: (vt) => batDauGhim(vt), tdDocLatLon: docLatLon, tdPhanTich: phanTich, tdCotChu: cotChu });
})(typeof window !== "undefined" ? window : globalThis);
