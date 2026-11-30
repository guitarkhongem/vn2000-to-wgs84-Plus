# CLAUDE.md — Hướng dẫn cho AI khi làm việc với repo này

Ứng dụng chuyển đổi toạ độ **VN-2000 ⇄ WGS84** cho bất động sản huyện Hướng Hóa (Quảng Trị),
gồm hai bản cùng thuật toán: **WebGIS** (`docs/`, GitHub Pages:
https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/) và **Streamlit** (`app.py`).
Repo `guitarkhongem/vn2000-to-wgs84-Plus`, phát triển tiếp từ `guitarkhongem/vn2000-to-wgs84-streamlit`
(bản Streamlit cũ chạy tại https://vn2000-wgs84.streamlit.app/).
Hướng dẫn cho người dùng: **`docs/HUONG_DAN.md`** — nguồn duy nhất, `docs/huong-dan.html` đọc và hiển thị
file này (thư viện marked). Thêm / đổi tính năng thì cập nhật `docs/HUONG_DAN.md`.

Ngôn ngữ giao diện và comment: **tiếng Việt**.

## Chạy và kiểm tra

```bash
pip install -r requirements.txt -r requirements-dev.txt
streamlit run app.py      # chạy app
pytest                    # chạy test — PHẢI xanh trước khi commit
```

## Cấu trúc

| File | Vai trò |
|---|---|
| `app.py` | Toàn bộ giao diện: nhập liệu → chuyển đổi → bảng/xuất file → bản đồ |
| `functions/converter.py` | **Lõi thuật toán** VN2000 ⇄ WGS84 (Helmert 7 tham số + TM). Thuần Python |
| `functions/parse.py` | `parse_coordinates` (VN2000, nhiều định dạng) và `parse_wgs84` |
| `functions/lon0_selector.py` | Bảng kinh tuyến trục theo tỉnh + widget chọn `lon0` |
| `functions/area.py` | Diện tích: Shoelace (VN2000) và Geodesic (WGS84) |
| `functions/edges.py`, `markers.py`, `polygon.py` | Vẽ lên bản đồ folium |
| `functions/kml.py`, `export_dxf.py` | Xuất KML, DXF (ezdxf) |
| `functions/sort_utils.py` | Sắp tên điểm theo số tự nhiên |
| `functions/background.py`, `footer.py` | Trang trí |
| `functions/planning_layer.py` | Lớp quy hoạch: nạp GeoJSON, tìm thửa gần điểm (STRtree), đổi sang WGS84, vẽ folium |
| `data/QHHUONGHOA_30.geojson` | Quy hoạch Hướng Hóa (Điều chỉnh QHSDĐ đến 2030): EPSG:9212 (VN-2000 TM-3, lon0 = 106.25), toạ độ [Đông, Bắc], 19 809 polygon, ~1 triệu đỉnh. Thuộc tính `ma_dat`, `ten_dat`, `mau` (màu gốc), `nguon` (`nhan` / `mau` / `nhom` / null) |
| `scripts/build_basemap_nv2544.py` | Tạo `docs/data/nen_hanhchinh.geojson` (nền hành chính WebGIS) từ shapefile của đề tài NV25-44 (Lambert *BD1trieu_VN2000*, kinh tuyến 108°). Đổi hệ: Lambert ngược → TM-3 kinh tuyến gần nhất → **gọi nguyên** `vn2000_to_wgs84_baibao`. Thuần Python. Dữ liệu gốc **không nằm trong repo** (máy tác giả: `Desktop\Trung Anh\NV25-44 QGIS\NV25-44 QGIS\Data`) |
| `scripts/build_giadat_2026.py` | Tạo `docs/data/giadat_2026.json` (bảng giá đất 2026: PL I nông nghiệp theo xã, PL II đất ở, PL III TMDV/SXKD theo đoạn đường) từ `BANG GIA DAT 2026.xlsm` (**không nằm trong repo**; máy tác giả: `C:\Users\msi\Downloads`). Đọc toạ độ từ liên kết Google Maps (`data/giadat_link_rut_gon.json` giải các link rút gọn), ghép hình tuyến từ `data/giadat_tuyen.json`, phân loại chất lượng `cl` = `tot` / `xem_lai` / `thang`. Cần `openpyxl` |
| `scripts/do_tuyen_giadat.js` | Dò tuyến OSRM (routing.openstreetmap.de, hồ sơ foot, ~1 yêu cầu/giây, chỉ dò đoạn chưa có) → `data/giadat_tuyen.json` (hồ sơ `di_bo`) |
| `scripts/do_tuyen_giadat_osm.py` | Dò tuyến trên máy từ mạng đường OSM tải qua Overpass (file JSON `{nguon, ways:[{h,n,r,g}]}`, **không nằm trong repo**; máy tác giả: `Downloads\osm_duong_quangtri.json`): Dijkstra, cạnh trùng tên × 1,0, khác tên × 1,6 → hồ sơ `osm_ten` trong `data/giadat_tuyen.json`. Thuần Python |
| `scripts/extract_landuse_mapinfo.py` | Tạo file trên từ bản MapInfo gốc (`Level 30` = vùng tô màu, `Level 33` = nhãn mã đất) + `docs/data/quyhoach_chugiai.json`. Cần `pyogrio` (requirements-dev). Bản MapInfo **không nằm trong repo** (máy tác giả: `Desktop\Thay Tien\MAP`) |
| `assets/` | Logo, ảnh nền cho bản Streamlit |
| `tests/` | pytest |

Module **chưa được dùng** (để lại, đừng xoá nếu chưa hỏi): `mapgen.py`, `ocr.py` (cần `easyocr`,
không có trong requirements), `shoelace_area.py` (trùng `area.py`), `logger.py`,
`compute_edge_lengths` trong `EdgeLengths.py`.

## WebGIS (thư mục `docs/`) — bản web tĩnh, thay dần Streamlit

Chạy hoàn toàn trên trình duyệt, đăng bằng GitHub Pages (Settings → Pages → branch `main`, thư mục `/docs`).
Không cần build: HTML + JS thuần, thư viện lấy từ CDN (MapLibre GL 4.7.1, geographiclib-geodesic 2.0.0).

| File | Vai trò |
|---|---|
| `docs/index.html`, `css/style.css` | Giao diện: bảng điều khiển trái (điện thoại: dưới bản đồ) + bản đồ |
| `docs/js/converter.js` | **Bản JS của `functions/converter.py`** — chép nguyên công thức |
| `docs/js/parse.js` | Bản JS của `functions/parse.py`; riêng bản web: `parseWgs84` nhận thêm độ-phút-giây kiểu Google Maps (`VN.docDMS`: `16°43'18.2"N 106°46'00.1"E`, chữ bán cầu N/S/E/W/B/Đ/T trước hoặc sau số, ' ′ / " ″ '', số lẻ chấm/phẩy, độ+phút lẻ, phút/giây < 60); `app.js` tự chuyển sang chiều WGS84 → VN-2000 khi dán dạng có ° ở chiều ngược lại |
| `docs/js/geo.js` | Bảng kinh tuyến trục, sắp tên điểm, Shoelace, diện tích/độ dài trắc địa |
| `docs/js/export.js` | Xuất CSV (có BOM), KML, DXF R12 (tên tiếng Việt ghi dạng `\U+XXXX`) |
| `docs/js/app.js` | Ghép giao diện + bản đồ. Lưu tạm lựa chọn người dùng trong localStorage |
| `docs/tests.html` | Test JS, mở trực tiếp bằng trình duyệt — phải hiện "Tất cả … test đều đạt" |
| `docs/js/anhbay.js` | *Ảnh bay / trực giao* (gọi từ `lopfile.js` khi chọn .tif/.jpg/.png, ghép file kèm cùng tên .tfw/.jgw/.pgw/.wld/.prj/.ovr): bộ đọc TIFF/BigTIFF tự viết đọc theo `Blob.slice` (IFD, ô/dải, nén 1/5/8/32946/32773/7 — JPEG giải bằng `createImageBitmap`, ghép JPEGTables; predictor 2; planar 1–2; alpha/mask IFD/GDAL_NODATA; overview IFD/SubIFD/.ovr), cache mảnh ~96 MB. Toạ độ: affine kiểu GDAL từ ModelTiepoint+PixelScale/ModelTransformation (PixelIsPoint lùi ½ điểm ảnh) hoặc file world; hệ từ GeoKey (EPSG 9205–9218 = VN-2000 TM-3, TM tự khai báo 3080/3092) hoặc .prj; UTM báo chưa hỗ trợ. Vẽ qua `maplibregl.addProtocol("anhbay")`: mỗi ô 256 px lưới 9×9 đổi bằng **`VN.wgs84ToVn2000`** (khung bao bằng `VN.vn2000ToWgs84`), chọn mức overview, nội suy; lớp `abN-anh` ngay trên nền, khung `abN-vien`; `minzoom` theo mức thô nhất (≤ 2048 điểm ảnh/ô). Hàm thuần `VN.abDocWorld`, `abDoanCrs`, `abLzw`, `abPackbits` có test. Báo số ô đang vẽ qua `VN.anhBayTienDo(xong, tong)` → thanh tiến trình `#lf-tien` của `lopfile.js` (cùng thanh báo từng bước mở file: `tienDo(pct, buoc)`, đọc file bằng `file.stream()` có %) |
| `docs/js/anhbay.js` (tiếp) | *Vẽ song song*: file này **cũng là script Web Worker** (`LA_WORKER` khi không có `window` mà có `importScripts`; trang lấy URL qua `document.currentScript.src`). Worker `importScripts("converter.js"+search)` — dùng đúng thuật toán, **không sửa converter.js**. Nhóm 1–4 worker (`hardwareConcurrency-1`), tin nhắn `mo` (src TIFF: `muc` + File, `aff`, `opt`), `ve` (z,x,y,fmt → ArrayBuffer chuyển quyền), `ghep` (4 ô con → ô cha), `huy`, `dong`; chọn worker theo ô (x>>1,y>>1), rảnh nhất nếu bận; mỗi worker cache 40 MB. Worker hỏng / trình duyệt cũ → `poolHong()` vẽ trên luồng chính. Ảnh JPG/PNG thường (`kieu: "anh"`, ImageBitmap) vẽ trên luồng chính. `veO(…, fmt)`: có fmt → ô trống trả `null`, mã hoá WebP 0,85; không fmt → PNG, ô trong suốt = `oTrong()` (bản sao). API cho gói ảnh: `VN.abLop`, `abVe`, `abGhep`, `abOTrong`, `abSoLuong` |
| `docs/js/goianh.js` | *Gói ảnh .pmtiles* (đặc tả PMTiles v3, bộ ghi/đọc tự viết): `VN.goiAnh.uocTinh(id)` vẽ thử 12 ô/mức (`cacMuc`: từ zMax xuống ≤ 4 mức, ô ≤ 5× điểm ảnh gốc) → `uocMuc` (số ô, byte, giây); `xuat(ids, zHi, {signal, tienDo})` (1 id hoặc mảng id → gộp 1 gói, `gop()` lấy khung bao hợp, zMax lớn nhất, zMin lớn nhất, gsd nhỏ nhất, tên `tenGoi` = phần đầu chung + `_Nanh`): ô mức zHi theo thứ tự Hilbert qua `VN.abVe` (WebP, bỏ ô trống; ô nhiều ảnh phủ → vẽ từng ảnh PNG rồi `VN.abGhep(con, fmt, signal, "chong")`, ảnh sau nằm trên), mức nhỏ hơn ghép 4 ô con (`VN.abGhep`) tới mức cả ảnh nằm trong 1 ô, ghi header 127 B + thư mục gốc gzip ≤ 16257 B (thừa thì thư mục lá, 4096 mục ×1,2) + metadata (`vn2000_nguon`, `vn2000_so_anh`, `vn2000_vien` 1 ảnh / `vn2000_vien_ds` nhiều ảnh…) + dữ liệu xếp theo tileId (clustered). `mo(file, ctx)`: đọc header/thư mục bằng `Blob.slice`, giao thức `anhpm://`, lớp `pmN-anh`/`pmN-vien`. Hàm thuần `_maO`, `_vietDir`, `_docDir`, `_timO`, `_taoDau`, `_docDau` có test (giá trị thử của đặc tả). Giao diện ở `lopfile.js`: nút 📦 (`data-act="goi"`, chọn sẵn ảnh đó) hoặc `#lf-xuat-tat` (≥ 2 ảnh, chọn sẵn tất cả) → `<dialog id="ga-dlg">` (ô chọn ảnh `#ga-anh`, đổi chọn → ước tính lại), `showSaveFilePicker` nếu có, tiến trình + nút Huỷ trong `#lf-tien` (`.lf-tien-nut`, cờ `TD.xuat`). `lopfile.js` cũng báo "Đang lấy file…" khi trang quay lại sau hộp chọn file mà chưa có `change` (Android chép file từ USB/Drive), bỏ khi `change`/`cancel` |
| `docs/js/thuadat.js`, `thuadat-config.js` | *Thửa đất của tôi* — **chế độ ẩn**, chỉ hiện khi cờ quản trị `localStorage.vn_tk_admin = "1"` (mở 1 lần bằng `?thongke` hoặc `?thuadat`); người dùng thường không thấy, không tải gì. Đọc Google Sheets (dữ liệu AppSheet) bằng tài khoản Google của người dùng: Google Identity Services token client, scope **`spreadsheets.readonly`**, mã khách OAuth Web `VN_GOOGLE_CLIENT_ID` trong `thuadat-config.js` (dự án Cloud `vn2000-ban-do`, origin `https://guitarkhongem.github.io`, chế độ Testing — chỉ test user đăng nhập được; mã khách công khai, **không để client secret**). Giao diện: nút `#td-toggle` "Thửa đất" trong khung *Lớp bản đồ* (chỉ hiện khi có cờ quản trị) — lần đầu bấm tự đăng nhập + tải, sau đó bật/tắt lớp; ô `#td-hop` dưới nút (số thửa · giờ cập nhật, ⟳ `#td-capnhat`, ô tìm `#td-tim` → `#td-kq`, `#td-xoa`; **tìm = lọc kiểu AppSheet**: `timKiem` → `LOC.ds` → `veLoc()` ẩn `td-cum`/`td-diem` (visibility), vẽ nguồn/lớp `td-loc` không gom cụm chỉ các thửa khớp, `fitBounds` (1 thửa → `moThua` bay + popup), danh sách ≤ 50 dòng, nút `[data-bo-loc]` / xoá chữ → hiện lại tất cả; Enter → phóng lại). Bảng tính **gắn sẵn** trong `thuadat-config.js` `VN_THUADAT_BANG` (bảng để "Bị hạn chế"; link cũ dán tay `vn_td_link` vẫn đọc thêm), đọc mọi tab (`values:batchGet`), tab nào có cột "vĩ độ, kinh độ" (LatLong AppSheet; cũng nhận link Google Maps, dấu phẩy thập phân, hoặc 2 cột Vĩ độ/Kinh độ) thì lấy; vai trò cột theo tên (họ tên, số tờ, số thửa, loại đất, diện tích). **Dữ liệu không nằm trong repo, không qua máy chủ nào ngoài Google**; lưu tạm IndexedDB `vn_thuadat` trên máy đó, nút "Xoá khỏi máy". Lớp `td` (geojson gom cụm, `td-cum` + `td-diem`; số trên cụm là Marker HTML vì nền không có glyphs), bấm chấm → popup mọi cột + nguồn (bảng › tab, dòng). `app.js` `render()` gọi `VN.thuaDatRows(rows)` → **Thêm mới**: nút `#td-them` (trong `#td-hop`), `[data-them]` trong `#td-gan`, và nút `[data-td-them]` trong popup điểm vừa chuyển của `app.js` (`popupFor`, cạnh "Vòng tròn bán kính", chỉ hiện khi `VN.thuaDatCo()`; gọi `VN.thuaDatThem([lat, lon])`) (toạ độ lấy tâm / điểm vừa chuyển, không có thì giữa bản đồ) → trước tiên **đặt ghim** (`batDauGhim`): Marker kéo được hình ghim vàng kiểu Google Earth (`.td-pin`, SVG), chạm bản đồ dời ghim, "◎ Vị trí của tôi" (GPS), thanh `#td-ghim` dưới bản đồ báo toạ độ WGS84 + VN-2000 (`VN.wgs84ToVn2000`, KTT từ `getLon0` app.js truyền vào); khi đặt ghim `VN.dangGhim = true` → app.js (qh-fill), giadat.js, lopfile.js, td-diem bỏ qua click; "Chốt vị trí" → `td-dlg` chế độ `SUA.che = "them"` (ô toạ độ chỉ đọc, nút "Chọn lại vị trí"; đóng hộp thì gỡ ghim), form theo cột của bảng (chọn bảng nếu nhiều bảng có toạ độ; cột ID và cột có công thức ở dòng cuối bị khoá); Save → **một** `spreadsheets.batchUpdate`: `insertDimension` sau dòng cuối (hoặc `appendDimension` nếu lưới hết dòng) + `copyPaste PASTE_FORMULA` dòng cuối xuống (nếu có công thức) + `updateCells` từng ô (số → numberValue, còn lại stringValue); ID = max + 1 nếu cột ID toàn số, không thì 8 ký tự hex; toạ độ ghi theo kiểu đang có trong cột. **Chỉ đường**: nút 🚗 trong popup = Google Maps URLs `https://www.google.com/maps/dir/?api=1&destination=lat,lon&dir_action=navigate` (mở app Google Maps dẫn đường từ vị trí hiện tại, như AppSheet). **Sửa / bổ sung**: nút ✏️ `[data-sua]` trong popup → `<dialog id="td-dlg">` mọi cột; lấy dòng mới nhất (`values/'Tab'!A{n}:…`), tìm lại dòng theo cột ID nếu đã dịch, ô có công thức (`valueRenderOption=FORMULA`) và cột ID bị khoá; Lưu → xin thêm scope **`spreadsheets`** (chỉ lúc này, `include_granted_scopes`), kiểm tra ô cần ghi chưa bị sửa trên AppSheet, `values:batchUpdate` `USER_ENTERED` chỉ các ô đổi (giá trị bắt đầu `= + @` thêm `'`), đọc lại dòng cập nhật bộ nhớ + IndexedDB. `#td-gan` "Thửa đất gần đây" trong thẻ Kết quả (chọn bán kính 100 m–1 km ngay trong ô, `data-bk`) quanh các điểm / tâm thửa Nút 👁/🙈 `#td-an` (dòng đầu `#td-hop`): ẩn / hiện RIÊNG dữ liệu Google Sheets — chấm `td-diem`/`td-cum`/`td-loc`, số cụm, mục “Thửa đất gần đây”, tìm trong Sheets (`coGs()`); hình thửa + bảng Excel vẫn theo nút Thửa đất; nhớ trong `localStorage` `vn_td_an` |
| `docs/js/hinhthua.js` | *Hình thửa* — cùng **chế độ ẩn** Thửa đất (cờ `vn_tk_admin`): nút 📂 `#ht-nap` trong `#td-hop` nạp file `.json.gz` (định dạng `loai: "vn_hinhthua"`, pb 1: `cot`/`nhan`, `thua[]` = `{a: giá trị cột, t: [vĩ, kinh tâm], x: [X Bắc, Y Đông tâm VN-2000], g: đa giác → vòng = [lon0, lat0, dlon, dlat, …] số nguyên 1e-7 độ cộng dồn}`; tạo từ Shapefile xuất VBDLIS bằng công cụ của chủ ứng dụng để NGOÀI repo — mỗi đỉnh đã đổi VN-2000 → WGS84 bằng `functions/converter.py`). File chỉ đọc trên máy, lưu nguyên khối trong IndexedDB `vn_hinhthua` (`#ht-xoa` xoá); **không bao giờ đưa dữ liệu thửa (có tên chủ) vào repo**. Lớp `ht-fill`/`ht-line` (trước `parcel-fill`, từ zoom 12, theo nút Thửa đất qua `VN.hinhThuaHien`), nhãn số thửa HTML `.ht-so` (zoom ≥ 17, ≤ 300), bấm thửa → popup thông tin + tâm VN-2000/WGS84 + quy hoạch tại điểm bấm (app.js bỏ popup `qh-fill` khi `VN.hinhThuaTaiDiem`) + 🚗/🔗; chấm AppSheet và đường giá đất được ưu tiên khi bấm trùng. `VN.hinhThuaGan(rows)` (điểm vừa chuyển nằm trong thửa nào — `htChuaTatCa` trả MỌI thửa vì dữ liệu VBDLIS có thửa chồng lấn, ~2.800/24.522 ở Hướng Phùng; popup liệt kê thửa chồng lấn `[data-ht-mo]`, thửa nhỏ nhất trước; chèn đầu `#td-gan`), `VN.hinhThuaTim(q, bay)` (ô `#td-tim`: lớp `ht-loc`; "46/7" khớp nguyên cụm tờ/thửa). Tô màu tuỳ chọn: file có `toMau = {cot, ten, nhom: [{gt, mau}], khac: {ten, mau}, nguon}` (vd cột `phanLoai` Nhóm 1/Nhóm 2 của bảng phân loại KH 515, gộp bằng công cụ ngoài repo, khoá tờ/thửa) → `htGiaiMa` gán `nh` = 1…n theo `nhom` (0 = trống/khác), lớp tô `match` theo `nh`; hộp `#ht-nhom` có ô chọn từng nhóm + số thửa, bỏ chọn → `setFilter` ẩn nhóm trên `ht-fill`/`ht-line`, lưu `localStorage` `vn_ht_an`; popup có nhãn nhóm `.ht-the`. **Bảng Excel** (nút 📑 `#hb-nap`, chọn nhiều tệp → tự gộp): `htBangNhanDien` (dòng khoá = dòng có ô “tờ” + ô “thửa” trong 40 dòng đầu; tiêu đề nhiều tầng theo ô gộp → cột `{chu, ten, cha}`; bỏ dòng không có tờ/thửa dạng số; ô mẫu `[…]` = trống), `htBangGop` + thống kê (cột đánh dấu X, cột tô màu = giá trị “Nhóm N”, cột tên xã, STT), **hộp chọn xã `#hb-dlg` trước khi nhập** (`htBangGoiYXa`: gợi ý xã trùng tên xã của file hình thửa — `giaiMa` lấy `xa` từ trường `xa` hoặc nguồn “… xã X (mã N)” — rồi xã khớp nhiều tờ/thửa nhất; cảnh báo khi khác xã / < 50% dòng có hình); chỉ lưu dòng của xã đã chọn (IndexedDB khoá `bang`; `#ht-xoa` chỉ xoá khoá `file`, `#hb-xoa` xoá bảng). `htBangGhep` ghép theo tờ/thửa (046 = 46) → tô màu (ưu tiên hơn `toMau` trong file), popup thêm mục 📑 (cột X cùng nhóm tiêu chí gộp thành ✓), ô tìm tìm cả giá trị trong bảng (“nhóm 2” khớp nguyên cụm), `#hb-ct` chi tiết ghép: đổi cột tô màu, tờ/thửa trong bảng không có hình (nút Chép). **Nhiều xã** (từ 2026.11.30): 📂 chọn nhiều file (mỗi xã một file) hoặc file đã gộp → `htGopFile` (hợp cột, mỗi thửa giữ mã xã cột `maXa`, trùng mã xã → lấy file sau), IndexedDB khoá `file` = `{ds: [{ten, file}]}` (bản cũ `{file}` vẫn đọc). `giaiMa` → `t.mx` (mã xã từng thửa) + `dsXa: [{ma, ten, nguon, ranh, tam, so, bb}]` (từ trường `xa` mảng của file gộp, hoặc nguồn “xã X (mã N)”, hoặc cột maXa). Hộp `#ht-xa`: ô chọn ẩn/hiện từng xã (`setFilter` theo thuộc tính `xa`, gộp `["all", …]` với bộ lọc nhóm; `localStorage` `vn_ht_anxa`), 🔍 phóng tới xã, ô “ranh xã” (`vn_ht_ranh`). Lớp `ht-ranh` (đường tím đứt, từ `xa[].ranh` của file gộp — dựng GẦN ĐÚNG từ hình thửa, không phải địa giới chính thức) + nhãn HTML `.ht-xa-nhan` (zoom < 15). Tiêu đề thửa có tên xã khi > 1 xã; tìm / điểm trong thửa bỏ xã đang ẩn. **Ghép Excel theo khoá mã xã + tờ + thửa**: hộp `#hb-dlg` gán mỗi xã của bảng (cột tên xã) → một xã hình thửa (`<select data-gan>`), lưu `bang.gan = {tên xã trong bảng: mã xã}`; `htBangGoiYXa` chỉ gợi ý xã TRÙNG TÊN (khớp số tờ/thửa chỉ dùng khi không so được tên — số trùng giữa các xã rất nhiều: 7 xã Hướng Hóa có 23.213 cặp tờ/thửa trùng); `maXaDong` không gán được → bỏ qua dòng (không gán nhầm). `htBangGhep(thua, cot, bang, dsXa)` trả thêm `theoXa`, `koXa`; danh sách thiếu kèm xã. File gộp + ranh tạo bằng công cụ của chủ ứng dụng để NGOÀI repo (`gop_hinh_thua.js`: lưới 10 m, đóng khe, lấp lỗ, lần mép, Douglas–Peucker). Hộp `#ht-nhom`: mỗi nhóm có ô màu `input[type=color][data-mau]` + thanh độ đậm nền `input[type=range][data-dam]` (0–100 %, mặc định 40 %); kéo là thấy ngay (`setPaintProperty` fill-color / fill-opacity / line-color, biểu thức `match` theo `nh`), thả mới lưu `localStorage` `vn_ht_mau` = `{tên nhóm | "__khac": {mau, dam}}` (giữ qua các lần nhập bảng), nút “↺ Màu mặc định”. Hàm thuần `VN.htGiaiMa/htGopFile/htChuaDiem/htTim/htBang*` có test |
| `docs/js/bangtinh.js` | Đọc bảng tính ngay trong trình duyệt, không thư viện ngoài, không gửi đi đâu: `.xlsx` = ZIP (mục lục ZIP + `DecompressionStream("deflate-raw")`) → sharedStrings (nhiều đoạn `<r>`, bỏ `<rPh>`) + từng trang (chấp nhận tiền tố `x:`, ô `s`/`inlineStr`/`n`/`b`, ô tự đóng, `dimension` sai) + ô gộp; `.csv` tự đoán dấu `,` `;` tab. `VN.docBangTinh(buf, tên)` → `[{ten, hang, gop}]`; chỉ lấy giá trị đã lưu (không tính công thức), `.xls` cũ → báo lưu thành `.xlsx`. Test dựng .xlsx nén / không nén ngay trong tests.html (`testAsync`) |
| `app.js` — *Chia sẻ vị trí* | `VN.chiaSeViTri(tieuDe, lat, lon, them)`: nội dung (WGS84, VN-2000 theo KTT đang chọn bằng `VN.wgs84ToVn2000`, dòng thêm) + link Google Maps URLs chỉ đường `https://www.google.com/maps/dir/?api=1&destination=lat,lon` → `navigator.share` (bảng chia sẻ của máy: Zalo, Messenger, tin nhắn…; huỷ = AbortError bỏ qua), máy không có thì sao chép vào clipboard. Nút `#geo-share` trong ô *Vị trí của tôi*, `[data-share]` trong popup điểm vừa chuyển (`popupFor`) và trong popup thửa (thuadat.js) |
| `docs/js/google.js` | *Ảnh vệ tinh Google* (nút nền `gsat`): **chỉ dùng Map Tiles API chính thức** (không dùng mt*.google.com). Khoá lấy từ Worker `GET /google` (Secret `GOOGLE_MAPS_KEY`, không để khoá trong repo), nút ẩn tới khi có khoá; phiên `POST /v1/createSession` (satellite, vi-VN) lưu localStorage; nguồn `gsat` 256 px ngay trên lớp `sat` (Esri vẫn bật bên dưới); `maxzoom` theo `maxZoomRects` của `/tile/v1/viewport` (`VN.gsatMaxZoomTai`); chữ "Google Maps" + `copyright` của viewport ở góc dưới trái (chính sách Map Tiles API); lỗi ô 403/429 → về Esri, 400/401 → tạo phiên mới. `app.js` `setBase` gọi `VN.googleBat` |
| `docs/js/thongke.js`, `thongke-config.js` | *Thống kê truy cập*: khi `window.VN_THONGKE_API` (trong `thongke-config.js`, rỗng = tắt) có giá trị, mỗi lần nạp trang `sendBeacon` `POST /hit` thân `text/plain` `{"moi":0|1}` (moi = lần đầu trong ngày giờ VN, nhớ bằng localStorage `vn_tk_ngay`); bỏ qua khi Do Not Track / GPC / cờ `vn_tk_bo_qua`. Dòng chữ `#tk-mo` chỉ hiện khi URL có `?thongke`/`#thongke` (nhớ `vn_tk_admin`), bấm → hộp `<dialog id="tk-dlg">`: `GET /stats?tu=&den=` với `Authorization: Bearer <ADMIN_KEY>`, bảng quốc gia/thành phố, cột theo ngày (`VN.tkDayNgay` điền ngày trống), lớp `tk-diem` trên bản đồ, CSV. `app.js` gọi `VN.thongKeInit(map, helpers)`; nút chiều chuyển đổi trong `app.js` chọn bằng `.segmented button[data-dir]` (đừng bỏ `[data-dir]` — hộp thống kê cũng có `.segmented`). Máy chủ: `cloudflare/worker.js` + `schema.sql` (D1, bảng `luot` khoá ngày×quốc gia×thành phố; vị trí từ `request.cf`, không lưu IP), hướng dẫn dựng `cloudflare/HUONG_DAN.md` |
| `docs/js/ocrtoado.js` | *Nhận dạng toạ độ từ ảnh*: Tesseract.js 7 (jsDelivr, nạp khi dùng, PSM 11, đầu ra TSV), 2 lượt (chữ sáng tách ngưỡng / ảnh xám) gộp theo vị trí; `VN.ocrTimToaDo` tách số → lat/lon (≥4 số lẻ, 5–25 / 100–120 hoặc có N/E), X/Y (7/6 chữ số có số lẻ), h (có "m"), DMS; ghép cặp gần nhất. Người dùng duyệt trong hộp thoại rồi `app.js` đưa vào khung + Chuyển đổi |
| `docs/js/chupanh.js` | *Chụp ảnh có toạ độ*: `input capture` mở camera, vị trí = GPS EXIF của ảnh (`VN.docExif`) hoặc `getCurrentPosition`; vẽ ảnh + dải chữ (`VN.dongChu`: WGS84, VN-2000 qua `VN.wgs84ToVn2000`, tỉnh, giờ, ghi chú) lên canvas; lưu JPEG kèm EXIF GPS (`VN.ghiExif`); Web Share. `app.js` gọi `VN.chupAnhInit(map, helpers)` |
| `docs/js/lopfile.js` | *Lớp từ file*: KML/KMZ (DOMParser, giải nén ZIP bằng `DecompressionStream`), DXF (`VN.parseDxf`, bung khối INSERT, cung bulge), DGN V7 (`VN.parseDgn`, theo mô tả định dạng của GDAL dgnlib: int32 thứ tự VAX, VAX D-float, TCB → UOR/gốc), TCVN3 → Unicode (`VN.tcvn3`). DGN V8 (`VN.parseDgnV8`, tự giải mã — không có tài liệu công khai): vỏ OLE (`VN.cfbRead`), mô hình `Dgn-Md/#000000`, `Dgn~Mh` nén zlib (UOR tại byte 4196, gốc toàn cục 4212/4220), luồng `Dgn^G/$n` = 16 byte + zlib chứa phần tử (kiểu byte 4, cờ byte 6 — 0x4000 thành phần phức, độ dài 4+2×u32@8, hết hình học 4+2×u32@12, level u32@16, toạ độ double từ byte 108; chữ: số byte u16@114, chuỗi @174 — `FF FE 01 00` + 8 bit TCVN3 hoặc `FF FE` + UTF-16; cao @140, góc (rad) @148, gốc @156). Kiểm chứng bằng DXF xuất từ cùng file. DWG (`VN.dwgToDxf`): nạp động `@mlightcad/libredwg-web@0.9.4` (LibreDWG, GPL) từ jsDelivr chỉ khi mở .dwg, gọi thẳng `wasmInstance.dwg_write_dxf` (chấp nhận mã lỗi không nghiêm trọng < 128), rồi `VN.parseDxf`. Không chép thư viện GPL vào repo. Đổi toạ độ bằng `VN.vn2000ToWgs84` (không tự viết lại công thức). Hàm thuần có test trong `tests.html`. `app.js` gọi `VN.lopFileInit(map, helpers)` |
| `docs/js/giadat.js`, `docs/data/giadat_2026.json` | Lớp *Giá đất 2026*: nguồn `gd`, lớp `gd-*` (từ zoom 11, màu theo đất ở VT1), đoạn gần tâm thửa (400 m), tra cứu theo xã / tên đường. Hàm thuần `VN.mauGia`, `VN.khoangCachToiDuong`, `VN.doanGanNhat`, `VN.boDau` có test trong `tests.html`. `app.js` gọi `VN.giadatInit(map, helpers)` và `VN.giadatRows(rows)`. Đoạn gần một điểm: `VN.giaDatGan(lat, lon, r=500)` → `{d, k}` — khoảng cách vuông góc tới tuyến đã dò (`G.tuyen` = đoạn có `hinh` ≥ 2 điểm, `cl` ≠ `thang`); `VN.dongGiaDat(g)` (thuần, có test) / `VN.giaDatDong(lat, lon)` → 3 dòng chữ (trục đường · cách, giá đất ở VT1–VT4 với `\u00a0`, nguồn NQ 12/2025/NQ-HĐND) dùng cho dải chữ ảnh (`chupanh.js` nhận qua helper `giaDat`, vẽ chữ nhỏ màu vàng, `ngatDong` xuống dòng theo từ) và nội dung Sao chép / Chia sẻ của ô *Vị trí của tôi*; `VN.giaDatHtml(lat, lon, r, mo)` → khối `<details>` trong `#geo-body` (giữ trạng thái mở khi định vị cập nhật) |
| `docs/data/nen_hanhchinh.geojson` | Nền hành chính VN (34 tỉnh, biên giới, Hoàng Sa, Trường Sa, nước láng giềng, nhãn), WGS84, thuộc tính `lop`; mục `nguon` ghi nguồn. Hiện ở zoom ≤ 9 (lớp `nen-*`), OSM / vệ tinh mờ dần vào từ zoom 8,5 → 10. Không có file → app giữ OSM ở mọi zoom |

### Lớp quy hoạch trên WebGIS

```
data/QHHUONGHOA_30.geojson ──(scripts/build_planning_geojson.py, dùng converter.py)──▶ build/quyhoach_wgs84.geojsonl
                           ──(tippecanoe, z10–16, layer "quyhoach")──▶ docs/data/quyhoach.pmtiles
```
- Chạy tự động bằng `.github/workflows/build-planning-tiles.yml` khi đổi dữ liệu / converter / script,
  hoặc bấm tay (Actions → Build planning tiles → Run workflow). Workflow tự commit file PMTiles.
- Đổi hệ bằng **chính `vn2000_to_wgs84_baibao`**, không dùng PROJ/GDAL — để ranh thửa khớp điểm tuyệt đối.
- Thuộc tính mỗi thửa: `id` (thứ tự trong file gốc, cũng là feature id), `dien_tich` (m², phẳng VN-2000),
  và `ma_dat`, `ten_dat`, `mau`, `nguon` lấy nguyên từ `data/QHHUONGHOA_30.geojson`.
- Trên web: `qh-fill` tô theo `["get","mau"]` (từ zoom 10), `qh-line` (từ zoom 12); feature-state `hit`
  viền cam thửa chứa **tâm thửa** (nếu < 3 điểm: mọi thửa chứa điểm). Tra bằng `querySourceFeatures` +
  `VN.pointInGeometry` (không phụ thuộc việc vẽ). Chú giải đọc `docs/data/quyhoach_chugiai.json`.
- Dữ liệu có vùng lớn (đường DGT…) bao / chồng vùng nhỏ → popup và danh sách ưu tiên thửa nhỏ nhất.
- Thử với file khác: `index.html?qh=duong-dan.geojson` (hoặc `.pmtiles`). Phải chạy qua http(s).

- **Python và JS phải cho cùng kết quả.** Sửa công thức ở một bên → sửa bên kia + cập nhật giá trị chốt
  ở cả `tests/test_converter.py` và `docs/tests.html`.
- Mở `index.html` bằng `file://` vẫn chạy, nhưng nên thử qua máy chủ http (vd `python -m http.server -d docs`).
- Không thêm bước build/npm nếu chưa thật cần.
- **Sửa file trong `docs/js` hoặc `docs/css` → tăng số `?v=…`** ở các thẻ `<script>`/`<link>` trong
  `index.html`, `huong-dan.html`, `tests.html`; nếu không, trình duyệt người dùng vẫn chạy bản cũ đã cache.
- PMTiles: tippecanoe `--use-attribute-for-id=id` biến `id` thành feature id và **bỏ khỏi properties** →
  nguồn vector KHÔNG dùng `promoteId`, đọc `feature.id`. Thử PMTiles trên máy cần máy chủ hỗ trợ
  HTTP Range (`python -m http.server` không hỗ trợ; GitHub Pages có).

## Nguồn dữ liệu

Mọi dữ liệu đưa vào app phải **ghi rõ nguồn** ở cả bốn chỗ: thuộc tính `attribution` của nguồn bản đồ
(hiện ở góc bản đồ), mục *Nguồn dữ liệu bản đồ* ở chân bảng điều khiển (`docs/index.html`), mục
*Nguồn dữ liệu* trong `docs/HUONG_DAN.md` và `README.md`, và docstring của script tạo dữ liệu.

## Quy tắc bắt buộc

1. **Không thay đổi thuật toán** trong `functions/converter.py`: hằng số elip, 7 tham số
   (dX, dY, dZ, rx, ry, rz, k) — nguồn: **Quyết định số 05/2007/QĐ-BTNMT** ngày 27/02/2007 của Bộ TN&MT về sử
   dụng hệ thống tham số tính chuyển giữa Hệ tọa độ quốc tế WGS-84 và Hệ tọa độ quốc gia VN-2000 —, k0 = 0.9999, y0 = 500000. Muốn sửa phải có nguồn đối chiếu
   và thêm test chứng minh.
2. Quy ước toạ độ VN-2000: **X = hướng Bắc**, **Y = hướng Đông** (có 500 000 m). Đừng đảo.
3. Giữ tách lớp: logic tính toán/đọc dữ liệu nằm trong `functions/`, **không import
   `streamlit`** ở đó (trừ các file UI: `lon0_selector`, `background`, `footer`).
   `app.py` chỉ ghép giao diện.
4. Thêm hàm tính toán mới → thêm test trong `tests/`.
5. Trạng thái giữa các lần rerun lưu trong `st.session_state`:
   - `df`: bảng kết quả gần nhất
   - `textout`: kết quả dạng text
   - `xy`: XY VN-2000 gốc, cùng index với `df` (chỉ có ở chiều VN2000 → WGS84)
   - `lon0_value`, `province_select`, `join_points`, `show_lengths`
   - `show_planning`, `planning_radius` (lớp quy hoạch)
8. Lớp quy hoạch: **không vẽ cả file** lên bản đồ (quá nặng cho trình duyệt). Luôn lọc theo
   bán kính quanh điểm qua `PlanningLayer.nearby`. Đối tượng `PlanningLayer` được nạp một lần bằng
   `st.cache_resource` trong `app.py`. Truy vấn luôn đổi WGS84 → hệ của lớp (lon0 = 106.25),
   không dùng lon0 người dùng chọn.
6. Dữ liệu đầu vào lấy từ người dùng: luôn báo lỗi dòng sai cho người dùng thấy,
   không nuốt lỗi bằng `except:` trần.
7. Thay đổi phụ thuộc → cập nhật `requirements.txt` (Streamlit Cloud cài từ file này).

## Cách làm việc mong muốn

- Thay đổi nhỏ, mỗi lần một việc, mô tả commit rõ ràng bằng tiếng Việt
  (vd: `Sửa: đọc WGS84 thiếu H`), không dùng `Update app.py` hay số `2`, `3`.
- Trước khi sửa giao diện, đọc `app.py` từ đầu đến cuối — thứ tự các khối quyết định layout.
