// Trợ lý hồ sơ bản online (troly.html): chạy nguyên ứng dụng Python + giao diện của kho riêng TROLY_HOSO trong trình duyệt,
// không cần localhost hay máy chủ. Trang này KHÔNG chứa dữ liệu hồ sơ và không chứa code của trợ lý: mọi thứ tải từ kho riêng bằng
// mã truy cập (fine-grained token) của người dùng; chỉ nói chuyện với api.github.com (xem CSP trong troly.html).
//   1. đọc cây file nhánh main → tải code, mẫu Word, QuanLyHoSo.xlsx (đệm theo sha trong IndexedDB, lần sau chỉ tải file đổi)
//   2. mở Pyodide trong Worker (troly-worker.js), gọi troly/online.py; fetch('/api/…') của giao diện được chuyển vào đó
//   3. sửa → lưu tạm IndexedDB ngay, vài giây sau ghi lên GitHub; ai đó vừa ghi trước thì gộp 3 bên theo từng ô rồi ghi lại
(function () {
  const KHO = 'guitarkhongem/TROLY_HOSO', API = 'https://api.github.com/repos/' + KHO, DL = 'QuanLyHoSo.xlsx', CHO = 12000;
  const NHAN = /^https:\/\/([a-z0-9-]+\.)*mplis\.gov\.vn$/, KENH = 'troly-online';
  const $ = s => document.querySelector(s);
  const token = () => sessionStorage.getItem('hs_gh_token') || localStorage.getItem('hs_gh_token') || '';
  const gio = () => new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

  // ---------- IndexedDB: 'tep' (file theo sha), 'luu' (bản chưa đẩy; hộp nhận từ VBDLIS)
  const kho = new Promise((ok, loi) => {
    const r = indexedDB.open('troly_online', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('tep'); r.result.createObjectStore('luu'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => loi(r.error);
  });
  const db = (bang, kieu, f) => kho.then(d => new Promise((ok, loi) => { const t = d.transaction(bang, kieu), q = f(t.objectStore(bang)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => loi(t.error); }));
  const lay = (b, k) => db(b, 'readonly', s => s.get(k)), cat = (b, k, v) => db(b, 'readwrite', s => s.put(v, k)), bo = (b, k) => db(b, 'readwrite', s => s.delete(k));

  // ---------- GitHub
  async function gh(duong, { method = 'GET', raw, body } = {}) {
    let r;
    try {
      r = await fetchGoc(API + duong, { method, cache: 'no-store', body: body && JSON.stringify(body),
        headers: { Authorization: 'Bearer ' + token(), 'X-GitHub-Api-Version': '2022-11-28', Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' } });
    } catch (e) { throw Object.assign(new Error('Mất mạng, chưa nối được GitHub'), { mang: true }); }
    if (r.ok) return raw ? new Uint8Array(await r.arrayBuffer()) : r.json();
    const loi = Object.assign(new Error('GitHub trả lỗi ' + r.status), { ma: r.status });
    if (r.status === 401) loi.message = 'Mã truy cập GitHub sai hoặc đã hết hạn';
    else if (r.status === 404) loi.message = 'Mã này chưa được cấp quyền vào kho TROLY_HOSO';
    else if (r.status === 403) loi.message = method === 'PUT' ? 'Mã này chỉ có quyền đọc. Tạo mã có quyền Contents: Read and write' : 'GitHub từ chối (hết lượt gọi hoặc thiếu quyền), thử lại sau ít phút';
    throw loi;
  }
  const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const giong = (a, b) => a === b || (a.length === b.length && a.every((x, i) => x === b[i]));
  const layTep = async sha => (await lay('tep', sha)) || gh('/git/blobs/' + sha, { raw: true }).then(async b => { await cat('tep', sha, b); return b; });

  // ---------- Worker
  let W, dem = 0; const doiW = new Map();
  function goiW(viec, d = {}) { return new Promise((ok, loi) => { const id = ++dem; doiW.set(id, [ok, loi]); W.postMessage({ id, viec, ...d }); }); }
  function moW() {
    W = new Worker(new URL('troly-worker.js' + V, GOC_JS), { type: 'module' });
    W.onmessage = e => { const { id, kq, loi, buoc } = e.data; if (buoc) return tien(78, 'Đang nạp trợ lý…'); const c = doiW.get(id); doiW.delete(id); loi === undefined ? c[0](kq) : c[1](new Error(loi)); };
    W.onerror = e => { for (const [, l] of doiW.values()) l(new Error(e.message || 'Không mở được bộ chạy Python')); doiW.clear(); };
  }
  const GOC_JS = document.currentScript.src, V = new URL(GOC_JS).search, fetchGoc = window.fetch.bind(window);

  // ---------- trạng thái dữ liệu: goc = bản GitHub đang dựa vào {sha, bytes}; hien = bản đang sửa
  const D = { goc: null, hien: null, ver: 0, hen: 0, dang: null, lui: 0 };
  let baoTt = () => { }, ttCuoi = { kieu: '', chu: 'Đã mở' };
  const tt = (kieu, chu) => { ttCuoi = { kieu, chu }; baoTt(ttCuoi); };
  const chuaLuu = () => !!D.goc && !giong(D.goc.bytes, D.hien);

  async function coDoi(bytes) {
    D.hien = bytes; await cat('luu', 'dl', { goc: D.goc.bytes, sha: D.goc.sha, hien: bytes });
    tt('cho', 'Chờ lưu'); hen(CHO);
  }
  function hen(ms) { clearTimeout(D.hen); D.hen = setTimeout(() => dongBo().catch(() => { }), ms); }
  // lấy bản GitHub nếu mới hơn (gộp), rồi đẩy phần chưa lưu. Một lần chạy tại một thời điểm.
  function dongBo() { return D.dang || (D.dang = chay().finally(() => { D.dang = null; })); }
  async function chay() {
    clearTimeout(D.hen); const viec = []; if (chuaLuu()) tt('dang', 'Đang lưu…');
    try {
      for (let lan = 0; ; lan++) {
        const cay = await gh('/git/trees/main?t=' + Date.now()), sha = cay.tree.find(x => x.path === DL).sha;
        if (sha !== D.goc.sha) {
          const kia = await gh('/git/blobs/' + sha, { raw: true });
          // không có gì đang sửa → thay nguyên file; worker vừa nhận sửa mới (ver lệch) hoặc còn phần chưa lưu → gộp
          if (!chuaLuu() && await goiW('thay', { bytes: kia, ver: D.ver })) D.hien = kia;
          else D.hien = await goiW('gop', { goc: D.goc.bytes, kia });
          D.goc = { sha, bytes: kia };
          viec.push('Đã lấy bản mới từ GitHub'); await luuTam(); veLai();
        }
        if (!chuaLuu()) break;
        const gui = D.hien;
        try {
          const r = await gh('/contents/' + DL, { method: 'PUT', body: { message: 'Online: cập nhật hồ sơ ' + new Date().toLocaleString('vi-VN', { hour12: false }), content: b64(gui), sha: D.goc.sha, branch: 'main' } });
          D.goc = { sha: r.content.sha, bytes: gui }; viec.push('Đã lưu lên GitHub'); await luuTam();
          if (giong(D.hien, gui)) break;
        } catch (e) { if (![409, 422].includes(e.ma) || lan > 4) throw e; }     // máy khác vừa ghi → vòng lại gộp
      }
      D.lui = 0; const g = gio(); tt('', 'Đã lưu ' + g);
      return { ok: true, luc: g, viec: viec.length ? viec : ['Không có gì mới'] };
    } catch (e) {
      D.lui = Math.min((D.lui || 15000) * 2, 300000);
      if (chuaLuu()) { tt('loi', 'Chưa lưu: ' + e.message); hen(D.lui); } else tt(e.mang ? 'cho' : 'loi', e.message);
      throw e;
    }
  }
  const luuTam = () => chuaLuu() ? cat('luu', 'dl', { goc: D.goc.bytes, sha: D.goc.sha, hien: D.hien }) : bo('luu', 'dl');
  function veLai() { if (typeof window.load === 'function') window.load().catch(() => { }); }

  // ---------- thay fetch('/api/…'), '/static/…'
  const urlTinh = {};
  async function tinh(p) {      // '/static/…' → bytes
    return goiW('doc', { path: decodeURIComponent(p.replace(/^\//, '').split('?')[0]) });
  }
  const loaiTep = p => p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : p.endsWith('.svg') ? 'image/svg+xml' : p.endsWith('.png') ? 'image/png' : 'text/plain';
  async function url(p) {       // blob URL cho thẻ <script>, <link>; url(images/…) trong css cũng đổi theo
    if (urlTinh[p]) return urlTinh[p];
    let b = await tinh(p);
    if (p.endsWith('.css')) b = await cssNoi(new TextDecoder().decode(b), p);
    return urlTinh[p] = URL.createObjectURL(new Blob([b], { type: loaiTep(p) }));
  }
  async function cssNoi(s, p) {
    for (const m of new Set([...s.matchAll(/url\(["']?(?!data:|https?:|#)([^"')]+)["']?\)/g)].map(m => m[1]))) {
      try { s = s.split(m).join(await url(new URL(m, 'https://x' + p).pathname)); } catch (e) { /* ảnh không có trong kho */ }
    }
    return s;
  }
  const XUAT = ['/api/taodon', '/api/giaymoi', '/api/baocao/xuat', '/api/doi_soat/xuat'];
  window.fetch = async (u, opt = {}) => {
    const s = String(u && u.url || u);
    if (s.startsWith('/static/')) return new Response(await tinh(s), { headers: { 'Content-Type': loaiTep(s.split('?')[0]) } });
    if (!s.startsWith('/api/')) return fetchGoc(u, opt);
    const method = (opt.method || 'GET').toUpperCase(), p = s.split('?')[0];
    if (p === '/api/github') {
      const j = method === 'POST' ? await dongBo().catch(e => ({ ok: false, loi_gh: e.message })) : { ok: !/loi/.test(ttCuoi.kieu), viec: [ttCuoi.chu], loi_gh: ttCuoi.chu };
      return Response.json(j);
    }
    const r = await goiW('goi', { method, path: s, body: opt.body ? new TextEncoder().encode(opt.body) : null });
    D.ver = r.ver; if (r.doi) await coDoi(r.doi);
    if (XUAT.includes(p) && r.ma === 200) { const j = JSON.parse(new TextDecoder().decode(r.data)); if (j.files && j.files.length) taiVe(j.files); }
    return new Response(r.data, { status: r.ma, headers: Object.fromEntries(Object.entries(r.dau).filter(([k]) => !/^(content-length|content-disposition)$/i.test(k))) });
  };
  async function taiVe(paths) {
    try {
      const { ten, data } = await goiW('taiFile', { paths }), a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data])); a.download = ten; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) { window.toast ? window.toast(e.message, true) : alert(e.message); }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="/api/tai?"]'); if (!a) return;
    e.preventDefault(); taiVe([new URLSearchParams(a.getAttribute('href').split('?')[1]).get('path')]);
  }, true);

  // ---------- màn mở đầu
  function tien(pct, chu) { const b = $('#mo-thanh i'); if (b) { b.style.width = pct + '%'; $('#mo-chu').textContent = chu; } }
  function hienDangNhap(loi) {
    $('#mo').hidden = true; $('#dn').hidden = false; $('#dn-loi').textContent = loi || ''; $('#ma').value = ''; $('#ma').focus();
  }
  async function thoat() {
    if (chuaLuu() && !confirm('Còn thay đổi chưa lưu lên GitHub. Thoát sẽ mất phần đó. Vẫn thoát?')) return;
    D.goc = null; localStorage.removeItem('hs_gh_token'); sessionStorage.removeItem('hs_gh_token');
    (await kho).close(); await new Promise(r => { const q = indexedDB.deleteDatabase('troly_online'); q.onsuccess = q.onerror = q.onblocked = r; });
    location.reload();
  }

  async function mo() {
    $('#dn').hidden = true; $('#mo').hidden = false; tien(4, 'Đang nối kho dữ liệu…');
    const cay = await gh('/git/trees/main?recursive=1&t=' + Date.now());
    const can = cay.tree.filter(x => x.type === 'blob' && /^(app\.py|config\.json|QuanLyHoSo\.xlsx|troly\/.+\.py|tools\/(__init__|gop_du_lieu)\.py|MAU\/.+|static\/.+|data\/(?!web\/).+)$/.test(x.path));
    if (!can.some(x => x.path === 'troly/online.py')) throw new Error('Kho TROLY_HOSO chưa có bản hỗ trợ online');
    let xong = 0; const tep = [], hang = [...can];
    await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = hang.shift());) { tep.push([x.path, await layTep(x.sha)]); tien(5 + ++xong / can.length * 45, `Đang tải trợ lý (${xong}/${can.length})…`); } }));
    // dọn file đệm không còn dùng
    const giu = new Set(can.map(x => x.sha)); db('tep', 'readwrite', s => { const q = s.openKeyCursor(); q.onsuccess = () => { const c = q.result; if (c) { if (!giu.has(c.key)) s.delete(c.key); c.continue(); } }; }).catch(() => { });
    const dl = tep.find(x => x[0] === DL); D.goc = { sha: can.find(x => x.path === DL).sha, bytes: dl[1] }; D.hien = dl[1];
    const cu = await lay('luu', 'dl');       // lần trước đóng trang khi chưa kịp lưu
    if (cu) dl[1] = cu.hien;
    tien(55, 'Đang mở bộ chạy Python (lần đầu tải khoảng 13 MB)…');
    moW();
    const lib = await fetchGoc(new URL('../troly/thuvien.zip' + V, GOC_JS)).then(r => { if (!r.ok) throw new Error('Không tải được thư viện'); return r.arrayBuffer(); });
    await goiW('mo', { lib, files: tep });
    if (cu) { D.hien = cu.sha === D.goc.sha ? cu.hien : await goiW('gop', { goc: cu.goc, kia: D.goc.bytes }); await luuTam(); }
    tien(92, 'Đang mở giao diện…');
    await dung();
    if (chuaLuu()) { tt('cho', 'Chờ lưu'); hen(1500); } else tt('', 'Đã lưu ' + gio());
    addEventListener('beforeunload', e => { if (chuaLuu()) { dongBo().catch(() => { }); e.preventDefault(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden ? chuaLuu() : true) dongBo().catch(() => { }); });
    addEventListener('online', () => dongBo().catch(() => { }));
    setInterval(() => { if (!document.hidden && !D.dang) dongBo().catch(() => { }); }, 120000);
  }

  // dựng static/index.html của trợ lý vào trang này
  async function dung() {
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(await tinh('/static/index.html')), 'text/html'), scripts = [];
    for (const l of doc.querySelectorAll('link[href^="/static/"]')) {
      const p = l.getAttribute('href');
      if (l.rel === 'stylesheet') { const s = doc.createElement('style'); s.textContent = await cssNoi(new TextDecoder().decode(await tinh(p)), p); l.replaceWith(s); } else l.remove();
    }
    for (const s of doc.querySelectorAll('script')) { const p = s.getAttribute('src'); scripts.push([p, p ? new TextDecoder().decode(await tinh(p)) : s.textContent]); s.remove(); }
    scripts.push(['/static/online.js', new TextDecoder().decode(await tinh('/static/online.js'))]);
    const chay1 = ([p, t]) => { const s = document.createElement('script'); s.textContent = t + (p ? '\n//# sourceURL=' + p : ''); document.body.append(s); };
    document.querySelectorAll('head style,head meta[name=theme-color]').forEach(x => x.remove());
    document.head.append(...[...doc.head.children].filter(x => !/^(TITLE)$/.test(x.tagName) && !x.matches('meta[charset],meta[name=viewport]')));
    document.body.replaceChildren(...doc.body.childNodes);
    scripts.forEach(chay1);
  }

  window.TROLY_ONLINE = {
    goc: { trang: location.origin + location.pathname, nguon: location.origin }, url, thoat,
    khiDoi(f) { baoTt = f; f(ttCuoi); },
    luuNgay: bao => dongBo().then(j => { if (bao && window.toast) window.toast(j.viec.join(', ')); }, e => { if (bao && window.toast) window.toast(e.message, true); }),
    ghiFile: (ten, bytes) => goiW('ghiFile', { ten, bytes }),
    async khiNhan(f) {          // dữ liệu nút VBDLIS gửi: từ cửa sổ nhỏ (đang mở) hoặc để lại trong hộp
      const xuLy = async () => { const ds = (await lay('luu', 'nhan')) || []; if (!ds.length) return; await bo('luu', 'nhan'); for (const b of ds) await f(b); };
      kenh.onmessage = async e => { if (e.data === 'co-hang') { kenh.postMessage('da-nhan'); await xuLy(); } };
      await xuLy();
    },
  };

  // ---------- cửa sổ nhỏ do nút trên trang VBDLIS mở: troly.html#nhan
  const kenh = new BroadcastChannel(KENH);
  function moNhan() {
    $('#nhan').hidden = false; $('#mo').hidden = true;
    const goi = setInterval(() => { if (opener) opener.postMessage({ troly: 'san-sang' }, '*'); }, 500);   // không kèm dữ liệu
    addEventListener('message', async function nghe(e) {
      if (!NHAN.test(e.origin) || !e.data || e.data.troly !== 'du-lieu' || !e.data.body) return;
      removeEventListener('message', nghe); clearInterval(goi);
      await cat('luu', 'nhan', [...((await lay('luu', 'nhan')) || []), e.data.body]);
      let co = false; kenh.onmessage = x => { if (x.data === 'da-nhan') co = true; }; kenh.postMessage('co-hang');
      setTimeout(() => {
        if (co) { $('#nhan-chu').textContent = 'Đã chuyển sang thẻ Trợ lý đang mở. Cửa sổ này tự đóng.'; setTimeout(() => close(), 2500); }
        else { history.replaceState(null, '', location.pathname); batDau(); }
      }, 1500);
    });
  }

  async function batDau() {
    $('#nhan').hidden = true;
    if (!token()) return hienDangNhap();
    // một thẻ một lúc: hai thẻ cùng ghi bản tạm sẽ đè nhau
    if (navigator.locks) {
      const duoc = await new Promise(ok => navigator.locks.request('troly-online', { ifAvailable: true }, k => { ok(!!k); return k ? new Promise(() => { }) : null; }));
      if (!duoc) { $('#mo').hidden = false; tien(0, 'Trợ lý đang mở ở một thẻ khác của trình duyệt này. Đóng thẻ kia rồi tải lại trang.'); return; }
    }
    try { await mo(); }
    catch (e) {
      console.error(e);
      if ([401, 404].includes(e.ma)) return hienDangNhap(e.message);
      $('#mo').hidden = false; tien(100, 'Chưa mở được: ' + e.message); $('#mo-lai').hidden = false;
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('#dn form').onsubmit = e => {
      e.preventDefault(); const m = $('#ma').value.trim(); if (!m) return;
      if (!/^(github_pat_|ghp_)\w{20,}$/.test(m)) { $('#dn-loi').textContent = 'Mã phải bắt đầu bằng github_pat_'; return; }
      ($('#nho').checked ? localStorage : sessionStorage).setItem('hs_gh_token', m); location.reload();
    };
    $('#mo-lai').onclick = () => location.reload();
    location.hash === '#nhan' ? moNhan() : batDau();
  });
})();
