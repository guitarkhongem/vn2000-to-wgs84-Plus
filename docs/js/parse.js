/*
 * Đọc toạ độ người dùng nhập — chép từ functions/parse.py.
 * parseCoordinates(text) → { points: [[tên, x, y, h]], errors: [[dòng, lý do]], daoXY: số điểm đã tự đảo X↔Y }   (VN-2000)
 *   — nhận cả file .dat của máy đo (toàn đạc / GNSS): "Tên,Mã,Đông,Bắc,Cao" (Pt1,,551986.195,1840019.526,421.720):
 *     bỏ cột mã điểm, dòng nào ghi Y (Đông) trước X (Bắc) thì tự đảo — như functions/parse.py
 * parseWgs84(text)       → { points: [[tên, lat, lon, h]], errors: [[dòng, lý do]] }
 *   — nhận cả độ-phút-giây như Google Maps: 16°43'18.2"N 106°46'00.1"E (docDMS; chỉ có ở bản web)
 */
(function (root) {
  "use strict";

  // float() kiểu Python: chặt chẽ hơn parseFloat ("12abc" là lỗi)
  function toFloat(s) {
    const t = String(s).trim().replace(/,/g, ".");
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) {
      throw new Error(`không phải số: "${s}"`);
    }
    return Number(t);
  }

  const EN = /^[EN]\d{8}$/;
  const LA_SO = /^[+-]?\d+(\.\d+)?$/;
  // điểm VN-2000 hợp lệ: X (Bắc) 500 000 – 2 650 000 m, Y (Đông) 330 000 – 670 000 m
  const hopXY = (x, y) => x >= 500000 && x <= 2650000 && y >= 330000 && y <= 670000;

  // dòng 3 giá trị: ô đầu là tên điểm (6A, 6, 6.1) hay là X của "X Y H" — xét cặp nào là X Y hợp lệ
  function laTen(t) {
    if (!LA_SO.test(t[1]) || !LA_SO.test(t[2])) return false;
    if (!LA_SO.test(t[0])) return true;
    const [a, b, c] = t.map(Number);
    if (hopXY(a, b) || hopXY(b, a)) return false;
    return /^\d+$/.test(t[0]) || hopXY(b, c) || hopXY(c, b);
  }

  function parseCoordinates(text) {
    const coords = [];
    const errors = [];
    if (!text || !text.trim()) return { points: [], errors };

    const lines = text.trim().split(/\r?\n/);
    let autoIndex = 1;
    let i = 0;

    while (i < lines.length) {
      const line = lines[i].trim();
      let tokens = line.split(/[\t\s,]+/).map((t) => t.replace(/,/g, ".")).filter(Boolean);
      if (tokens.length === 0) { i += 1; continue; }            // dòng trống
      tokens[0] = tokens[0].replace(/^[^0-9A-Za-z]+/, "");       // bỏ ký tự dẫn ở STT
      // file .dat máy đo "Tên,Mã,Đông,Bắc,Cao": cột mã điểm là chữ (TD, MOC…) → bỏ; mã trống đã tự rơi khi tách
      if (tokens.length >= 5 && !LA_SO.test(tokens[1]) && tokens.slice(2, 5).every((t) => LA_SO.test(t))) tokens.splice(1, 1);
      tokens = tokens.slice(0, 4);                               // bỏ ghi chú cuối dòng

      // --- Gom 3 dòng đơn ---
      if (tokens.length === 1 && i + 2 < lines.length) {
        try {
          const x = toFloat(lines[i]);
          const y = toFloat(lines[i + 1]);
          const h = toFloat(lines[i + 2]);
          coords.push([`Điểm ${autoIndex}`, x, y, h]);
          autoIndex += 1;
          i += 3;
          continue;
        } catch (_) { /* không phải khối 3 dòng */ }
      }

      // --- X=..., Y=... ---
      if (/^[Xx]=[0-9]*\.?[0-9]+$/.test(line) && i + 1 < lines.length) {
        const next = lines[i + 1].trim();
        if (/^[Yy]=[0-9]*\.?[0-9]+$/.test(next)) {
          const xRaw = Number(line.split("=")[1]);
          const yRaw = Number(next.split("=")[1]);
          const xOk = xRaw >= 500000 && xRaw <= 2650000;
          const yOk = yRaw >= 330000 && yRaw <= 670000;
          const xSwapOk = yRaw >= 500000 && yRaw <= 2650000;
          const ySwapOk = xRaw >= 330000 && xRaw <= 670000;
          let x = xRaw, y = yRaw;
          if (!(xOk && yOk) && (xSwapOk && ySwapOk)) { x = yRaw; y = xRaw; }
          coords.push([`Điểm ${autoIndex}`, x, y, 0.0]);
          autoIndex += 1;
          i += 2;
          continue;
        }
      }

      // --- Dòng E/N tách biệt ---
      if (tokens.length === 1 && EN.test(tokens[0])) {
        if (i + 1 < lines.length) {
          const nt = lines[i + 1].trim().split(/[\t\s]+/).filter(Boolean);
          if (nt.length === 1 && EN.test(nt[0])) {
            let x = null, y = null;
            for (const t of [tokens[0], nt[0]]) {
              if (t[0] === "E") y = parseInt(t.slice(1), 10);
              else if (t[0] === "N") x = parseInt(t.slice(1), 10);
            }
            if (x !== null && y !== null) {
              coords.push([`Điểm ${autoIndex}`, x, y, 0.0]);
              autoIndex += 1;
              i += 2;
              continue;
            }
          }
        }
        errors.push([line, "Thiếu dòng mã hiệu E/N kèm theo"]);
        i += 1;
        continue;
      }

      // --- E/N cùng dòng ---
      if (tokens.length === 2 && tokens.every((t) => EN.test(t))) {
        let x = null, y = null;
        for (const t of tokens) {
          if (t[0] === "E") y = parseInt(t.slice(1), 10);
          else if (t[0] === "N") x = parseInt(t.slice(1), 10);
        }
        if (x !== null && y !== null) {
          coords.push([`Điểm ${autoIndex}`, x, y, 0.0]);
          autoIndex += 1;
        } else {
          errors.push([line, "Không tách được E/N"]);
        }
        i += 1;
        continue;
      }

      // --- STT X Y H / STT X Y / X Y H / X Y ---
      try {
        if (tokens.length === 4) {
          const [stt, x, y, h] = tokens;
          coords.push([stt, toFloat(x), toFloat(y), toFloat(h)]);
        } else if (tokens.length === 3) {
          const isStt = laTen(tokens);   // tên điểm có thể là chữ + số (6A, M1, 6.1)
          const isFloat2 = /^-?\d+(\.\d+)?$/.test(tokens[1]) && /^-?\d+(\.\d+)?$/.test(tokens[2]);
          if (isStt && isFloat2) {
            coords.push([tokens[0], toFloat(tokens[1]), toFloat(tokens[2]), 0.0]);
          } else {
            const [x, y, h] = tokens.map(toFloat);
            coords.push([`Điểm ${autoIndex}`, x, y, h]);
            autoIndex += 1;
          }
        } else if (tokens.length === 2) {
          const [x, y] = tokens.map(toFloat);
          coords.push([`Điểm ${autoIndex}`, x, y, 0.0]);
          autoIndex += 1;
        } else {
          throw new Error("Không đúng định dạng");
        }
      } catch (e) {
        errors.push([line, `Lỗi: ${e.message}`]);
      }
      i += 1;
    }

    // --- Lọc miền hợp lệ; dòng ghi Y (Đông) trước X (Bắc) — file .dat máy đo — thì tự đảo ---
    const points = [];
    let daoXY = 0;
    for (let [name, x, y, h] of coords) {
      if (!hopXY(x, y) && hopXY(y, x)) { [x, y] = [y, x]; daoXY += 1; }
      const okX = x >= 500000 && x <= 2650000;
      const okY = y >= 330000 && y <= 670000;
      const okH = h >= -1000 && h <= 3200;
      if (okX && okY && okH) {
        points.push([name, x, y, h]);
      } else {
        const reason = [];
        if (!okX) reason.push(`X=${x} ngoài miền`);
        if (!okY) reason.push(`Y=${y} ngoài miền`);
        if (!okH) reason.push(`H=${h} ngoài miền`);
        errors.push([name, reason.join("; ")]);
      }
    }
    return { points, errors, daoXY };
  }

  // ---- Độ-phút-giây (như ô tìm kiếm Google Maps): 16°43'18.2"N 106°46'00.1"E ----
  // Một toạ độ = [bán cầu] độ° [phút'] [giây"] [bán cầu]; nhận ° º ˚, phút ' ′ ’ ‘, giây " ″ ” “ '' ′′; số thập phân
  // dấu chấm hoặc phẩy (18,2"). Bán cầu: N/S/E/W, hoặc B (Bắc) / Đ (Đông) / T (Tây) theo cách ghi tiếng Việt.
  // Bắt buộc có ký hiệu độ (°) để không lẫn với dạng số thập phân "Vĩ-độ Kinh-độ".
  const SO = "(\\d+(?:[.,]\\d+)?)";
  const BC = "[NSEWBĐTnsewbđt]";
  const LOI = `(-)?${SO}\\s*[°º˚]\\s*(?:${SO}\\s*(?:['′’‘](?!['′]))\\s*)?(?:${SO}\\s*(?:["″”“]|''|′′)\\s*)?`;
  // chữ bán cầu ghi SAU số (Google Maps: 16°43'18.2"N) hoặc ghi TRƯỚC số (N16°43'18.2")
  const DMS_RE = new RegExp(`(?:(${BC})\\s*)?${LOI}(${BC}(?![\\p{L}\\d]))?`, "gu");
  const DMS_TRUOC = new RegExp(`(?:(${BC})\\s*)?${LOI}()`, "gu");
  const BAN_CAU = { N: 1, B: 1, S: -1, E: 1, Đ: 1, W: -1, T: -1 };
  const LA_VI = { N: true, B: true, S: true, E: false, Đ: false, W: false, T: false };

  // Một dòng có đúng 2 toạ độ độ-phút-giây → { name, lat, lon, h } ; dòng không có ký hiệu độ → null
  function docDMS(raw) {
    const line = raw.trim();
    if (!/[°º˚]/.test(line)) return null;
    let m = [...line.matchAll(DMS_RE)].filter((x) => x[3] !== undefined);
    if (m.length && m[0][1]) m = [...line.matchAll(DMS_TRUOC)].filter((x) => x[3] !== undefined);   // kiểu chữ ghi trước số
    if (m.length !== 2) throw new Error("Toạ độ độ-phút-giây cần đủ 2 giá trị: vĩ độ và kinh độ (vd 16°43'18.2\"N 106°46'00.1\"E)");
    const vals = m.map((x) => {
      const [, bc1, am, d, p, g, bc2] = x;
      const bc = (bc2 || bc1 || "").toUpperCase();
      const phut = p === undefined ? 0 : toFloat(p), giay = g === undefined ? 0 : toFloat(g);
      if (phut >= 60 || giay >= 60) throw new Error(`Phút / giây phải nhỏ hơn 60: "${x[0].trim()}"`);
      let v = toFloat(d) + phut / 60 + giay / 3600;
      if (am) v = -v;
      if (bc) v *= BAN_CAU[bc];
      return { v, laVi: bc ? LA_VI[bc] : null };
    });
    // xác định vĩ / kinh theo chữ bán cầu; không ghi thì giá trị đầu là vĩ độ (như Google Maps)
    let [a, b] = vals;
    if (a.laVi === false || b.laVi === true) [a, b] = [b, a];
    const name = line.slice(0, m[0].index).replace(/[\s,;:]+$/, "").trim() || null;
    const sau = line.slice(m[1].index + m[1][0].length).replace(/^[\s,;]+/, "").trim();
    let h = 0;
    if (sau) {
      const hh = sau.replace(/\s*m$/i, "");
      try { h = toFloat(hh); } catch (_) { throw new Error(`Không hiểu phần sau toạ độ: "${sau}" (chỉ được ghi độ cao H)`); }
    }
    return { name, lat: a.v, lon: b.v, h };
  }

  function parseWgs84(text) {
    const points = [];
    const errors = [];
    if (!text) return { points, errors };

    let autoIndex = 1;
    for (const raw of text.trim().split(/\r?\n/)) {
      if (!raw.trim()) continue;
      try {
        const dms = docDMS(raw);
        if (dms) {
          if (!(dms.lat >= -90 && dms.lat <= 90 && dms.lon >= -180 && dms.lon <= 180)) throw new Error("Vĩ độ/kinh độ ngoài miền");
          points.push([dms.name || String(autoIndex), dms.lat, dms.lon, dms.h]);
          autoIndex += 1;
          continue;
        }
      } catch (e) { errors.push([raw, `Lỗi: ${e.message}`]); continue; }
      let tokens = raw.trim().split(/[\s,;]+/).filter(Boolean);
      if (tokens.length === 0) continue;
      try {
        let name = null;
        let isNum = true;
        try { toFloat(tokens[0]); } catch (_) { isNum = false; }
        if (!isNum || tokens.length === 4) { name = tokens[0]; tokens = tokens.slice(1); }

        let lat, lon, h;
        if (tokens.length === 2) { [lat, lon] = tokens.map(toFloat); h = 0.0; }
        else if (tokens.length === 3) { [lat, lon, h] = tokens.map(toFloat); }
        else throw new Error("Không đúng định dạng (cần: lat lon [h])");

        if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) {
          throw new Error("Vĩ độ/kinh độ ngoài miền");
        }
        if (name === null) name = String(autoIndex);
        autoIndex += 1;
        points.push([name, lat, lon, h]);
      } catch (e) {
        errors.push([raw, `Lỗi: ${e.message}`]);
      }
    }
    return { points, errors };
  }

  root.VN = root.VN || {};
  root.VN.parseCoordinates = parseCoordinates;
  root.VN.parseWgs84 = parseWgs84;
  root.VN.docDMS = docDMS;
  root.VN.toFloat = toFloat;
})(typeof window !== "undefined" ? window : globalThis);
