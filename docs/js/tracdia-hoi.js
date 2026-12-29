/* Trắc địa › ❓ Hỏi từng bước: phần trước (DEM / bình đồ / đám mây điểm) → phần sau (như trên, hoặc cos) → thuật toán → vùng → cos, thông số → tính.
 * Chỉ là giao diện hỏi đáp: mọi phép tính gọi đúng các hàm đã có của tracdia.js (lưới ô vuông, ApLAS, mặt cắt TT 34/2018, so điểm bình đồ).
 * Trạng thái trả lời: T = {truoc: {loai, id}, sau: {loai, id}, tt, vung, …}. Quy ước chung cho mọi thuật toán: Δz = phần trước − phần sau
 * → đào (dương) là phần đã lấy đi / phải đào, đắp (âm) là phần bồi thêm / phải đắp. */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  const LOAI = {
    dem: { ico: "🏔", ten: "DEM", mo: "GeoTIFF độ cao (Metashape, Pix4D…)" },
    bd: { ico: "🗺", ten: "Bình đồ", mo: "AutoCAD .dwg, .dxf" },
    may: { ico: "☁", ten: "Point cloud / điểm đo", mo: ".las, .laz, .ply, .txt, .csv, .dat" },
    co: { ico: "📏", ten: "Cos cố định", mo: "cao trình thiết kế, cos đáy mỏ" },
    mep: { ico: "▱", ten: "Mặt chuẩn theo mép vùng", mo: "đống vật liệu, hố đào không có lần đo trước" },
  };
  const TT = {
    tatca: { ten: "Tất cả, để đối chiếu", mo: "Chạy lưới ô vuông, ApLAS, mặt cắt, đường đồng mức trên cùng một vùng; một bảng so sánh, kèm báo cáo Word, PDF, Excel" },
    luoi: { ten: "Lưới ô vuông", mo: "Tính trên từng ô DEM như VolMining. Hợp hầu hết trường hợp; có phân cấp độ sâu, đồng mức, lưới cos" },
    aplas: { ten: "ApLAS 2025", mo: "Ô cạnh D, nội suy lân cận tự nhiên từ điểm gốc. Hợp point cloud; tự đối chiếu với lưới ô mịn, xuất Excel, DXF" },
    mc: { ten: "Mặt cắt", mo: "Cắt ngang theo tuyến, khối lượng theo Điều 12 Thông tư 34/2018/TT-BCT" },
    diem: { ten: "So từng điểm bình đồ", mo: "Chênh cao tại điểm ghi chú, đồng mức; kèm khối lượng chênh giữa hai bề mặt" },
  };
  const B = ["truoc", "sau", "tt", "vung", "so"];
  const beMat = (l) => l === "dem" || l === "bd" || l === "may";

  /* thuật toán dùng được: {ma: "" | lý do không dùng được}; o = {truoc, sau: loại, gd: có bề mặt toạ độ giả định, bdMo: đúng một bên là bình đồ đang mở} */
  function thuatToan(o) {
    const r = { tatca: "", luoi: "", aplas: "", mc: "", diem: "" };
    if (o.gd) r.tatca = r.luoi = r.mc = r.diem = "bề mặt có toạ độ giả định, chỉ ApLAS tính được";
    if (o.sau === "mep") r.aplas = r.mc = "cần bề mặt sau hoặc cos cố định";
    if (!((o.truoc === "bd") !== (o.sau === "bd")) || !beMat(o.sau)) r.diem = r.diem || "cần một bên là bình đồ, bên kia là DEM hoặc point cloud";
    else if (!o.bdMo) r.diem = r.diem || "bình đồ này đã đóng, mở lại để so từng điểm";
    return r;
  }
  const goiY = (o) => { const t = thuatToan(o); return !t.tatca ? "tatca" : "aplas"; };
  /* bước còn thiếu đầu tiên ("" = đủ). T: câu trả lời; co(id): bề mặt còn mở; vungCo(ma): vùng còn */
  function buocThieu(T, co, vungCo) {
    if (!T.truoc.loai || !T.truoc.id || !co(T.truoc.id)) return "truoc";
    if (!T.sau.loai || (beMat(T.sau.loai) && (!T.sau.id || !co(T.sau.id) || T.sau.id === T.truoc.id))) return "sau";
    if (!T.tt) return "tt";
    if (!T.vung || !vungCo(T.vung)) return "vung";
    if (T.sau.loai === "co" && !isFinite(T.z0)) return "so";
    return "";
  }

  function init(c) {
    const { $, S, e, soVao, soChu, cm } = c, hop = $("tdg-hd"); if (!hop) return;
    const nho = (() => { try { return JSON.parse(S.h.store.get("tdgHd", "{}")) || {}; } catch (_) { return {}; } })();
    const T = Object.assign({ z0s: "", mep: "phang", muc: "tu", D: "5", fft: "2", kc: "10", W: "25", kcd: "", lech: false }, nho, { truoc: { loai: "", id: "" }, sau: { loai: "", id: "" }, tt: "", vung: "" });
    T.z0 = soVao(T.z0s);
    let mo = "", htCu = "", dangCu = "", daTh = new Set(), dangXl = false;
    const luu = () => S.h.store.set("tdgHd", JSON.stringify({ z0s: T.z0s, mep: T.mep, muc: T.muc, D: T.D, fft: T.fft, kc: T.kc, W: T.W, kcd: T.kcd, lech: T.lech }));
    const loaiCua = (d) => (d.laTin ? (d.laBd ? "bd" : "may") : "dem");
    const tim = (id) => c.dsDem().find((d) => d.id === id);
    const gd = (d) => !!d && c.laGD(d.vn.lon0);
    const dk = () => { const a = tim(T.truoc.id), b = tim(T.sau.id), bdD = S.bd && S.bd.mat ? S.bd.mat.d : null; return { truoc: T.truoc.loai, sau: T.sau.loai, gd: gd(a) || gd(b), bdMo: !!bdD && (a === bdD) !== (b === bdD) }; };
    // các vùng chọn được: [{ma, ten}]
    function cacVung() {
      if (T.tt === "mc") return c.dsTuyen().map((h) => ({ ma: "hv:" + h.id, ten: `〰 ${h.ten} (${h.pts.length} đỉnh)` }));
      const ds = c.dsVung().filter((v) => c.laGD(v.lon0) === dk().gd), r = [];
      if (T.tt === "diem") r.push({ ma: "toan", ten: "Cả phần có số liệu của bình đồ" });
      else if ((T.tt === "luoi" || T.tt === "tatca") && beMat(T.sau.loai)) r.push({ ma: "toan", ten: "Cả phần chung của hai bề mặt" });
      if (T.tt === "aplas") { const n = new Map(); for (const v of S.vungBao) n.set(v.nhom, (n.get(v.nhom) || []).concat(v)); for (const [k, a] of n) if (a.length > 1) r.push({ ma: "vbf:" + k, ten: `📄 ${a[0].tep}: tất cả ${a.length} vùng` }); }
      return r.concat(ds.map((v) => ({ ma: v.ma, ten: v.ten })));
    }
    const vungCo = (ma) => cacVung().some((v) => v.ma === ma);

    // ---- vẽ câu hỏi
    const nutChon = (attr, v, chon, ten, moTa, tat) => `<button type="button" class="hd-the${chon ? " chon" : ""}" data-hd="${attr}" data-v="${e(v)}"${tat ? " disabled" : ""} aria-pressed="${!!chon}"><b>${ten}</b>${moTa ? `<small>${moTa}</small>` : ""}</button>`;
    function hoiNguon(p) {
      const q = T[p], cac = p === "truoc" ? ["dem", "bd", "may"] : ["dem", "bd", "may", "co", "mep"];
      const khac = p === "sau" ? T.truoc.id : "";
      let h = `<div class="hd-luoi">${cac.map((l) => { const n = beMat(l) ? c.dsDem().filter((d) => loaiCua(d) === l && d.id !== khac).length : 0; return nutChon("loai", l, q.loai === l, `${LOAI[l].ico} ${LOAI[l].ten}`, LOAI[l].mo + (n ? ` · <i>đang mở ${n}</i>` : "")); }).join("")}</div>`;
      if (!beMat(q.loai)) return h;
      const ds = c.dsDem().filter((d) => loaiCua(d) === q.loai && d.id !== khac);
      h += `<div class="hd-ds">${ds.map((d) => nutChon("be", d.id, q.id === d.id, `${LOAI[q.loai].ico} ${e(d.ten)}`, `ô ${cm(d.dem.gsd)}, ${c.tenHe(d.vn.lon0)}${d.laTin ? `, cos ${soChu(d.zMin, 1)} … ${soChu(d.zMax, 1)} m` : ""}`)).join("")}`;
      if (q.loai === "may" && VN.lopFileDs) for (const f of VN.lopFileDs()) { const t = f.anh && f.anh.may && f.anh.may.file; if (t && !ds.some((d) => d.ten.startsWith(t.name))) h += nutChon("tumay", f.id, false, `☁ ${e(t.name)}`, "đang xem 3D, bấm để dựng bề mặt"); }
      h += `</div>`;
      if (q.loai !== "dem") {
        const nguon = $(q.loai === "bd" ? "tdg-bd-lon0" : "tdg-tin-lon0");
        h += `<div class="row wrap"><label class="field grow"><span>Kinh tuyến trục của file sắp mở</span><select data-hd-gan="${nguon.id}">${chep(nguon)}</select></label>
          <label class="field grow"><span>Cỡ ô bề mặt</span><select data-hd-gan="tdg-tin-o">${chep($("tdg-tin-o"))}</select></label></div>`;
        if (q.loai === "may") h += `<label class="tdg-chk"><input type="checkbox" data-hd-gan="tdg-tin-dat"${$("tdg-tin-dat").checked ? " checked" : ""}> LAS đã phân loại: chỉ lấy điểm mặt đất</label>`;
      }
      return h + `<div class="tdg-nut"><button type="button" class="btn${ds.length ? " small" : " primary"}" data-hd="mofile">📂 Mở ${{ dem: "DEM (.tif)", bd: "bình đồ (.dwg, .dxf)", may: "point cloud / file điểm" }[q.loai]}…</button>
        ${q.loai === "bd" && S.bd ? `<button type="button" class="btn small ghost" data-hd="suabd">Sửa lớp đồng mức, điểm độ cao</button>` : ""}</div>`;
    }
    const chep = (sel, v) => [...sel.options].map((o) => `<option value="${e(o.value)}"${o.value === (v === undefined ? sel.value : v) ? " selected" : ""}>${e(o.textContent)}</option>`).join("");
    function hoiTt() {
      const o = dk(), t = thuatToan(o), g = goiY(o);
      return `<div class="hd-ds">${Object.keys(TT).map((k) => nutChon("tt", k, T.tt === k, TT[k].ten + (k === g ? ` <em>nên dùng</em>` : ""), t[k] ? "Không dùng được: " + t[k] : TT[k].mo, !!t[k])).join("")}</div>`;
    }
    function hoiVung() {
      const ds = cacVung(), mc = T.tt === "mc";
      return `<div class="tdg-nut">${dk().gd ? "" : `<button type="button" class="btn small" data-hd="ve">${mc ? "〰 Vẽ tuyến trên bản đồ" : "⬠ Vẽ vùng trên bản đồ"}</button>`}
        ${mc ? "" : `<button type="button" class="btn small" data-hd="tunhan" title="Ứng dụng tự tìm chỗ thay đổi giữa hai bề mặt, hoặc khối nổi / hố lõm so với nền">✨ Tự nhận vùng</button><button type="button" class="btn small" data-hd="nhap" title="Excel (2 cột x y), CSV, TXT, DXF">📂 Nhập từ file</button>`}</div>
        <div class="hd-ds">${ds.map((v) => nutChon("vung", v.ma, T.vung === v.ma, e(v.ten))).join("") || `<p class="muted small">${mc ? "Chưa có tuyến nào. Vẽ từ đầu tới cuối tuyến." : "Chưa có vùng nào."}</p>`}</div>`;
    }
    const oSo = (k, ten, v, vd) => `<label class="field grow"><span>${ten}</span><input data-hd-so="${k}" inputmode="decimal" value="${e(v)}"${vd ? ` placeholder="${vd}"` : ""}></label>`;
    function hoiSo() {
      const a = tim(T.truoc.id); let h = "";
      if (T.sau.loai === "co") { const d = a && a.dem, lo = a && a.laTin ? a.zMin : d && d.lo, hi = a && a.laTin ? a.zMax : d && d.hi;
        h += `<div class="row">${oSo("z0s", "Cos (m)", T.z0s, "vd 23,00")}</div>${isFinite(lo) ? `<p class="muted small">Phần trước cao khoảng ${soChu(lo, 1)} … ${soChu(hi, 1)} m.</p>` : ""}`; }
      if (T.sau.loai === "mep") h += `<label class="field"><span>Mặt chuẩn</span><select data-hd-chon="mep">${[["phang", "Mặt phẳng qua mép vùng"], ["min", "Cos thấp nhất trên mép vùng"], ["tb", "Cos trung bình mép vùng"]].map(([v, t]) => `<option value="${v}"${T.mep === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>`;
      if (T.tt === "luoi" || T.tt === "tatca") { ganLuoi(); h += `<label class="field"><span>Cỡ ô tính</span><select data-hd-chon="muc">${chep($(beMat(T.sau.loai) ? "tdg-muc2" : "tdg-muc"), T.muc)}</select></label>`; }
      if (T.tt === "tatca") h += `<div class="row wrap">${oSo("D", "Cạnh ô ApLAS (m)", T.D)}<label class="field grow"><span>Khoảng cách mặt cắt</span><select data-hd-chon="kc">${chep($("tdg-mc-kc"), T.kc)}</select></label></div>`;
      if (T.tt === "aplas") h += `<div class="row wrap">${oSo("D", "Cạnh ô D (m)", T.D)}<label class="field grow"><span>Làm tròn</span><select data-hd-chon="fft">${chep($("tdg-md-fft"), T.fft)}</select></label></div>`;
      if (T.tt === "mc") h += `<div class="row wrap"><label class="field grow"><span>Khoảng cách mặt cắt</span><select data-hd-chon="kc">${chep($("tdg-mc-kc"), T.kc)}</select></label>${oSo("W", "Bề rộng mỗi bên (m)", T.W)}</div>`;
      if (T.tt === "diem") h += `<label class="field"><span>Sai số cho phép</span><select data-hd-chon="kcd">${chep($("tdg-db-kcd"), T.kcd)}</select></label><label class="tdg-chk"><input type="checkbox" data-hd-chon="lech"${T.lech ? " checked" : ""}> Trừ phần lệch đều của DEM trước khi tính khối lượng</label>`;
      return h + `<button type="button" class="btn primary hd-tinh" data-hd="tinh">Tính</button>`;
    }
    const tenBe = (p) => { const q = T[p]; if (q.loai === "co") return isFinite(T.z0) ? `Cos ${soChu(T.z0, 2)} m` : "Cos cố định"; if (q.loai === "mep") return LOAI.mep.ten; const d = tim(q.id); return d ? `${LOAI[q.loai].ico} ${d.ten}` : ""; };
    const CAU = {
      truoc: ["Phần trước", "Phần trước (địa hình cũ, hoặc hiện trạng cần tính) lấy từ đâu?", () => tenBe("truoc"), () => hoiNguon("truoc")],
      sau: ["Phần sau", "Phần sau lấy từ đâu, hay so với một cos?", () => tenBe("sau"), () => hoiNguon("sau")],
      tt: ["Thuật toán", "Tính bằng thuật toán nào?", () => (T.tt ? TT[T.tt].ten : ""), hoiTt],
      vung: ["Vùng tính", () => (T.tt === "mc" ? "Cắt theo tuyến nào?" : "Tính trong vùng nào?"), () => { const v = cacVung().find((x) => x.ma === T.vung); return v ? v.ten : ""; }, hoiVung],
      so: ["Cos, thông số", () => (T.sau.loai === "co" ? "So với cos bao nhiêu?" : "Kiểm tra thông số rồi bấm Tính"), () => "", hoiSo],
    };
    function ve() {
      if (S.tab !== "hd") return;
      // bề mặt vừa mở → điền vào câu đang hỏi
      const ds = c.dsDem(), co = new Set(ds.map((d) => d.id));
      const thieu = () => buocThieu(T, (id) => co.has(id), vungCo);
      for (const p of ["truoc", "sau"]) if (T[p].id && !co.has(T[p].id)) T[p].id = "";
      if (T.tt && thuatToan(dk())[T.tt]) T.tt = "";
      if (T.vung && T.tt && !vungCo(T.vung)) T.vung = "";
      const moi = ds.filter((d) => !daTh.has(d.id)); daTh = co;
      const p = mo || thieu();
      if (moi.length && (p === "truoc" || p === "sau")) { const d = moi[moi.length - 1], l = loaiCua(d); if (T[p].loai === l || !T[p].loai) { T[p] = { loai: l, id: d.id }; mo = ""; } }
      const cuoi = thieu(), dang = mo || cuoi || "so", iC = cuoi ? B.indexOf(cuoi) : B.length - 1;
      $("tdg-qd").hidden = !(dang === "so" && (T.tt === "luoi" || T.tt === "tatca"));
      const chu = (x) => (typeof x === "function" ? x() : x);
      const h = B.map((b, i) => {
        const [ten, cau, tra, hoi] = CAU[b], t = chu(tra);
        if (b === dang) return `<section class="hd-b mo" data-b="${b}"><h3><i>${i + 1}</i>${chu(cau)}</h3>${dangXl && (b === "truoc" || b === "sau") ? `<p class="muted small">Đang xử lý file…</p>` : hoi()}</section>`;
        const xem = i <= iC;
        return `<button type="button" class="hd-b${t || (b === "so" && xem) ? " xong" : ""}" data-hd="mo" data-v="${b}"${xem ? "" : " disabled"}><i>${t ? "✓" : i + 1}</i><span>${ten}</span><b>${e(t)}</b></button>`;
      }).join("") + `<div class="tdg-nut"><button type="button" class="btn small ghost" data-hd="dao" ${beMat(T.sau.loai) && T.sau.id && T.truoc.id ? "" : "hidden"}>⇅ Đổi chỗ trước – sau</button><button type="button" class="btn small ghost" data-hd="lai"${T.truoc.loai ? "" : " hidden"}>↺ Hỏi lại từ đầu</button></div>`;
      if (h !== htCu) hop.innerHTML = htCu = h;
      if (dang !== dangCu) { const x = hop.querySelector(".hd-b.mo"); if (dangCu && x) x.scrollIntoView({ block: "nearest", behavior: "smooth" }); dangCu = dang; }   // câu vừa mở ra khỏi khung (điện thoại) → cuộn tới
    }

    // ---- chuyển câu trả lời sang các ô của công cụ sẵn có
    const dat = (id, v) => { const x = $(id); x.value = v; };
    function ganLuoi() {
      const co = T.vung && T.vung !== "toan";
      if (beMat(T.sau.loai)) { dat("tdg-truoc", T.truoc.id); dat("tdg-sau", T.sau.id); if (T.vung) dat("tdg-vung2", T.vung); c.capNhatMuc($("tdg-truoc"), $("tdg-vung2"), $("tdg-muc2"), true); return true; }
      dat("tdg-dem", T.truoc.id); if (co) dat("tdg-vung", T.vung); c.capNhatMuc($("tdg-dem"), $("tdg-vung"), $("tdg-muc"));
      dat("tdg-chuan", T.sau.loai === "co" ? "co" : T.mep); dat("tdg-z0", T.z0s); return false;
    }
    function ganAplas() { dat("tdg-md-ht", T.truoc.id); dat("tdg-md-loai", T.sau.loai === "co" ? "co" : "dem"); $("tdg-md-loai").dispatchEvent(new Event("change")); if (beMat(T.sau.loai)) dat("tdg-md-tc", T.sau.id); if (T.vung) dat("tdg-md-vung", T.vung); dat("tdg-md-z0", T.z0s); dat("tdg-md-d", T.D); dat("tdg-md-fft", T.fft); }
    async function tinh() {
      const t = buocThieu(T, (id) => !!tim(id), vungCo);
      if (t) { mo = ""; ve(); S.h.toast(t === "so" ? "Nhập cos (m)" : "Còn câu chưa trả lời"); return; }
      luu(); mo = "so";
      if (T.tt === "tatca") {
        const D = soVao(T.D); if (!(D > 0)) { S.h.toast("Cạnh ô ApLAS phải > 0"); return; }
        const hai = ganLuoi(), m = $(hai ? "tdg-muc2" : "tdg-muc"), nut = hop.querySelector("[data-hd=tinh]"); m.value = [...m.options].some((o) => o.value === T.muc) ? T.muc : "tu"; if (nut) nut.disabled = true;
        const d = tim(T.truoc.id), v = T.vung === "toan" ? null : c.dsVung().find((x) => x.ma === T.vung);
        try { await VN.tdgDcTinh({ d, d2: hai ? tim(T.sau.id) : null, chuan: { kieu: T.sau.loai === "co" ? "co" : T.mep, z0: T.z0 }, vn: v ? c.vungVn(v, d.vn.lon0) : c.baoMat(d), vung: v || { ten: "Cả phần chung của hai bề mặt" }, li: c.mucChon(m), D, kc: soVao(T.kc), bd: dk().bdMo && hai }); }
        catch (err) { S.h.toast("⚠ " + (err.message || err)); }
        finally { const n = hop.querySelector("[data-hd=tinh]"); if (n) n.disabled = false; }
      } else if (T.tt === "luoi") { const hai = ganLuoi(), m = $(hai ? "tdg-muc2" : "tdg-muc"); m.value = [...m.options].some((o) => o.value === T.muc) ? T.muc : "tu"; await c.chayKhoiLuong(hai); }
      else if (T.tt === "aplas") { ganAplas(); await c.tinhAplas({ hoi: true }); }
      else if (T.tt === "mc") { dat("tdg-mc-dem", T.truoc.id); dat("tdg-mc-tuyen", T.vung); dat("tdg-mc-chuan", T.sau.loai === "co" ? "co" : "dem"); $("tdg-mc-chuan").dispatchEvent(new Event("change")); if (beMat(T.sau.loai)) dat("tdg-mc-dem2", T.sau.id); dat("tdg-mc-z0", T.z0s); dat("tdg-mc-kc", T.kc); dat("tdg-mc-rong", T.W); await c.tinhMatCatTuyen(); }
      else { const bdTruoc = T.truoc.loai === "bd"; dat("tdg-db-dem", bdTruoc ? T.sau.id : T.truoc.id); dat("tdg-db-tt", bdTruoc ? "bd" : "dem"); dat("tdg-db-vung", T.vung); dat("tdg-db-kcd", T.kcd); $("tdg-db-lech").checked = T.lech; await c.soBinhDo(); }
      const kq = $("tdg-kq"); if (kq.firstElementChild && kq.scrollIntoView) kq.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    const chonVung = (ma) => { T.vung = ma; mo = ""; ve(); };
    hop.addEventListener("click", async (ev) => {
      const n = ev.target.closest("[data-hd]"); if (!n || n.disabled) return;
      const a = n.dataset.hd, v = n.dataset.v, sec = n.closest("[data-b]"), p = sec ? sec.dataset.b : "";
      if (a === "mo") { mo = v; ve(); }
      else if (a === "loai") {
        if (T[p].loai !== v) { const ds = beMat(v) ? c.dsDem().filter((d) => loaiCua(d) === v && !(p === "sau" && d.id === T.truoc.id)) : []; T[p] = { loai: v, id: ds.length === 1 ? ds[0].id : "" }; if (p === "sau" || p === "truoc") T.tt = ""; }
        mo = beMat(v) ? p : ""; ve();
      } else if (a === "be") { T[p].id = v; if (p === "truoc" && T.sau.id === v) T.sau.id = ""; mo = ""; ve(); }
      else if (a === "tt") { if (T.tt !== v) { if ((T.tt === "mc") !== (v === "mc")) T.vung = ""; T.tt = v; } mo = ""; ve(); }
      else if (a === "vung") chonVung(v);
      else if (a === "mofile") { mo = p; $({ dem: "lf-input", bd: "tdg-bd-tep", may: "tdg-tin-tep" }[T[p].loai]).click(); }
      else if (a === "tumay") { const f = VN.lopFileDs().find((x) => String(x.id) === v); if (f) { mo = p; await c.moTepDiem(f.anh.may.file); } }
      else if (a === "suabd") c.chonTab("bd");
      else if (a === "ve") {
        if (T.tt === "mc") c.veTuyen((ma) => chonVung(ma)); else c.veVungMoi((ma) => chonVung(ma));
      } else if (a === "nhap") { S.hdNhap = (ma) => chonVung(T.tt === "aplas" || !ma.startsWith("vbf:") ? ma : S.vungBao.find((x) => x.nhom === ma.slice(4)).ma); $("tdg-md-tep").click(); }
      else if (a === "tunhan") { let the; if (T.tt === "aplas") { ganAplas(); the = "md"; } else the = ganLuoi() ? "hai" : "kl"; n.disabled = true; await c.tuNhanVungTinh(the, chonVung); n.disabled = false; }
      else if (a === "dao") { [T.truoc, T.sau] = [T.sau, T.truoc]; mo = ""; ve(); }
      else if (a === "lai") { T.truoc = { loai: "", id: "" }; T.sau = { loai: "", id: "" }; T.tt = T.vung = ""; mo = ""; $("tdg-kq").innerHTML = ""; ve(); }
      else if (a === "tinh") await tinh();
    });
    const doi = (ev) => {
      const x = ev.target;
      if (x.dataset.hdGan) { const g = $(x.dataset.hdGan); if (x.type === "checkbox") g.checked = x.checked; else g.value = x.value; g.dispatchEvent(new Event("change")); }
      else if (x.dataset.hdSo) { T[x.dataset.hdSo] = x.value; if (x.dataset.hdSo === "z0s") T.z0 = soVao(x.value); luu(); }
      else if (x.dataset.hdChon) { T[x.dataset.hdChon] = x.type === "checkbox" ? x.checked : x.value; luu(); }
    };
    hop.addEventListener("input", (ev) => { if (ev.target.dataset.hdSo) { if (!mo) mo = "so"; doi(ev); } });
    hop.addEventListener("change", (ev) => { if (!ev.target.dataset.hdSo) doi(ev); });
    hop.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.dataset.hdSo) { ev.preventDefault(); tinh(); } });
    // bình đồ vừa đọc xong → dựng bề mặt luôn (vai trò lớp tự nhận)
    S.hdBd = async () => {
      if (S.tab !== "hd" || !S.bd) return;
      dangXl = true; ve();
      try { await c.dungBd(); } finally { dangXl = false; htCu = ""; ve(); }
    };
    S.hdLam = ve;
    S.hdMo = () => { dangCu = ""; daTh = new Set(c.dsDem().map((d) => d.id)); htCu = ""; ve(); };
    VN._tdgHoi = { T, ve };
  }
  Object.assign(VN, { tdgHoiInit: init, tdgHoiThuatToan: thuatToan, tdgHoiGoiY: goiY, tdgHoiThieu: buocThieu });
})(typeof window !== "undefined" ? window : globalThis);
