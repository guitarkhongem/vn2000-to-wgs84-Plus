// Lõi Python của Trợ lý hồ sơ chạy trong Web Worker (Pyodide). Nhận file từ troly-online.js, KHÔNG giữ mã truy cập GitHub.
// Code Python lấy từ kho riêng TROLY_HOSO lúc mở trang; file này chỉ là lớp chuyển tin.
const PY = 'https://cdn.jsdelivr.net/npm/pyodide@314.0.8/', G = '/troly/', DL = G + 'QuanLyHoSo.xlsx';
let py, on, dau = '', ver = 0;      // ver: số lần file Excel bị ghi, để trang biết có sửa nào nó chưa thấy
const chuKy = () => { const s = py.FS.stat(DL); return s.mtime.getTime() + '|' + s.size + '|' + s.ino; };
// bytes mới của QuanLyHoSo.xlsx nếu vừa bị ghi, không thì null
function doi() { const k = chuKy(); if (k === dau) return null; dau = k; ver++; return py.FS.readFile(DL); }
function ghi(p, b) { py.FS.mkdirTree(p.slice(0, p.lastIndexOf('/'))); py.FS.writeFile(p, b); }
const viec = {
  async mo({ lib, files }) {
    const m = await import(PY + 'pyodide.mjs');
    py = await m.loadPyodide({ indexURL: PY });
    postMessage({ buoc: 'python' });
    py.unpackArchive(new Uint8Array(lib), 'zip', { extractDir: '/lib/tl' });
    for (const [p, b] of files) ghi(G + p, b);
    py.runPython(`import sys\nsys.path[:0] = ['/lib/tl', '${G.slice(0, -1)}']\nfrom troly import online`);
    on = py.globals.get('online'); dau = chuKy();
  },
  goi({ method, path, body }) {
    const p = on.goi(method, path, body ? new Uint8Array(body) : null), [ma, h, data] = p.toJs(); p.destroy();
    return { ma, dau: JSON.parse(h), data, doi: doi(), ver };
  },
  // gộp bản GitHub mới vào bản đang dùng
  gop({ goc, kia }) { ghi('/tmp/goc.xlsx', goc); ghi('/tmp/kia.xlsx', kia); on.gop('/tmp/goc.xlsx', '/tmp/kia.xlsx'); dau = ''; return doi(); },
  thay({ bytes, ver: v }) { if (v !== ver) return false; py.FS.writeFile(DL, bytes); dau = chuKy(); return true; },
  doc({ path }) { return py.FS.readFile(G + path); },
  ghiFile({ ten, bytes }) { const p = G + 'NHAP/' + ten.replace(/[\\/]/g, '_'); ghi(p, bytes); return p; },
  taiFile({ paths }) { const p = on.goi_file(py.toPy(paths)), [ten, data] = p.toJs(); p.destroy(); return { ten, data }; },
};
let hang = Promise.resolve();       // lần lượt từng việc: hai lần ghi Excel không chồng nhau
onmessage = e => {
  const { id, viec: v, ...d } = e.data;
  hang = hang.then(async () => {
    try { postMessage({ id, kq: await viec[v](d) }); }
    catch (x) { console.error(x); const m = String(x.message || x).trim().split('\n'); postMessage({ id, loi: m[m.length - 1] }); }
  });
};
