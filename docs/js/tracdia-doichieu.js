/* Trắc địa › tính tất cả thuật toán trên cùng một vùng để đối chiếu, báo cáo Word / PDF / Excel.
 * Không có thuật toán khối lượng mới: lưới ô vuông, ApLAS (Sibson), mặt cắt TT 34/2018, đường đồng mức, lưới thưa đều gọi hàm của tracdia.js, aplas.js.
 * Riêng ở đây: các mặt cắt song song phủ TRỌN vùng tính (catVung) thay cho dải hai bên tuyến, để cùng một diện tích mới so được với nhau. */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  let c = null;                                                    // hàm của tracdia.js

  // ------------------------------------------------------------------ hàm thuần
  /* mặt cắt song song phủ vùng poly [[X Bắc, Y Đông]…]: trục dọc = cạnh dài của hình chữ nhật bao nhỏ nhất theo hướng một cạnh vùng.
   * → {L, tram: [{l, khoang: [[s0, s1]…]}], diem(l, s) → [X, Y]}; trạm đầu, cuối nằm ngay sát mép vùng */
  function catVung(poly, kc, quetHang) {
    const X0 = poly[0][0], Y0 = poly[0][1], n = poly.length; let tot = null;
    for (let i = 0; i < n; i++) {
      const dx = poly[(i + 1) % n][0] - poly[i][0], dy = poly[(i + 1) % n][1] - poly[i][1], h = Math.hypot(dx, dy); if (!(h > 0)) continue;
      const u = [dx / h, dy / h]; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [X, Y] of poly) { const a = (X - X0) * u[0] + (Y - Y0) * u[1], b = -(X - X0) * u[1] + (Y - Y0) * u[0]; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
      const S = (a1 - a0) * (b1 - b0);
      if (!tot || S < tot.S * (1 - 1e-9)) tot = a1 - a0 >= b1 - b0 ? { S, u, l0: a0, L: a1 - a0 } : { S, u: [-u[1], u[0]], l0: b0, L: b1 - b0 };
    }
    const { u, l0, L } = tot, w = [-u[1], u[0]];
    const sl = poly.map(([X, Y]) => [(X - X0) * w[0] + (Y - Y0) * w[1], (X - X0) * u[0] + (Y - Y0) * u[1] - l0]);
    const ls = []; for (let l = 0; l < L - kc * 1e-3; l += kc) ls.push(l); ls.push(L);
    const eps = L * 1e-7;
    const tram = ls.map((l) => { const xs = quetHang(sl, Math.min(L - eps, Math.max(eps, l))), k = []; for (let i = 0; i + 1 < xs.length; i += 2) k.push([xs[i], xs[i + 1]]); return { l, khoang: k }; });
    return { L, tram, diem: (l, s) => [X0 + (l + l0) * u[0] + s * w[0], Y0 + (l + l0) * u[1] + s * w[1]] };
  }
  /* (phần nhỏ hơn 1 % tổng khối lượng không ghi lệch %: vài m³ thành hàng chục %) bảng đối chiếu: ds = [{ten, dao, dap, S, chinh}], dòng đầu là chuẩn → thêm lệch %; cộng khoảng min–max của các phương pháp chính */
  function doiChieu(ds) {
    const g = ds[0], pt = (v, m) => (m > 0 ? ((v - m) / m) * 100 : NaN);
    const it = 0.01 * (g.dao + g.dap), hang = ds.map((r) => ({ ...r, lDao: g.dao > it ? pt(r.dao, g.dao) : NaN, lDap: g.dap > it ? pt(r.dap, g.dap) : NaN })), ch = ds.filter((r) => r.chinh);
    const kh = (k) => { const v = ch.map((r) => r[k]), lo = Math.min(...v), hi = Math.max(...v); return { lo, hi, pt: g[k] > 0.01 * (g.dao + g.dap) ? ((hi - lo) / g[k]) * 100 : NaN }; };
    return { hang, dao: kh("dao"), dap: kh("dap"), n: ch.length };
  }

  // ------------------------------------------------------------------ ghi .docx tối giản (tiêu đề, đoạn, bảng, ảnh PNG)
  const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function docxGhi(khoi) {
    const te = new TextEncoder(), anh = [], RONG = 9354;            // A4 lề 25 / 20 mm → 165 mm
    const run = (x, o = {}) => `<w:r><w:rPr>${o.dam ? "<w:b/>" : ""}${o.ngh ? "<w:i/>" : ""}${o.co ? `<w:sz w:val="${o.co}"/><w:szCs w:val="${o.co}"/>` : ""}</w:rPr><w:t xml:space="preserve">${esc(x)}</w:t></w:r>`;
    const p = (x, o = {}) => `<w:p><w:pPr>${o.kieu ? `<w:pStyle w:val="${o.kieu}"/>` : ""}${o.giu ? "<w:keepNext/>" : ""}${o.sat ? `<w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/>` : ""}${o.can ? `<w:jc w:val="${o.can}"/>` : ""}</w:pPr>${x}</w:p>`;
    const b = khoi.map((k) => {
      if (k.t === "tua") return p(run(k.x), { kieu: "Title" });
      if (k.t === "phu") return p(run(k.x, { ngh: true }), { can: "center" });
      if (k.t === "h") return p(run(k.x), { kieu: "Heading1" });
      if (k.t === "p") return p(run(k.x));
      if (k.t === "ghi") return p(run(k.x, { ngh: true, co: 22 }));
      if (k.t === "tb") {
        const tong = k.rong.reduce((a, v) => a + v, 0), w = k.rong.map((v) => Math.round((v / tong) * RONG));
        const o = (x, i, dam, nen) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${nen ? `<w:shd w:val="clear" w:color="auto" w:fill="E3EDE8"/>` : ""}<w:vAlign w:val="center"/></w:tcPr>${p(run(x, { dam, co: 22 }), { sat: true, can: dam && nen ? "center" : k.can && k.can[i] === "r" ? "right" : "left" })}</w:tc>`;
        const vien = ["top", "left", "bottom", "right", "insideH", "insideV"].map((v) => `<w:${v} w:val="single" w:sz="4" w:space="0" w:color="7A8A82"/>`).join("");
        return `<w:tbl><w:tblPr><w:tblW w:w="${RONG}" w:type="dxa"/><w:tblBorders>${vien}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map((v) => `<w:gridCol w:w="${v}"/>`).join("")}</w:tblGrid>` +
          (k.dau ? `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${k.dau.map((x, i) => o(x, i, true, true)).join("")}</w:tr>` : "") +
          k.hang.map((h, j) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${h.map((x, i) => o(x, i, (k.dam || []).includes(j) || (!k.dau && i === 0))).join("")}</w:tr>`).join("") + `</w:tbl>${p("", { sat: true })}`;
      }
      if (k.t === "anh") {
        anh.push(k.png); const n = anh.length, cx = Math.round(Math.min(165, (k.cao || 200) * (k.w / k.h)) * 36000), cy = Math.round((cx * k.h) / k.w);
        return p(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Hinh ${n}" descr="${esc(k.x)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="h${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdA${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, { can: "center", giu: true }) + p(run(k.x, { ngh: true, co: 22 }), { can: "center" });
      }
      if (k.t === "ky") { const w = Math.floor(RONG / k.cot.length); return `<w:tbl><w:tblPr><w:tblW w:w="${RONG}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${k.cot.map(() => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${k.cot.map(([a, t]) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${p(run(a, { dam: true }), { can: "center" })}${p("")}${p("")}${p(run(t || ""), { can: "center" })}</w:tc>`).join("")}</w:tr></w:tbl>${p("")}`; }
      return "";
    }).join("");
    const dau = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`, WN = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`, R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const kieu = (id, ten, ppr, rpr) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${ten}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
    const tep = [
      ["[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`],
      ["_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`],
      ["word/document.xml", `<w:document ${WN} xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${b}<w:sectPr><w:footerReference w:type="default" r:id="rIdF"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1418" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`],
      ["word/styles.xml", `<w:styles ${WN}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="60" w:after="60" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${kieu("Title", "Title", `<w:spacing w:before="120" w:after="60"/><w:jc w:val="center"/>`, `<w:b/><w:sz w:val="32"/><w:szCs w:val="32"/>`)}${kieu("Heading1", "heading 1", `<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="0"/>`, `<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>`)}</w:styles>`],
      ["word/footer1.xml", `<w:ftr ${WN}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`],
      ["word/_rels/document.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rIdF" Type="${R}/footer" Target="footer1.xml"/>${anh.map((_, i) => `<Relationship Id="rIdA${i + 1}" Type="${R}/image" Target="media/h${i + 1}.png"/>`).join("")}</Relationships>`],
    ].map(([ten, x]) => ({ ten, du: te.encode(dau + x) }));
    anh.forEach((a, i) => tep.push({ ten: `word/media/h${i + 1}.png`, du: a }));
    return VN.mocZipGhi(tep);
  }
  const htmlTu = (khoi) => khoi.map((k) => {
    if (k.t === "tua") return `<h1>${esc(k.x)}</h1>`;
    if (k.t === "phu") return `<p class="g"><i>${esc(k.x)}</i></p>`;
    if (k.t === "h") return `<h2>${esc(k.x)}</h2>`;
    if (k.t === "p") return `<p>${esc(k.x)}</p>`;
    if (k.t === "ghi") return `<p class="n"><i>${esc(k.x)}</i></p>`;
    if (k.t === "anh") return `<figure><img src="${k.url}" alt="${esc(k.x)}" style="max-height:${k.cao || 200}mm"><figcaption>${esc(k.x)}</figcaption></figure>`;
    if (k.t === "tb") { const t = k.rong.reduce((a, v) => a + v, 0), can = (i) => (k.can && k.can[i] === "r" ? ' class="r"' : ""); return `<table><colgroup>${k.rong.map((v) => `<col style="width:${((v / t) * 100).toFixed(1)}%">`).join("")}</colgroup>${k.dau ? `<thead><tr>${k.dau.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead>` : ""}<tbody>${k.hang.map((h, j) => `<tr>${h.map((x, i) => `<td${can(i)}>${(k.dam || []).includes(j) || (!k.dau && !i) ? `<b>${esc(x)}</b>` : esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`; }
    if (k.t === "ky") return `<div class="ky">${k.cot.map(([a, t]) => `<div><b>${esc(a)}</b><br><br><br><br>${esc(t || "")}</div>`).join("")}</div>`;
    return "";
  }).join("\n");

  // ------------------------------------------------------------------ tính
  const chu = (r) => (r.d2 ? ["Hạ thấp", "Bồi thêm"] : ["Đào", "Đắp"]);
  /* o = {d, d2, chuan, vn, vung: {ten}, li, D, kc, bd: bình đồ đang mở là một bên} */
  async function tinh(o) {
    const { S, $ } = c, td = c.tienDo($("tdg-tien")), kqEl = $("tdg-kq"), t0 = performance.now(); kqEl.innerHTML = ""; kqEl.onclick = kqEl.onchange = null;
    try {
      const { d, d2, vn } = o, L0 = d.vn.lon0, canh = [];
      const r = await c.tinhKhoiLuong({ dem: d, dem2: d2, vungVn: vn, li: o.li, chuan: d2 ? null : o.chuan, tienDo: (p, x) => td(p * 0.35, x) });
      if (!r.co) throw new Error("Vùng tính không có chỗ nào có đủ số liệu của hai phần");
      Object.assign(r, { dem: d, dem2: d2, vung: o.vung, qd: c.docQuyDoi() });
      c.donBanDo("kl"); S.kq = r; S.luoi = null; S.pvGoc = S.pv; S.pv = Object.assign({}, S.pv, { lop: null, kieu: "tat", dm: "", luoi: "tat" }); c.veVung(vn, L0);
      r.pc = c.phanCap(r, S.pv.buoc ? +S.pv.buoc : c.buocTuDong(Math.max(r.dMax, -r.dMin)), r.a);
      const ds = [{ ma: "luoi", ten: `Lưới ô vuông ${c.cm(r.o)}`, dao: r.Vdao, dap: r.Vdap, S: r.co * r.a, chinh: true }];

      // ApLAS: ô cạnh D cắt theo vùng, độ cao tại trọng tâm; ô nằm ngoài phần có số liệu của hai bề mặt bị bỏ để cùng diện tích với các phương pháp khác
      td(0.4, "ApLAS: nội suy từng ô…"); await c.nhuong();
      let D = o.D; const D0 = Math.sqrt(r.gauss.S / 150000); if (D < D0) { D = c.buocTuDong(D0, 1); canh.push(`Vùng rộng: ApLAS dùng ô D = ${c.so2(D)} m thay cho ${c.so2(o.D)} m để không quá 150.000 ô.`); }
      const luoiA = VN.aplasO(vn.map(([X, Y]) => [Y, X]), D); let ap = null;
      if (luoiA && luoiA.o.length) {
        const tam = luoiA.o.map((q) => [q.cx, q.cy]), vnT = tam.map(([E, N]) => [N, E]), nen = await c.caoDoTai(r, vnT);
        const z1 = await c.zMat(d, tam, L0); td(0.55, "ApLAS: nội suy phần sau…"); await c.nhuong();
        const z2 = d2 ? await c.zMat(d2, tam, L0) : Float64Array.from(vnT, ([X, Y]) => r.chuanTai(X, Y)); let bo = 0;
        for (let i = 0; i < tam.length; i++) if (nen.z[i] !== nen.z[i] || nen.z0[i] !== nen.z0[i]) { z1[i] = NaN; bo++; }
        ap = VN.aplasKetQua(luoiA, z1, z2, 4); ap.bo = bo;
        ds.push({ ma: "aplas", ten: `ApLAS 2025, ô D = ${c.so2(D)} m`, dao: ap.dao, dap: -ap.dap, S: ap.S, chinh: true });
      }
      // mặt cắt song song phủ trọn vùng
      td(0.65, "cắt các mặt cắt song song…"); await c.nhuong();
      let kc = o.kc, cv = catVung(vn, kc, c.quetHang); if (cv.tram.length > 401) { kc = c.buocTuDong(cv.L / 400, 1); cv = catVung(vn, kc, c.quetHang); canh.push(`Vùng dài ${c.so2(cv.L)} m: mặt cắt cách ${c.so2(kc)} m thay cho ${c.so2(o.kc)} m.`); }
      const diem = [], mc = cv.tram.map((t, i) => {
        const doan = t.khoang.filter(([a, b]) => b > a).map(([a, b]) => { const n = Math.max(1, Math.min(600, Math.ceil((b - a) / r.o))), q = { a, b: (b - a) / n, n, tu: diem.length }; for (let k = 0; k <= n; k++) diem.push(cv.diem(t.l, a + ((b - a) * k) / n)); return q; });
        return { ten: "MC" + (i + 1), l: t.l, doan };
      });
      const zz = await c.caoDoTai(r, diem);
      for (const m of mc) {
        m.dao = m.dap = m.rong = 0; m.s = []; m.z = []; m.z0 = [];
        for (const q of m.doan) {
          const z = Array.from(zz.z.subarray(q.tu, q.tu + q.n + 1)), y = Array.from(zz.z0.subarray(q.tu, q.tu + q.n + 1)), s = c.dienTichMatCat(z.map((v, k) => v - y[k]), q.b);
          m.dao += s.dao; m.dap += s.dap; m.rong += s.rong;
          if (m.s.length) { m.s.push(q.a); m.z.push(NaN); m.z0.push(NaN); }
          z.forEach((v, k) => { m.s.push(q.a + k * q.b); m.z.push(v); m.z0.push(y[k]); });
        }
      }
      const kl = (k) => c.khoiLuongMatCat(mc.map((m) => ({ t: m.ten, l: m.l, S: m[k] })), null, "tt34");
      let Sm = 0; for (let i = 0; i + 1 < mc.length; i++) Sm += ((mc[i].rong + mc[i + 1].rong) / 2) * (mc[i + 1].l - mc[i].l);
      const vD = kl("dao"), vP = kl("dap");
      ds.push({ ma: "mc", ten: `Mặt cắt song song cách ${c.so2(kc)} m (Điều 12 TT 34/2018/TT-BCT)`, dao: vD.V, dap: vP.V, S: Sm, chinh: true });
      if (kc > 20) canh.push("Mặt cắt cách trên 20 m: Điều 12 Thông tư 34/2018/TT-BCT quy định tối đa 20 m với bản đồ 1/1000, 10 m với 1/500.");
      // đường đồng mức
      const tbDz = (r.dao + r.dap) / r.co, hh = [1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01].find((x) => x <= tbDz / 10) || 0.01, dm = c.theTichDongMuc(r, hh, r.a);
      ds.push({ ma: "dm", ten: `Đường đồng mức chênh cao, h = ${c.so2(hh)} m`, dao: dm.dao.V, dap: dm.dap.V, S: r.co * r.a, chinh: true });
      // lưới thưa (tham khảo)
      td(0.85, "lưới ô vuông thưa…"); await c.nhuong();
      const Lt = c.luoiTuDong(r.gauss.S);
      try {
        const lu = await c.tinhLuoi(Lt); if (lu) {
          S.luoi = lu; let a = 0, b = 0, n = 0; for (const k of lu.idx) { const v = lu.h[k]; if (v !== v) continue; n++; if (v > 0) a += v; else b -= v; }
          ds.push({ ma: "tam", ten: `Lưới thưa ${c.so2(Lt)} m, cao độ tại tâm ô`, dao: a * Lt * Lt, dap: b * Lt * Lt, S: n * Lt * Lt });
          const g = c.luoi4Goc(lu.h, lu.cot, lu.hang, Lt); ds.push({ ma: "goc", ten: `Lưới thưa ${c.so2(Lt)} m, trung bình 4 góc`, dao: g.dao, dap: g.dap, S: g.S });
        }
      } catch (_) { /* lưới thưa chỉ để tham khảo */ }
      // chênh cao tại điểm của bình đồ
      let bd = null;
      if (o.bd) {
        td(0.92, "chênh cao tại các điểm bình đồ…"); await c.nhuong();
        const b = S.bd, kia = d === b.mat.d ? d2 : d, kcd = b.g.kc > 0 ? b.g.kc : 1, he = c.heDem(kia), mf = kia.muc[0];
        const sang = (X, Y, L) => { if (b.lon0 === L) return [X, Y]; const [la, lo] = VN.vn2000ToWgs84(X, Y, 0, b.lon0); return c.wgsVn(la, lo, L); };
        const q = VN.tdgDiemBinhDo(b.kq).filter((p) => c.trongDaGiac(vn, ...sang(p.X, p.Y, L0)));
        if (q.length) {
          const z = await c.docDiem(kia, 0, q.map((p) => { const [cc, rr] = he.vnPx(...sang(p.X, p.Y, kia.vn.lon0)); return [cc / mf.fx, rr / mf.fy]; })), mcp = VN.bdSaiSoCao(kcd);
          const tk = (l) => { const v = []; q.forEach((p, i) => { if (p.loai === l && z[i] === z[i]) v.push(z[i] - p.H); }); return { ...c.thongKeKiemTra(v, mcp), tv: VN.tdgTrungVi(v), lo: v.reduce((a, x) => Math.min(a, x), Infinity), hi: v.reduce((a, x) => Math.max(a, x), -Infinity) }; };
          bd = { ten: b.ten, kia: kia.ten, kc: kcd, diem: tk(1), dm: tk(2) };
        }
      }
      // độ hợp lý giữa hai bề mặt
      let hl = null; if (d2 && VN.tdgHlTinh) { td(0.95, "kiểm tra độ hợp lý ngoài vùng tính…"); await c.nhuong(); try { hl = await VN.tdgHlTinh({ d, d2, vn, S: r.co * r.a, dao: r.Vdao, dap: r.Vdap, li: o.li, bd: o.bd ? S.bd : null }); } catch (err) { canh.push("Chưa kiểm tra được độ hợp lý: " + (err.message || err) + "."); } }
      if (r.n && r.trong / r.n > 0.001) canh.push(`${c.soChu((r.trong / r.n) * 100, 1)} % diện tích vùng thiếu số liệu ở một trong hai phần, không được tính.`);
      r.giay = (performance.now() - t0) / 1000;
      const q = { r, d, d2, chuan: o.chuan, vn, vung: o.vung, lon0: L0, D, kc, ap, mc, cv, vD, vP, dm, hh, bd, hl, canh, dc: doiChieu(ds), luc: new Date() };
      S.dc = q; q.anh = { bd: vePhang(q), mc: chonMc(q).map((m) => ({ m, cv: veMc(q, m) })) };
      hien(q); await c.capNhatHienThi({ anh: true, dm: true, luoi: true }); if (S.an) c.anHien(true); if (hl) VN.tdgHlGan(c.$("dc-hl"), hl);
      return q;
    } catch (err) { kqEl.innerHTML = `<p class="tdg-loi">⚠ ${c.e(err.message || err)}</p>`; return null; }
    finally { $("tdg-tien").hidden = true; }
  }

  // ------------------------------------------------------------------ hình vẽ cho bảng kết quả và báo cáo
  const nen = (w, h) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.font = "22px 'Times New Roman', serif"; g.fillStyle = g.strokeStyle = "#111"; return [cv, g]; };
  function vePhang(q) {
    const { r, vn } = q, xm = r.xem, Ns = vn.map((p) => p[0]), Es = vn.map((p) => p[1]);
    let e0 = Math.min(...Es), e1 = Math.max(...Es), n0 = Math.min(...Ns), n1 = Math.max(...Ns); const le = 0.05 * Math.max(e1 - e0, n1 - n0); e0 -= le; e1 += le; n0 -= le; n1 += le;
    const tl = Math.min(1150 / (e1 - e0), 1250 / (n1 - n0)), W = Math.round((e1 - e0) * tl), H = Math.round((n1 - n0) * tl), ox = 175, oy = 20, [cv, g] = nen(ox + W + 330, Math.max(oy + H + 120, 960));
    const im = g.createImageData(W, H), mot = (Y, X) => { const [cc, rr] = r.he.vnPx(X, Y); return [(cc / r.mf.fx - xm.x0) / xm.s, (rr / r.mf.fy - xm.y0) / xm.s]; };
    const nD = r.pc.dao.length, nP = r.pc.dap.length;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const [a, b] = mot(e0 + (i + 0.5) / tl, n1 - (j + 0.5) / tl), k = (j * W + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = im.data[k + 3] = 255;
      if (!(a >= 0 && b >= 0 && a < xm.w && b < xm.h)) continue; const v = xm.v[Math.floor(b) * xm.w + Math.floor(a)]; if (v !== v) continue;
      const t = v >= 0, n = t ? nD : nP; if (!n) continue; const m = (t ? c.RGB_DAO : c.RGB_DAP)[Math.min(5, n - 1, Math.floor(Math.abs(v) / r.pc.buoc))]; im.data[k] = m[0]; im.data[k + 1] = m[1]; im.data[k + 2] = m[2];
    }
    g.putImageData(im, ox, oy);
    const x = (E) => ox + (E - e0) * tl, y = (N) => oy + (n1 - N) * tl, duong = (ds, kin) => { g.beginPath(); ds.forEach(([X, Y], i) => (i ? g.lineTo(x(Y), y(X)) : g.moveTo(x(Y), y(X)))); if (kin) g.closePath(); g.stroke(); };
    // lưới toạ độ
    const b = c.buocTuDong(Math.max(e1 - e0, n1 - n0), 6); g.lineWidth = 1; g.strokeStyle = "rgba(0,0,0,.18)"; g.fillStyle = "#333"; g.font = "26px 'Times New Roman', serif";
    g.textAlign = "center"; for (let E = Math.ceil(e0 / b) * b; E <= e1; E += b) { g.beginPath(); g.moveTo(x(E), oy); g.lineTo(x(E), oy + H); g.stroke(); g.fillText(String(Math.round(E * 100) / 100), x(E), oy + H + 32); }
    g.textAlign = "right"; for (let N = Math.ceil(n0 / b) * b; N <= n1; N += b) { g.beginPath(); g.moveTo(ox, y(N)); g.lineTo(ox + W, y(N)); g.stroke(); g.fillText(String(Math.round(N * 100) / 100), ox - 8, y(N) + 6); }
    g.strokeStyle = "#555"; g.strokeRect(ox, oy, W, H);
    // mặt cắt + vùng
    g.strokeStyle = "rgba(0,0,0,.55)"; g.fillStyle = "#111"; g.textAlign = "left"; const bc = Math.max(1, Math.ceil(q.mc.length / 12));
    q.mc.forEach((m, i) => { if (i % bc && i !== q.mc.length - 1) return; m.doan.forEach((s) => duong([q.cv.diem(m.l, s.a), q.cv.diem(m.l, s.a + s.b * s.n)])); const s = m.doan[m.doan.length - 1]; if (s && i % bc === 0) { const [X, Y] = q.cv.diem(m.l, s.a + s.b * s.n); g.fillText(m.ten, x(Y) + 5, y(X) + 5); } });
    g.lineWidth = 3; g.strokeStyle = "#111"; duong(vn, true);
    // chú giải
    let ly = oy + 90; const lx = ox + W + 24, [t1, t2] = chu(q);
    g.lineWidth = 2; g.beginPath(); g.moveTo(lx + 14, oy + 60); g.lineTo(lx + 14, oy + 6); g.moveTo(lx + 4, oy + 24); g.lineTo(lx + 14, oy + 6); g.lineTo(lx + 24, oy + 24); g.stroke(); g.font = "bold 32px 'Times New Roman', serif"; g.fillText("B", lx + 34, oy + 28);
    const muc = (ten, ds, mau, phia) => { if (!ds.length) return; g.font = "bold 29px 'Times New Roman', serif"; g.fillStyle = "#111"; ly += 24; g.fillText(ten, lx, ly); ly += 12; g.font = "28px 'Times New Roman', serif"; ds.forEach((k, i) => { const m = mau[Math.min(5, i)]; g.fillStyle = `rgb(${m.join(",")})`; g.fillRect(lx, ly, 34, 30); g.strokeStyle = "#555"; g.lineWidth = 1; g.strokeRect(lx, ly, 34, 30); g.fillStyle = "#111"; g.fillText(c.chuLop(k, phia).replace(" (dưới)", ""), lx + 44, ly + 24); ly += 40; }); ly += 14; };
    muc(`${t1} (m)`, r.pc.dao, c.RGB_DAO, "dao"); muc(`${t2} (m)`, r.pc.dap, c.RGB_DAP, "dap");
    const tm = c.buocTuDong((e1 - e0) / 4, 1); g.lineWidth = 3; g.strokeStyle = "#111"; g.beginPath(); g.moveTo(ox, oy + H + 80); g.lineTo(ox + tm * tl, oy + H + 80); g.stroke(); g.font = "28px 'Times New Roman', serif"; g.textAlign = "left"; g.fillText(`${c.so2(tm)} m`, ox + tm * tl + 10, oy + H + 88);
    return cv;
  }
  // sơ đồ chỗ bất hợp lý
  function veHl(q) {
    const h = q.hl, ds = [...q.vn.map(([X, Y]) => [Y, X]), ...h.cum.flatMap((x) => [[x.E, x.N], ...x.vien.flat()])], Es = ds.map((p) => p[0]), Ns = ds.map((p) => p[1]);
    let e0 = Math.min(...Es), e1 = Math.max(...Es), n0 = Math.min(...Ns), n1 = Math.max(...Ns); const le = 0.05 * Math.max(e1 - e0, n1 - n0); e0 -= le; e1 += le; n0 -= le; n1 += le;
    const tl = Math.min(1150 / (e1 - e0), 1250 / (n1 - n0)), W = (e1 - e0) * tl, H = (n1 - n0) * tl, loai = [...new Set(h.cum.map((x) => VN.tdgHlTen[x.loai]))], [cv, g] = nen(Math.max(900, W + 40), H + 40 + 40 * loai.length), x = (E) => 20 + (E - e0) * tl, y = (N) => 10 + (n1 - N) * tl;
    g.strokeStyle = "#999"; g.lineWidth = 1; g.strokeRect(20, 10, W, H);
    for (const m of h.cum) { g.strokeStyle = g.fillStyle = VN.tdgHlMau[m.loai]; g.lineWidth = 2.5; for (const v of m.vien) { g.beginPath(); v.forEach(([E, N], i) => (i ? g.lineTo(x(E), y(N)) : g.moveTo(x(E), y(N)))); g.closePath(); g.globalAlpha = 0.25; g.fill(); g.globalAlpha = 1; g.stroke(); } }
    g.strokeStyle = "#111"; g.lineWidth = 4; g.beginPath(); q.vn.forEach(([X, Y], i) => (i ? g.lineTo(x(Y), y(X)) : g.moveTo(x(Y), y(X)))); g.closePath(); g.stroke();
    g.font = "bold 24px 'Times New Roman', serif"; g.textAlign = "center"; for (const m of h.cum) { g.fillStyle = "#fff"; g.beginPath(); g.arc(x(m.E), y(m.N), 19, 0, 7); g.fill(); g.strokeStyle = VN.tdgHlMau[m.loai]; g.lineWidth = 4; g.stroke(); g.fillStyle = "#111"; g.fillText(String(m.so), x(m.E), y(m.N) + 8); }
    g.font = "28px 'Times New Roman', serif"; g.textAlign = "left"; loai.forEach((t, i) => { const m = h.cum.find((a) => VN.tdgHlTen[a.loai] === t); g.fillStyle = VN.tdgHlMau[m.loai]; g.fillRect(20, H + 26 + i * 40, 34, 26); g.fillStyle = "#111"; g.fillText(`${t}: ${h.cum.filter((a) => a.loai === m.loai).length} chỗ`, 66, H + 49 + i * 40); });
    return cv;
  }
  // tối đa 3 mặt cắt điển hình: lớn nhất của phần chính, của phần kia nếu đáng kể (≥ 10 %), rồi ở 1/4, 3/4, giữa vùng — cách nhau ≥ 1/8 vùng
  function chonMc(q) {
    const co = q.mc.filter((m) => m.rong > 0); if (!co.length) return [];
    const T = { dao: q.r.Vdao, dap: q.r.Vdap }, [k1, k2] = T.dao >= T.dap ? ["dao", "dap"] : ["dap", "dao"], lon = (k) => co.reduce((a, m) => (m[k] > a[k] ? m : a)), gan = (l) => co.reduce((a, m) => (Math.abs(m.l - l) < Math.abs(a.l - l) ? m : a));
    const L = q.cv.L, ds = [lon(k1)]; if (T[k2] >= 0.1 * T[k1] && lon(k2) !== ds[0]) ds.push(lon(k2));
    for (const f of [0.25, 0.75, 0.5]) { const m = gan(f * L); if (ds.length < 3 && ds.every((x) => Math.abs(x.l - m.l) >= L / 8)) ds.push(m); }
    return ds.sort((x, y) => x.l - y.l);
  }
  function veMc(q, m) {
    const W = 1500, H = 540, l = 110, rr = 20, t = 20, b = 100, [cv, g] = nen(W, H), ok = (v) => v === v, zs = [...m.z, ...m.z0].filter(ok);
    if (!zs.length) return cv;
    let y0 = Math.min(...zs), y1 = Math.max(...zs); const p = Math.max(0.5, (y1 - y0) * 0.08); y0 -= p; y1 += p;
    const s0 = m.s[0], s1 = m.s[m.s.length - 1], x = (s) => l + ((s - s0) / (s1 - s0 || 1)) * (W - l - rr), y = (z) => t + (1 - (z - y0) / (y1 - y0)) * (H - t - b);
    g.font = "29px 'Times New Roman', serif"; g.lineWidth = 1; const by = c.buocTuDong(y1 - y0, 5), bx = c.buocTuDong(s1 - s0, 8);
    g.textAlign = "right"; for (let v = Math.ceil(y0 / by) * by; v <= y1; v += by) { g.strokeStyle = "#ddd"; g.beginPath(); g.moveTo(l, y(v)); g.lineTo(W - rr, y(v)); g.stroke(); g.fillStyle = "#333"; g.fillText(c.soChu(v, by < 1 ? 1 : 0), l - 8, y(v) + 9); }
    g.textAlign = "center"; for (let v = 0; v <= s1 - s0; v += bx) { g.strokeStyle = "#ddd"; g.beginPath(); g.moveTo(x(s0 + v), t); g.lineTo(x(s0 + v), H - b); g.stroke(); g.fillText(c.soChu(v, bx < 1 ? 1 : 0), x(s0 + v), H - b + 34); }
    for (let i = 0; i + 1 < m.s.length; i++) { const a = m.z[i] - m.z0[i], d = m.z[i + 1] - m.z0[i + 1]; if (!ok(a) || !ok(d)) continue; g.fillStyle = a + d >= 0 ? "rgba(229,57,53,.32)" : "rgba(30,136,229,.32)"; g.beginPath(); g.moveTo(x(m.s[i]), y(m.z[i])); g.lineTo(x(m.s[i + 1]), y(m.z[i + 1])); g.lineTo(x(m.s[i + 1]), y(m.z0[i + 1])); g.lineTo(x(m.s[i]), y(m.z0[i])); g.fill(); }
    const net = (z, mau, dut) => { g.strokeStyle = mau; g.lineWidth = 3; g.setLineDash(dut ? [12, 7] : []); g.beginPath(); let n = true; z.forEach((v, i) => { if (!ok(v)) { n = true; return; } if (n) g.moveTo(x(m.s[i]), y(v)); else g.lineTo(x(m.s[i]), y(v)); n = false; }); g.stroke(); g.setLineDash([]); };
    net(m.z0, q.d2 ? "#1565c0" : "#c62828", !q.d2); net(m.z, "#6d4c41");
    g.textAlign = "left"; g.fillStyle = "#6d4c41"; g.fillRect(l, H - 30, 34, 5); g.fillStyle = "#111"; g.fillText("Phần trước", l + 42, H - 21); g.fillStyle = q.d2 ? "#1565c0" : "#c62828"; g.fillRect(l + 220, H - 30, 34, 5); g.fillStyle = "#111"; g.fillText(q.d2 ? "Phần sau" : "Mặt chuẩn", l + 262, H - 21);
    g.textAlign = "right"; g.fillText("Trục đứng: cao độ (m) · trục ngang: khoảng cách (m)", W - rr, H - 21);
    return cv;
  }

  // ------------------------------------------------------------------ hiện kết quả
  const pct = (v) => (isFinite(v) ? `${v > 0 ? "+" : ""}${c.soChu(Math.abs(v) < 0.005 ? 0 : v, 2)} %` : "—"), v0 = (v) => c.soChu(Math.abs(v) < 0.5 ? 0 : v, 0);
  function nhanXet(q) {
    const [t1, t2] = chu(q), out = [], k = q.dc, g = k.hang[0];
    const cau = (t, x, v) => (v < 0.5 && x.hi < 0.5 ? `${t}: không có.` : x.hi - x.lo < 0.5 ? `${t}: ${k.n} phương pháp chính cùng ra ${v0(v)} m³.` : `${t}: ${k.n} phương pháp chính ra từ ${v0(x.lo)} đến ${v0(x.hi)} m³, chênh nhau ${v0(x.hi - x.lo)} m³${isFinite(x.pt) ? ` (${c.soChu(x.pt, 2)} %)` : ""}.`);
    out.push(cau(t1, k.dao, g.dao), cau(t2, k.dap, g.dap));
    const sh = q.r.qd.sh; if (isFinite(sh)) { const s = c.saiSoKhoi(q.d2 ? sh * Math.SQRT2 : sh, q.r.a, q.r.co).heThong; out.push(`Nếu độ cao lệch đều cùng một chiều đúng bằng sai số ${c.soChu(sh, 3)} m${q.d2 ? " ở mỗi bề mặt (cộng theo căn bậc hai tổng bình phương)" : ""} thì khối lượng lệch tới ${v0(s)} m³. Các phương pháp khớp nhau không có nghĩa là số liệu độ cao đã đúng.`); }
    else out.push("Các phương pháp khớp nhau chỉ cho thấy phép tính ổn định; độ đúng của khối lượng còn phụ thuộc độ cao của hai phần.");
    return out;
  }
  const bangDc = (q) => q.dc.hang.map((h) => [h.ten + (h.chinh ? "" : " (tham khảo)"), v0(h.dao), h === q.dc.hang[0] ? "chuẩn" : pct(h.lDao), v0(h.dap), h === q.dc.hang[0] ? "chuẩn" : pct(h.lDap), v0(h.S)]);
  const O_BC = [["ten", "Tên công trình"], ["dv", "Đơn vị thực hiện"], ["lap", "Người lập"], ["kt", "Người kiểm tra"]];
  const docBc = () => { try { return JSON.parse(c.S.h.store.get("tdgBc", "{}")) || {}; } catch (_) { return {}; } };
  function hien(q) {
    const e = c.e, el = c.$("tdg-kq"), [t1, t2] = chu(q), bc = docBc();
    el.innerHTML = `<h3>⚖ Đối chiếu các thuật toán</h3>
      <p class="muted small">Cùng vùng ${e(q.vung.ten)}, ${c.soChu(q.r.gauss.S, 0)} m². Đơn vị m³, m². Lệch so với lưới ô vuông; phần nhỏ hơn 1 % tổng khối lượng không ghi lệch.</p>
      <table class="tdg-pc dc-bang"><thead><tr><th>Thuật toán</th><th>${t1}</th><th>${t2}</th><th>Diện tích</th></tr></thead><tbody>
      ${bangDc(q).map((h, i) => `<tr${q.dc.hang[i].chinh ? "" : ' class="phu"'}><td>${e(h[0])}</td>${[1, 3].map((j) => `<td><b>${e(h[j])}</b><small>${e(h[j + 1])}</small></td>`).join("")}<td>${e(h[5])}</td></tr>`).join("")}</tbody></table>
      ${nhanXet(q).map((x) => `<p class="small">${e(x)}</p>`).join("")}${q.canh.map((x) => `<p class="tdg-canh small">${e(x)}</p>`).join("")}
      ${q.bd ? `<p class="small">Chênh cao tại điểm bình đồ: ${[["điểm ghi chú", q.bd.diem], ["trên đồng mức", q.bd.dm]].filter((x) => x[1].n).map(([t, s]) => `${s.n.toLocaleString("vi-VN")} ${t}, trung vị ${s.tv >= 0 ? "+" : ""}${c.soChu(s.tv, 2)} m`).join("; ") || "không có điểm nào trong vùng"}.</p>` : ""}
      ${q.hl ? `<div id="dc-hl">${VN.tdgHlHtml(q.hl)}</div>` : ""}
      <details class="dc-bc"><summary>Thông tin ghi trên báo cáo</summary>${O_BC.map(([k, t]) => `<label class="field"><span>${t}</span><input data-bc="${k}" value="${e(bc[k] || "")}"></label>`).join("")}</details>
      <div class="tdg-nut"><button type="button" class="btn primary" data-dc="docx">📄 Báo cáo Word</button><button type="button" class="btn" data-dc="in">🖨 Xem, in PDF</button><button type="button" class="btn" data-dc="xlsx">⬇ Excel</button></div>
      <details class="dc-hinh" open><summary>Bản vẽ chênh cao, mặt cắt điển hình</summary><img src="${q.anh.bd.toDataURL("image/png")}" alt="Bản vẽ chênh cao trong vùng tính">
        ${q.anh.mc.map(({ m, cv }) => `<p class="small"><b>${m.ten}</b> cách đầu vùng ${c.soChu(m.l, 0)} m: ${t1.toLowerCase()} ${c.soChu(m.dao, 1)} m², ${t2.toLowerCase()} ${c.soChu(m.dap, 1)} m²</p><img src="${cv.toDataURL("image/png")}" alt="Mặt cắt ${m.ten}">`).join("")}</details>
      <details class="dc-ct"><summary>Phân vùng trên bản đồ, chi tiết lưới ô vuông</summary><div id="dc-luoi"></div></details>`;
    c.hienKhoiLuong(q.r, !!q.d2, c.$("dc-luoi"));
    el.oninput = (ev) => { const k = ev.target.dataset.bc; if (k) { const b = docBc(); b[k] = ev.target.value; c.S.h.store.set("tdgBc", JSON.stringify(b)); } };
    el.onclick = async (ev) => {
      const n = ev.target.closest("[data-dc]"); if (!n) return;
      try {
        const ten = "Bao cao khoi luong " + (docBc().ten || q.vung.ten).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^\w .-]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
        if (n.dataset.dc === "docx") c.taiXuong(new Blob([docxGhi(await baoCao(q))], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), ten + ".docx");
        else if (n.dataset.dc === "xlsx") c.taiXuong(new Blob([VN.xlsxGhi(excel(q))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), ten + ".xlsx");
        else {
          const w = root.open("", "_blank"); if (!w) { c.S.h.toast("Trình duyệt chặn cửa sổ mới: cho phép cửa sổ bật lên rồi bấm lại"); return; }
          w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(ten)}</title><style>@page{size:A4;margin:20mm 18mm 20mm 25mm}body{font:13pt/1.35 "Times New Roman",serif;color:#111;background:#fff;max-width:170mm;margin:10mm auto;padding:0 4mm}h1{font-size:16pt;text-align:center;margin:0 0 2mm}h2{font-size:14pt;margin:6mm 0 2mm;break-after:avoid}p{margin:1.5mm 0}.g{text-align:center}.n,figcaption{font-size:11pt}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11pt;margin:2mm 0 4mm}th,td{border:1px solid #7a8a82;padding:1mm 1.5mm;overflow-wrap:anywhere;text-align:left}th{background:#e3ede8;text-align:center}.r{text-align:right}tr,figure{break-inside:avoid}thead{display:table-header-group}figure{margin:3mm 0;text-align:center}img{max-width:100%}.ky{display:flex;margin-top:8mm;text-align:center;break-inside:avoid}.ky div{flex:1}.nut{position:fixed;top:8px;right:8px;font:15px sans-serif;padding:8px 16px}@media print{.nut{display:none}body{margin:0;padding:0;max-width:none}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><button class="nut" onclick="print()">🖨 In / lưu PDF</button>${htmlTu(await baoCao(q))}</body></html>`);
          w.document.close();
        }
      } catch (err) { c.S.h.toast("⚠ " + (err.message || err)); }
    };
  }

  // ------------------------------------------------------------------ báo cáo
  const png = async (cv) => new Uint8Array(await (await new Promise((ok) => cv.toBlob(ok, "image/png"))).arrayBuffer());
  async function anhKhoi(cv, x, cao) { return { t: "anh", png: await png(cv), url: cv.toDataURL("image/png"), w: cv.width, h: cv.height, x, cao }; }
  const nguonMat = (d) => (d.laTin ? `${d.laBd ? "bình đồ AutoCAD" : "đám mây điểm / điểm đo"}, ${d.n.toLocaleString("vi-VN")} điểm, bề mặt ô ${c.cm(d.dem.gsd)}` : `DEM, ô gốc ${c.cm(d.dem.gsd)}`);
  const chuanTen = (q) => (q.r.chuan === "co" ? `Cos cố định ${c.soChu(q.r.z0, 3)} m` : q.r.chuan === "phang" ? "Mặt phẳng qua mép vùng (bình phương nhỏ nhất)" : `${q.r.chuan === "min" ? "Cos thấp nhất" : "Cos trung bình"} trên mép vùng: ${c.soChu(q.r.z0, 3)} m`);
  async function baoCao(q) {
    const { r } = q, bc = docBc(), [t1, t2] = chu(q), g = q.dc.hang[0], so = c.soChu, k = [], qd = r.qd; let hinh = 0, muc = 0; const H = (x) => k.push({ t: "h", x: `${++muc}. ${x}` });
    const ngay = q.luc.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
    k.push({ t: "tua", x: "BÁO CÁO TÍNH KHỐI LƯỢNG" }, { t: "phu", x: `${bc.ten || "Công trình: ………………………………"}` });
    H("Kết quả");
    k.push({ t: "tb", rong: [45, 55], hang: [[`Khối lượng ${t1.toLowerCase()}`, `${v0(g.dao)} m³`], [`Khối lượng ${t2.toLowerCase()}`, `${v0(g.dap)} m³`], [`Chênh lệch (${t1.toLowerCase()} trừ ${t2.toLowerCase()})`, `${v0(g.dao - g.dap)} m³`],
      ...(isFinite(qd.K) ? [[`${t1} ở trạng thái nở rời, hệ số ${so(qd.K, 2)}`, `${v0(g.dao * qd.K)} m³`]] : []), ...(isFinite(qd.D) ? [[`Khối lượng ${t1.toLowerCase()}, thể trọng ${so(qd.D, 2)} t/m³`, `${v0(g.dao * qd.D)} tấn`]] : [])] });
    k.push({ t: "p", x: "Số liệu trên lấy theo phương pháp lưới ô vuông. " + nhanXet(q).join(" ") });
    H("Số liệu tính");
    k.push({ t: "tb", rong: [32, 68], hang: [["Phần trước", `${q.d.ten} (${nguonMat(q.d)})`], ["Phần sau", q.d2 ? `${q.d2.ten} (${nguonMat(q.d2)})` : chuanTen(q)], ["Hệ toạ độ", `VN-2000, kinh tuyến trục ${String(q.lon0).replace(".", ",")}°, múi chiếu 3°`],
      ["Vùng tính", `${q.vung.ten.replace(/^[^\p{L}\p{N}]+/u, "").replace(/ \(\d+ đỉnh.*\)$/, "")}, ${q.vn.length} đỉnh`], ["Diện tích vùng", `${so(r.gauss.S, 1)} m²; phần có đủ số liệu ${so(g.S, 1)} m²`], ["Cao độ phần trước", `${so(r.zMin, 2)} đến ${so(r.zMax, 2)} m, trung bình ${so(r.sumZ / r.co, 2)} m`], ["Chênh cao trước trừ sau", `${so(r.dMin, 2)} đến ${so(r.dMax, 2)} m`], ["Thời điểm tính", ngay], ...(bc.dv ? [["Đơn vị thực hiện", bc.dv]] : [])] });
    k.push({ t: "p", x: `Quy ước: ${t1.toLowerCase()} là chỗ phần trước cao hơn phần sau${q.d2 ? " (đã bị lấy đi)" : ""}; ${t2.toLowerCase()} là chỗ phần trước thấp hơn phần sau.` });
    H("Đối chiếu các phương pháp");
    k.push({ t: "tb", dau: ["Phương pháp", `${t1} (m³)`, "Lệch", `${t2} (m³)`, "Lệch", "Diện tích tính (m²)"], rong: [34, 15, 11, 15, 11, 14], can: ["l", "r", "r", "r", "r", "r"], dam: [0], hang: bangDc(q) });
    k.push({ t: "ghi", x: "Lệch tính so với phương pháp lưới ô vuông; phần nhỏ hơn 1 % tổng khối lượng không ghi lệch. Hai dòng tham khảo dùng lưới thưa; cách trung bình 4 góc bỏ các ô bị ranh vùng cắt nên diện tích nhỏ hơn." }); for (const x of q.canh) k.push({ t: "ghi", x });
    H("Phân bố theo chênh cao");
    k.push(await anhKhoi(q.anh.bd, `Hình ${++hinh}. Chênh cao trước trừ sau trong vùng tính, vị trí mặt cắt`, 150));
    const hg = (ds, t, p) => ds.map((x) => [`${t} ${c.chuLop(x, p).replace(" (dưới)", "")}`, so(x.S, 0), v0(x.V)]);
    k.push({ t: "tb", dau: ["Cấp chênh cao", "Diện tích (m²)", "Khối lượng (m³)"], rong: [40, 30, 30], can: ["l", "r", "r"], hang: [...hg(r.pc.dao, t1, "dao"), ...hg(r.pc.dap, t2, "dap")] });
    H("Mặt cắt");
    for (const { m, cv } of q.anh.mc) k.push(await anhKhoi(cv, `Hình ${++hinh}. ${m.ten}, cách đầu vùng ${so(m.l, 1)} m: ${t1.toLowerCase()} ${so(m.dao, 1)} m², ${t2.toLowerCase()} ${so(m.dap, 1)} m²`, 60));
    k.push({ t: "tb", dau: ["Mặt cắt", "Khoảng cách từ đầu vùng (m)", `${t1} (m²)`, `${t2} (m²)`], rong: [16, 32, 26, 26], can: ["l", "r", "r", "r"], hang: q.mc.map((m) => [m.ten, so(m.l, 1), so(m.dao, 1), so(m.dap, 1)]) });
    if (q.bd && (q.bd.diem.n || q.bd.dm.n)) {
      H("Chênh cao tại các điểm của bình đồ");
      const a = [q.bd.diem, q.bd.dm], f = (t, fn) => [t, ...a.map((s) => (s.n ? fn(s) : "—"))];
      k.push({ t: "p", x: `Độ cao của ${q.bd.kia} trừ độ cao ghi trên bình đồ ${q.bd.ten}, chỉ các điểm trong vùng tính.` }, { t: "tb", dau: ["", "Điểm ghi chú", "Trên đường đồng mức"], rong: [40, 30, 30], can: ["l", "r", "r"], hang: [f("Số điểm", (s) => s.n.toLocaleString("vi-VN")), f("Trung vị (m)", (s) => so(s.tv, 2)), f("Trung bình (m)", (s) => so(s.tb, 2)), f("Nhỏ nhất đến lớn nhất (m)", (s) => `${so(s.lo, 2)} đến ${so(s.hi, 2)}`)] }, { t: "ghi", x: "Ở chỗ địa hình đã thay đổi, chênh cao này là phần thay đổi thật, không phải sai số đo." });
    }
    if (q.hl) {
      const h = q.hl, MU = { nang: "Cần kiểm tra", nhe: "Nên xem lại", dat: "Đạt" }; H("Kiểm tra độ hợp lý của số liệu");
      k.push({ t: "p", x: `${VN.tdgHlTom(h)}. Cách kiểm tra: đất ngoài vùng tính coi như không đổi, nên chênh cao giữa hai phần ở đó phải quanh 0.` }, { t: "tb", dau: ["Mức", "Nhận định", "Giải thích"], rong: [15, 32, 53], hang: h.nd.map((x) => [MU[x.muc], x.ten, x.chu]) });
      if (h.coLech) k.push({ t: "tb", dau: ["", `${t1} (m³)`, `${t2} (m³)`], rong: [50, 25, 25], can: ["l", "r", "r"], hang: [["Theo số liệu gốc", v0(h.x.dao), v0(h.x.dap)], [`Nếu trừ lệch chung ${so(h.lech, 2)} m khỏi phần sau`, v0(h.x.daoT), v0(h.x.dapT)]] }, { t: "ghi", x: "Dòng thứ hai chỉ cho biết mức ảnh hưởng, không phải số để nghiệm thu. Muốn xác định bề mặt nào lệch cần điểm đo kiểm tra trên nền cứng không đổi." });
      if (h.cum.length) k.push(await anhKhoi(veHl(q), `Hình ${++hinh}. Vị trí các chỗ bất hợp lý (đường đậm: ranh vùng tính)`, 150), { t: "tb", dau: ["Số", "Dấu hiệu", "X Bắc (m)", "Y Đông (m)", "Diện tích (m²)", "Trước (m)", "Sau (m)"], rong: [7, 35, 15, 13, 12, 9, 9], can: ["r", "l", "r", "r", "r", "r", "r"], hang: h.cum.map((x) => [String(x.so), VN.tdgHlTen[x.loai], so(x.N, 1), so(x.E, 1), so(x.S, 0), so(x.z1, 1), so(x.z2, 1)]) });
    }
    H("Cách tính");
    for (const x of [`Lưới ô vuông: mỗi ô ${c.cm(r.o)} có tâm nằm trong vùng là một lăng trụ, V = Σ(Z trước − Z sau)·a, a = ${so(r.a, 4)} m² (${r.co.toLocaleString("vi-VN")} ô).`,
      ...(q.ap ? [`ApLAS 2025: ô cạnh ${c.so2(q.D)} m cắt theo ranh vùng, độ cao tại trọng tâm phần ô; bề mặt từ điểm nội suy lân cận tự nhiên (Sibson), DEM nội suy song tuyến. Tính ${q.ap.vGrid.toLocaleString("vi-VN")} trên ${q.ap.nGrid.toLocaleString("vi-VN")} ô${q.ap.bo ? `, bỏ ${q.ap.bo.toLocaleString("vi-VN")} ô nằm ngoài phần có số liệu` : ""}.`] : []),
      `Mặt cắt: ${q.mc.length} mặt cắt song song cách ${c.so2(q.kc)} m, phủ trọn vùng. Giữa hai mặt cắt: V = h/2·(S1 + S2); khi diện tích nhỏ không quá 2/3 diện tích lớn: V = h/3·(S1 + S2 + √(S1·S2)).`,
      `Đường đồng mức: lớp cách đều h = ${c.so2(q.hh)} m, V = h·((S0 + Sn)/2 + S1 + … + Sn−1), phần đỉnh coi là hình chóp.`]) k.push({ t: "p", x });
    k.push({ t: "ghi", x: `Nguồn: Thông tư 34/2018/TT-BCT, Điều 12 (mặt cắt); Trần Trung Anh (2024), Chuyên đề 1 và 2, Đại học Mỏ - Địa chất (lưới ô vuông, đường đồng mức); phần mềm ApLAS 2025${q.hl ? "; Nuth và Kääb (2011), The Cryosphere 5, 271–290; Höhle và Höhle (2009), ISPRS Journal 64, 398–406 (kiểm tra độ hợp lý)" : ""}. Diện tích, thể tích tính trên mặt phẳng VN-2000.` });
    if (q.vn.length <= 200) { H("Toạ độ ranh vùng tính"); k.push({ t: "tb", dau: ["Đỉnh", "X Bắc (m)", "Y Đông (m)"], rong: [16, 42, 42], can: ["l", "r", "r"], hang: q.vn.map(([X, Y], i) => [String(i + 1), so(X, 3), so(Y, 3)]) }); }
    k.push({ t: "ky", cot: [["Người lập", bc.lap], ["Người kiểm tra", bc.kt]] });
    return k;
  }
  function excel(q) {
    const [t1, t2] = chu(q), n = (v, k = 3) => (isFinite(v) ? +v.toFixed(k) : "");
    const ds = [{ ten: "Doi chieu", hang: [["Phần trước", q.d.ten], ["Phần sau", q.d2 ? q.d2.ten : chuanTen(q)], ["Vùng tính", q.vung.ten], ["Diện tích vùng (m²)", n(q.r.gauss.S)], ["Kinh tuyến trục", q.lon0], [], ["Phương pháp", `${t1} (m³)`, "Lệch (%)", `${t2} (m³)`, "Lệch (%)", "Diện tích tính (m²)", "Nhóm"], ...q.dc.hang.map((h) => [h.ten, n(h.dao), n(h.lDao), n(h.dap), n(h.lDap), n(h.S), h.chinh ? "chính" : "tham khảo"])] },
      { ten: "Theo chenh cao", hang: [["Loại", "Từ (m)", "Đến (m)", "Diện tích (m²)", "Khối lượng (m³)"], ...q.r.pc.dao.map((x) => [t1, x.tu, x.den === Infinity ? "" : x.den, n(x.S), n(x.V)]), ...q.r.pc.dap.map((x) => [t2, x.tu, x.den === Infinity ? "" : x.den, n(x.S), n(x.V)])] },
      { ten: "Mat cat", hang: [["Mặt cắt", "Khoảng cách từ đầu vùng (m)", `S ${t1.toLowerCase()} (m²)`, `S ${t2.toLowerCase()} (m²)`, "Bề rộng (m)", `V ${t1.toLowerCase()} tới mặt cắt sau (m³)`, `V ${t2.toLowerCase()} tới mặt cắt sau (m³)`], ...q.mc.map((m, i) => [m.ten, n(m.l), n(m.dao), n(m.dap), n(m.rong), q.vD.doan[i] ? n(q.vD.doan[i].V) : "", q.vP.doan[i] ? n(q.vP.doan[i].V) : ""])] }];
    if (q.ap) ds.push({ ten: "ApLAS", hang: [["Y Đông", "X Bắc", "Z trước", "Z sau", "Chênh cao", "S (m²)", "V (m³)"], ...q.ap.hang.map((h) => h.slice(0, 7).map((v) => n(v, 4)))] });
    if (q.hl) ds.push({ ten: "Do hop ly", hang: [["Mức", "Nhận định", "Giải thích"], ...q.hl.nd.map((x) => [{ nang: "Cần kiểm tra", nhe: "Nên xem lại", dat: "Đạt" }[x.muc], x.ten, x.chu]), [], ["Số", "Dấu hiệu", "X Bắc", "Y Đông", "Diện tích (m²)", "Z trước", "Z sau", "Chênh đã trừ lệch chung (m)", "Khối lượng (m³)"], ...q.hl.cum.map((x) => [x.so, VN.tdgHlTen[x.loai], n(x.N, 2), n(x.E, 2), n(x.S, 1), n(x.z1, 2), n(x.z2, 2), n(x.max, 2), n(x.V, 1)])] });
    ds.push({ ten: "Ranh vung", hang: [["Đỉnh", "X Bắc", "Y Đông"], ...q.vn.map(([X, Y], i) => [i + 1, n(X), n(Y)])] });
    return ds;
  }
  Object.assign(VN, { tdgDcInit: (x) => { c = x; }, tdgDcTinh: tinh, tdgDcCatVung: catVung, tdgDcDoiChieu: doiChieu, tdgDocxGhi: docxGhi });
})(typeof window !== "undefined" ? window : globalThis);
