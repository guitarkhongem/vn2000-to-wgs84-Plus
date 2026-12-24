/*
 * Đọc bảng tính Excel (.xlsx) và .csv ngay trong trình duyệt — không dùng thư viện ngoài, không gửi file đi đâu.
 *
 * .xlsx là tệp ZIP chứa các tệp XML: đọc mục lục ZIP, giải nén bằng DecompressionStream("deflate-raw") của trình duyệt,
 * lấy bảng chuỗi dùng chung (sharedStrings) và từng trang tính. Chỉ lấy GIÁ TRỊ đã lưu trong ô (không tính lại công thức),
 * không lấy định dạng. Ô gộp được trả riêng để phần nhận diện tiêu đề nhiều tầng dùng.
 *
 * VN.docBangTinh(ArrayBuffer, tênTệp) → Promise<[{ ten, hang: [[chuỗi ô theo cột]…], gop: [[r0, c0, r1, c1]…] }]>
 * (chỉ số dòng / cột tính từ 0; ô trống = "").
 */
(function (root) {
  "use strict";
  const VN = (root.VN = root.VN || {});
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

  // "A" → 0, "Z" → 25, "AA" → 26
  const soCot = (chu) => { let n = 0; for (const ch of chu) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const chuCot = (n) => { let s = ""; n += 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

  // ---- ZIP
  function mucLuc(b) {
    let e = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("Không phải tệp .xlsx (không đọc được cấu trúc ZIP)");
    const n = u16(b, e + 10), td = new TextDecoder(), out = new Map();
    let o = u32(b, e + 16);
    for (let k = 0; k < n; k++) {
      if (u32(b, o) !== 0x02014b50) throw new Error("Tệp .xlsx bị hỏng (mục lục ZIP)");
      const pp = u16(b, o + 10), nen = u32(b, o + 20), ln = u16(b, o + 28), lx = u16(b, o + 30), lc = u16(b, o + 32), vt = u32(b, o + 42);
      out.set(td.decode(b.subarray(o + 46, o + 46 + ln)).replace(/^\/+/, "").toLowerCase(), { pp, nen, vt });
      o += 46 + ln + lx + lc;
    }
    return out;
  }
  async function docMuc(b, m) {
    if (!m) return null;
    if (u32(b, m.vt) !== 0x04034b50) throw new Error("Tệp .xlsx bị hỏng (đầu mục ZIP)");
    const bd = m.vt + 30 + u16(b, m.vt + 26) + u16(b, m.vt + 28), du = b.subarray(bd, bd + m.nen);
    let raw;
    if (m.pp === 0) raw = du;
    else if (m.pp === 8) {
      if (typeof DecompressionStream === "undefined") throw new Error("Trình duyệt này quá cũ, không giải nén được .xlsx — dùng Chrome / Edge / Safari bản mới");
      const s = new Blob([du]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      raw = new Uint8Array(await new Response(s).arrayBuffer());
    } else throw new Error("Tệp .xlsx nén theo kiểu chưa hỗ trợ (" + m.pp + ")");
    return new TextDecoder().decode(raw);
  }

  // ---- XML (đủ cho SpreadsheetML; chấp nhận tiền tố tên miền như <x:c>)
  const thoat = (s) => (s.indexOf("&") < 0 && s.indexOf("_x") < 0 ? s : s
    .replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, k) => {
      const t = k.toLowerCase();
      return t === "lt" ? "<" : t === "gt" ? ">" : t === "amp" ? "&" : t === "quot" ? '"' : t === "apos" ? "'"
        : String.fromCodePoint(t[1] === "x" ? parseInt(t.slice(2), 16) : parseInt(t.slice(1), 10));
    })
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
  // nội dung chữ của <si> / <is>: nối mọi <t>, bỏ phần phiên âm <rPh>
  function chu(xml) {
    xml = xml.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "");
    const re = /<(?:\w+:)?t(?:\s[^>]*[^/>])?>([\s\S]*?)<\/(?:\w+:)?t>/g;
    let s = "", m;
    while ((m = re.exec(xml))) s += m[1];
    return thoat(s);
  }
  function chuoiChung(xml) {
    const out = [];
    if (!xml) return out;
    const re = /<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g;
    let m;
    while ((m = re.exec(xml))) out.push(m[1] ? chu(m[1]) : "");
    return out;
  }
  const soDep = (v) => (/^-?\d+\.\d{7,}$/.test(v) ? String(+Number(v).toFixed(6)) : v);   // 2988.4700000000003 → 2988.47

  function docTrang(xml, ss) {
    const hang = [], gop = [];
    const reR = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
    const reC = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    let m, rSau = -1;
    while ((m = reR.exec(xml))) {
      const ra = /\sr="(\d+)"/.exec(" " + m[1]), r = ra ? +ra[1] - 1 : rSau + 1;
      rSau = r;
      if (!m[2]) continue;
      const dong = [];
      let mc, cSau = -1;
      reC.lastIndex = 0;
      while ((mc = reC.exec(m[2]))) {
        const at = " " + mc[1], ca = /\sr="([A-Z]+)\d+"/.exec(at), c = ca ? soCot(ca[1]) : cSau + 1;
        cSau = c;
        const than = mc[2];
        if (!than) continue;
        const t = (/\st="(\w+)"/.exec(at) || [])[1] || "n";
        let v;
        if (t === "inlineStr") v = chu(than);
        else {
          const vm = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(than);
          if (!vm) continue;
          v = t === "s" ? ss[+vm[1]] || "" : t === "b" ? (vm[1] === "1" ? "TRUE" : "FALSE") : t === "n" ? soDep(vm[1]) : thoat(vm[1]);
        }
        dong[c] = v;
      }
      hang[r] = dong;
    }
    for (let r = 0; r < hang.length; r++) {
      const d = hang[r] || (hang[r] = []);
      for (let c = 0; c < d.length; c++) if (d[c] == null) d[c] = "";
    }
    const reG = /<(?:\w+:)?mergeCell\b[^>]*?\sref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g;
    while ((m = reG.exec(xml))) gop.push([+m[2] - 1, soCot(m[1]), +m[4] - 1, soCot(m[3])]);
    return { hang, gop };
  }

  async function docXlsx(buf) {
    const b = new Uint8Array(buf);
    if (u32(b, 0) !== 0x04034b50) {
      if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error("Tệp .xls (Excel 97-2003) chưa đọc được — mở bằng Excel rồi Lưu thành .xlsx");
      throw new Error("Không phải tệp .xlsx");
    }
    const ml = mucLuc(b);
    const wb = await docMuc(b, ml.get("xl/workbook.xml"));
    if (!wb) throw new Error("Tệp .xlsx thiếu xl/workbook.xml");
    const rels = (await docMuc(b, ml.get("xl/_rels/workbook.xml.rels"))) || "";
    const dich = new Map();
    for (const m of rels.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)) {
      const id = (/\sId="([^"]*)"/.exec(m[0]) || [])[1], tg = (/\sTarget="([^"]*)"/.exec(m[0]) || [])[1];
      if (id && tg) dich.set(id, (tg.startsWith("/") ? tg.slice(1) : "xl/" + tg).replace(/\/\.\//g, "/").toLowerCase());
    }
    const ss = chuoiChung(await docMuc(b, ml.get("xl/sharedstrings.xml")));
    const trang = [];
    for (const m of wb.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)) {
      const ten = thoat((/\sname="([^"]*)"/.exec(m[0]) || [])[1] || ""), id = (/\s\w+:id="([^"]*)"/.exec(m[0]) || [])[1];
      const p = dich.get(id);
      if (!p || !ml.has(p)) continue;
      trang.push({ ten, ...docTrang(await docMuc(b, ml.get(p)), ss) });
    }
    if (!trang.length) {   // workbook lạ: lấy mọi xl/worksheets/sheetN.xml
      for (const p of [...ml.keys()].filter((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort())
        trang.push({ ten: p.split("/").pop(), ...docTrang(await docMuc(b, ml.get(p)), ss) });
    }
    return trang;
  }

  // CSV: tự đoán dấu phân cách (, ; tab), hỗ trợ "…" có xuống dòng / "" bên trong
  function docCsv(text, ten) {
    text = text.replace(/^﻿/, "");
    const dau = text.slice(0, text.search(/\r?\n|$/));
    const sep = [",", ";", "\t"].map((s) => [s, dau.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const hang = [];
    let d = [], o = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { o += '"'; i++; } else q = false; } else o += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { d.push(o); o = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; d.push(o); hang.push(d); d = []; o = ""; }
      else o += ch;
    }
    if (o !== "" || d.length) { d.push(o); hang.push(d); }
    return [{ ten: ten || "CSV", hang, gop: [] }];
  }

  async function docBangTinh(buf, ten) {
    if (/\.(csv|txt)$/i.test(ten || "")) {
      const u = new Uint8Array(buf);                       // danh sách thửa xuất từ VBDLIS là UTF-16 (BOM FF FE), cột cách nhau bằng tab
      const ma = u[0] === 0xff && u[1] === 0xfe ? "utf-16le" : u[0] === 0xfe && u[1] === 0xff ? "utf-16be" : "utf-8";
      return docCsv(new TextDecoder(ma).decode(u), ten);
    }
    return docXlsx(buf);
  }

  Object.assign(VN, { docBangTinh, docCsv, xlsxSoCot: soCot, xlsxChuCot: chuCot });
})(typeof window !== "undefined" ? window : globalThis);
