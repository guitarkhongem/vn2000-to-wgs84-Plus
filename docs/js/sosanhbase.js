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

  // Ô nhập một số: nhận "17.219916739 N", "5.402m", dấu phẩy thập phân
  function docSo(s) {
    const t = String(s).trim().replace(/\s*(°|[NEBĐ]|m)$/i, "").replace(/−/g, "-");
    return t === "" ? NaN : (() => { try { return VN.toFloat(t); } catch (_) { return NaN; } })();
  }

  Object.assign(VN, { ssDoiDiem: doiDiem, ssSoSanh: soSanh, ssDocTA: docTA, ssXuatFix: xuatFix, ssDocSo: docSo });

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
    const he = (ten) => document.querySelector(`input[name="${ten}"]:checked`).value;

    // kinh tuyến trục
    const theo = {};
    for (const [tinh, k] of Object.entries(VN.LON0_BY_PROVINCE)) (theo[k] = theo[k] || []).push(tinh);
    for (const k of Object.keys(theo).map(Number).sort((a, b) => a - b)) {
      const o = new Option(`${k}° (${theo[k].join(", ")})`, k);
      $("ss-ktt").add(o);
    }
    $("ss-ktt").value = nho.lay("ktt", "106");
    if (!$("ss-ktt").value) $("ss-ktt").value = "106";
    $("ss-sao").value = nho.lay("sao", "1.8");

    let diemRtk = [], ta = null, tenTa = "", kq = null;

    function nhanO() {
      const w = he("ss-he-base") === "wgs";
      $("ss-n1").textContent = w ? "Vĩ độ (Latitude)" : "X (Bắc), m";
      $("ss-n2").textContent = w ? "Kinh độ (Longitude)" : "Y (Đông), m";
      $("ss-n3").textContent = w ? "Cao elipxoid (Ellipsoidal Height), m" : "H, m";
      $("ss-dan").placeholder = he("ss-he-rtk") === "wgs" ? "Tên  Vĩ độ  Kinh độ  H" : "Tên  X(Bắc)  Y(Đông)  H, mỗi điểm một dòng";
    }

    function docRtk() {
      const cu = $("ss-chon").selectedIndex;
      const r = (he("ss-he-rtk") === "wgs" ? VN.parseWgs84 : VN.parseCoordinates)($("ss-dan").value.replace(/^\uFEFF/, ""));
      diemRtk = r.points;
      $("ss-chon").replaceChildren(...diemRtk.map((p, i) => new Option(`${p[0]}: ${p[1]}; ${p[2]}; ${p[3]}`, i)));
      if (diemRtk.length) $("ss-chon").selectedIndex = Math.min(Math.max(cu, 0), diemRtk.length - 1);
      const t = [];
      if (diemRtk.length) t.push(`Đọc được ${diemRtk.length} điểm.`);
      if (r.daoXY) t.push(`${r.daoXY} điểm ghi Đông trước Bắc, đã tự đảo.`);
      if (r.errors.length) t.push(`Bỏ qua ${r.errors.length} dòng: ${r.errors.slice(0, 3).map((e) => `"${String(e[0]).slice(0, 40)}" (${e[1]})`).join("; ")}`);
      $("ss-doc").textContent = t.join(" ");
    }

    function bang(id, d) {
      const v = d ? [so(d.x, 4), so(d.y, 4), so(d.h, 4), so(d.lat, 9), so(d.lon, 9), so(d.hw, 4)] : Array(6).fill("–");
      $(id).querySelectorAll("td").forEach((td, i) => { td.textContent = v[i]; });
    }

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
      const lon0 = Number($("ss-ktt").value), sao = docSo($("ss-sao").value);
      const bao = [];
      let base = null, rtk = null;
      const o = ["ss-b1", "ss-b2", "ss-b3"].map((i) => $(i).value);
      const b = o.map(docSo);
      if (b.every(Number.isFinite)) {
        const w = he("ss-he-base") === "wgs";
        const dung = w ? b[0] >= 8 && b[0] <= 24 && b[1] >= 102 && b[1] <= 115
          : b[0] >= 500000 && b[0] <= 2650000 && b[1] >= 330000 && b[1] <= 670000;
        if (dung) base = doiDiem(w ? "wgs" : "vn", b[0], b[1], b[2], lon0);
        else bao.push(w ? "DBASE: vĩ độ / kinh độ nằm ngoài Việt Nam, kiểm tra lại." : "DBASE: X là hướng Bắc, Y là hướng Đông (có 500 000 m), kiểm tra lại.");
      } else if (o.some((s, i) => s.trim() && !Number.isFinite(b[i]))) bao.push("DBASE: có ô không phải số.");
      const p = diemRtk[$("ss-chon").selectedIndex];
      if (p) {
        rtk = doiDiem(he("ss-he-rtk"), p[1], p[2], p[3], lon0);
        if (p[3] === 0) bao.push("Điểm RTK có H = 0 hoặc thiếu H, nên ΔH có thể sai.");
      }
      bang("ss-kq-base", base); bang("ss-kq-rtk", rtk);

      kq = base && rtk && Number.isFinite(sao) ? soSanh(base, rtk, sao) : null;
      if (!Number.isFinite(sao)) bao.push("Chiều cao sào không phải số.");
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

    // dán cả dòng "vĩ kinh cao" vào ô đầu → tự tách ba ô
    $("ss-b1").addEventListener("paste", (e) => {
      const t = e.clipboardData.getData("text").trim().split(/[\t\s;]+|,(?=\s)|,(?=-?\d+\.)/).filter((s) => /\d/.test(s));
      if (t.length !== 3) return;
      e.preventDefault();
      t.forEach((s, i) => { $("ss-b" + (i + 1)).value = s; });
      tinh();
    });
    ["ss-b1", "ss-b2", "ss-b3"].forEach((i) => $(i).addEventListener("input", tinh));
    $("ss-dan").addEventListener("input", () => { docRtk(); tinh(); });
    $("ss-chon").addEventListener("change", tinh);
    $("ss-ktt").addEventListener("change", () => { nho.ghi("ktt", $("ss-ktt").value); tinh(); });
    $("ss-sao").addEventListener("input", () => { nho.ghi("sao", $("ss-sao").value); tinh(); });
    document.querySelectorAll("input[type=radio]").forEach((r) => r.addEventListener("change", () => { nhanO(); docRtk(); tinh(); }));
    $("ss-file").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      $("ss-dan").value = await f.text(); e.target.value = "";
      docRtk(); tinh();
    });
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
    nhanO(); docRtk(); tinh();
  });
})(typeof window !== "undefined" ? window : globalThis);
