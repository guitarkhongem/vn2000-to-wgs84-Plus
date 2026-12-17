/*
 * aplas.js — Tính khối lượng từ đám mây điểm theo thuật toán ApLAS 2025 (hàm thuần, không giao diện)
 *
 * Nguồn thuật toán: mã nguồn MATLAB hàm tính khối lượng (volumePC) của phần mềm ApLAS 2025 —
 * TS. Trần Trung Anh, nhóm Địa tin học, Trường ĐH Mỏ - Địa chất — chủ ứng dụng cung cấp
 * (thư viện D:\Trac Dia\volumePC.txt). Làm lại đúng các bước:
 *   1. Nội suy độ cao: scatteredInterpolant(x, y, z, 'natural', 'nearest') — nội suy lân cận tự nhiên
 *      (Sibson) trong bao lồi, ngoài bao lồi lấy điểm gần nhất; điểm trùng toạ độ lấy trung bình Z.
 *   2. Lưới ô vuông cạnh D phủ vùng bao mở rộng thêm D mỗi phía: tâm ô x = (xmin − D/2) : D : (xmax + D/2).
 *   3. Mỗi ô: phần giao với vùng bao → diện tích S và trọng tâm; độ cao lấy tại trọng tâm phần giao.
 *   4. ΔZ = Z hiện trạng − Z tham chiếu (đám mây điểm khác hoặc cao trình), V = ΔZ·S;
 *      đào = ΣV (V ≥ 0), đắp = ΣV (V < 0), sai lệch diện tích (ΣS − S vùng bao)/S vùng bao.
 *   5. Kết quả: bảng 9 cột (X tâm ô, Y tâm ô, Zht, Ztc, ΔZ, S, V, hàng, cột) — sheet "Volume1 "…m3"",
 *      DXF (lớp V1_region, V1_Cell, V1_Volume) như ApLAS.
 * Kiểm chứng: bộ dữ liệu "chu ky 1.las / chu ky 2.las / ranh giới.xlsx" của chủ ứng dụng — 1 239 / 1 239 ô
 * trùng file kết quả ApLAS (lệch ≤ 3·10⁻⁸ m), tổng −58 162,07 m³.
 *
 * Toạ độ ở đây theo thứ tự của ApLAS / LAS: x = Đông (E), y = Bắc (N).
 */
(function (root) {
  "use strict";
  const VN = root.VN || (root.VN = {});

  // ------------------------------------------------------------------ hình học
  // diện tích (trị tuyệt đối) và trọng tâm đa giác [[x, y], …] (không cần khép)
  function dienTichTam(p) {
    let a = 0, cx = 0, cy = 0;
    const n = p.length;
    for (let i = 0; i < n; i++) {
      const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % n], cr = x0 * y1 - x1 * y0;
      a += cr; cx += (x0 + x1) * cr; cy += (y0 + y1) * cr;
    }
    if (!a) return { S: 0, cx: NaN, cy: NaN };
    return { S: Math.abs(a) / 2, cx: cx / (3 * a), cy: cy / (3 * a) };
  }
  // cắt đa giác (toạ độ đã dời về tâm ô) theo ô vuông [−h, h]² — Sutherland–Hodgman; trả {S, cx, cy} theo toạ độ dời
  function catVuong(poly, h) {
    let out = poly;
    const bien = [
      [(p) => p[0] >= -h, (a, b) => [-h, a[1] + ((b[1] - a[1]) * (-h - a[0])) / (b[0] - a[0])]],
      [(p) => p[0] <= h, (a, b) => [h, a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0])]],
      [(p) => p[1] >= -h, (a, b) => [a[0] + ((b[0] - a[0]) * (-h - a[1])) / (b[1] - a[1]), -h]],
      [(p) => p[1] <= h, (a, b) => [a[0] + ((b[0] - a[0]) * (h - a[1])) / (b[1] - a[1]), h]],
    ];
    for (const [trong, giao] of bien) {
      const vao = out; out = [];
      if (!vao.length) break;
      for (let i = 0; i < vao.length; i++) {
        const a = vao[(i + vao.length - 1) % vao.length], b = vao[i];
        if (trong(b)) { if (!trong(a)) out.push(giao(a, b)); out.push(b); }
        else if (trong(a)) out.push(giao(a, b));
      }
    }
    return out.length > 2 ? dienTichTam(out) : { S: 0, cx: NaN, cy: NaN };
  }
  // bỏ dòng lỗi, bỏ điểm cuối trùng điểm đầu → [[x, y]…]
  function chuanVung(poly) {
    const p = poly.filter((q) => q && isFinite(q[0]) && isFinite(q[1])).map((q) => [+q[0], +q[1]]);
    if (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1]) p.pop();
    return p;
  }
  // MATLAB round(x, n): làm tròn nửa xa số 0
  function lamTron(x, n) {
    const k = 10 ** n, v = Math.abs(x) * k, r = Math.round(v);
    const t = Math.abs(v - Math.trunc(v) - 0.5) < 1e-9 ? Math.trunc(v) + 1 : r;
    const y = (Math.sign(x) * t) / k;
    return y === 0 ? 0 : y;
  }
  // num2str(round(x, n)) của MATLAB (giá trị đã làm tròn → dạng ngắn nhất)
  const soMat = (x, n) => (x === x ? String(lamTron(x, n)) : "NaN");

  // ------------------------------------------------------------------ lưới ô ApLAS
  // poly: [[x, y]…] (x = Đông, y = Bắc); D: cạnh ô (m). Trả { o: [{x, y, cx, cy, S, i, j}], S: diện tích vùng bao, khung, nx, ny }
  // i: chỉ số theo x (cột, 1…), j: chỉ số theo y (1… từ dưới lên) — như vòng lặp của ApLAS
  function aplasO(polyVao, D) {
    const poly = chuanVung(polyVao);
    if (poly.length < 3) return null;
    const S = dienTichTam(poly).S;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const bx0 = x0 - D, bx1 = x1 + D, by0 = y0 - D, by1 = y1 + D;          // vùng bao mở rộng thêm D
    const ax = bx0 + D / 2, ay = by0 + D / 2;
    const nx = Math.floor((bx1 - D / 2 - ax) / D + 1e-9) + 1, ny = Math.floor((by1 - D / 2 - ay) / D + 1e-9) + 1;
    if (nx * ny > 4e7) throw new Error(`Lưới ${nx} × ${ny} ô quá lớn — tăng cạnh ô D`);
    const h = D / 2;
    // ô có cạnh vùng bao đi qua: lấy mẫu dọc cạnh bước ≤ D/2, đánh dấu ô chứa mẫu và 8 ô quanh
    const bien = new Uint8Array(nx * ny);
    const nv = poly.length;
    for (let k = 0; k < nv; k++) {
      const [xa, ya] = poly[k], [xb, yb] = poly[(k + 1) % nv];
      const m = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya) / (D / 2)));
      for (let s = 0; s <= m; s++) {
        const x = xa + ((xb - xa) * s) / m, y = ya + ((yb - ya) * s) / m;
        const i = Math.round((x - ax) / D), j = Math.round((y - ay) / D);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj;
          if (ii >= 0 && ii < nx && jj >= 0 && jj < ny) bien[jj * nx + ii] = 1;
        }
      }
    }
    const o = [];
    for (let i = 0; i < nx; i++) {
      const xc = ax + i * D;
      for (let j = 0; j < ny; j++) {
        const yc = ay + j * D;
        if (bien[j * nx + i]) {
          const r = catVuong(poly.map(([x, y]) => [x - xc, y - yc]), h);
          if (r.S > 1e-12 * D * D) o.push({ x: xc, y: yc, cx: xc + r.cx, cy: yc + r.cy, S: r.S, i: i + 1, j: j + 1 });
        } else if (trongDaGiac(poly, xc, yc)) o.push({ x: xc, y: yc, cx: xc, cy: yc, S: D * D, i: i + 1, j: j + 1 });
      }
    }
    return { o, S, poly, khung: [bx0, by0, bx1, by1], nx, ny, D };
  }
  function trongDaGiac(p, x, y) {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // gộp kết quả như ApLAS: zht, ztc cùng thứ tự luoi.o; fft: số chữ số thập phân
  function aplasKetQua(luoi, zht, ztc, fft = 2) {
    const o = luoi.o, n = o.length;
    const S0 = lamTron(luoi.S, fft);                        // ApLAS làm tròn diện tích vùng bao ngay khi tính
    let rmin = Infinity, cmin = Infinity;
    for (const c of o) { if (c.j < rmin) rmin = c.j; if (c.i < cmin) cmin = c.i; }
    rmin -= 1; cmin -= 1;
    let rmax = 0;
    const dv = o.map((c, k) => { const r = c.j - rmin; if (r > rmax) rmax = r; return [c.x, c.y, zht[k], ztc[k], zht[k] - ztc[k], c.S, (zht[k] - ztc[k]) * c.S, r, c.i - cmin, k]; });
    for (const d of dv) d[7] = rmax - d[7] + 1;              // đánh số hàng từ trên xuống
    dv.sort((a, b) => a[7] - b[7] || a[8] - b[8]);
    const nGrid = dv.length;
    const hang = dv.filter((d) => d[2] === d[2] && d[3] === d[3] && d[4] === d[4]);
    let v = 0, s = 0, dao = 0, dap = 0;
    for (const d of hang) { v += d[6]; s += d[5]; if (d[6] >= 0) dao += d[6]; else dap += d[6]; }
    return { hang, nGrid, vGrid: hang.length, S: s, SVB: S0, SVBthat: luoi.S, V: v, dao, dap, sai: ((s - S0) / S0) * 100, fft, D: luoi.D, poly: luoi.poly, khung: luoi.khung };
  }
  // nhãn ô kiểu Excel: cột → chữ (A, B, … Z, AA…), hàng → số
  function nhanO(hang, cot) {
    let s = "", c = cot;
    while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); }
    return s + hang;
  }
  const tieuDeVung = (k, r) => `Volume${k}: Cut volume "${soMat(r.dao, r.fft)}m3", Fill volume "${soMat(r.dap, r.fft)}m3", Total Volume "${soMat(r.V, r.fft)}m3"; Calculation: number cells${r.vGrid}/${r.nGrid} ~ eq area "${soMat(r.S, r.fft)}m2"/${soMat(r.SVB, r.fft)}m2"`;
  function tenSheet(k, r) { const t = `Volume${k} "${soMat(r.V, r.fft)}m3"`; return t.length > 31 ? `Volume${k}` : t; }

  // DXF giống ApLAS (lớp Vk_region, Vk_Cell, Vk_Volume)
  function aplasDxf(ds) {
    const f6 = (x) => x.toFixed(6), L = ["0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nSECTION\n2\nTABLES\n0\nENDSEC\n0\nSECTION\n2\nBLOCKS\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n"];
    const chu = (lop, mau, x, y, cao, t, h72, v73) => L.push(`0\nTEXT\n8\n${lop}\n62\n${mau}\n10\n${f6(x)}\n20\n${f6(y)}\n40\n${f6(cao)}\n1\n${t}\n72\n${h72}\n73\n${v73}\n11\n${f6(x)}\n21\n${f6(y)}\n`);
    const duong = (lop, x1, y1, x2, y2) => L.push(`0\nLINE\n8\n${lop}\n10\n${f6(x1)}\n20\n${f6(y1)}\n30\n0.0\n11\n${f6(x2)}\n21\n${f6(y2)}\n31\n0.0\n`);
    ds.forEach((r, k0) => {
      const k = r.so || k0 + 1, lR = `V${k}_region`, lC = `V${k}_Cell`, lV = `V${k}_Volume`, D = r.D, fft = r.fft, h = D / 2, cao = D / 10;
      const vb = r.poly.concat([r.poly[0]]);
      L.push(`0\nPOLYLINE\n8\n${lR}\n66\n1\n70\n0\n62\n1\n`);
      for (const [x, y] of vb) L.push(`0\nVERTEX\n8\n${lR}\n10\n${f6(x)}\n20\n${f6(y)}\n30\n0.0\n`);
      L.push("0\nSEQEND\n");
      for (const d of r.hang) {
        const [x, y] = d;
        L.push(`0\nPOLYLINE\n8\n${lC}\n66\n1\n70\n0\n`);
        for (const [px, py] of [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h], [x - h, y - h]]) L.push(`0\nVERTEX\n8\n${lC}\n10\n${f6(px)}\n20\n${f6(py)}\n30\n0.0\n`);
        L.push("0\nSEQEND\n");
        L.push(`0\nCIRCLE\n8\n${lC}\n10\n${f6(x)}\n20\n${f6(y)}\n30\n0.0\n40\n${f6(h - h / 5)}\n`);
        chu(lC, 2, x - D / 75, y, cao, soMat(d[5], fft), 2, 2);
        chu(lC, 0, x + D / 75, y, cao, soMat(d[4], fft), 0, 2);
        chu(lV, 1, x, y - D / 5, cao, soMat(d[6], fft), 1, 3);
        chu(lC, 3, x, y + D / 4.8, cao * 0.8, nhanO(d[7], d[8]), 1, 1);
        duong(lC, x, y - D / 6.5, x, y + D / 5);
        duong(lC, x - 0.3464 * D, y + D / 5, x + 0.3464 * D, y + D / 5);
        duong(lC, x - 0.3634 * D, y - D / 6.5, x + 0.3634 * D, y - D / 6.5);
        chu(lC, 6, x - D / 2.1, y + D / 2.3, cao * 0.8, soMat(d[2], fft), 0, 2);
        chu(lC, 8, x + D / 2.1, y - D / 2.3, cao * 0.8, soMat(d[3], fft), 2, 2);
      }
      const [bx0, , bx1, by1] = r.khung;
      chu(lR, 1, (bx0 + bx1) / 2, by1 + D, D / 3, tieuDeVung(k, r), 1, 3);
    });
    L.push("0\nENDSEC\n0\nEOF\n");
    return L.join("");
  }

  // ------------------------------------------------------------------ ghi .xlsx tối giản (ô số, nhiều sheet)
  function xmlEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function cotChu(c) { let s = ""; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; }
  function xlsxGhi(sheets) {
    if (!VN.mocZipGhi) throw new Error("Thiếu bộ ghi ZIP (mocdo.js)");
    const te = new TextEncoder(), tep = [];
    const ws = sheets.map((sh) => {
      const r = [`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>`];
      sh.hang.forEach((h, i) => {
        r.push(`<row r="${i + 1}">`);
        h.forEach((v, c) => {
          const ref = cotChu(c) + (i + 1);
          if (typeof v === "number") { if (isFinite(v)) r.push(`<c r="${ref}"><v>${String(v)}</v></c>`); }
          else if (v != null && v !== "") r.push(`<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`);
        });
        r.push("</row>");
      });
      r.push("</sheetData></worksheet>");
      return r.join("");
    });
    tep.push({ ten: "[Content_Types].xml", du: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`) });
    tep.push({ ten: "_rels/.rels", du: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`) });
    tep.push({ ten: "xl/workbook.xml", du: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sh, i) => `<sheet name="${xmlEsc(sh.ten.replace(/[\\/?*[\]:]/g, "_").slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`) });
    tep.push({ ten: "xl/_rels/workbook.xml.rels", du: te.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`) });
    ws.forEach((x, i) => tep.push({ ten: `xl/worksheets/sheet${i + 1}.xml`, du: te.encode(x) }));
    return VN.mocZipGhi(tep);
  }

  // ------------------------------------------------------------------ nội suy lân cận tự nhiên (Sibson) — như scatteredInterpolant 'natural', 'nearest'
  // E, N: toạ độ (Đông, Bắc), Z: độ cao (mảng số); Del: lớp Delaunator. Điểm trùng toạ độ: Z trung bình (như MATLAB).
  function nnTao(E, N, Z, Del) {
    const n = E.length;
    let E0 = Infinity, N0 = Infinity, E1 = -Infinity, N1 = -Infinity;
    for (let i = 0; i < n; i++) { if (E[i] < E0) E0 = E[i]; if (E[i] > E1) E1 = E[i]; if (N[i] < N0) N0 = N[i]; if (N[i] > N1) N1 = N[i]; }
    const co = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) { co[2 * i] = E[i] - E0; co[2 * i + 1] = N[i] - N0; }
    const dl = new Del(co), tri = dl.triangles, he = dl.halfedges, nt = tri.length / 3;
    if (!nt) throw new Error("Các điểm thẳng hàng / trùng nhau — không dựng được lưới tam giác");
    const z = Float64Array.from(Z);
    const ox = (i) => co[2 * i], oy = (i) => co[2 * i + 1];
    const orient = (a, b, px, py) => (ox(b) - ox(a)) * (py - oy(a)) - (oy(b) - oy(a)) * (px - ox(a));
    const sg = orient(tri[0], tri[1], ox(tri[2]), oy(tri[2])) > 0 ? 1 : -1;
    // đỉnh dùng trong lưới; điểm trùng (Delaunator bỏ qua) gộp Z trung bình vào đỉnh giữ lại
    const vt = new Int32Array(n).fill(-1);
    for (let e = 0; e < tri.length; e++) vt[tri[e]] = e;
    // lưới ô chỉ mục điểm (tìm điểm gần nhất)
    const W0 = Math.max(E1 - E0, 1e-6), H0 = Math.max(N1 - N0, 1e-6);
    const cs = Math.max(Math.sqrt((W0 * H0) / Math.max(1, n)) * 2, 1e-6);
    const gx = Math.min(4096, Math.max(1, Math.ceil(W0 / cs) + 1)), gy = Math.min(4096, Math.max(1, Math.ceil(H0 / cs) + 1));
    const csx = W0 / (gx - 1 || 1) || 1, csy = H0 / (gy - 1 || 1) || 1;
    const oCua = (i) => Math.min(gy - 1, Math.max(0, Math.floor(oy(i) / csy))) * gx + Math.min(gx - 1, Math.max(0, Math.floor(ox(i) / csx)));
    const dau = new Uint32Array(gx * gy + 1);
    for (let i = 0; i < n; i++) dau[oCua(i) + 1]++;
    for (let k = 0; k < gx * gy; k++) dau[k + 1] += dau[k];
    const ds = new Uint32Array(n), dem = dau.slice(0, gx * gy);
    for (let i = 0; i < n; i++) ds[dem[oCua(i)]++] = i;
    // gộp trùng: điểm không dùng trong lưới → tìm đỉnh cùng toạ độ trong cùng ô
    const tong = new Float64Array(n), so = new Uint32Array(n);
    let coTrung = false;
    for (let i = 0; i < n; i++) {
      if (vt[i] >= 0) continue;
      const c = oCua(i);
      for (let k = dau[c]; k < dau[c + 1]; k++) {
        const j = ds[k];
        if (j !== i && vt[j] >= 0 && co[2 * j] === co[2 * i] && co[2 * j + 1] === co[2 * i + 1]) {
          if (!so[j]) { tong[j] = z[j]; so[j] = 1; }
          tong[j] += z[i]; so[j]++; coTrung = true; break;
        }
      }
    }
    if (coTrung) for (let j = 0; j < n; j++) if (so[j]) z[j] = tong[j] / so[j];
    function ganNhat(px, py) {
      const ci = Math.min(gx - 1, Math.max(0, Math.floor(px / csx))), cj = Math.min(gy - 1, Math.max(0, Math.floor(py / csy)));
      let best = -1, bd = Infinity;
      for (let r = 0; r < Math.max(gx, gy); r++) {
        for (let j = cj - r; j <= cj + r; j++) {
          if (j < 0 || j >= gy) continue;
          for (let i = ci - r; i <= ci + r; i++) {
            if (i < 0 || i >= gx || (Math.abs(i - ci) !== r && Math.abs(j - cj) !== r)) continue;
            const c = j * gx + i;
            for (let k = dau[c]; k < dau[c + 1]; k++) {
              const p = ds[k];
              if (vt[p] < 0) continue;
              const d = (co[2 * p] - px) ** 2 + (co[2 * p + 1] - py) ** 2;
              if (d < bd) { bd = d; best = p; }
            }
          }
        }
        if (best >= 0 && (r * Math.min(csx, csy)) ** 2 > bd) break;
      }
      return best;
    }
    const nxt = (e) => (e % 3 === 2 ? e - 2 : e + 1);
    // tâm đường tròn ngoại tiếp tam giác t (toạ độ dời về q)
    const tamTG = (t, qx, qy, out) => {
      const a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2];
      return tam3(ox(a) - qx, oy(a) - qy, ox(b) - qx, oy(b) - qy, ox(c) - qx, oy(c) - qy, out);
    };
    function tam3(ax, ay, bx, by, cx, cy, out) {
      const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
      const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
      out[0] = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
      out[1] = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
      return out;
    }
    let tTruoc = 0;
    function timTG(px, py) {
      let t = tTruoc;
      for (let buoc = 0; buoc < 4 * nt + 10; buoc++) {
        let ra = -1;
        const r0 = buoc % 3;
        for (let k = 0; k < 3; k++) {
          const e = 3 * t + ((k + r0) % 3);
          if (orient(tri[e], tri[nxt(e)], px, py) * sg < 0) { ra = e; break; }
        }
        if (ra < 0) { tTruoc = t; return t; }
        const o = he[ra];
        if (o < 0) { tTruoc = t; return -1; }
        t = (o / 3) | 0;
      }
      return -2;
    }
    const dau2 = new Int32Array(nt).fill(-1);
    let lan = 0;
    const cc = [0, 0], c1 = [0, 0];
    function tuyenTinh(t, px, py) {
      const a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2];
      const det = (oy(b) - oy(c)) * (ox(a) - ox(c)) + (ox(c) - ox(b)) * (oy(a) - oy(c));
      const w1 = ((oy(b) - oy(c)) * (px - ox(c)) + (ox(c) - ox(b)) * (py - oy(c))) / det, w2 = ((oy(c) - oy(a)) * (px - ox(c)) + (ox(a) - ox(c)) * (py - oy(c))) / det;
      return w1 * z[a] + w2 * z[b] + (1 - w1 - w2) * z[c];
    }
    // độ cao tại (e, nb) toạ độ tuyệt đối
    function zTai(e, nb) {
      const px = e - E0, py = nb - N0;
      let t = timTG(px, py);
      if (t === -2) { const p = ganNhat(px, py); t = p >= 0 ? (vt[p] / 3) | 0 : 0; tTruoc = t; t = timTG(px, py); }
      if (t < 0) { const p = ganNhat(px, py); return p >= 0 ? z[p] : NaN; }
      for (let k = 0; k < 3; k++) { const v = tri[3 * t + k]; if (co[2 * v] === px && co[2 * v + 1] === py) return z[v]; }
      // khoang (cavity): các tam giác có đường tròn ngoại tiếp chứa q
      lan++;
      const cav = [t]; dau2[t] = lan;
      for (let s = 0; s < cav.length; s++) {
        const u = cav[s];
        for (let k = 0; k < 3; k++) {
          const o = he[3 * u + k];
          if (o < 0) continue;
          const nb2 = (o / 3) | 0;
          if (dau2[nb2] === lan) continue;
          tamTG(nb2, px, py, cc);
          const a = tri[3 * nb2];
          const r2 = (ox(a) - px - cc[0]) ** 2 + (oy(a) - py - cc[1]) ** 2;
          if (cc[0] * cc[0] + cc[1] * cc[1] < r2) { dau2[nb2] = lan; cav.push(nb2); }
        }
      }
      // cạnh biên của khoang (theo hướng nửa cạnh của tam giác)
      const ra = new Map(), vao = new Map();
      for (const u of cav) for (let k = 0; k < 3; k++) {
        const e2 = 3 * u + k, o = he[e2];
        if (o < 0 || dau2[(o / 3) | 0] !== lan) { ra.set(tri[e2], e2); vao.set(tri[nxt(e2)], e2); }
      }
      let tongW = 0, tongWZ = 0;
      for (const [v, eRa] of ra) {
        const eVao = vao.get(v);
        if (eVao === undefined) return tuyenTinh(t, px, py);
        const u = tri[eVao], w = tri[nxt(eRa)];
        const p = [];
        tam3(0, 0, ox(u) - px, oy(u) - py, ox(v) - px, oy(v) - py, c1); p.push([c1[0], c1[1]]);
        let hh = nxt(eVao), dem2 = 0;
        for (;;) {
          tamTG((hh / 3) | 0, px, py, cc); p.push([cc[0], cc[1]]);
          if (hh === eRa || ++dem2 > 200) break;
          const o = he[hh];
          if (o < 0) break;
          hh = nxt(o);
        }
        tam3(0, 0, ox(v) - px, oy(v) - py, ox(w) - px, oy(w) - py, c1); p.push([c1[0], c1[1]]);
        const A = dienTichTam(p).S;
        if (!isFinite(A)) return tuyenTinh(t, px, py);
        tongW += A; tongWZ += A * z[v];
      }
      return tongW > 0 ? tongWZ / tongW : tuyenTinh(t, px, py);
    }
    return { zTai, dl, co, E0, N0, n, z, timTG, tuyenTinh, ganNhat };
  }

  // ------------------------------------------------------------------ đọc vùng bao
  // bảng [[ô…]…] → các cặp số (x, y) trên mỗi dòng (2 cột số đầu tiên)
  function vungTuBang(hang) {
    const p = [];
    for (const r of hang) {
      const so = [];
      for (const c of r) {
        const s = String(c == null ? "" : c).trim();
        if (!s) continue;
        const v = Number(s.replace(/\s/g, "").replace(/,(\d+)$/, ".$1"));
        if (isFinite(v)) so.push(v);
      }
      // "STT, x, y" (cột đầu là số thứ tự nhỏ) → lấy 2 số sau; "x, y[, z]" → 2 số đầu
      if (so.length >= 3 && Math.abs(so[0]) < 1e5) p.push([so[1], so[2]]);
      else if (so.length >= 2) p.push([so[0], so[1]]);
    }
    return p;
  }
  // xác định thứ tự cột: trả [[E, N]…] (ApLAS: x = Đông, y = Bắc); cột có giá trị > 670 000 là Bắc
  function vungEN(p) {
    if (!p.length) return { pts: [], dao: false };
    let a = 0, b = 0;
    for (const [x, y] of p) { if (x > 670000) a++; if (y > 670000) b++; }
    const dao = a > b;                      // cột đầu là Bắc → đảo về (Đông, Bắc)
    return { pts: dao ? p.map(([x, y]) => [y, x]) : p.map((q) => q.slice()), dao };
  }

  // ======================================================================= Kiểm tra thuật toán bằng hình mẫu
  // Như kiểm tra "tổng 3 góc tam giác = 180°": hình biết trước thể tích V (đáp án) → tạo đám mây điểm mặt trên /
  // mặt dưới → tính V' bằng đúng thuật toán ApLAS ở trên → so V' với V. Toạ độ (Đông, Bắc) quanh gốc (E0, N0).
  //   hop    — cục gạch dài a × rộng b × cao c, xoay g độ: mặt trên z0 + c, mặt dưới z0 → V = a·b·c (đúng tuyệt đối)
  //   bancau — bán cầu bán kính R đặt trên mặt nền z0 → V = ½·4/3·πR³ = 2/3·πR³
  //   chom   — chỏm cầu bán kính R, cao h (0 < h < 2R) → V = πh²(3R − h)/3
  //   non    — nón tròn bán kính đáy R, cao h → V = πR²h/3
  // s: khoảng cách điểm (m); le: lề mặt nền quanh chân hình tròn (m).
  function mauHinh(loai, p) {
    const s = p.s > 0 ? p.s : 1, E0 = p.E0 || 0, N0 = p.N0 || 0, z0 = p.z0 || 0;
    const tren = { E: [], N: [], Z: [] }, duoi = { E: [], N: [], Z: [] };
    const them = (o, E, N, Z) => { o.E.push(E); o.N.push(N); o.Z.push(Z); };
    const xong = (o) => ({ E: Float64Array.from(o.E), N: Float64Array.from(o.N), Z: Float64Array.from(o.Z) });
    if (loai === "hop") {
      const a = +p.a, b = +p.b, c = +p.c, g = ((+p.g || 0) * Math.PI) / 180, cg = Math.cos(g), sg = Math.sin(g);
      if (!(a > 0 && b > 0 && c > 0)) throw new Error("Cục gạch: dài, rộng, cao phải > 0");
      const nu = Math.max(1, Math.ceil(a / s)), nv = Math.max(1, Math.ceil(b / s));
      if ((nu + 1) * (nv + 1) > 4e6) throw new Error("Quá nhiều điểm — tăng khoảng cách điểm");
      const dt = (u, v) => [E0 + u * cg - v * sg, N0 + u * sg + v * cg];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const [E, N] = dt(-a / 2 + (i * a) / nu, -b / 2 + (j * b) / nv);
        them(tren, E, N, z0 + c); them(duoi, E, N, z0);
      }
      const vung = [dt(-a / 2, -b / 2), dt(a / 2, -b / 2), dt(a / 2, b / 2), dt(-a / 2, b / 2)];
      const ten = `Cục gạch ${so(a)} × ${so(b)} × ${so(c)} m${p.g ? `, xoay ${so(+p.g)}°` : ""}`;
      return { loai, ten, tren: xong(tren), duoi: xong(duoi), vung, V: a * b * c, zNen: z0, zTop: z0 + c, chan: { kieu: "nhat", poly: vung.map((q) => q.slice()) },
        ct: `V = a \\cdot b \\cdot c = ${tex(a)} \\cdot ${tex(b)} \\cdot ${tex(c)}`, so: (nu + 1) * (nv + 1) };
    }
    const R = +p.R, h = loai === "bancau" ? R : +p.h;
    if (!(R > 0 && h > 0)) throw new Error("Bán kính, chiều cao phải > 0");
    if (loai === "chom" && !(h < 2 * R)) throw new Error("Chỏm cầu: chiều cao h phải nhỏ hơn 2R");
    let a, zf, V, ct, ten;
    if (loai === "non") { a = R; zf = (r) => z0 + h * (1 - r / R); V = (Math.PI * R * R * h) / 3; ct = `V = \\tfrac{1}{3}\\pi R^2 h = \\tfrac{1}{3}\\pi \\cdot ${tex(R)}^2 \\cdot ${tex(h)}`; ten = `Nón R = ${so(R)} m, h = ${so(h)} m`; }
    else {
      const zc = z0 + h - R; a = Math.sqrt(h * (2 * R - h));
      zf = (r) => zc + Math.sqrt(Math.max(0, R * R - r * r));
      V = (Math.PI * h * h * (3 * R - h)) / 3;
      if (loai === "bancau") { ct = `V = \\tfrac{1}{2}\\cdot\\tfrac{4}{3}\\pi R^3 = \\tfrac{2}{3}\\pi \\cdot ${tex(R)}^3`; ten = `Bán cầu R = ${so(R)} m`; }
      else { ct = `V = \\frac{\\pi h^2 (3R - h)}{3} = \\frac{\\pi \\cdot ${tex(h)}^2 \\cdot (3 \\cdot ${tex(R)} - ${tex(h)})}{3}`; ten = `Chỏm cầu R = ${so(R)} m, h = ${so(h)} m`; }
    }
    const le = p.le > 0 ? p.le : Math.max(0.15 * a, 6 * s), B = a + le, n = Math.max(2, Math.ceil((2 * B) / s));
    if ((n + 1) * (n + 1) > 4e6) throw new Error("Quá nhiều điểm — tăng khoảng cách điểm");
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const u = -B + (2 * B * i) / n, v = -B + (2 * B * j) / n, r = Math.hypot(u, v);
      them(tren, E0 + u, N0 + v, r < a ? zf(r) : z0);
    }
    const nd = 20;
    for (let i = 0; i <= nd; i++) for (let j = 0; j <= nd; j++) them(duoi, E0 - B + (2 * B * i) / nd, N0 - B + (2 * B * j) / nd, z0);
    // vùng bao: đa giác ngoại tiếp vòng tròn bán kính a + ¾·le (chứa trọn chân hình + lề ≥ vài khoảng cách điểm, nằm trong vùng có điểm)
    const vung = vongTron(E0, N0, a + 0.75 * le, 360);
    return { loai, ten, tren: xong(tren), duoi: xong(duoi), vung, V, zNen: z0, chan: { kieu: "tron", E: E0, N: N0, a }, ct, so: (n + 1) * (n + 1), le };
  }
  function so(x) { return Number(x).toLocaleString("vi-VN", { maximumFractionDigits: 3 }); }
  function tex(x) { return String(Math.round(x * 1000) / 1000).replace(".", "{,}"); }
  // đa giác đều M đỉnh NGOẠI TIẾP vòng tròn (E, N, r) — chứa trọn vòng tròn
  function vongTron(E, N, r, M = 360) {
    const Rv = r / Math.cos(Math.PI / M), out = [];
    for (let k = 0; k < M; k++) out.push([E + Rv * Math.cos((2 * Math.PI * (k + 0.5)) / M), N + Rv * Math.sin((2 * Math.PI * (k + 0.5)) / M)]);
    return out;
  }
  // giải hệ tuyến tính nhỏ (khử Gauss, chọn trụ)
  function giaiHe(A, b) {
    const n = b.length, M = A.map((r, i) => r.concat(b[i]));
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-300) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    const x = new Array(n);
    for (let r = n - 1; r >= 0; r--) { let t = M[r][n]; for (let k = r + 1; k < n; k++) t -= M[r][k] * x[k]; x[r] = t / M[r][r]; }
    return x;
  }
  // Khớp mặt cầu từ đám mây điểm một chỏm cầu / bán cầu nằm trên mặt nền phẳng (như file Cau2.las):
  //   mặt nền z_nền = độ cao gặp nhiều nhất (≥ 5 % số điểm), không có thì Z nhỏ nhất;
  //   điểm cao hơn mặt nền → khớp cầu: đại số (Kåsa) rồi hình học (Gauss–Newton, cực tiểu Σ(|p − c| − R)²).
  // Trả tâm, R, chỏm cầu trên mặt nền: cao h = Zc + R − z_nền, bán kính chân a, thể tích πh²(3R − h)/3.
  function cauKhop(E, N, Z, opt = {}) {
    const n = Z.length;
    if (n < 10) throw new Error("Cần ít nhất 10 điểm");
    const buoc = Math.max(1, Math.ceil(n / 300000));
    let zMin = Infinity, zMax = -Infinity, e0 = Infinity, e1 = -Infinity, n0 = Infinity, n1 = -Infinity;
    for (let i = 0; i < n; i++) { const z = Z[i]; if (z < zMin) zMin = z; if (z > zMax) zMax = z; if (E[i] < e0) e0 = E[i]; if (E[i] > e1) e1 = E[i]; if (N[i] < n0) n0 = N[i]; if (N[i] > n1) n1 = N[i]; }
    let zNen = opt.zNen, nNen = 0;
    if (!(zNen === zNen && zNen != null)) {
      const dem = new Map(); let m = 0, best = 0, bz = zMin;
      for (let i = 0; i < n; i += buoc) { const k = Math.round(Z[i] * 1000), c = (dem.get(k) || 0) + 1; dem.set(k, c); m++; if (c > best) { best = c; bz = k / 1000; } }
      zNen = best >= 0.05 * m ? bz : zMin;
    }
    const tol = Math.max(1e-3, 1e-4 * (zMax - zNen));
    const id = [];
    for (let i = 0; i < n; i++) { if (Z[i] > zNen + tol) id.push(i); else if (Math.abs(Z[i] - zNen) <= tol) nNen++; }
    if (id.length < 10) throw new Error("Không thấy phần nhô lên khỏi mặt nền để khớp mặt cầu");
    const lay = id.length > 300000 ? id.filter((_, k) => k % Math.ceil(id.length / 300000) === 0) : id;
    let me = 0, mn = 0, mz = 0;
    for (const i of lay) { me += E[i]; mn += N[i]; mz += Z[i]; }
    me /= lay.length; mn /= lay.length; mz /= lay.length;
    // đại số: x² + y² + z² = 2Ax + 2By + 2Cz + D
    const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], b = [0, 0, 0, 0];
    for (const i of lay) {
      const x = E[i] - me, y = N[i] - mn, z = Z[i] - mz, r = [2 * x, 2 * y, 2 * z, 1], t = x * x + y * y + z * z;
      for (let p = 0; p < 4; p++) { b[p] += r[p] * t; for (let q = 0; q < 4; q++) A[p][q] += r[p] * r[q]; }
    }
    const k = giaiHe(A, b);
    if (!k) throw new Error("Không khớp được mặt cầu (các điểm đồng phẳng?)");
    let cx = k[0], cy = k[1], cz = k[2], R = Math.sqrt(k[3] + cx * cx + cy * cy + cz * cz);
    // hình học: Gauss–Newton
    for (let it = 0; it < 30; it++) {
      const G = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], g = [0, 0, 0, 0];
      for (const i of lay) {
        const dx = E[i] - me - cx, dy = N[i] - mn - cy, dz = Z[i] - mz - cz, d = Math.hypot(dx, dy, dz) || 1e-12;
        const J = [-dx / d, -dy / d, -dz / d, -1], r = d - R;
        for (let p = 0; p < 4; p++) { g[p] -= J[p] * r; for (let q = 0; q < 4; q++) G[p][q] += J[p] * J[q]; }
      }
      const dx = giaiHe(G, g); if (!dx) break;
      cx += dx[0]; cy += dx[1]; cz += dx[2]; R += dx[3];
      if (Math.hypot(dx[0], dx[1], dx[2], dx[3]) < 1e-10 * Math.max(1, R)) break;
    }
    let ss = 0, mx = 0;
    for (const i of id) { const v = Math.hypot(E[i] - me - cx, N[i] - mn - cy, Z[i] - mz - cz) - R; ss += v * v; if (Math.abs(v) > mx) mx = Math.abs(v); }
    const Zc = cz + mz, h = Zc + R - zNen;
    if (!(h > 0 && h < 2 * R + 1e-9)) throw new Error("Mặt cầu khớp được không nhô lên trên mặt nền");
    const a = Math.sqrt(Math.max(0, R * R - (zNen - Zc) ** 2)), V = (Math.PI * h * h * (3 * R - h)) / 3;
    return { E: cx + me, N: cy + mn, Zc, R, zNen, nNen, nCau: id.length, n, rms: Math.sqrt(ss / id.length), max: mx, h, a, V,
      banCau: Math.abs(h - R) <= 1e-3 * R, kc: Math.sqrt(Math.max(1e-12, (e1 - e0) * (n1 - n0)) / n) };
  }
  // Đáp án của hình mẫu trong vùng bao vung [[E, N]…], tham chiếu là mặt phẳng zRef:
  //   hình tròn (cầu, chỏm, nón): chân hình phải nằm trọn trong vùng → V = V hình + (z nền − zRef)·S vùng
  //   cục gạch: vùng phải nằm trong mặt trên → V = (z mặt trên − zRef)·S vùng
  function mauDapAn(m, vung, zRef) {
    const S = dienTichTam(vung.map(([x, y]) => [x - vung[0][0], y - vung[0][1]])).S;   // dời gốc: toạ độ VN-2000 lớn mất chữ số
    if (!(zRef === zRef)) return { ok: false, S, ly: "Tham chiếu không phải mặt phẳng đã biết độ cao" };
    if (m.chan.kieu === "tron") {
      const { E, N, a } = m.chan;
      let le = Infinity;
      for (let k = 0; k < 720; k++) {
        const x = E + a * Math.cos((2 * Math.PI * k) / 720), y = N + a * Math.sin((2 * Math.PI * k) / 720);
        if (!trongDaGiac(vung, x, y)) return { ok: false, S, ly: "Vùng bao cắt qua chân hình — không có đáp án đóng; chọn vùng bao chứa trọn chân hình" };
      }
      for (let i = 0, j = vung.length - 1; i < vung.length; j = i++) le = Math.min(le, kcDoan(E, N, vung[j], vung[i]) - a);
      return { ok: true, S, le, V: m.V + (m.zNen - zRef) * S };
    }
    const P = m.chan.poly, kt = Math.sqrt(dienTichTam(P).S) * 1e-9;
    let sg = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) sg += (P[i][0] - P[j][0]) * (P[i][1] + P[j][1]);
    const chieu = sg < 0 ? 1 : -1;                         // ngược chiều kim đồng hồ: tích có hướng ≥ 0 bên trong
    for (const [x, y] of vung) for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const cr = ((P[i][0] - P[j][0]) * (y - P[j][1]) - (P[i][1] - P[j][1]) * (x - P[j][0])) * chieu;
      if (cr < -kt * Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1])) return { ok: false, S, ly: "Vùng bao vượt ra ngoài mặt cục gạch — không có đáp án đóng" };
    }
    return { ok: true, S, V: (m.zTop - zRef) * S };
  }
  function kcDoan(x, y, [ax, ay], [bx, by]) {
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  }

  Object.assign(VN, {
    aplasO, aplasKetQua, aplasDxf, aplasNhan: nhanO, aplasTieuDe: tieuDeVung, aplasTenSheet: tenSheet, aplasSo: soMat, aplasLamTron: lamTron,
    aplasCatVuong: catVuong, aplasDienTich: dienTichTam, aplasVungTuBang: vungTuBang, aplasVungEN: vungEN, nnTao, xlsxGhi,
    aplasMauHinh: mauHinh, aplasCauKhop: cauKhop, aplasDapAn: mauDapAn, aplasVongTron: vongTron,
  });
})(typeof window !== "undefined" ? window : globalThis);
