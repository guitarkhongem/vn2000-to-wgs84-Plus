/*
 * Nối điểm theo view / theo fence và Modify element (như MicroStation) cho bảng Kết quả.
 *  - Phạm vi: tất cả điểm | các điểm trong khung bản đồ (view, tự cập nhật khi kéo / phóng) | trong fence chữ nhật, đa giác.
 *  - Thứ tự: theo tên điểm (như cũ) hoặc "điểm gần nhất" (đường nối ngắn, không cắt nhau).
 *  - Modify element: kéo đỉnh, kéo giữa cạnh để thêm đỉnh, bỏ đỉnh, chạm điểm đo để đưa vào ranh. Chỉ đổi RANH NỐI:
 *    toạ độ điểm đo trong bảng không bao giờ bị sửa; đỉnh đặt ngoài điểm đo là đỉnh tự do (M1, M2…), X Y VN-2000 của nó
 *    tính bằng VN.wgs84ToVn2000 theo kinh tuyến trục của bảng.
 *  - Bắt điểm khi sửa: điểm đo và góc thửa (hình thửa đang hiện) trong 12 px, có kính lúp; nhiều điểm sát nhau thì hỏi chọn (kinhlup.js).
 * app.js hỏi VN.noiDiem.lay(rows) để vẽ ranh, tính diện tích, xuất DGN / My Maps. Hàm thuần VN.nd* có test trong tests.html.
 */
(function (root) {
  "use strict";
  root.VN = root.VN || {};
  const VN = root.VN;
  const TRUNG = 0.05;        // m — đo lặp cùng một chỗ
  const TOI_DA_GAN = 500;    // số điểm tối đa cho thứ tự "điểm gần nhất"

  // bỏ điểm cách một điểm trước đó ≤ sai (m) trên mặt phẳng VN-2000 (một góc đo hai lần → cạnh dài 0)
  function boTrung(rows, sai = TRUNG) {
    const o = new Map(), ds = [];
    for (const r of rows) {
      const i = Math.floor(r.x / sai), j = Math.floor(r.y / sai);
      let co = false;
      for (let a = -1; a <= 1 && !co; a++) for (let b = -1; b <= 1 && !co; b++)
        co = (o.get(`${i + a},${j + b}`) || []).some((q) => Math.hypot(q.x - r.x, q.y - r.y) <= sai);
      if (co) continue;
      const k = `${i},${j}`; if (!o.has(k)) o.set(k, []);
      o.get(k).push(r); ds.push(r);
    }
    return ds;
  }

  // Thứ tự nối ngắn nhất gần đúng: láng giềng gần nhất từ vài điểm đầu, cải thiện bằng 2-opt và dời khúc 1–3 điểm.
  // Vòng tối ưu 2-opt không tự cắt. kin = false: đường hở, hai đầu tự do.
  function thuTuGan(rows, kin = true) {
    const n = rows.length;
    if (n < 3) return rows.slice();
    const kc = (a, b) => (a == null || b == null ? 0 : Math.hypot(rows[a].x - rows[b].x, rows[a].y - rows[b].y));
    const truoc = (t, i) => (i > 0 ? t[i - 1] : kin ? t[t.length - 1] : null), sau = (t, j) => (j < t.length - 1 ? t[j + 1] : kin ? t[0] : null);
    const dai = (t) => { let s = 0; for (let i = 0; i < n - (kin ? 0 : 1); i++) s += kc(t[i], t[(i + 1) % n]); return s; };
    const toiUu = (t) => {
      for (let vong = 0, doi = true; doi && vong < 80; vong++) {
        doi = false;
        for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
          if (kin && i === 0 && j === n - 1) continue;
          const a = truoc(t, i), d = sau(t, j);
          if (kc(a, t[j]) + kc(t[i], d) - kc(a, t[i]) - kc(t[j], d) < -1e-7) {
            for (let p = i, q = j; p < q; p++, q--) [t[p], t[q]] = [t[q], t[p]];
            doi = true;
          }
        }
        for (let L = 1; L <= 3 && L < n - 2; L++) for (let i = 0; i + L <= n; i++) {
          const a = truoc(t, i), d = sau(t, i + L - 1), k = t.slice(i, i + L), dau = k[0], cuoi = k[L - 1];
          const bot = kc(a, dau) + kc(cuoi, d) - kc(a, d);
          if (bot < 1e-7) continue;
          const con = t.slice(0, i).concat(t.slice(i + L));
          let tot = -1e-7, vt = -1, dao = false;
          for (let p = 0; p <= con.length; p++) {
            if (kin && p === con.length) break;
            const u = p > 0 ? con[p - 1] : kin ? con[con.length - 1] : null, v = p < con.length ? con[p] : null, g = kc(u, v);
            const x = kc(u, dau) + kc(cuoi, v) - g - bot, y = kc(u, cuoi) + kc(dau, v) - g - bot;
            if (x < tot) { tot = x; vt = p; dao = false; }
            if (y < tot) { tot = y; vt = p; dao = true; }
          }
          if (vt >= 0) { con.splice(vt, 0, ...(dao ? k.reverse() : k)); for (let p = 0; p < n; p++) t[p] = con[p]; doi = true; }
        }
      }
      return t;
    };
    let best = null, bd = Infinity;
    const so = Math.min(n, n > 300 ? 1 : n > 150 ? 3 : 8);
    for (let s = 0; s < so; s++) {
      const dau = Math.floor((s * n) / so), con = new Set(rows.keys()), t = [dau]; con.delete(dau);
      while (con.size) {
        const c = t[t.length - 1]; let k = -1, m = Infinity;
        for (const x of con) { const e = kc(c, x); if (e < m) { m = e; k = x; } }
        t.push(k); con.delete(k);
      }
      toiUu(t);
      const L = dai(t); if (L < bd - 1e-7) { bd = L; best = t; }
    }
    let ra = best.map((i) => rows[i]);
    const so2 = (a, b) => VN.comparePointNames(String(a.name), String(b.name));
    if (kin) {      // bắt đầu từ tên nhỏ nhất, đi về phía tên nhỏ hơn
      let k = 0; ra.forEach((r, i) => { if (so2(r, ra[k]) < 0) k = i; });
      ra = ra.slice(k).concat(ra.slice(0, k));
      if (so2(ra[n - 1], ra[1]) < 0) ra = [ra[0], ...ra.slice(1).reverse()];
    } else if (so2(ra[n - 1], ra[0]) < 0) ra.reverse();
    return ra;
  }

  // số cặp cạnh cắt nhau (cắt thật, không tính chung đỉnh)
  function catNhau(rows, kin = true) {
    const n = rows.length, m = kin && n > 2 ? n : n - 1; let c = 0;
    const h = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) {
      const a = rows[i], b = rows[(i + 1) % n], p = rows[j], q = rows[(j + 1) % n];
      if (a === q) continue;
      if (h(a, b, p) * h(a, b, q) < 0 && h(p, q, a) * h(p, q, b) < 0) c++;
    }
    return c;
  }

  // vị trí chèn điểm r vào ranh sao cho chiều dài tăng ít nhất (chỉ số để splice)
  function viTriChen(rows, r, kin = true) {
    const n = rows.length, kc = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let vt = n, m = Infinity;
    for (let i = 0; i < (kin && n > 2 ? n : n - 1); i++) {
      const a = rows[i], b = rows[(i + 1) % n], d = kc(a, r) + kc(r, b) - kc(a, b);
      if (d < m) { m = d; vt = i + 1; }
    }
    if (!kin && n) { if (kc(rows[0], r) < m) { m = kc(rows[0], r); vt = 0; } if (kc(rows[n - 1], r) < m) vt = n; }
    return vt;
  }
  const trongFence = (rows, fence) => {
    const g = { type: "Polygon", coordinates: [fence.concat([fence[0]])] };
    return rows.filter((r) => VN.pointInGeometry(r.lon, r.lat, g));
  };
  Object.assign(VN, { ndBoTrung: boTrung, ndThuTuGan: thuTuGan, ndCatNhau: catNhau, ndViTriChen: viTriChen, ndTrongFence: trongFence });
  if (typeof document === "undefined") return;

  // ===================================================================== giao diện
  const $ = (id) => document.getElementById(id);
  const S = { map: null, h: null, che: "tat", thu: "ten", kin: true, khoa: false, fence: null, dinh: null, dang: null, tt: {}, so: 0, giu: null };
  // dang: null | { kieu: "cn" | "dg", pts, chuot } (đang đặt fence) | { kieu: "sua", goc, undo, mk, chon }

  // rows (đã sắp theo tên) → { rows: đỉnh theo thứ tự nối, kin, rieng: khác cách nối mặc định "tất cả, theo tên, khép kín" }
  function lay(rows) {
    const rieng = S.che !== "tat" || S.thu !== "ten" || !S.kin || !!S.dinh;
    if (S.dinh) { S.tt = { n: S.dinh.length, sua: true }; return { rows: S.dinh, kin: S.kin, rieng }; }
    if (!rieng || !S.map) { S.tt = { n: rows.length }; return { rows, kin: true, rieng: false }; }
    let ds = rows;
    if (S.che === "view") {
      if (S.khoa && S.giu) ds = S.giu;
      else { const b = VN.khungNhin ? VN.khungNhin(S.map) : S.map.getBounds(); ds = rows.filter((r) => b.contains([r.lon, r.lat])); S.giu = ds; }
    } else if (S.che === "fence" && S.fence) ds = trongFence(rows, S.fence);
    const n0 = ds.length; ds = boTrung(ds);
    const nhieu = S.thu === "gan" && ds.length > TOI_DA_GAN;
    if (S.thu === "gan" && !nhieu) ds = thuTuGan(ds, S.kin);
    S.tt = { n: ds.length, trung: n0 - ds.length, nhieu };
    return { rows: ds, kin: S.kin, rieng };
  }
  const nay = () => S.h.nay();          // { rows, kin, rieng } đang vẽ trên bản đồ (app.js giữ)

  function veTt() {
    const mo = S.h.join(), k = nay(), n = k.rows.length, t = S.tt;
    document.querySelectorAll("[data-nd]").forEach((b) => b.setAttribute("aria-pressed", String(mo && !S.dinh && b.dataset.nd === (S.che === "fence" ? S.fk : S.che))));
    $("nd-them").hidden = !mo;
    if (!mo) return;
    $("nd-khoa-o").hidden = S.che !== "view" || !!S.dinh;
    $("nd-thu").value = S.thu; $("nd-kin").checked = S.kin; $("nd-khoa").checked = S.khoa;
    $("nd-thu").disabled = !!S.dinh;
    $("nd-lai").hidden = !S.dinh;
    $("nd-sua").disabled = n < 2; $("nd-luu").disabled = n < 2;
    const pham = S.dinh ? "Ranh đã sửa bằng Modify element" : S.che === "view" ? (S.khoa ? "View đã giữ" : "Trong view") : S.che === "fence" ? "Trong fence" : "Tất cả điểm";
    const cb = [];
    if (t.trung) cb.push(`bỏ ${t.trung} điểm đo trùng vị trí (≤ 5 cm)`);
    let cat = 0; if (n >= 4 && n <= 600) cat = catNhau(k.rows, k.kin);
    $("nd-tt").innerHTML = `${pham}: <b>${n} đỉnh</b>${cb.length ? " · " + cb.join(" · ") : ""}` +
      (n < 2 && S.che !== "tat" ? `<br><span class="nd-canh">Chưa đủ điểm để nối. ${S.che === "view" ? "Kéo / thu nhỏ bản đồ tới chỗ có điểm." : "Vẽ lại fence bao quanh các điểm."}</span>` : "") +
      (t.nhieu ? `<br><span class="nd-canh">Hơn ${TOI_DA_GAN} điểm nên vẫn nối theo tên. Phóng gần hoặc dùng fence nhỏ hơn.</span>` : "") +
      (cat ? `<br><span class="nd-canh">⚠ Ranh tự cắt ${cat} chỗ, diện tích không đúng. ${S.dinh ? "Sửa tiếp bằng Modify element." : S.thu === "ten" ? "Thử thứ tự “Điểm gần nhất” hoặc sửa bằng Modify element." : "Sửa bằng Modify element."}</span>` : "");
  }
  function boSua() {        // đổi cách nối thì mất ranh đã sửa → hỏi trước
    if (!S.dinh) return true;
    if (!confirm("Bỏ ranh đã sửa bằng Modify element và nối lại từ đầu?")) return false;
    S.dinh = null; return true;
  }
  function doiChe(c) {
    if (S.dang) ra(true);
    if (c === "cn" || c === "dg") { batFence(c); return; }
    if (!boSua()) { veTt(); return; }
    S.che = c; S.khoa = false; S.giu = null; S.fence = null; S.h.store.set("ndChe", c);
    veFence(); S.h.batJoin(); S.h.ve(); veTt();
  }

  // ---- lớp fence trên bản đồ
  function veFence() {
    const src = S.map.getSource("nd"); if (!src) return;
    const fs = [], d = S.dang, them = (type, coordinates) => fs.push({ type: "Feature", properties: {}, geometry: { type, coordinates } });
    if (d && d.kieu === "cn") {
      if (d.pts.length && d.chuot) { const r = chuNhat(d.pts[0], d.chuot); them("Polygon", [r.concat([r[0]])]); }
      d.pts.forEach((p) => them("Point", p));
    } else if (d && d.kieu === "dg") {
      const l = d.pts.concat(d.chuot ? [d.chuot] : []);
      if (l.length >= 3) them("Polygon", [l.concat([l[0]])]); else if (l.length === 2) them("LineString", l);
      d.pts.forEach((p) => them("Point", p));
    } else if (S.che === "fence" && S.fence && S.h.join() && !S.dinh) them("Polygon", [S.fence.concat([S.fence[0]])]);
    src.setData({ type: "FeatureCollection", features: fs });
  }
  // chữ nhật song song màn hình (như Fence Block theo view, kể cả khi bản đồ xoay)
  function chuNhat(a, b) {
    const p = S.map.project(a), q = S.map.project(b);
    return [[p.x, p.y], [q.x, p.y], [q.x, q.y], [p.x, q.y]].map((c) => { const l = S.map.unproject(c); return [l.lng, l.lat]; });
  }

  // ---- vào / ra chế độ thao tác trên bản đồ
  function vao(d, tieu, goi) {
    if (VN.dangGhim || VN.dangVe) { S.h.toast("Đang vẽ hình / đặt ghim. Xong việc đó trước"); return false; }
    S.dang = d; VN.dangVe = true;
    S.map.getContainer().classList.add("hv-dang-ve");
    S.map.doubleClickZoom.disable();
    $("nd-thanh").hidden = false; $("nd-thanh-tieu").textContent = tieu; $("nd-thanh-goi").textContent = goi;
    if (window.matchMedia("(max-width: 820px)").matches) S.map.getContainer().scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  }
  function ra(huy) {
    const d = S.dang; if (!d) return;
    anLup();
    if (d.kieu === "sua") {
      d.mk.forEach((m) => m.remove());
      const nhu = S.dinh.length === d.dau.length && S.dinh.every((r, i) => r === d.dau[i]);
      if (huy || nhu) S.dinh = d.goc;
    }
    S.dang = null; $("nd-thanh").hidden = true;
    S.map.getContainer().classList.remove("hv-dang-ve");
    setTimeout(() => { if (!S.dang) VN.dangVe = false; }, 0);     // cú bấm kết thúc không mở ô thông tin của lớp khác
    setTimeout(() => { if (!VN.dangVe) S.map.doubleClickZoom.enable(); }, 350);
    veFence(); S.h.ve(); veTt();
  }
  function veThanh() {
    const d = S.dang; if (!d) return;
    const sua = d.kieu === "sua";
    $("nd-bo").hidden = d.kieu === "cn"; $("nd-bo").disabled = sua ? !d.undo.length : !d.pts.length;
    $("nd-bo").textContent = sua ? "↶ Hoàn tác" : "↶ Bỏ đỉnh cuối";
    $("nd-xoa").hidden = !sua; $("nd-xoa").disabled = !sua || d.chon < 0;
    $("nd-xong").hidden = d.kieu === "cn"; $("nd-bat").hidden = !sua;
    K().capNhatO();
    let t = "";
    if (sua) {
      const R = S.dinh, f = S.h.fmt, c = d.chon >= 0 ? R[d.chon] : null;
      let dai = 0; for (let i = 0; i < R.length - (S.kin && R.length > 2 ? 0 : 1); i++) { const a = R[i], b = R[(i + 1) % R.length]; dai += VN.geodesicDistance(a.lat, a.lon, b.lat, b.lon); }
      t = (S.kin && R.length > 2 ? `Diện tích VN-2000 <b>${f(VN.shoelaceArea(R.map((r) => [r.x, r.y])), 1)} m²</b> · chu vi ` : "Dài ") + `${f(dai, 2)} m · ${R.length} đỉnh` +
        (c ? `<br>Đang chọn: <b>${S.h.escapeHtml(c.name)}</b>${c.bat ? ` (bắt vào ${S.h.escapeHtml(c.bat)})` : c.tuDo ? " (đỉnh tự do)" : ""} · X ${f(c.x, 3)} · Y ${f(c.y, 3)}` : "") +
        (d.an ? `<br><small class="muted">Phóng gần hơn để hiện đủ núm sửa</small>` : "");
    } else t = `<small class="muted">${d.kieu === "cn" ? (d.pts.length ? "Bấm góc đối diện" : "Bấm góc thứ nhất") : `${d.pts.length} đỉnh`}</small>`;
    $("nd-thanh-do").innerHTML = t;
  }

  // ---- fence
  function batFence(k) {
    if (!S.h.getRows().length) { S.h.toast("Chưa có điểm nào. Chuyển đổi toạ độ trước"); return; }
    if (!vao({ kieu: k, pts: [], chuot: null }, k === "cn" ? "▭ Fence chữ nhật" : "⬠ Fence đa giác",
      k === "cn" ? "Bấm hai góc đối diện quanh các điểm cần nối · Esc: huỷ" : "Bấm từng đỉnh quanh các điểm cần nối · bấm đúp, chạm lại đỉnh đầu hoặc ✓ Xong để kết thúc · Esc: huỷ")) return;
    veFence(); veThanh();
  }
  function xongFence() {
    const d = S.dang, f = d.kieu === "cn" ? chuNhat(d.pts[0], d.pts[1]) : d.pts;
    if (f.length < 3) { S.h.toast("Fence cần ít nhất 3 đỉnh"); return; }
    if (!boSua()) { ra(true); return; }
    S.che = "fence"; S.fk = d.kieu; S.fence = f; S.khoa = false;
    S.h.batJoin(); ra();
    const n = nay().rows.length; S.h.toast(n >= 2 ? `Đã nối ${n} điểm trong fence` : "Trong fence không đủ điểm để nối");
  }
  function bamFence(e) {
    const d = S.dang, p = [e.lngLat.lng, e.lngLat.lat], gan = (c, px) => { const q = S.map.project(c); return Math.hypot(q.x - e.point.x, q.y - e.point.y) < px; };
    if (d.pts.length && gan(d.pts[d.pts.length - 1], 5)) return;            // lần bấm thứ hai của bấm đúp
    if (d.kieu === "dg" && d.pts.length >= 3 && gan(d.pts[0], 12)) { xongFence(); return; }
    d.pts.push(p);
    if (d.kieu === "cn" && d.pts.length === 2) { xongFence(); return; }
    veFence(); veThanh();
  }

  // ---- Modify element
  function batSua() {
    const k = nay(); if (k.rows.length < 2) { S.h.toast("Chưa có ranh nối để sửa"); return; }
    const goc = S.dinh;
    if (!vao({ kieu: "sua", goc, dau: k.rows.slice(), undo: [], mk: [], chon: -1 }, "✎ Modify element",
      "Kéo đỉnh (tự bắt vào điểm đo, góc thửa; nhìn kính lúp) · kéo chấm nhỏ giữa cạnh để thêm đỉnh · chạm điểm đo chưa nối để đưa vào ranh · bấm đúp đỉnh hoặc 🗑 để bỏ")) return;
    S.dinh = k.rows.slice(); veFence(); nut(); veThanh();
  }
  // ---- bắt điểm, kính lúp: phần dùng chung ở kinhlup.js
  const K = () => VN.kinhLup, anLup = () => { if (K()) K().an(); };
  const ungVien = (ll, goc) => K().ungVien(ll, { goc });
  // đỉnh ranh ứng với một điểm bắt được: điểm đo → chính dòng đó; góc thửa → đỉnh tự do đặt đúng góc
  const dinhTu = (u, ten) => (u.r ? u.r : { ...tuDo({ lat: u.lat, lng: u.lon }, ten), bat: u.ten });
  // vừa đổi đỉnh S.dang.chon mà quanh đó có nhiều điểm sát nhau → cho chọn lại
  function hoiChon(ll, ung, ten, tu) {
    const r = S.dinh[S.dang.chon];
    K().hoi(ll, ung, { goc: ung.some((u) => u.goc), tuDo: tu }, (u) => {
      const i = S.dinh.indexOf(r); if (!S.dang || i < 0) return;
      S.dinh = S.dinh.slice(); S.dinh[i] = u ? dinhTu(u, ten) : tuDo(ll, ten); doiXong(i);
    });
  }
  const ghi = () => { const u = S.dang.undo; u.push(S.dinh.slice()); if (u.length > 200) u.shift(); };
  const batDiem = (ll) => { const u = ungVien(ll, false)[0]; return u ? u.r : null; };     // điểm đo gần nhất trong tầm bắt
  // đang kéo: đỉnh bắt thử vào điểm gần nhất (thấy ngay ranh, diện tích); thả: chốt
  function keoToi(i, ll, ten) { S.dang.chon = i; const u = ungVien(ll, true)[0]; S.dinh[i] = u ? dinhTu(u, ten || "…") : tuDo(ll, ten || "…"); S.h.veNhanh(); veThanh(); K().hien(ll, { goc: true }); }
  function thaTai(i, ll, ten) {
    const ung = ungVien(ll, true); S.dinh[i] = ung[0] ? dinhTu(ung[0], ten) : tuDo(ll, ten);
    const t = S.dinh[i].tuDo ? S.dinh[i].name : ten; doiXong(i); hoiChon(ll, ung, t, true);
  }
  function tuDo(ll, ten) {
    const [x, y] = VN.wgs84ToVn2000(ll.lat, ll.lng, 0, S.h.getLon0());
    return { name: ten || `M${++S.so}`, x, y, h: 0, lat: ll.lat, lon: ll.lng, hw: 0, tuDo: true };
  }
  function doiXong(chon) {
    const R = S.dinh, giu = R[chon];                        // hai đỉnh liền nhau cùng một điểm → còn một
    const ds = R.filter((r, i) => !(R.length > 2 && r === R[(i + 1) % R.length] && (S.kin || i < R.length - 1)));
    S.dinh = ds; S.dang.chon = giu ? ds.indexOf(giu) : -1;
    S.h.ve(); nut(); veThanh(); veTt();
  }
  function boDinh(i) {
    const min = S.kin ? 3 : 2;
    if (i < 0 || S.dinh.length <= min) { if (i >= 0) S.h.toast(`Ranh cần ít nhất ${min} đỉnh`); return; }
    ghi(); S.dinh = S.dinh.filter((_, k) => k !== i); doiXong(-1);
  }
  function nut() {
    const d = S.dang; if (!d || d.kieu !== "sua") return;
    d.mk.forEach((m) => m.remove()); d.mk = [];
    const R = S.dinh, n = R.length, b = S.map.getBounds(); let dem = 0; d.an = false;
    const trong = (c) => { if (!b.contains(c)) return false; if (dem >= 300) { d.an = true; return false; } dem++; return true; };
    const taoNut = (lop, title, c) => {
      const el = document.createElement("div"); el.className = lop; el.title = title; el.style.borderColor = "#1e66f5";
      const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(c).addTo(S.map); d.mk.push(m); return [m, el];
    };
    R.forEach((r, i) => {
      if (!trong([r.lon, r.lat])) return;
      const [m, el] = taoNut("hv-dinh nd-dinh" + (i === d.chon ? " nd-chon" : ""), `${r.name}: kéo để dời, bấm đúp để bỏ`, [r.lon, r.lat]);
      m.on("dragstart", () => { anLup(); ghi(); d.keo = true; d.ten = r.tuDo ? r.name : null; });
      m.on("drag", () => keoToi(i, m.getLngLat(), d.ten));
      m.on("dragend", () => { d.keo = false; thaTai(i, m.getLngLat(), d.ten); });
      el.addEventListener("click", () => {
        d.chon = i; d.mk.forEach((x) => x.getElement().classList.remove("nd-chon")); el.classList.add("nd-chon"); veThanh();
      });
      el.addEventListener("dblclick", (ev) => { ev.preventDefault(); ev.stopPropagation(); boDinh(i); });
    });
    for (let i = 0; i < (S.kin && n > 2 ? n : n - 1); i++) {
      const p = R[i], q = R[(i + 1) % n], c = [(p.lon + q.lon) / 2, (p.lat + q.lat) / 2];
      const u = S.map.project([p.lon, p.lat]), v = S.map.project([q.lon, q.lat]);
      if (Math.hypot(u.x - v.x, u.y - v.y) < 30 || !trong(c)) continue;      // cạnh quá ngắn trên màn hình: phóng gần mới thêm đỉnh
      const [m, el] = taoNut("hv-giua", "Kéo để thêm đỉnh", c);
      el.addEventListener("click", () => {        // điểm đo nằm ngay dưới chấm giữa cạnh → đưa vào ranh
        const r = batDiem(m.getLngLat()); if (!r || S.dinh.includes(r)) return;
        ghi(); S.dinh.splice(i + 1, 0, r); doiXong(i + 1);
      });
      m.on("dragstart", () => { anLup(); ghi(); d.keo = true; S.dinh.splice(i + 1, 0, tuDo(m.getLngLat(), "…")); });
      m.on("drag", () => keoToi(i + 1, m.getLngLat(), null));
      m.on("dragend", () => { d.keo = false; thaTai(i + 1, m.getLngLat(), null); });
    }
  }
  function bamSua(e) {
    if (e.originalEvent && e.originalEvent.target !== S.map.getCanvas()) return;     // bấm trúng núm sửa
    anLup();
    const ung = ungVien(e.lngLat, false).filter((u) => !S.dinh.includes(u.r)), r = ung[0] && ung[0].r;
    if (!r) return;
    ghi(); const i = viTriChen(S.dinh, r, S.kin); S.dinh.splice(i, 0, r); doiXong(i); hoiChon(e.lngLat, ung, null, false);
  }
  function hoanTac() {
    const d = S.dang; if (!d) return;
    anLup();
    if (d.kieu !== "sua") { d.pts.pop(); veFence(); veThanh(); return; }
    if (d.undo.length) { S.dinh = d.undo.pop(); d.chon = -1; S.h.ve(); nut(); veThanh(); veTt(); }
  }
  function xong() { const d = S.dang; if (!d) return; if (d.kieu === "sua") ra(); else xongFence(); }

  function luuHinh() {
    const k = nay(), R = k.rows; if (R.length < 2 || !VN.hinhVeThem) return;
    const kin = k.kin && R.length >= 3, do2 = R.filter((r) => !r.tuDo).map((r) => String(r.name)).sort(VN.comparePointNames);
    const ten = `${kin ? "Thửa" : "Tuyến"} ${do2.length > 1 ? `${do2[0]}–${do2[do2.length - 1]}` : do2[0] || ""}`.trim();
    VN.hinhVeThem({ loai: kin ? "vung" : "duong", ten, pts: R.map((r) => [r.lon, r.lat]) });
    S.h.toast(`Đã lưu “${ten}” vào mục ✏️ Vẽ hình (xuất KML, DXF, DGN ở đó)`);
  }

  // gọi khi chuyển đổi toạ độ mới: ranh đã sửa thuộc bộ điểm cũ
  function datLai(rows) {
    if (S.dang) ra(true);
    if (S.dinh && S.h) S.h.toast("Ranh đã sửa của bộ điểm trước đã bỏ");
    S.dinh = null; S.khoa = false; S.giu = null; S.so = 0;
    if (S.che === "fence" && (!S.fence || trongFence(rows, S.fence).length < 2)) { S.che = "tat"; S.fence = null; }
    if (S.map) veFence();
  }

  function init(map, h) {
    S.map = map; S.h = h;
    S.che = h.store.get("ndChe", "tat") === "view" ? "view" : "tat";
    S.thu = h.store.get("ndThu", "ten") === "gan" ? "gan" : "ten"; S.kin = h.store.get("ndKin", "1") === "1";
    map.addSource("nd", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({ id: "nd-fill", type: "fill", source: "nd", filter: ["==", "$type", "Polygon"], paint: { "fill-color": "#d946ef", "fill-opacity": 0.07 } });
    map.addLayer({ id: "nd-line", type: "line", source: "nd", filter: ["!=", "$type", "Point"], paint: { "line-color": "#d946ef", "line-width": 2, "line-dasharray": [3, 2] } });
    map.addLayer({ id: "nd-diem", type: "circle", source: "nd", filter: ["==", "$type", "Point"], paint: { "circle-radius": 4.5, "circle-color": "#fff", "circle-stroke-color": "#d946ef", "circle-stroke-width": 2 } });
    document.querySelectorAll("[data-nd]").forEach((b) => b.addEventListener("click", () => doiChe(b.dataset.nd)));
    $("nd-thu").addEventListener("change", (e) => { S.thu = e.target.value; h.store.set("ndThu", S.thu); h.ve(); veTt(); });
    $("nd-kin").addEventListener("change", (e) => { S.kin = e.target.checked; h.store.set("ndKin", S.kin ? "1" : "0"); h.ve(); nut(); veThanh(); veTt(); });
    $("nd-khoa").addEventListener("change", (e) => { S.khoa = e.target.checked; h.ve(); veTt(); });
    $("nd-sua").addEventListener("click", () => { if (S.dang) { ra(true); return; } batSua(); });
    $("nd-luu").addEventListener("click", luuHinh);
    $("nd-lai").addEventListener("click", () => { if (S.dang) ra(true); if (boSua()) { veFence(); h.ve(); veTt(); } });
    $("nd-bo").addEventListener("click", hoanTac);
    $("nd-xoa").addEventListener("click", () => boDinh(S.dang.chon));
    $("nd-huy").addEventListener("click", () => ra(true));
    $("nd-xong").addEventListener("click", xong);
    map.on("click", (e) => { if (!S.dang) return; if (S.dang.kieu === "sua") bamSua(e); else bamFence(e); });
    map.on("dblclick", (e) => { if (S.dang && S.dang.kieu === "dg") { e.preventDefault(); if (S.dang.pts.length >= 3) xongFence(); } });
    // rê chuột sát điểm đo → kính lúp (điện thoại: chỉ khi kéo đỉnh)
    const re = window.matchMedia("(hover: hover)");
    map.on("mousemove", (e) => {
      const d = S.dang; if (!d || d.kieu !== "sua" || d.keo || K().dangHoi() || !re.matches) return;
      if (ungVien(e.lngLat, false).length) K().hien(e.lngLat); else if (K().dangHien()) anLup();
    });
    map.on("mouseout", () => { if (S.dang && !S.dang.keo && !K().dangHoi()) anLup(); });
    map.on("movestart", () => { if (S.dang && !S.dang.keo) anLup(); });
    map.on("mousemove", (e) => { const d = S.dang; if (!d || d.kieu === "sua" || !d.pts.length) return; d.chuot = [e.lngLat.lng, e.lngLat.lat]; veFence(); });
    map.on("moveend", () => {
      if (S.dang && S.dang.kieu === "sua") { nut(); veThanh(); return; }
      if (S.che !== "view" || S.khoa || S.dinh || !h.join()) return;
      const cu = S.giu, b = VN.khungNhin ? VN.khungNhin(map) : map.getBounds(), moi = h.getRows().filter((r) => b.contains([r.lon, r.lat]));
      if (cu && cu.length === moi.length) { const t = new Set(cu); if (moi.every((r) => t.has(r))) return; }
      h.ve(); veTt();
    });
    document.addEventListener("keydown", (ev) => {
      if (!S.dang) return;
      const go = ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) && ev.target.type !== "checkbox";
      if (ev.key === "Escape") { ev.preventDefault(); ra(true); }
      else if (go) return;
      else if (ev.key === "Enter" && !(ev.target && ev.target.tagName === "BUTTON")) { ev.preventDefault(); if (S.dang.kieu !== "cn") xong(); }
      else if (ev.key === "Delete" && S.dang.kieu === "sua") { ev.preventDefault(); boDinh(S.dang.chon); }
      else if (ev.key === "Backspace" || (ev.key === "z" && (ev.ctrlKey || ev.metaKey))) { ev.preventDefault(); hoanTac(); }
    });
    h.ve(); veTt();
  }
  // app.js đổi ô Nối điểm
  function doiJoin() { if (!S.map) return; if (S.dang) ra(true); veFence(); veTt(); }
  VN.noiDiem = { init, lay, datLai, doiJoin, veTt: () => { if (S.map) veTt(); } };
})(typeof window !== "undefined" ? window : globalThis);
