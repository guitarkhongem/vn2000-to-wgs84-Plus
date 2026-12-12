// Trang "Hồ sơ" (hoso.html): bản đồ + danh sách hồ sơ của Trợ lý hồ sơ, thêm hồ sơ mới — dữ liệu đọc/ghi thẳng
// trên kho GitHub riêng guitarkhongem/TROLY_HOSO bằng mã truy cập (fine-grained token) của người dùng, lưu trong
// localStorage máy đó. Trang này KHÔNG chứa dữ liệu; không gửi dữ liệu tới máy chủ nào ngoài api.github.com.
//   data/web/hoso.json       — Trợ lý xuất mỗi lần đồng bộ GitHub (không có CCCD, năm sinh, địa chỉ thường trú)
//   data/web/ho_so_moi.json  — hồ sơ thêm trên web; Trợ lý nhận vào QuanLyHoSo.xlsx ở lần đồng bộ sau rồi làm rỗng
//   data/tam_thua.json.gz    — tâm thửa WGS84 (mã xã|tờ|thửa) từ hình thửa VBDLIS 7 xã
//   data/thua_vbdlis.json.gz — dữ liệu VBDLIS thửa đất nhóm 1 (chủ, diện tích, GCN), nạp khi cần
(function () {
  const KHO = 'guitarkhongem/TROLY_HOSO', API = 'https://api.github.com/repos/' + KHO + '/contents/';
  const XA = { '19429': 'Khe Sanh', '19432': 'Lao Bảo', '19435': 'Hướng Lập', '19441': 'Hướng Phùng', '19462': 'Tân Lập', '19483': 'A Dơi', '19489': 'Lìa' };
  const MAU = { 'Đo đạc': '#2e7d32', 'Cấp đổi': '#1565c0', 'Cấp mới': '#6a1b9a', 'Tách thửa': '#ef6c00', 'Hợp thửa': '#b8860b',
    'Tách thửa, hợp thửa': '#d84315', 'Cắm mốc': '#00838f', 'Chuyển mục đích': '#c62828', 'Trích lục': '#6d4c41',
    'Đăng ký biến động': '#ad1457', 'Gia hạn': '#558b2f', 'Chỉ xuất đơn (không báo cáo)': '#757575' };
  const XONG = ['Hoàn thành', 'Đã chuyển / trả', 'Trả hồ sơ'];
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const boDau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const so = v => String(v ?? '').trim().replace(/^0+(?=\d)/, '');
  const H = { rows: [], moi: [], moiSha: null, luc: '', tam: null, vb: null, an: new Set(), map: null };

  // ---------- GitHub
  const token = () => localStorage.getItem('hs_gh_token') || '';
  async function gh(path, opt = {}) {
    const r = await fetch(API + path + (opt.method ? '' : '?ref=main&t=' + Date.now()), {
      method: opt.method || 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + token(), 'X-GitHub-Api-Version': '2022-11-28',
        Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }, opt.body ? { 'Content-Type': 'application/json' } : {}),
      body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store' });
    if (r.status === 401) throw new Error('Mã truy cập GitHub sai hoặc hết hạn — bấm "Đổi mã" để nhập lại.');
    if (r.status === 404 && !opt.cho404) throw new Error('Không thấy ' + path + ' — mã chưa được cấp quyền đọc kho TROLY_HOSO, hoặc trợ lý chưa đồng bộ lần nào.');
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('GitHub ' + r.status + ': ' + (await r.text()).slice(0, 160));
    return r;
  }
  async function docJson(path) { const r = await gh(path, { raw: true, cho404: true }); return r ? r.json() : null; }
  async function docGz(path) {
    const r = await gh(path, { raw: true });
    const s = r.body.pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(s).text());
  }
  function b64utf8(s) { const b = new TextEncoder().encode(s); let t = ''; for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(t); }

  // ---------- nạp dữ liệu
  async function nap() {
    $('#tt').textContent = 'Đang đọc dữ liệu từ GitHub…';
    const j = await docJson('data/web/hoso.json');
    if (!j) throw new Error('Kho chưa có data/web/hoso.json — mở Trợ lý trên máy và bấm ⇅ Đồng bộ GitHub một lần.');
    H.rows = j.rows || []; H.luc = j.luc || '';
    const m = await gh('data/web/ho_so_moi.json', { cho404: true });
    if (m) { const k = await m.json(); H.moiSha = k.sha; H.moi = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(k.content.replace(/\n/g, '')), c => c.charCodeAt(0)))) || []; }
    else { H.moi = []; H.moiSha = null; }
    $('#tt').textContent = `${H.rows.length} hồ sơ · trợ lý cập nhật lúc ${H.luc}` + (H.moi.length ? ` · ${H.moi.length} hồ sơ mới chờ trợ lý nhận` : '');
    veTatCa();
    docGz('data/tam_thua.json.gz').then(t => { H.tam = t.tam; veTatCa(); }).catch(e => console.warn(e));
  }
  async function napVb() {
    if (H.vb) return H.vb;
    $('#tt2').textContent = 'Đang nạp dữ liệu VBDLIS (3,5 MB)…';
    const j = await docGz('data/thua_vbdlis.json.gz'); H.vb = {};
    for (const r of j.ds) { const k = `${r.ma_xa}|${so(r.to)}|${so(r.thua)}`; (H.vb[k] = H.vb[k] || []).push(r); }
    $('#tt2').textContent = ''; return H.vb;
  }

  // ---------- tiện ích hồ sơ
  const loai = r => r.loai || r.loai_hs || '';
  const mau = r => MAU[typeof r === 'string' ? r : loai(r)] || '#9e9e9e';
  const xong = r => XONG.includes(r.tien_do) || ['Không', 'Lịch sử'].includes(r.trong_ds_vbdlis);
  // Toạ độ hồ sơ: ô "Vĩ độ, kinh độ"; không có thì lấy tâm thửa (hình thửa VBDLIS) theo mã xã + tờ + thửa
  function toaDo(r) { return toaDoO(r) || tamHs(r); }
  function tamHs(r) { const t = tamCua(maXa(r), r.so_to, r.so_thua); return t ? [t[0], t[1]] : null; }
  function toaDoO(r) {
    const m = String(r.lat_long || '').match(/(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)/); if (!m) return null;
    let a = parseFloat(m[1].replace(',', '.')), b = parseFloat(m[2].replace(',', '.')); if (a > 90) [a, b] = [b, a];
    return a > 5 && a < 25 && b > 100 && b < 115 ? [a, b] : null;
  }
  function maXa(r) {
    const s = String(r.so_bien_nhan || ''); if (/^\d{16}$/.test(s) && XA[s.slice(0, 5)]) return s.slice(0, 5);
    const b = boDau((r.xa || '') + ' ' + (r.dia_chi_thua || ''));
    return Object.keys(XA).find(k => b.includes(boDau(XA[k]))) || '';
  }
  const tamCua = (mx, to, th) => H.tam && mx && to && th ? H.tam[`${mx}|${so(to)}|${so(th)}`] : null;
  function ngay(s) { const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(+m[3], m[2] - 1, +m[1]) : null; }
  function han(r) {
    if (xong(r)) return `<span class="pill xam">${esc(r.tien_do || r.trong_ds_vbdlis)}</span>`;
    const h = ngay(r.han_tra); if (!h) return '';
    const d = Math.round((h - new Date().setHours(0, 0, 0, 0)) / 864e5);
    return d < 0 ? `<span class="pill do">Quá hạn ${-d} ngày</span>` : d <= 3 ? `<span class="pill vang">Còn ${d} ngày</span>` : `<span class="pill">Hẹn ${esc(r.han_tra.slice(0, 10))}</span>`;
  }
  const chip = r => `<span class="chip" style="--m:${mau(r)}">${esc((loai(r) || 'Chưa phân loại').replace(' (không báo cáo)', ''))}</span>`;
  const chiDuong = (la, lo) => `https://www.google.com/maps/dir/?api=1&destination=${la},${lo}`;

  // ---------- bản đồ
  function moMap() {
    if (H.map) return;
    const vt = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 19, attribution: 'Ảnh vệ tinh © Esri' });
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
    H.map = L.map('map', { layers: [vt] }).setView([16.63, 106.73], 11);
    L.control.layers({ 'Ảnh vệ tinh': vt, 'Bản đồ đường': osm }, {}, { position: 'topright' }).addTo(H.map);
    L.control.scale({ imperial: false }).addTo(H.map);
    H.lop = L.layerGroup().addTo(H.map); H.tim = L.layerGroup().addTo(H.map);
    H.map.on('click', e => thuaGan(e.latlng));
  }
  function loc() {
    const q = boDau($('#q').value.trim()), tatCa = $('#xong').checked, tt = q.match(/^(\d+)\s*[\/ ]\s*(\d+)$/);
    return H.rows.concat(H.moi.map(m => Object.assign({ _moi: 1, tien_do: 'Mới nhận' }, m))).filter(r => {
      if (!tatCa && xong(r)) return false;
      if (H.an.has(loai(r) || 'Khác')) return false;
      if (!q) return true;
      if (tt) return so(r.so_to) === so(tt[1]) && so(r.so_thua) === so(tt[2]);
      return boDau([r.so_bien_nhan, r.nguoi_nop, r.ten_vo_chong, r.dia_chi_thua, r.sdt, r.xa].join(' ')).includes(q);
    });
  }
  function popup(r) {
    const p = toaDo(r);
    return `<div class="pop"><div>${chip(r)} ${han(r)} ${r._moi ? '<span class="pill vang">Chờ trợ lý nhận</span>' : ''}</div>
      <b>${esc(r.nguoi_nop || '')}</b>${r.ten_vo_chong ? ' · ' + esc(r.ten_vo_chong) : ''}<br>
      <span class="mo">${esc(r.so_bien_nhan)} · tờ ${esc(r.so_to || '…')} thửa ${esc(r.so_thua || '…')}${r.dien_tich ? ' · ' + esc(r.dien_tich) + ' m²' : ''}</span><br>
      <span class="mo">${esc(r.dia_chi_thua || '')}</span><br>
      <span class="mo">${r.sdt ? `📞 <a href="tel:${esc(r.sdt)}">${esc(r.sdt)}</a> · ` : ''}${esc(r.tien_do || '')}${r.han_tra ? ' · hẹn ' + esc(r.han_tra) : ''}</span>
      ${p ? `<div style="margin-top:6px"><a class="nut" target="_blank" rel="noopener" href="${chiDuong(p[0], p[1])}">🚗 Chỉ đường</a>${toaDoO(r) ? '' : ' <span class="mo">theo tâm thửa</span>'}</div>` : ''}</div>`;
  }
  function veTatCa() {
    if (!H.map) return;
    const ds = loc(), dem = {}, tatCa = $('#xong').checked;
    H.lop.clearLayers(); H.mk = [];
    H.rows.forEach(r => { if (toaDo(r) && (tatCa || !xong(r))) { const l = loai(r) || 'Khác'; dem[l] = (dem[l] || 0) + 1; } });
    ds.forEach(r => {
      const p = toaDo(r); if (!p) return;
      const m = L.circleMarker(p, { radius: xong(r) ? 5 : 7, color: r._moi ? '#111' : '#fff', weight: r._moi ? 2 : 1.5, dashArray: r._moi ? '3' : null,
        fillColor: mau(r), fillOpacity: xong(r) ? .45 : .95 }).bindPopup(popup(r), { maxWidth: 300 })
        .bindTooltip(`${esc(r.nguoi_nop || r.so_bien_nhan)} · ${esc(r.so_to || '')}/${esc(r.so_thua || '')}`);
      m.addTo(H.lop); H.mk.push([r, m]);
    });
    $('#chu').innerHTML = Object.entries(dem).sort((a, b) => b[1] - a[1]).map(([l, n]) =>
      `<label><input type="checkbox" ${H.an.has(l) ? '' : 'checked'} data-loai="${esc(l)}"><i style="background:${mau(l)}"></i>${esc(l.replace(' (không báo cáo)', ''))} <span class="mo">${n}</span></label>`).join('');
    const khong = ds.length - H.mk.length;
    $('#tt2').textContent = `${H.mk.length} hồ sơ trên bản đồ` + (khong ? ` · ${khong} chưa có toạ độ (xem ở Danh sách)` : '');
    if (!H.daZoom && H.mk.length) { H.map.fitBounds(L.latLngBounds(H.mk.map(x => x[1].getLatLng())).pad(.1)); H.daZoom = true; }
    veDs(ds);
  }
  function veDs(ds) {
    ds = ds.slice().sort((a, b) => (xong(a) - xong(b)) || ((ngay(a.han_tra) || 9e15) - (ngay(b.han_tra) || 9e15)));
    $('#ds').innerHTML = ds.slice(0, 300).map((r, i) => `<div class="the" data-i="${i}">
      <div>${chip(r)} ${han(r)} ${r._moi ? '<span class="pill vang">Chờ trợ lý nhận</span>' : ''}</div>
      <b>${esc(r.nguoi_nop || '(chưa có tên)')}</b> <span class="mo">${esc(r.so_bien_nhan)}</span><br>
      <span class="mo">Tờ ${esc(r.so_to || '…')} thửa ${esc(r.so_thua || '…')} · ${esc(r.dia_chi_thua || r.xa || '')}</span>
      <div class="the-nut">${r.sdt ? `<a href="tel:${esc(r.sdt)}">📞 ${esc(r.sdt)}</a>` : ''}${(p => p ? `<a class="nut" target="_blank" rel="noopener" href="${chiDuong(p[0], p[1])}">🚗 Chỉ đường</a>${toaDoO(r) ? '' : '<span class="mo">theo tâm thửa</span>'}` : `<span class="mo">chưa có toạ độ${H.tam ? '' : ' (đang nạp tâm thửa…)'}</span>`)(toaDo(r))}</div></div>`).join('')
      + (ds.length > 300 ? `<p class="mo">Còn ${ds.length - 300} hồ sơ — gõ thêm để lọc.</p>` : '') || '<p class="mo">Không có hồ sơ khớp.</p>';
    $('#ds').querySelectorAll('.the').forEach(el => el.onclick = e => {
      if (e.target.closest('a')) return;   // bấm gọi / chỉ đường thì không bay bản đồ
      const r = ds[+el.dataset.i], p = toaDo(r); if (!p) return;
      chonTab('bando'); H.map.setView(p, 18);
      const m = H.mk.find(x => x[0] === r); m ? m[1].openPopup() : L.popup().setLatLng(p).setContent(popup(r)).openOn(H.map);
    });
  }
  function thuaHtml(t) {
    const hs = H.rows.filter(r => so(r.so_to) === so(t.to) && so(r.so_thua) === so(t.thua) && maXa(r) === t.mx);
    const v = (H.vb && H.vb[`${t.mx}|${so(t.to)}|${so(t.thua)}`] || [])[0];
    return `<div><b>Xã ${esc(XA[t.mx])} · tờ ${esc(t.to)} thửa ${esc(t.thua)}</b>${t.d != null ? ` <span class="mo">· cách ${t.d.toFixed(1)} m</span>` : ''}<br>
      ${v ? `${esc(v.chu || '')}<br><span class="mo">${esc(v.dt || '')} m² · ${esc(v.mdsd || '')}${v.gcn ? ' · GCN ' + esc(v.gcn) : ''}</span><br>` : (H.vb ? '<span class="mo">Không có trong dữ liệu VBDLIS nhóm 1</span><br>' : '')}
      ${hs.map(r => `📁 ${esc(r.so_bien_nhan)} · ${esc(r.nguoi_nop || '')} · ${esc(r.tien_do || '')}<br>`).join('')}
      <a target="_blank" rel="noopener" href="${chiDuong(t.la, t.lo)}">🚗 Chỉ đường</a> · <span class="mo">${t.la.toFixed(7)}, ${t.lo.toFixed(7)}</span>
      · <a href="#" data-them="${t.mx}|${esc(t.to)}|${esc(t.thua)}">＋ Hồ sơ mới ở thửa này</a></div>`;
  }
  async function thuaGan(ll) {
    if (!H.tam) return L.popup().setLatLng(ll).setContent('Đang nạp tâm thửa, thử lại sau vài giây…').openOn(H.map);
    await napVb().catch(() => {});
    const kx = 111320 * Math.cos(ll.lat * Math.PI / 180), out = [];
    for (const k in H.tam) {
      const [la, lo] = H.tam[k], dy = (la - ll.lat) * 110574; if (Math.abs(dy) > 250) continue;
      const dx = (lo - ll.lng) * kx; if (Math.abs(dx) > 250) continue;
      out.push([dx * dx + dy * dy, k, la, lo]);
    }
    out.sort((a, b) => a[0] - b[0]);
    H.tim.clearLayers();
    if (!out.length) return L.popup().setLatLng(ll).setContent('Không có tâm thửa nào trong 250 m quanh điểm này.').openOn(H.map);
    const ds = out.slice(0, 6).map(([d2, k, la, lo]) => { const [mx, to, thua] = k.split('|'); return { mx, to, thua, la, lo, d: Math.sqrt(d2) }; });
    ds.forEach((t, i) => L.circleMarker([t.la, t.lo], { radius: i ? 4 : 6, color: '#ffd400', weight: 2, fillOpacity: 0 }).addTo(H.tim));
    L.popup({ maxWidth: 330 }).setLatLng(ll).setContent(`<div class="ds-pop">${ds.map(thuaHtml).join('<hr>')}</div>`).openOn(H.map);
  }
  async function timThua() {
    const to = $('#to').value.trim(), th = $('#thua').value.trim(), xa = $('#xa').value;
    if (!to || !th) return bao('Nhập số tờ và số thửa');
    if (!H.tam) return bao('Đang nạp tâm thửa, thử lại sau vài giây');
    await napVb().catch(() => {});
    const ds = (xa ? [xa] : Object.keys(XA)).map(mx => { const p = tamCua(mx, to, th); return p && { mx, to: so(to), thua: so(th), la: p[0], lo: p[1] }; }).filter(Boolean);
    H.tim.clearLayers(); chonTab('bando');
    if (!ds.length) return bao(`Không thấy tờ ${to} thửa ${th}${xa ? ' ở xã ' + XA[xa] : ''} trong hình thửa VBDLIS`);
    ds.forEach(t => L.marker([t.la, t.lo]).addTo(H.tim).bindPopup(thuaHtml(t), { maxWidth: 330 }));
    if (ds.length === 1) { H.map.setView([ds[0].la, ds[0].lo], 18); H.tim.getLayers()[0].openPopup(); }
    else { H.map.fitBounds(L.latLngBounds(ds.map(t => [t.la, t.lo])).pad(.3)); bao(`Có ${ds.length} xã có tờ ${to} thửa ${th} — chọn xã để thu hẹp`); }
  }

  // ---------- thêm hồ sơ mới → data/web/ho_so_moi.json
  function moFormThem(mx, to, th) {
    chonTab('them');
    if (mx) { $('#f-xa').value = XA[mx]; $('#f-to').value = to; $('#f-thua').value = th; goiYToaDo(); }
  }
  function goiYToaDo() {
    const mx = Object.keys(XA).find(k => XA[k] === $('#f-xa').value), p = tamCua(mx, $('#f-to').value, $('#f-thua').value);
    if (p && !$('#f-lat_long').value) $('#f-lat_long').value = `${p[0].toFixed(7)}, ${p[1].toFixed(7)}`;
    if (!$('#f-dia_chi_thua').value && $('#f-xa').value) $('#f-dia_chi_thua').placeholder = `Thôn …, xã ${$('#f-xa').value}, tỉnh Quảng Trị`;
  }
  async function luuMoi(e) {
    e.preventDefault();
    const f = {}; document.querySelectorAll('#f-them [name]').forEach(el => { if (el.value.trim()) f[el.name] = el.value.trim(); });
    if (!f.nguoi_nop) return bao('Nhập tên chủ sử dụng đất');
    if (f.ngay_tiep_nhan) { const [y, m, d] = f.ngay_tiep_nhan.split('-'); f.ngay_tiep_nhan = `${d}/${m}/${y}`; }
    if (f.han_tra) { const [y, m, d] = f.han_tra.split('-'); f.han_tra = `${d}/${m}/${y}`; }
    const now = new Date(), p2 = n => String(n).padStart(2, '0');
    f.so_bien_nhan = 'WEB' + String(now.getFullYear()).slice(2) + p2(now.getMonth() + 1) + p2(now.getDate()) + p2(now.getHours()) + p2(now.getMinutes()) + p2(now.getSeconds());
    f.luc = now.toLocaleString('vi-VN');
    const nut = $('#f-luu'); nut.disabled = true; nut.textContent = 'Đang ghi lên GitHub…';
    try {
      for (let lan = 0; lan < 3; lan++) {                    // ghi đè an toàn theo sha; đụng nhau thì đọc lại rồi thử lại
        const m = await gh('data/web/ho_so_moi.json', { cho404: true });
        let ds = [], sha;
        if (m) { const k = await m.json(); sha = k.sha; ds = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(k.content.replace(/\n/g, '')), c => c.charCodeAt(0))) || '[]'); }
        ds.push(f);
        const r = await fetch(API + 'data/web/ho_so_moi.json', { method: 'PUT', headers: { Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: `Web: thêm hồ sơ ${f.so_bien_nhan} · ${f.nguoi_nop}`, content: b64utf8(JSON.stringify(ds, null, 0)), branch: 'main', ...(sha ? { sha } : {}) }) });
        if (r.status === 409 || r.status === 422) continue;
        if (r.status === 403 || r.status === 404) throw new Error('Mã truy cập chưa có quyền ghi (Contents: Read and write) vào kho TROLY_HOSO.');
        if (!r.ok) throw new Error('GitHub ' + r.status + ': ' + (await r.text()).slice(0, 160));
        H.moi = ds; $('#f-them').reset(); bao(`Đã lưu ${f.so_bien_nhan} lên GitHub — trợ lý sẽ nhận vào Excel ở lần đồng bộ sau`); veTatCa(); return;
      }
      throw new Error('GitHub đang bận, thử lại');
    } catch (err) { bao('⚠ ' + err.message); }
    finally { nut.disabled = false; nut.textContent = 'Lưu lên GitHub'; }
  }

  // ---------- khung giao diện
  function bao(t) { const el = $('#bao'); el.textContent = t; el.classList.add('hien'); clearTimeout(bao.t); bao.t = setTimeout(() => el.classList.remove('hien'), 4500); }
  function chonTab(t) {
    document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    document.querySelectorAll('.tab').forEach(s => s.hidden = s.id !== 't-' + t);
    if (t === 'bando' && H.map) setTimeout(() => H.map.invalidateSize(), 30);
  }
  async function batDau() {
    if (!token()) { $('#dang-nhap').hidden = false; $('#chinh').hidden = true; return; }
    $('#dang-nhap').hidden = true; $('#chinh').hidden = false;
    moMap();
    try { await nap(); } catch (e) { $('#tt').textContent = '⚠ ' + e.message; }
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('#xa').innerHTML = '<option value="">Cả 7 xã</option>' + Object.entries(XA).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
    $('#f-xa').innerHTML = '<option value=""></option>' + Object.values(XA).map(v => `<option>${v}</option>`).join('');
    $('#f-loai_hs').innerHTML = '<option value=""></option>' + Object.keys(MAU).filter(k => !k.startsWith('Chỉ')).map(v => `<option>${v}</option>`).join('');
    $('#f-ngay_tiep_nhan').valueAsDate = new Date();
    $('#luu-ma').onclick = () => { const t = $('#ma').value.trim(); if (!/^(github_pat_|ghp_)\w{20,}$/.test(t)) return bao('Mã phải bắt đầu bằng github_pat_ hoặc ghp_'); localStorage.setItem('hs_gh_token', t); batDau(); };
    $('#doi-ma').onclick = () => { if (confirm('Xoá mã truy cập GitHub khỏi máy này?')) { localStorage.removeItem('hs_gh_token'); location.reload(); } };
    $('#tai-lai').onclick = () => nap().catch(e => bao('⚠ ' + e.message));
    document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => chonTab(b.dataset.tab));
    $('#q').oninput = veTatCa; $('#xong').onchange = veTatCa;
    $('#q').onkeydown = e => { if (e.key === 'Enter' && H.mk.length) { if (H.mk.length === 1) { H.map.setView(H.mk[0][1].getLatLng(), 18); H.mk[0][1].openPopup(); } else H.map.fitBounds(L.latLngBounds(H.mk.map(x => x[1].getLatLng())).pad(.2)); } };
    $('#chu').onchange = e => { const l = e.target.dataset.loai; if (l) { e.target.checked ? H.an.delete(l) : H.an.add(l); veTatCa(); } };
    $('#tim-thua').onclick = timThua; ['#to', '#thua'].forEach(s => $(s).onkeydown = e => { if (e.key === 'Enter') timThua(); });
    document.addEventListener('click', e => { const a = e.target.closest('[data-them]'); if (a) { e.preventDefault(); moFormThem(...a.dataset.them.split('|')); } });
    ['#f-xa', '#f-to', '#f-thua'].forEach(s => $(s).addEventListener('change', goiYToaDo));
    $('#f-them').onsubmit = luuMoi;
    chonTab('bando'); batDau();
  });
  window.HS_WEB = { _so: so, _toaDo: toaDo, _maXa: maXa };     // cho tests.html
})();
