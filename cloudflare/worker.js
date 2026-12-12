/*
 * Cloudflare Worker — đếm lượt truy cập ứng dụng VN2000 ⇄ WGS84 theo ngày / quốc gia / thành phố.
 *
 *   POST /hit    (ứng dụng gửi khi mở trang)  → +1 lượt cho thành phố của người xem
 *   GET  /stats?tu=YYYY-MM-DD&den=YYYY-MM-DD   (cần khoá quản trị) → số liệu tổng hợp
 *   GET  /google  → khoá Google Maps (Map Tiles API) cho nút ảnh vệ tinh Google của ứng dụng
 *   GET  /strava, POST /strava/token, /strava/refresh, /strava/revoke → đăng nhập Strava (OAuth) cho mục
 *        "Hoạt động Strava" của ứng dụng — đổi mã / làm mới / thu hồi mã truy cập bằng Client Secret (Strava không
 *        cho đổi mã ngay trên trình duyệt). Worker KHÔNG lưu mã, không đọc hoạt động: trình duyệt tự gọi Strava API.
 *
 * Thành phố / quốc gia lấy từ request.cf do chính Cloudflare cung cấp; KHÔNG lưu IP, không cookie,
 * không mã định danh. Liên kết (binding) cần có:
 *   DB              — cơ sở dữ liệu D1 (bảng trong schema.sql)
 *   ADMIN_KEY       — bí mật (Secret): khoá quản trị để xem thống kê
 *   ALLOWED_ORIGIN  — (tuỳ chọn) trang được phép gửi lượt, mặc định https://guitarkhongem.github.io
 *   GOOGLE_MAPS_KEY — (tuỳ chọn) bí mật: khoá API trình duyệt của Google Maps Platform, đã giới hạn theo trang web
 *                     (HTTP referrer) và chỉ cho Map Tiles API. Để ngoài mã nguồn GitHub, đổi khoá không cần sửa mã.
 *   STRAVA_CLIENT_ID     — (tuỳ chọn) biến Text: Client ID của ứng dụng Strava API (công khai)
 *   STRAVA_CLIENT_SECRET — (tuỳ chọn) bí mật: Client Secret của ứng dụng Strava API (https://www.strava.com/settings/api)
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const cho = (env.ALLOWED_ORIGIN || "https://guitarkhongem.github.io").split(",").map((s) => s.trim());
    const cors = {
      "Access-Control-Allow-Origin": cho.includes(origin) ? origin : cho[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
      status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (url.pathname === "/google" && request.method === "GET") {
      if (!cho.includes(origin)) return json({ ok: false, loi: "origin" }, 403);
      if (!env.GOOGLE_MAPS_KEY) return json({ ok: false, loi: "chua-co-khoa" }, 404);
      return json({ ok: true, key: env.GOOGLE_MAPS_KEY });
    }

    if (url.pathname === "/strava" || url.pathname.startsWith("/strava/")) {
      if (!cho.includes(origin)) return json({ ok: false, loi: "origin" }, 403);
      return strava(request, env, url, json);
    }

    if (url.pathname === "/hit" && request.method === "POST") {
      if (!cho.includes(origin)) return json({ ok: false, loi: "origin" }, 403);
      let moi = 0;
      try { const b = JSON.parse((await request.text()) || "{}"); moi = b && b.moi ? 1 : 0; } catch (_) { /* thân rỗng */ }
      const cf = request.cf || {};
      const cat = (s, n) => String(s || "").slice(0, n);
      const so = (v) => (v == null || v === "" || !isFinite(Number(v)) ? null : Number(v));   // cf.latitude là chuỗi
      const ngay = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);   // giờ Việt Nam
      await env.DB.prepare(
        `INSERT INTO luot (ngay, quoc_gia, thanh_pho, vung, lat, lon, so_luot, so_moi)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7)
         ON CONFLICT (ngay, quoc_gia, thanh_pho) DO UPDATE SET
           so_luot = so_luot + 1, so_moi = so_moi + excluded.so_moi,
           vung = excluded.vung, lat = COALESCE(excluded.lat, lat), lon = COALESCE(excluded.lon, lon)`)
        .bind(ngay, cat(cf.country, 2), cat(cf.city, 80), cat(cf.region, 80),
          so(cf.latitude), so(cf.longitude), moi)
        .run();
      return json({ ok: true });
    }

    if (url.pathname === "/stats" && request.method === "GET") {
      const key = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (!env.ADMIN_KEY || !bang(key, env.ADMIN_KEY)) return json({ ok: false, loi: "khoa" }, 401);
      const ngayOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
      const tu = ngayOk(url.searchParams.get("tu")) ? url.searchParams.get("tu") : "0000-01-01";
      const den = ngayOk(url.searchParams.get("den")) ? url.searchParams.get("den") : "9999-12-31";
      const q = (sql) => env.DB.prepare(sql).bind(tu, den).all().then((r) => r.results || []);
      const [tong, ngay, quoc, pho] = await Promise.all([
        q(`SELECT COALESCE(SUM(so_luot),0) AS luot, COALESCE(SUM(so_moi),0) AS moi FROM luot WHERE ngay BETWEEN ?1 AND ?2`),
        q(`SELECT ngay, SUM(so_luot) AS luot, SUM(so_moi) AS moi FROM luot WHERE ngay BETWEEN ?1 AND ?2 GROUP BY ngay ORDER BY ngay`),
        q(`SELECT quoc_gia, SUM(so_luot) AS luot, SUM(so_moi) AS moi FROM luot WHERE ngay BETWEEN ?1 AND ?2
           GROUP BY quoc_gia ORDER BY luot DESC`),
        q(`SELECT quoc_gia, thanh_pho, MAX(vung) AS vung, AVG(lat) AS lat, AVG(lon) AS lon, SUM(so_luot) AS luot, SUM(so_moi) AS moi
           FROM luot WHERE ngay BETWEEN ?1 AND ?2 GROUP BY quoc_gia, thanh_pho ORDER BY luot DESC LIMIT 1000`),
      ]);
      return json({ ok: true, tu, den, tong: tong[0], theo_ngay: ngay, quoc_gia: quoc, thanh_pho: pho });
    }

    return json({ ok: true, ten: "VN2000-WGS84 thống kê truy cập" });
  },
};

// ---------- Strava OAuth (https://developers.strava.com/docs/authentication/) ----------
// Chỉ chuyển tiếp: mã đăng nhập (code) → mã truy cập; mã làm mới → mã truy cập mới; thu hồi quyền. Không lưu gì.
async function strava(request, env, url, json) {
  const id = String(env.STRAVA_CLIENT_ID || "").trim(), bm = String(env.STRAVA_CLIENT_SECRET || "").trim();
  if (!id || !bm) return json({ ok: false, loi: "chua-cau-hinh" }, 404);
  if (url.pathname === "/strava" && request.method === "GET") return json({ ok: true, client_id: id });
  if (request.method !== "POST") return json({ ok: false, loi: "phuong-thuc" }, 405);
  let b = {};
  try { b = JSON.parse((await request.text()) || "{}") || {}; } catch (_) { return json({ ok: false, loi: "than" }, 400); }
  const chuoi = (v) => (typeof v === "string" && /^[A-Za-z0-9._-]{8,200}$/.test(v) ? v : "");
  const goi = async (duong, form, auth) => {
    const r = await fetch("https://www.strava.com" + duong, { method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", ...(auth ? { Authorization: auth } : {}) },
      body: new URLSearchParams(form).toString() });
    const j = await r.json().catch(() => ({}));
    return { r, j };
  };
  // chỉ trả các trường trình duyệt cần
  const ma = ({ r, j }) => (r.ok && j.access_token
    ? json({ ok: true, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at,
      athlete: j.athlete ? { id: j.athlete.id, firstname: j.athlete.firstname, lastname: j.athlete.lastname } : undefined })
    : json({ ok: false, loi: "strava", status: r.status, message: j.message || "" }, r.status === 429 ? 429 : 400));

  if (url.pathname === "/strava/token") {
    const code = chuoi(b.code); if (!code) return json({ ok: false, loi: "code" }, 400);
    return ma(await goi("/oauth/token", { client_id: id, client_secret: bm, code, grant_type: "authorization_code" }));
  }
  if (url.pathname === "/strava/refresh") {
    const rt = chuoi(b.refresh_token); if (!rt) return json({ ok: false, loi: "refresh_token" }, 400);
    return ma(await goi("/oauth/token", { client_id: id, client_secret: bm, refresh_token: rt, grant_type: "refresh_token" }));
  }
  if (url.pathname === "/strava/revoke") {
    const tk = chuoi(b.token); if (!tk) return json({ ok: false, loi: "token" }, 400);
    // cách mới (từ 1/6/2026): /oauth/revoke + Basic client_id:client_secret; lỗi thì dùng cách cũ /oauth/deauthorize
    let k = await goi("/oauth/revoke", { token: tk }, "Basic " + btoa(id + ":" + bm));
    if (!k.r.ok) k = await goi("/oauth/deauthorize", { access_token: tk });
    return json({ ok: k.r.ok, status: k.r.status }, k.r.ok ? 200 : 400);
  }
  return json({ ok: false, loi: "duong-dan" }, 404);
}

// so sánh khoá không phụ thuộc thời gian
function bang(a, b) {
  const x = new TextEncoder().encode(String(a)), y = new TextEncoder().encode(String(b));
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
