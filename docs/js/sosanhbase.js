/*
 * So sánh toạ độ trạm D-RTK2 (DBASE) với toạ độ máy đo RTK — trang ẩn drtk2.html.
 * Làm theo file RUN1.xlsm: dòng 1 DBASE, dòng 2 RTK, dòng 3 = (2-1);
 * rồi cộng hiệu đó vào toạ độ ảnh TA.txt → FIX.txt, riêng Z cộng thêm chiều cao sào (macro ghi 1.8 m).
 * Chuyển hệ bằng đúng VN.wgs84ToVn2000 / VN.vn2000ToWgs84 (converter.js), đọc điểm bằng parse.js.
 * Quy ước: x = hướng Bắc, y = hướng Đông (có 500 000 m).
 */
(function (root) {
  "use strict";
  const VN = root.VN = root.VN || {};

  // Một điểm ở hệ bất kỳ → đủ hai hệ. he: "wgs" (a = vĩ, b = kinh) | "vn" (a = X Bắc, b = Y Đông)
  function doiDiem(he, a, b, h, lon0) {
    if (he === "wgs") {
      const [x, y, hv] = VN.wgs84ToVn2000(a, b, h, lon0);
      return { x, y, h: hv, lat: a, lon: b, hw: h };
    }
    const [lat, lon, hw] = VN.vn2000ToWgs84(a, b, h, lon0);
    return { x: a, y: b, h, lat, lon, hw };
  }

  // Hiệu RTK − DBASE và số hiệu chỉnh cho toạ độ ảnh
  function soSanh(base, rtk, sao) {
    const dN = rtk.x - base.x, dE = rtk.y - base.y, dH = rtk.h - base.h;
    const ngang = Math.hypot(dN, dE);
    return { dN, dE, dH, ngang, kg: Math.hypot(ngang, dH),
      huong: ngang ? (Math.atan2(dE, dN) * 180 / Math.PI + 360) % 360 : null, hcZ: dH + sao };
  }

  // TA.txt của Metashape: nhãn, X/Easting, Y/Northing, Z → { diem: [[nhãn, E, N, Z]], loi: [[dòng số, nội dung]], ktt }
  function docTA(text) {
    const diem = [], loi = [];
    let ktt = null;
    String(text).replace(/^\uFEFF/, "").split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      if (line[0] === "#") {
        const m = line.match(/PARAMETER\["central_meridian",\s*([\d.]+)/i);
        if (m) ktt = Number(m[1]);
        return;
      }
      const c = line.split(line.includes("\t") ? "\t" : ",").map((s) => s.trim());
      const so = c.slice(1, 4).map((s) => (s === undefined || s === "" ? NaN : Number(s)));
      const [e, n] = so;
      if (so.length === 3 && so.every(Number.isFinite) && e >= 330000 && e <= 670000 && n >= 500000 && n <= 2650000) diem.push([c[0], ...so]);
      else loi.push([i + 1, line.trim().slice(0, 80)]);
    });
    return { diem, loi, ktt };
  }

  // Cộng hiệu vào từng ảnh; mỗi dòng: nhãn ⇥ E ⇥ N ⇥ Z như FIX.txt của Excel
  const xuatFix = (diem, kq) => diem.map(([t, e, n, z]) =>
    [t, (e + kq.dE).toFixed(6), (n + kq.dN).toFixed(6), (z + kq.hcZ).toFixed(6)].join("\t")).join("\r\n") + "\r\n";

  // Dọn chữ chép từ màn hình trước khi đưa vào parseWgs84: bỏ N/E/m sau số ("17.21 N 106.66 E 5.4m");
  // ba dòng một số (vĩ, kinh, cao) → một dòng. Dòng độ-phút-giây giữ nguyên.
  function donWgs(text) {
    const ds = String(text).replace(/^\uFEFF/, "").replace(/−/g, "-").split(/\r?\n/).map((l) => /[°º˚]/.test(l) ? l
      : l.replace(/(\d)\s*[NEBĐnebđm](?=[\s,;]|$)/g, "$1"));
    const co = ds.filter((l) => l.trim());
    if (co.length && co.length % 3 === 0 && co.every((l) => /^\s*-?\d+(?:[.,]\d+)?\s*$/.test(l))) {
      return co.map((l) => l.trim().replace(",", ".")).reduce((a, l, i) => a + (i ? (i % 3 ? " " : "\n") : "") + l, "");
    }
    return ds.join("\n");
  }

  // Đọc khung nhập theo chiều đang chọn ("vn2wgs" | "wgs2vn", như ứng dụng chính). Chiều đó không ra điểm nào
  // mà chiều kia đọc được (toạ độ trong Việt Nam) thì tự đổi chiều.
  function docKhung(text, dir) {
    const doc = (d) => {
      if (d === "vn2wgs") return VN.parseCoordinates(String(text).replace(/^\uFEFF/, ""));
      const r = VN.parseWgs84(donWgs(text));
      const trong = (p) => p[1] >= 8 && p[1] <= 24 && p[2] >= 102 && p[2] <= 115;
      return { points: r.points.filter(trong), errors: r.errors.concat(r.points.filter((p) => !trong(p)).map((p) => [p.join(" "), "Vĩ độ / kinh độ nằm ngoài Việt Nam"])) };
    };
    const a = doc(dir);
    if (a.points.length || !String(text).trim()) return { ...a, dir };
    const kia = dir === "vn2wgs" ? "wgs2vn" : "vn2wgs", b = doc(kia);
    return b.points.length ? { ...b, dir: kia } : { ...a, dir };
  }

  // Ảnh tay điều khiển DJI: cột trái là Aircraft, cột phải là D-RTK2 Mobile Station → giữ cặp vĩ–kinh nằm bên phải nhất.
  // Chỉ đọc được một cặp thì không biết là cột nào: giữ lại và nhắc người dùng xem ảnh.
  function cotPhai(kq) {
    if (kq.wgs.length < 2) return kq.wgs.length ? { ...kq, ghiChu: 'Chỉ đọc được một cột: xem khung trên ảnh có đúng là cột "D-RTK2 Mobile Station" bên phải không.' } : kq;
    const x = (p) => (p.o[0].x0 + p.o[0].x1) / 2;
    const p = kq.wgs.reduce((a, b) => (x(b) > x(a) ? b : a));
    return { ...kq, wgs: [p], vn: [], so: p.o, ghiChu: "Đã lấy cột bên phải (D-RTK2 Mobile Station)." + (Number.isFinite(p.h) ? "" : " Chưa đọc được độ cao, hãy sửa số 0 ở cuối dòng.") };
  }

  Object.assign(VN, { ssCotPhai: cotPhai, ssDoiDiem: doiDiem, ssSoSanh: soSanh, ssDocTA: docTA, ssXuatFix: xuatFix, ssDonWgs: donWgs, ssDocKhung: docKhung });

  // ------------------- Giao diện (chỉ ở drtk2.html) -------------------
  if (typeof document === "undefined") return;
  document.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("ss-trang")) return;
    const $ = (id) => document.getElementById(id);
    const nho = {
      lay(k, md) { try { return localStorage.getItem("ss_" + k) || md; } catch (_) { return md; } },
      ghi(k, v) { try { localStorage.setItem("ss_" + k, v); } catch (_) { /* trình duyệt chặn lưu: bỏ qua, chỉ mất ghi nhớ */ } },
    };
    const so = (v, n) => v.toFixed(n);
    const dau = (v, n) => (v >= 0 ? "+" : "") + v.toFixed(n);

    let toastHen;
    function toast(t) {
      $("toast").textContent = t; $("toast").hidden = false;
      clearTimeout(toastHen); toastHen = setTimeout(() => { $("toast").hidden = true; }, 3000);
    }

    // ---- Kinh tuyến trục: chọn tỉnh hoặc nhập tay, như ứng dụng chính ----
    Object.keys(VN.LON0_BY_PROVINCE).sort((a, b) => a.localeCompare(b, "vi")).forEach((t) => $("ss-tinh").add(new Option(`${t} (${VN.LON0_BY_PROVINCE[t]}°)`, t)));
    $("ss-tinh").value = nho.lay("tinh", "");
    $("ss-ktt").value = nho.lay("ktt", "106");
    $("ss-sao").value = nho.lay("sao", "1.8");
    const nhoKtt = () => { nho.ghi("tinh", $("ss-tinh").value); nho.ghi("ktt", $("ss-ktt").value); tinh(); };
    $("ss-tinh").addEventListener("change", () => { if ($("ss-tinh").value) $("ss-ktt").value = VN.LON0_BY_PROVINCE[$("ss-tinh").value]; nhoKtt(); });
    $("ss-ktt").addEventListener("input", () => {
      const t = $("ss-tinh").value;
      if (t && Number($("ss-ktt").value) !== VN.LON0_BY_PROVINCE[t]) $("ss-tinh").value = "";
      nhoKtt();
    });

    let ta = null, tenTa = "", kq = null, cotAnh = null;

    // ---- Hai cột nhập giống nhau, dựng từ <template id="ss-mau"> ----
    const VIDU = { vn2wgs: "1 1842173.70 546243.50 10", wgs2vn: "1 16.65562529 106.68535922 -3.617" };
    function taoCot(k, ten, dirDau) {
      const goc = $("ss-cot-" + k);
      goc.append($("ss-mau").content.cloneNode(true));
      const q = (s) => goc.querySelector(s);
      const c = { ten, diem: [], dir: nho.lay("dir_" + k, dirDau), dat };
      const khung = q("textarea"), chon = q(".ss-chon");

      function doc() {
        const cu = chon.value;
        const r = docKhung(khung.value, c.dir);
        if (r.dir !== c.dir) { c.dir = r.dir; toast(`${ten}: toạ độ là ${r.dir === "wgs2vn" ? "WGS84" : "VN-2000"}, đã tự đổi chiều`); }
        nho.ghi("dir_" + k, c.dir); nho.ghi("nhap_" + k, khung.value);
        goc.querySelectorAll("[data-dir]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.dir === c.dir)));
        q(".ss-nhan-o").textContent = c.dir === "vn2wgs" ? "Toạ độ VN-2000 (Tên X Y H, X hướng Bắc)" : "Toạ độ WGS84 (Tên Vĩ-độ Kinh-độ H, hoặc độ-phút-giây)";
        khung.placeholder = VIDU[c.dir];
        c.diem = r.points;
        // nhiều điểm: người dùng phải tự chọn, không đoán
        const ds = r.points.map((p) => { const t = `${p[0]}: ${p[1]}  ${p[2]}  ${p[3]}`; return new Option(t, t); });
        chon.replaceChildren(...(ds.length > 1 ? [new Option(`Có ${ds.length} điểm, chọn một điểm`, "")] : []), ...ds);
        if (ds.some((o) => o.value === cu)) chon.value = cu;
        q(".ss-chon-o").hidden = ds.length < 2;
        q(".ss-dao").hidden = !r.daoXY;
        q(".ss-dao").textContent = r.daoXY ? `${r.daoXY} điểm ghi Đông trước Bắc, đã tự đảo.` : "";
        const loi = q(".errors");
        loi.hidden = !r.errors.length;
        loi.replaceChildren(Object.assign(document.createElement("strong"), { textContent: `Bỏ qua ${r.errors.length} dòng không hợp lệ:` }),
          ...r.errors.slice(0, 20).map(([d, l]) => Object.assign(document.createElement("div"), { textContent: `${d}: ${l}` })));
        tinh();
      }
      function dat(text, dir) { if (dir) c.dir = dir; khung.value = text; doc(); }

      c.lay = () => {
        const i = chon.selectedIndex - (c.diem.length > 1 ? 1 : 0);
        return c.diem[i] || null;
      };
      c.bang = (d) => {
        const v = d ? [so(d.x, 4), so(d.y, 4), so(d.h, 4), so(d.lat, 9), so(d.lon, 9), so(d.hw, 4)] : Array(6).fill("–");
        goc.querySelectorAll("td").forEach((td, i) => { td.textContent = v[i]; });
      };
      c.doc = doc;
      khung.value = nho.lay("nhap_" + k, "");
      khung.addEventListener("input", doc);
      chon.addEventListener("change", () => tinh());
      goc.querySelectorAll("[data-dir]").forEach((b) => b.addEventListener("click", () => { c.dir = b.dataset.dir; doc(); }));
      q(".ss-xoa").addEventListener("click", () => dat(""));
      q(".ss-anh").addEventListener("click", () => { cotAnh = c; $("ocr-file").click(); });
      q(".ss-file").addEventListener("change", async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const t = await f.text(); e.target.value = "";
        dat(t); toast("Đã mở " + f.name);
      });
      return c;
    }
    const cot = { base: taoCot("base", "DBASE", "wgs2vn"), rtk: taoCot("rtk", "RTK", "vn2wgs") };
    VN.ocrInit({ toast, loc: (r) => (cotAnh === cot.base ? cotPhai(r) : r), dua: (dir, txt) => { if (cotAnh) cotAnh.dat(txt, dir); } });

    // ---- Bản đồ (Leaflet): hai mốc + đoạn nối. Không tải được thư viện thì phần tính vẫn chạy ----
    let bd = null, lopBd = null, vuaKhung = "";
    if (root.L) {
      const L = root.L;
      bd = L.map("ss-map", { maxZoom: 24, zoomSnap: 0.5 }).setView([16.5, 106.8], 6);
      const ve = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 24, maxNativeZoom: 17, attribution: "Ảnh vệ tinh © Esri" }).addTo(bd);
      const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 24, maxNativeZoom: 19, attribution: "© OpenStreetMap" });
      L.control.layers({ "Vệ tinh": ve, "Bản đồ đường": osm }).addTo(bd);
      L.control.scale({ imperial: false }).addTo(bd);
      lopBd = L.layerGroup().addTo(bd);
    } else $("ss-map").textContent = "Không tải được bản đồ, cần có mạng. Phần tính vẫn dùng được.";

    function khungBd(ds) {
      if (ds.length === 2) bd.fitBounds(ds, { padding: [90, 90], maxZoom: 23, animate: false });
      else bd.setView(ds[0], 19, { animate: false });
    }

    function veBanDo(base, rtk, kq) {
      $("ss-ve").disabled = !(bd && (base || rtk));
      if (!bd) return;
      const L = root.L;
      lopBd.clearLayers();
      const ds = [["base", "DBASE", base], ["rtk", "RTK", rtk]].filter((d) => d[2]);
      // nhãn quay ra hai phía để không đè nhau khi hai điểm gần nhau
      const phai = !(base && rtk) || base.lon >= rtk.lon;
      for (const [k, ten, d] of ds) {
        L.marker([d.lat, d.lon], { icon: L.divIcon({ className: "ss-moc " + k, iconSize: [18, 18] }), alt: ten, keyboard: false })
          .bindTooltip(`${ten}<br>H ${so(d.h, 3)} m`, { permanent: true, className: "ss-nhan", direction: (k === "base") === phai ? "right" : "left", offset: [(k === "base") === phai ? 10 : -10, 0] })
          .addTo(lopBd);
      }
      const ll = ds.map((d) => [d[2].lat, d[2].lon]);
      if (kq) {
        L.polyline(ll, { color: "#ffd400", weight: 3 }).addTo(lopBd);
        L.tooltip({ permanent: true, direction: "bottom", className: "ss-nhan", offset: [0, 14] })
          .setLatLng([(base.lat + rtk.lat) / 2, (base.lon + rtk.lon) / 2]).setContent(`${so(kq.ngang, 3)} m`).addTo(lopBd);
      }
      // chỉ dời khung khi toạ độ đổi, để không mất chỗ người dùng đang xem
      const dau = JSON.stringify(ll);
      if (ll.length && dau !== vuaKhung) khungBd(ll);
      vuaKhung = dau;
    }
    $("ss-ve").addEventListener("click", () => khungBd([tinh.base, tinh.rtk].filter(Boolean).map((d) => [d.lat, d.lon])));

    function tinh() {
      const lon0 = $("ss-ktt").valueAsNumber, sao = $("ss-sao").valueAsNumber;
      const bao = [], okKtt = lon0 >= 102 && lon0 <= 110;
      if (!okKtt) bao.push("Kinh tuyến trục phải trong khoảng 102° đến 110°.");
      if (!Number.isFinite(sao)) bao.push("Chưa nhập chiều cao sào.");
      const doi = (c) => {
        const p = c.lay();
        if (c.diem.length > 1 && !p) bao.push(`${c.ten}: có ${c.diem.length} điểm, hãy chọn một điểm.`);
        if (!p || !okKtt) return null;
        if (p[3] === 0) bao.push(`${c.ten}: H = 0 hoặc thiếu H, nên ΔH có thể sai.`);
        return doiDiem(c.dir === "wgs2vn" ? "wgs" : "vn", p[1], p[2], p[3], lon0);
      };
      const base = doi(cot.base), rtk = doi(cot.rtk);
      cot.base.bang(base); cot.rtk.bang(rtk);

      kq = base && rtk && Number.isFinite(sao) ? soSanh(base, rtk, sao) : null;
      const v = kq ? [dau(kq.dE, 4), dau(kq.dN, 4), dau(kq.dH, 4), so(kq.ngang, 4), so(kq.kg, 4), kq.huong === null ? "–" : so(kq.huong, 2) + "°"] : Array(6).fill("–");
      document.querySelectorAll("#ss-hieu [data-v]").forEach((e, i) => { e.textContent = v[i]; });
      $("ss-hc").textContent = kq ? `Số cộng vào toạ độ ảnh:  E ${dau(kq.dE, 4)}   N ${dau(kq.dN, 4)}   Z ${dau(kq.hcZ, 4)}  (ΔH + ${sao} m sào)` : "Nhập đủ hai điểm để so sánh.";
      if (kq && kq.ngang > 50) bao.push(`Hai điểm cách nhau ${so(kq.ngang, 1)} m: có thể chọn nhầm điểm, hoặc sai kinh tuyến trục.`);

      const lech = ta && ta.ktt !== null && ta.ktt !== lon0;
      if (lech) bao.push(`${tenTa} dùng kinh tuyến trục ${ta.ktt}°, đang chọn ${lon0}°. Chọn lại cho khớp để xuất FIX.txt.`);
      $("ss-ta-tt").textContent = !ta ? "" : `${tenTa}: ${ta.diem.length} ảnh` + (ta.ktt !== null ? `, kinh tuyến trục ${ta.ktt}°` : ", không ghi kinh tuyến trục") +
        (ta.loi.length ? `. Bỏ qua ${ta.loi.length} dòng không đọc được: dòng ${ta.loi.slice(0, 5).map((l) => l[0]).join(", ")}` : "") + ".";
      $("ss-xuat").disabled = !(kq && ta && ta.diem.length && !lech);
      $("ss-chep").disabled = !kq;
      $("ss-bao").replaceChildren(...bao.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
      $("ss-bao").hidden = !bao.length;
      tinh.base = base; tinh.rtk = rtk;
      veBanDo(base, rtk, kq);
    }

    $("ss-sao").addEventListener("input", () => { nho.ghi("sao", $("ss-sao").value); tinh(); });
    $("ss-ta").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      ta = docTA(await f.text()); tenTa = f.name; e.target.value = "";
      tinh();
    });
    $("ss-xuat").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([xuatFix(ta.diem, kq)], { type: "text/plain" }));
      a.download = "FIX.txt"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    });
    // chép đúng bố cục A1:D3 của RUN1.xlsm (Đông, Bắc, cao)
    $("ss-chep").addEventListener("click", async () => {
      const d = (t, p) => [t, so(p.y, 4), so(p.x, 4), so(p.h, 4)].join("\t");
      const t = [d("DBASE", tinh.base), d("RTK", tinh.rtk), ["(2-1)", so(kq.dE, 4), so(kq.dN, 4), so(kq.dH, 4)].join("\t")].join("\n");
      let ok = true;
      try { await navigator.clipboard.writeText(t); } catch (_) { ok = false; }
      $("ss-chep").textContent = ok ? "Đã chép" : "Không chép được";
      setTimeout(() => { $("ss-chep").textContent = "Chép 3 dòng cho Excel"; }, 2000);
    });
    cot.base.doc(); cot.rtk.doc();
  });
})(typeof window !== "undefined" ? window : globalThis);
