# VN2000 ⇄ WGS84 Plus

Ứng dụng chuyển đổi toạ độ giữa hệ **VN-2000** (múi chiếu 3°) và **WGS84**, xem trên bản đồ,
tính diện tích, đối chiếu lớp quy hoạch Hướng Hóa và xuất file KML / DXF / CSV.

👉 **WebGIS:** https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/
📖 **Hướng dẫn sử dụng:** [docs/HUONG_DAN.md](docs/HUONG_DAN.md) (cũng có nút *Hướng dẫn* ngay trong ứng dụng)

Repo này phát triển tiếp từ
[vn2000-to-wgs84-streamlit](https://github.com/guitarkhongem/vn2000-to-wgs84-streamlit)
(bản Streamlit đang chạy tại https://vn2000-wgs84.streamlit.app/), giữ nguyên thuật toán.

## Tính năng

- Chuyển đổi hai chiều VN-2000 ⇄ WGS84 (Helmert 7 tham số).
- Chọn kinh tuyến trục theo tỉnh hoặc nhập tay.
- Nhập toạ độ bằng cách dán hoặc mở file TXT/CSV. Hỗ trợ nhiều định dạng:
  `Tên X Y H`, `X Y H`, `X Y`, `X=… / Y=…`, `N…… E……`; chiều ngược lại `[Tên] Vĩ-độ Kinh-độ [H]` hoặc độ-phút-giây như Google Maps `16°43'18.2"N 106°46'00.1"E`.
- Bản đồ nền giao thông / vệ tinh (Esri, và **ảnh vệ tinh Google** chính thức qua Map Tiles API), **ảnh Esri các năm (Wayback) kèm ngày chụp**, **xem 3D ảnh bay phủ lên DEM** (như Global Mapper), nối điểm, chiều dài cạnh, chu vi.
- Diện tích theo VN-2000 (Shoelace) và WGS84 (trắc địa) để so sánh.
- Lớp quy hoạch Hướng Hóa (Điều chỉnh QHSDĐ đến 2030, ~19 800 thửa): **tô đúng màu bản đồ quy hoạch**,
  có **loại đất** từng thửa và chú giải; cho biết thửa của bạn nằm trong loại đất nào.
- Xuất CSV (Excel), KML (Google Earth), DXF (AutoCAD).
- **Nền hành chính Việt Nam** khi thu nhỏ bản đồ: 34 tỉnh, thành phố mới, biên giới, QĐ. Hoàng Sa, QĐ. Trường Sa;
  cho biết điểm thuộc tỉnh mới nào.
- **Nhận dạng toạ độ từ ảnh (OCR)**: đọc Vĩ độ–Kinh độ / X–Y in trên ảnh (màn hình RTK, drone, sổ đo) vào khung chuyển đổi (Tesseract.js);
- **Chụp ảnh có toạ độ**: in toạ độ WGS84, VN-2000, tỉnh, thời gian, ghi chú lên ảnh; lưu kèm EXIF GPS;
- **Gói ảnh cho điện thoại**: nút 📦 vẽ sẵn ảnh trực giao (đúng thuật toán đổi toạ độ của ứng dụng, song song trên nhiều
  luồng) thành một file **.pmtiles** (đặc tả PMTiles v3) nhẹ — mở trên điện thoại hiện ngay, không giải mã lại;
- **Ảnh bay / ảnh trực giao** (mục Lớp từ file): GeoTIFF hoặc TIF/JPG + .tfw/.jgw (kèm .ovr, .prj), file 0,5–2 GB đọc dần
  trên máy, không tải lên mạng; toạ độ VN-2000 đổi bằng thuật toán của ứng dụng;
- **Lớp từ file**: mở KML / KMZ, DWG / DXF (AutoCAD; DWG qua LibreDWG — GPL, tải từ CDN khi cần), DGN MicroStation V7 và V8 chồng lên bản đồ; file CAD VN-2000 hỏi kinh tuyến trục mỗi lần mở, chữ TCVN3 tự đổi Unicode; bản vẽ DWG / DXF / DGN hiện **màu, kiểu nét, lực nét, mặt tô như trong AutoCAD / MicroStation**, danh sách lớp bật / tắt, đổi màu, chỉ hiện một lớp;
- **Liên kết MicroStation V8i**: bản vẽ DGN đang mở hiện nguyên lên bản đồ, bấm chuột trong bản vẽ → toạ độ, thửa đất chứa điểm (chương trình nhỏ `docs/tai/LienKetMicroStation.cmd` chạy trên máy, chỉ đọc);
- **Xem đám mây điểm 3D** (LAS, LAZ, COPC — hàng trăm triệu điểm, đọc từng phần trên máy) ngay trên bản đồ vệ tinh 3D cùng ảnh trực giao, bản vẽ CAD, ranh thửa; khung riêng: xoay / phóng như Metashape, đọc toạ độ, đo, nền vệ tinh;
- **Thống kê truy cập** (chỉ chủ ứng dụng, mở bằng `?thongke`): lượt xem theo ngày, quốc gia, thành phố —
  máy chủ Cloudflare Workers + D1 miễn phí, ẩn danh, không lưu IP (cách dựng: [cloudflare/HUONG_DAN.md](cloudflare/HUONG_DAN.md));
- **Công cụ trắc địa** (mục 📐): **hỏi từng bước** (phần trước, phần sau: DEM / bình đồ / point cloud / cos → thuật toán → vùng → thông số), **chạy mọi thuật toán để đối chiếu, kiểm tra độ hợp lý giữa hai bề mặt, báo cáo Word / PDF / Excel**, khối lượng đào / đắp từ DEM **hoặc từ điểm đo / đám mây điểm** (TXT, CSV, DAT, LAS — lưới tam giác như VolMining) theo vùng vẽ hoặc ranh thửa (mặt phẳng qua mép, cao trình cố định…),
  LAZ, PLY; **chuỗi nhiều lần đo** (cộng dồn CM / đầu – cuối FLSM); **mặt cắt tự động theo tuyến** (trắc dọc, mặt cắt ngang, khối lượng TT 34/2018, đối chiếu lưới ô);
  **kiểm tra độ chính xác DEM bằng điểm đo** (Điều 9 TT 07/2021); **so DEM với bình đồ** (chênh cao tại điểm ghi chú, đồng mức; khối lượng chênh); **bình đồ AutoCAD (DWG/DXF) → tập điểm XYZ / LAS** (điểm ghi chú độ cao, đồng mức Z = 0 gán lại theo nhãn và đường kề hoặc giữ 0 khi độ cao xung quanh hợp lý, chuẩn hoá đồng mức – điểm ghi chú, lấy điểm theo tỷ lệ, kiểm tra mật độ TT 68/2015); **khối lượng từ đám mây điểm theo thuật toán ApLAS** (LAS/LAZ/PLY, vùng bao Excel/DXF, nội suy lân cận tự nhiên, xuất Excel + DXF giống ApLAS; **✨ tự nhận vùng tính khối lượng** — vùng thay đổi giữa hai lần đo, khối nổi / hố lõm so với mặt nền, vùng chung — chọn sẵn và tính ngay; **kiểm tra thuật toán bằng hình mẫu** biết trước thể tích — cục gạch V = a·b·c, bán cầu, chỏm cầu, nón, khớp mặt cầu từ file như Cau2.las); **phân vùng đào / đắp theo cấp trên bản đồ** (diện tích, khối lượng từng cấp; đường đồng mức Δz / cos; lưới ô vuông cos ghi đào/đắp, TK, TN; bấm bản đồ xem cos tại điểm), so sánh phương pháp (đường đồng mức, lưới ô vuông),
  khối lượng thay đổi giữa 2 DEM (khác kinh tuyến trục, cỡ ô), sai số khối lượng theo σ<sub>h</sub> của DEM, thể trọng,
  hệ số nở rời; bài toán thuận / nghịch, giao hội góc, cạnh, nghịch (Tienstra), đo cao lượng giác, diện tích Gauss,
  khối lượng theo mặt cắt (TT 34/2018/TT-BCT) — mỗi kết quả kèm công thức và số thay vào (KaTeX);
- **Dò giá đất** (NQ 41/2026/NQ-HĐND, hiệu lực 01/01/2027, 78 xã phường): form tìm đoạn đường, tính giá thửa theo vị trí 30/60/90 m, so sánh tăng giảm 2027 với 2026 (NQ 12/2025); đoạn đường dò theo mạng đường OSM, tô màu theo giá;
  giá các đoạn gần thửa sau khi chuyển đổi; tra cứu theo xã / tên đường.

## Nguồn dữ liệu

| Dữ liệu | Nguồn |
|---|---|
| Nền hành chính (zoom ≤ 9) | Bản đồ hành chính Việt Nam tỷ lệ 1:1.000.000, Cục Đo đạc, Bản đồ và Thông tin địa lý Việt Nam (02/2025); ranh tỉnh theo NQ 202/2025/QH15; biên tập: đề tài NV25-44, Trường ĐH Mỏ - Địa chất (chủ nhiệm TS Trần Trung Anh, 10/2025) |
| Bản đồ đường phố | © OpenStreetMap contributors (ODbL) |
| Ảnh vệ tinh | Esri World Imagery (Esri, Maxar, Earthstar Geographics) |
| Địa hình nền 3D (ngoài DEM) | Terrain Tiles — Mapzen (Linux Foundation), Registry of Open Data on AWS; SRTM, GMTED2010 (U.S. Geological Survey), ETOPO1 (NOAA) |
| Phiên bản ảnh vệ tinh các năm | Esri World Imagery Wayback (Esri, Maxar, Earthstar Geographics, and the GIS User Community); ngày chụp, hãng ảnh, độ phân giải theo lớp siêu dữ liệu World Imagery Metadata của Esri |
| Ảnh vệ tinh Google | Google Maps Platform — Map Tiles API (2D Tiles); nguồn ảnh từng vùng hiện ở góc dưới trái bản đồ |
| Quy hoạch Hướng Hóa | Bản đồ điều chỉnh quy hoạch sử dụng đất đến năm 2030 huyện Hướng Hóa |
| Giá đất | Nghị quyết 41/2026/NQ-HĐND tỉnh Quảng Trị (hiệu lực 01/01/2027), sửa đổi Nghị quyết 12/2025/NQ-HĐND; đất nông nghiệp, khoáng sản và giá năm 2026 để so sánh theo NQ 12/2025 (đối chiếu bản quét gốc); hình đoạn đường dò theo mạng đường © OpenStreetMap contributors (Overpass API; một phần OSRM); vùng Hướng Hóa chia đoạn theo số tờ, số thửa (hình thửa VBDLIS, không nằm trong repo) |
| Hoạt động Strava (mục ẩn, chỉ chủ ứng dụng) | Strava — Strava API v3, dữ liệu của chính tài khoản đã kết nối (OAuth 2); chỉ hiển thị, không lưu (Strava API Agreement / API Policy) |
| Bảng màu mặc định MicroStation, ký hiệu DGN V7, tô vùng DGN | GDAL / OGR dgnlib (MIT, © 2000 Avenza Systems); DGN V8 ứng dụng tự giải mã |
| Bảng màu AutoCAD (ACI) cho bản vẽ DWG / DXF | Màu 1–249 theo bảng của thư viện ezdxf (MIT); xám 250–255 theo hộp chọn màu AutoCAD; luật màu theo Autodesk DXF Reference |
| Lộ trình nhập từ file | File GPX / KML của người dùng (vd *Export GPX* của Strava, GPSLogger) — chỉ đọc trên máy |
| Vị trí lượt truy cập (tab Thống kê) | Cloudflare — quốc gia, thành phố ước tính theo địa chỉ mạng (`request.cf`) |
| Xem đám mây điểm 3D | File của người dùng; đặc tả COPC 1.0 (Hobu, copc.io), ASPRS LAS; giải nén laz-perf (Hobu, Apache-2.0); Eye-Dome Lighting (Boucheny, 2009); nền Esri World Imagery |
| Công thức mục 📐 Trắc địa | Trần Trung Anh (2024), Chuyên đề 1 và 2 (phương pháp tính khối lượng, VolMining), ĐH Mỏ - Địa chất; Ghilani & Wolf, *Elementary Surveying* (Pearson); Porta & Thomas (2009), J. Surv. Eng. 135(4) — Tienstra; Trần Trung Anh (2024), ĐH Mỏ - Địa chất — khối lượng lưới ô vuông (VolMining); Thông tư 34/2018/TT-BCT — mặt cắt, thể trọng, hệ số nở rời; Thông tư 07/2021/TT-BTNMT (VBHN 104/2026) — sai số độ cao DEM; Yılmaz (2018) FIG Congress; Wen, Yao và cs. (2026) *Remote Sensing* 18(4):654. Hiển thị công thức: KaTeX 0.16.47 (MIT); lưới tam giác: Delaunator 5.1.0 (ISC); giải nén LAZ: laz-perf 0.0.7 (Apache-2.0) |
| Mật độ điểm ghi chú độ cao (🗺 Bình đồ) | Thông tư 68/2015/TT-BTNMT — ≥ 10 điểm / 1 dm² bản đồ, vùng bằng phẳng ≥ 25 điểm |
| Thuật toán khối lượng đám mây điểm (☁ Mây điểm) | ApLAS 2025 — TS. Trần Trung Anh, ĐH Mỏ - Địa chất (mã nguồn hàm tính khối lượng do chủ ứng dụng cung cấp, làm lại trong `docs/js/aplas.js`) |
| Tham số VN-2000 ⇄ WGS84 (7 tham số) | Quyết định số 05/2007/QĐ-BTNMT ngày 27/02/2007 của Bộ Tài nguyên và Môi trường: Về sử dụng hệ thống tham số tính chuyển giữa Hệ tọa độ quốc tế WGS-84 và Hệ tọa độ quốc gia VN-2000 (cũng là bộ EPSG:6960) |

Chi tiết: mục *Nguồn dữ liệu* trong [docs/HUONG_DAN.md](docs/HUONG_DAN.md).

## Hai phiên bản trong repo

| | WebGIS (`docs/`) | Streamlit (`app.py`) |
|---|---|---|
| Chạy ở | Trình duyệt, đăng bằng GitHub Pages | Máy chủ Python (Streamlit Cloud) |
| Mở nhanh, không "ngủ" | ✔ | ✘ |
| Lớp quy hoạch | Toàn bộ (PMTiles) | Trong bán kính quanh điểm |
| Kiểm thử | [`docs/tests.html`](docs/tests.html) | `pytest` |

Hai bản dùng **cùng thuật toán** và cho cùng kết quả (có test đối chiếu).

## Đăng WebGIS lên mạng

1. **Settings → Pages → Deploy from a branch → `main` / `/docs`** → Save.
2. **Actions → Build planning tiles → Run workflow** để tạo lớp quy hoạch
   `docs/data/quyhoach.pmtiles` (workflow tự chạy lại khi dữ liệu / thuật toán thay đổi).
   Nếu bước commit báo lỗi quyền: **Settings → Actions → General → Workflow permissions → Read and write**.

## Chạy bản Streamlit trên máy

```bash
pip install -r requirements.txt
streamlit run app.py
```

## Kiểm thử

```bash
pip install -r requirements.txt -r requirements-dev.txt
pytest
```

Test JS: mở `docs/tests.html` bằng trình duyệt — phải hiện "Tất cả … test đều đạt".

## Ghi chú cho người phát triển

Xem [CLAUDE.md](CLAUDE.md) — cấu trúc code, quy ước và các quy tắc khi sửa (dùng được cho cả
người và trợ lý AI).

## Tác giả

Trần Trường Sinh · 0917.750.555

Nguồn công thức: *Công tác tính chuyển toạ độ trong công nghệ máy bay không người lái có định vị tâm chụp
chính xác* — Trần Trung Anh, Quách Mạnh Tuấn (Hội nghị KH Quốc gia về Công nghệ Địa không gian).
