/*
 * Gộp điểm đo: quét mọi file .dat / .txt (máy toàn đạc, GNSS RTK…) trong một thư mục, gộp các điểm,
 * điểm trùng toạ độ chỉ giữ 1 — hiện lên bản đồ, xuất TXT / DAT / CSV, đưa vào Chuyển đổi.
 * Thư mục liên kết một lần (showDirectoryPicker, handle lưu IndexedDB `vn_gopdiem`), nút ⟳ Cập nhật quét lại.
 * Đọc toạ độ bằng VN.parseCoordinates (cùng quy tắc .dat / tự đảo X↔Y), đổi WGS84 bằng VN.vn2000ToWgs84.
 * File chỉ đọc trên máy, không gửi đi đâu.
 *
 * Hàm thuần (có test trong tests.html):
 *   VN.gdDoc(text)              → { diem: [[tên, x, y, h]], loi: số dòng bỏ }
 *   VN.gdGop(files, opt)        files = [{ ten, diem }] theo thứ tự ưu tiên (file trước giữ tên điểm)
 *                               opt.sai = dung sai mặt bằng (m); ≤ 0,001 → trùng đến mm
 *                               → { ds: [{ ten, x, y, h, f (chỉ số file đầu), n (số lần gặp), fs: [chỉ số file] }],
 *                                   tong, trung, moi: [số điểm mới của từng file] }
 *   VN.gdTen(ds, cach)          cach "goc" | "khongtrung" (thêm _2, _3… khi tên đã dùng) | "so" (1…N) → mảng tên
 *   VN.gdTxt / gdDat / gdCsv(ds, ten, tenFile)
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});

  // ======================================================================= hàm thuần
  function gdDoc(text) {
    const t = String(text || "").replace(/^\uFEFF/, "");
    const { points, errors } = VN.parseCoordinates(t);
    return { diem: points, loi: errors.length };
  }

  function gdGop(files, opt) {
    const sai = Math.max(0, Number(opt && opt.sai) || 0);
    const mm = sai <= 0.001;
    const o = mm ? 0.001 : sai;                         // cỡ ô lưới
    const bang = new Map();
    const ds = [];
    const moi = [];
    let tong = 0, trung = 0;
    const khoa = (i, j) => i + "," + j;
    files.forEach((f, fi) => {
      let m = 0;
      for (const [ten, x, y, h] of f.diem || []) {
        tong += 1;
        const i = Math.round(x / o), j = Math.round(y / o);
        let gap = null;
        if (mm) {
          const c = bang.get(khoa(i, j)); if (c) gap = c[0];
        } else {
          for (let a = -1; a <= 1 && !gap; a++) for (let b = -1; b <= 1 && !gap; b++) {
            const c = bang.get(khoa(i + a, j + b)); if (!c) continue;
            for (const d of c) if (Math.hypot(d.x - x, d.y - y) <= sai + 1e-9) { gap = d; break; }
          }
        }
        if (gap) {
          trung += 1; gap.n += 1;
          if (gap.fs[gap.fs.length - 1] !== fi) gap.fs.push(fi);
          if (!gap.h && h) gap.h = h;                    // điểm đầu thiếu cao độ → lấy cao độ của lần đo sau
          continue;
        }
        const d = { ten: String(ten), x, y, h: h || 0, f: fi, n: 1, fs: [fi] };
        ds.push(d); m += 1;
        const k = khoa(i, j), c = bang.get(k);
        if (c) c.push(d); else bang.set(k, [d]);
      }
      moi.push(m);
    });
    return { ds, tong, trung, moi };
  }

  function gdTen(ds, cach) {
    if (cach === "so") return ds.map((_, i) => String(i + 1));
    if (cach !== "khongtrung") return ds.map((d) => d.ten);
    const dung = new Set(ds.map((d) => d.ten)), da = new Set();
    return ds.map((d) => {
      let t = d.ten;
      if (da.has(t)) { let k = 2; while (dung.has(`${d.ten}_${k}`) || da.has(`${d.ten}_${k}`)) k++; t = `${d.ten}_${k}`; }
      da.add(t); return t;
    });
  }

  const s3 = (v) => Number(v).toFixed(3);
  const gdTxt = (ds, ten) => ds.map((d, i) => `${ten[i]} ${s3(d.x)} ${s3(d.y)} ${s3(d.h)}`).join("\r\n") + "\r\n";
  // kiểu file .dat của máy đo: Tên,Mã,Đông (Y),Bắc (X),Cao
  const gdDat = (ds, ten) => ds.map((d, i) => `${ten[i]},,${s3(d.y)},${s3(d.x)},${s3(d.h)}`).join("\r\n") + "\r\n";
  const csvO = (s) => /[",;\r\n]/.test(s) ? `"${String(s).replace(/"/g, '""')}"` : String(s);
  function gdCsv(ds, ten, tenFile) {
    const dong = ["Tên,X (Bắc),Y (Đông),H,Tên gốc,File đầu tiên,Số lần gặp,Các file"];
    ds.forEach((d, i) => dong.push([ten[i], s3(d.x), s3(d.y), s3(d.h), d.ten, tenFile[d.f] || "", d.n,
      d.fs.map((k) => tenFile[k]).join("; ")].map(csvO).join(",")));
    return "\uFEFF" + dong.join("\r\n") + "\r\n";
  }

  Object.assign(VN, { gdDoc, gdGop, gdTen, gdTxt, gdDat, gdCsv });

  // ======================================================================= giao diện
  const $ = (id) => document.getElementById(id);
  const S = { map: null, h: null, db: null, thuMuc: null, kq: null, popup: null, hien: true, nhan: [], dsFile: null };
  const DUOI = /\.(dat|txt)$/i;
  const TOI_DA = 2000;                                  // số điểm tối đa đưa vào bảng Chuyển đổi một lần

  // ---- IndexedDB: kho kv (thumuc = FileSystemDirectoryHandle, kq = kết quả gộp gần nhất) ----
  function moDb() {
    return new Promise((ok, loi) => {
      const r = indexedDB.open("vn_gopdiem", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => ok(r.result); r.onerror = () => loi(r.error);
    });
  }
  function kv(che, fn) {
    return new Promise((ok, loi) => {
      const tx = S.db.transaction("kv", che), q = fn(tx.objectStore("kv"));
      tx.oncomplete = () => ok(q && q.result); tx.onerror = () => loi(tx.error);
    });
  }
  const docKv = (k) => S.db ? kv("readonly", (s) => s.get(k)).catch(() => null) : Promise.resolve(null);
  const ghiKv = (k, v) => S.db ? kv("readwrite", (s) => s.put(v, k)).catch(() => {}) : Promise.resolve();
  const xoaKv = (k) => S.db ? kv("readwrite", (s) => s.delete(k)).catch(() => {}) : Promise.resolve();

  const toast = (m) => S.h && S.h.toast && S.h.toast(m);
  const esc = (s) => (S.h && S.h.escapeHtml ? S.h.escapeHtml(s) : String(s));
  const soVN = (n) => Number(n).toLocaleString("vi-VN");
  const conTrong = () => $("dd-con") && $("dd-con").checked;

  // ---- lấy danh sách file ----
  async function quetThuMuc(dir, con, duong = "") {
    const ra = [];
    for await (const e of dir.values()) {
      if (e.kind === "file" && DUOI.test(e.name)) ra.push({ ten: duong + e.name, lay: () => e.getFile() });
      else if (e.kind === "directory" && con) ra.push(...(await quetThuMuc(e, con, duong + e.name + "/")));
    }
    return ra;
  }
  async function quyen(h) {
    const o = { mode: "read" };
    if (!h.queryPermission) return true;
    if ((await h.queryPermission(o)) === "granted") return true;
    return (await h.requestPermission(o)) === "granted";
  }

  async function chonThuMuc() {
    if (!root.showDirectoryPicker) { $("dd-input-tm").click(); return; }
    let h;
    try { h = await root.showDirectoryPicker({ id: "gopdiem", mode: "read" }); }
    catch (e) { if (e && e.name !== "AbortError") toast("Không mở được thư mục: " + e.message); return; }
    S.thuMuc = h; await ghiKv("thumuc", h);
    await capNhat();
  }

  async function capNhat() {
    if (!S.thuMuc) {
      if (S.dsFile) return gopTuFile(S.dsFile, S.dsFile.tenNguon);
      return chonThuMuc();
    }
    try { if (!(await quyen(S.thuMuc))) { toast("Chưa được phép đọc thư mục"); return; } }
    catch (e) { toast("Không đọc được thư mục: " + e.message); return; }
    tienDo("Đang quét thư mục…");
    let ds;
    try { ds = await quetThuMuc(S.thuMuc, conTrong()); }
    catch (e) { tienDo(""); toast("Không đọc được thư mục (đã đổi tên / xoá?): " + e.message); return; }
    const files = [];
    for (const d of ds) { try { const f = await d.lay(); files.push({ ten: d.ten, f }); } catch (_) { /* file đang mở / mất */ } }
    await gopTuFile(files, S.thuMuc.name);
  }

  // files = [{ ten, f: File }]
  async function gopTuFile(files, nguon) {
    if (!files.length) { tienDo(""); toast("Không có file .dat / .txt nào"); return; }
    // file cũ trước: điểm đo lần đầu giữ tên, các lần chép lại sau là trùng
    files = files.slice().sort((a, b) => (a.f.lastModified - b.f.lastModified) || a.ten.localeCompare(b.ten));
    const doc = [];
    for (let i = 0; i < files.length; i++) {
      tienDo(`Đang đọc ${i + 1}/${files.length}: ${files[i].ten}`);
      let t = "";
      try { t = await files[i].f.text(); } catch (_) { /* bỏ */ }
      const r = gdDoc(t);
      doc.push({ ten: files[i].ten, ngay: files[i].f.lastModified, diem: r.diem, loi: r.loi });
      if (i % 5 === 4) await new Promise((ok) => setTimeout(ok, 0));
    }
    const sai = Number($("dd-sai").value) || 0;
    const g = gdGop(doc, { sai });
    let lon0 = 106.25;
    try { lon0 = S.h.getLon0(); } catch (_) { /* giữ mặc định */ }
    const kq = {
      nguon, luc: Date.now(), sai, lon0, tong: g.tong, trung: g.trung,
      files: doc.map((d, i) => ({ ten: d.ten, ngay: d.ngay, so: d.diem.length, moi: g.moi[i], loi: d.loi })),
      ds: g.ds.map((d) => { const [lat, lon] = VN.vn2000ToWgs84(d.x, d.y, d.h, lon0); return [d.ten, d.x, d.y, d.h, d.f, d.n, d.fs, lat, lon]; }),
    };
    S.kq = kq; await ghiKv("kq", kq);
    tienDo("");
    ve(true);
    toast(`Đã gộp ${soVN(kq.ds.length)} điểm từ ${files.length} file (bỏ ${soVN(kq.trung)} điểm trùng)`);
  }

  function tienDo(chu) { const e = $("dd-tien"); if (!e) return; e.hidden = !chu; e.textContent = chu; }

  // ---- hiển thị ----
  const diem = (r) => ({ ten: r[0], x: r[1], y: r[2], h: r[3], f: r[4], n: r[5], fs: r[6], lat: r[7], lon: r[8] });

  function ve(phong) {
    const kq = S.kq, co = !!(kq && kq.ds.length);
    $("dd-kq").hidden = !co;
    $("dd-xoa").hidden = !kq && !S.thuMuc;
    $("dd-lienket").textContent = S.thuMuc ? `📁 ${S.thuMuc.name}` : (kq ? `📁 ${kq.nguon || "file đã chọn"}` : "Chưa chọn thư mục");
    $("dd-capnhat").disabled = !S.thuMuc && !S.dsFile;
    if (!co) { veBanDo(); return; }
    const luc = new Date(kq.luc).toLocaleString("vi-VN");
    $("dd-tt").innerHTML = `<b>${soVN(kq.ds.length)}</b> điểm không trùng · đọc ${soVN(kq.tong)} điểm từ ${kq.files.length} file · ` +
      `bỏ <b>${soVN(kq.trung)}</b> điểm trùng${kq.sai > 0.001 ? ` (cách nhau ≤ ${kq.sai * 100} cm)` : " (trùng đến mm)"}` +
      `<br><span class="muted">Cập nhật ${esc(luc)} · KTT ${kq.lon0}°</span>`;
    $("dd-files").innerHTML = kq.files.map((f) =>
      `<tr><td title="${esc(new Date(f.ngay).toLocaleString("vi-VN"))}">${esc(f.ten)}</td><td>${soVN(f.so)}</td><td>${f.moi ? soVN(f.moi) : "–"}</td><td>${f.loi || ""}</td></tr>`).join("");
    $("dd-so-file").textContent = kq.files.length;
    veBanDo();
    if (phong) phongToi();
  }

  function geo() {
    const fs = [];
    if (S.kq && S.hien) S.kq.ds.forEach((r, i) => fs.push({ type: "Feature", properties: { i, n: r[5] }, geometry: { type: "Point", coordinates: [r[8], r[7]] } }));
    return { type: "FeatureCollection", features: fs };
  }
  function veBanDo() {
    const m = S.map; if (!m || !m.getSource || !m.getSource("gdo")) return;
    m.getSource("gdo").setData(geo());
    $("dd-hien").setAttribute("aria-pressed", String(S.hien));
    veNhan();
  }
  function veNhan() {
    for (const k of S.nhan) k.remove();
    S.nhan = [];
    const m = S.map;
    if (!m || !S.kq || !S.hien || m.getZoom() < 17) return;
    const b = m.getBounds(), trong = [];
    for (const r of S.kq.ds) if (b.contains([r[8], r[7]])) { trong.push(r); if (trong.length > 300) return; }
    for (const r of trong) {
      const e = document.createElement("div"); e.className = "dd-nhan"; e.textContent = r[0];
      S.nhan.push(new root.maplibregl.Marker({ element: e, anchor: "left", offset: [6, 0] }).setLngLat([r[8], r[7]]).addTo(m));
    }
  }
  function phongToi() {
    const m = S.map; if (!m || !S.kq || !S.kq.ds.length) return;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const r of S.kq.ds) { a = Math.min(a, r[8]); b = Math.min(b, r[7]); c = Math.max(c, r[8]); d = Math.max(d, r[7]); }
    m.fitBounds([[a, b], [c, d]], { padding: 40, maxZoom: 18, duration: 600 });
  }
  function trongKhung() {
    const m = S.map; if (!m || !S.kq) return [];
    const b = m.getBounds();
    return S.kq.ds.filter((r) => b.contains([r[8], r[7]]));
  }

  function moPopup(i) {
    const r = S.kq && S.kq.ds[i]; if (!r) return;
    const d = diem(r), f = S.kq.files;
    if (S.popup) S.popup.remove();
    const e = document.createElement("div");
    e.className = "dd-pop";
    e.innerHTML = `<b>${esc(d.ten)}</b> <span class="muted small">(điểm đo gộp)</span>` +
      `<table class="small"><tr><td>X</td><td>${d.x.toFixed(3)}</td></tr><tr><td>Y</td><td>${d.y.toFixed(3)}</td></tr>` +
      `<tr><td>H</td><td>${d.h.toFixed(3)}</td></tr><tr><td>WGS84</td><td>${d.lat.toFixed(8)}, ${d.lon.toFixed(8)}</td></tr></table>` +
      `<p class="small">Gặp <b>${d.n}</b> lần trong ${d.fs.length} file — lấy từ <b>${esc((f[d.f] || {}).ten || "")}</b>` +
      (d.fs.length > 1 ? `<br><span class="muted">${d.fs.slice(0, 12).map((k) => esc((f[k] || {}).ten || "")).join(", ")}${d.fs.length > 12 ? "…" : ""}</span>` : "") + `</p>` +
      `<div class="row wrap tight"><button type="button" class="btn small" data-gd-chep>📋 Chép</button>` +
      (VN.mocThemTuDiem ? `<button type="button" class="btn small" data-gd-moc>△ Lưu thành mốc</button>` : "") + `</div>`;
    e.querySelector("[data-gd-chep]").addEventListener("click", () => {
      const t = `${d.ten} ${d.x.toFixed(3)} ${d.y.toFixed(3)} ${d.h.toFixed(3)}`;
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Đã chép"), () => toast(t));
    });
    const bm = e.querySelector("[data-gd-moc]");
    if (bm) bm.addEventListener("click", () => {
      const [lat, lon, hw] = VN.vn2000ToWgs84(d.x, d.y, d.h, S.kq.lon0);
      VN.mocThemTuDiem({ name: d.ten, x: d.x, y: d.y, h: d.h, lat, lon, hw }, S.kq.lon0, "vn2wgs");
    });
    S.popup = new root.maplibregl.Popup({ offset: 8, maxWidth: "330px" }).setLngLat([d.lon, d.lat]).setDOMContent(e).addTo(S.map);
  }

  // ---- xuất, đưa vào Chuyển đổi ----
  function taiVe(ten, chu, kieu) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([chu], { type: kieu }));
    a.download = ten; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function chuanBi(chiKhung) {
    const rows = chiKhung ? trongKhung() : (S.kq ? S.kq.ds : []);
    const ds = rows.map(diem);
    return { ds, ten: gdTen(ds, $("dd-ten").value), tenFile: S.kq.files.map((f) => f.ten) };
  }
  function xuat(kieu) {
    if (!S.kq) return;
    const { ds, ten, tenFile } = chuanBi($("dd-khung").checked);
    if (!ds.length) { toast("Không có điểm nào trong khung bản đồ"); return; }
    const goc = `gop_diem_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}_${ds.length}`;
    if (kieu === "txt") taiVe(goc + ".txt", gdTxt(ds, ten), "text/plain;charset=utf-8");
    else if (kieu === "dat") taiVe(goc + ".dat", gdDat(ds, ten), "text/plain;charset=utf-8");
    else taiVe(goc + ".csv", gdCsv(ds, ten, tenFile), "text/csv;charset=utf-8");
  }
  function duaVao() {
    if (!S.kq || !S.h.napToaDo) return;
    const { ds, ten } = chuanBi($("dd-khung").checked);
    if (!ds.length) { toast("Không có điểm nào trong khung bản đồ"); return; }
    // bảng Kết quả vẽ từng điểm, tìm quy hoạch… — quá nhiều điểm làm treo trang: phóng vào vùng cần hoặc xuất TXT
    if (ds.length > TOI_DA) {
      toast(`${soVN(ds.length)} điểm — nhiều quá cho bảng Chuyển đổi (tối đa ${soVN(TOI_DA)}). Phóng bản đồ vào vùng cần, đánh dấu "Chỉ điểm trong khung bản đồ", hoặc xuất TXT.`);
      if (!$("dd-khung").checked) { $("dd-khung").checked = true; demKhung(); }
      return;
    }
    S.h.napToaDo(gdTxt(ds, ten).trim(), S.kq.lon0);
  }

  async function xoa() {
    S.thuMuc = null; S.kq = null; S.dsFile = null;
    await xoaKv("thumuc"); await xoaKv("kq");
    if (S.popup) S.popup.remove();
    ve(false);
    toast("Đã gỡ liên kết thư mục và xoá kết quả gộp khỏi máy");
  }

  function gdInit(map, helpers) {
    S.map = map; S.h = helpers || {};
    const card = $("dd-card"); if (!card) return;
    try {
      map.addSource("gdo", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({ id: "gdo-diem", type: "circle", source: "gdo", paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 2, 16, 4, 20, 6],
        "circle-color": ["case", [">", ["get", "n"], 1], "#e8590c", "#f59f00"],
        "circle-stroke-color": "#ffffff", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10, 0.5, 16, 1.2] } });
      map.on("click", "gdo-diem", (ev) => {
        if (VN.dangGhim || VN.dangVe) return;
        const f = ev.features && ev.features[0]; if (f) setTimeout(() => moPopup(f.properties.i), 0);
      });
      map.on("mouseenter", "gdo-diem", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "gdo-diem", () => { map.getCanvas().style.cursor = ""; });
      map.on("moveend", () => { veNhan(); demKhung(); });
    } catch (_) { /* bản đồ chưa sẵn sàng */ }

    const st = S.h.store;
    if (st) {
      $("dd-sai").value = st.get("gdSai", "0");
      $("dd-ten").value = st.get("gdTen", "khongtrung");
      $("dd-con").checked = st.get("gdCon", "1") === "1";
      S.hien = st.get("gdHien", "1") === "1";
    }
    $("dd-sai").addEventListener("change", () => { st && st.set("gdSai", $("dd-sai").value); if (S.thuMuc || S.dsFile) capNhat(); });
    $("dd-ten").addEventListener("change", () => st && st.set("gdTen", $("dd-ten").value));
    $("dd-con").addEventListener("change", () => st && st.set("gdCon", $("dd-con").checked ? "1" : "0"));
    $("dd-chon").addEventListener("click", chonThuMuc);
    $("dd-chon-file").addEventListener("click", () => $("dd-input").click());
    $("dd-capnhat").addEventListener("click", capNhat);
    $("dd-xoa").addEventListener("click", xoa);
    $("dd-hien").addEventListener("click", () => { S.hien = !S.hien; st && st.set("gdHien", S.hien ? "1" : "0"); veBanDo(); });
    $("dd-phong").addEventListener("click", phongToi);
    $("dd-khung").addEventListener("change", demKhung);
    $("dd-xuat-txt").addEventListener("click", () => xuat("txt"));
    $("dd-xuat-dat").addEventListener("click", () => xuat("dat"));
    $("dd-xuat-csv").addEventListener("click", () => xuat("csv"));
    $("dd-dua").addEventListener("click", duaVao);
    const nhanFile = (inp, laThuMuc) => inp.addEventListener("change", () => {
      const ds = [...inp.files].filter((f) => DUOI.test(f.name))
        .filter((f) => !laThuMuc || conTrong() || (f.webkitRelativePath || "").split("/").length <= 2)
        .map((f) => ({ ten: laThuMuc && f.webkitRelativePath ? f.webkitRelativePath.split("/").slice(1).join("/") : f.name, f }));
      const nguon = laThuMuc && inp.files[0] && inp.files[0].webkitRelativePath ? inp.files[0].webkitRelativePath.split("/")[0] : "file đã chọn";
      inp.value = "";
      S.thuMuc = null; xoaKv("thumuc");
      S.dsFile = ds; S.dsFile.tenNguon = nguon;          // ⟳ Cập nhật đọc lại đúng các file này (trong phiên)
      gopTuFile(ds, nguon);
    });
    nhanFile($("dd-input"), false);
    nhanFile($("dd-input-tm"), true);

    moDb().then(async (db) => {
      S.db = db;
      S.thuMuc = (await docKv("thumuc")) || null;
      S.kq = (await docKv("kq")) || null;
      ve(false); demKhung();
    }).catch(() => ve(false));
  }
  function demKhung() {
    const e = $("dd-khung-so"); if (!e) return;
    e.textContent = S.kq ? `(${soVN(trongKhung().length)} điểm)` : "";
  }

  VN.gopDiemInit = gdInit;
})(typeof window !== "undefined" ? window : globalThis);
