# Hướng dẫn sử dụng VN2000 ⇄ WGS84

Địa chỉ: **https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/** — mở được trên máy tính và điện thoại,
không cần cài đặt.

## 1. Bố cục màn hình

- **Kiểu xem:** mặc định là **▦ Bảng điều hành**: nền đen, điểm nhấn xanh lục.
  - **Thanh trên:** tên ứng dụng, các mục (Bản đồ, Chuyển đổi, Kết quả, Giá đất…), ngày giờ; màn hình rộng có thêm ô báo ngày áp
    dụng giá đất NQ 41/2026. Không đủ chỗ thì vuốt ngang hoặc lăn chuột trên thanh. Trên điện thoại các mục nằm ở **đáy màn hình**.
  - **Bên phải:** bảng của mục đang mở (điện thoại: nửa dưới màn hình). Bấm **✕** để đóng cho bản đồ rộng hết.
  - **Bấm vào một thửa đất** thì dải thông tin của thửa hiện ở **dưới bản đồ**; chưa bấm thửa nào thì không có dải này. Dải chia thành:
    - *Thửa đất:* diện tích, loại đất, chu vi, quy hoạch tại chỗ bấm.
    - *Chủ sử dụng:* tên chủ, địa chỉ, hồ sơ trong Trợ lý, thông tin còn thiếu.
    - *Giấy chứng nhận:* số phát hành, số vào sổ, tờ / thửa, diện tích, mục đích theo GCN (lấy từ Excel nhóm 1 đã nhập).
    - *Giá đất ở gần nhất:* đoạn đường gần tâm thửa nhất trong 500 m, giá VT1 – VT4; bấm *Xem đoạn đường* hoặc *Tính giá thửa*.
      Đường gần nhất chưa chắc là đường thửa tiếp giáp; vị trí do cơ quan có thẩm quyền xác định.
    - *Tâm thửa:* toạ độ VN-2000 và WGS84.
    - Nút **Đầy đủ** mở mọi thông tin ở bảng bên cạnh; **Chỉ đường**, **Chia sẻ**; **✕** hoặc bấm chỗ trống trên bản đồ để đóng.
      Điện thoại: vuốt ngang để xem các ô tiếp theo.
    - Bấm vào **thửa vừa chuyển đổi** (vùng xanh) thì dải hiện diện tích, chiều dài cạnh, giá đất gần và tâm của thửa đó.
  - **Mục Kết quả** cũng nằm ở dải dưới, bảng bên phải tự đóng cho bản đồ rộng ra. Các ô gồm: bảng toạ độ; **Nối điểm**, *Chiều dài
    cạnh*, *Khoảng cách theo tuyến*, *Theo view*, *Fence*, *Modify element*; diện tích và khoảng cách; điểm nằm trong thửa, xã, tỉnh nào
    (**chỉ tính các điểm trong khung bản đồ đang xem**, kéo / phóng bản đồ là đổi theo);
    giá đất quanh thửa. Nút Sao chép, CSV, KML, DXF, DGN, My Maps ở đầu dải. Bấm lại **Kết quả** hoặc **✕** để đóng dải. Đang xem
    Kết quả mà bấm vào một thửa thì dải hiện thông tin thửa đó, đóng thửa thì trở lại Kết quả.
  - Bấm **🎨** ở đầu bảng → *Kiểu xem* để đổi sang **⬡ Vòng lục giác** (một nút lục giác trên bản đồ, chạm để toả ra các mục) hoặc
    **▥ Thanh biểu tượng (kiểu cũ)**. Mỗi kiểu nhớ riêng màu, độ trong và cách sắp xếp; bấm lại kiểu đang dùng thì kiểu đó về
    mặc định.
- **Thanh biểu tượng** (khi chọn kiểu này): cạnh trái màn hình (điện thoại: **dải dưới đáy màn hình**, vuốt ngang để thấy hết) là các
  biểu tượng của từng mục — **🗺️ Bản đồ** (nền, quy hoạch, giá đất, độ đậm, chú giải), **🧭 Chuyển đổi** (kinh tuyến
  trục + nhập toạ độ), **📋 Kết quả** (bảng điểm, diện tích, xuất file; số đỏ = số điểm), **💰 Giá đất**, **🔺 Mốc**,
  **👣 Lộ trình**, **✏️ Vẽ hình**, **📐 Trắc địa** (khối lượng đào đắp từ DEM, bài toán trắc địa — mục 14),
  **📂 Lớp file** (số đỏ = số lớp đang mở) và **❓ Hướng dẫn**. Bấm một biểu tượng →
  bảng điều khiển chỉ hiện mục đó; **bấm lại biểu tượng đang sáng** (hoặc **✕** ở đầu bảng) → đóng bảng cho bản đồ rộng
  hết màn hình. Bấm **Chuyển đổi** xong ứng dụng tự mở mục **Kết quả**; kéo thả file vào bản đồ thì mở mục **Lớp file**.
  Ứng dụng nhớ mục đang mở cho lần sau.
- **Máy tính:** bảng điều khiển nằm giữa thanh biểu tượng và bản đồ. **Kéo thanh dọc** giữa bảng và bản đồ để nới / thu
  bảng (bấm đúp thanh để về mặc định; dùng được cả phím ← →). **Cỡ chữ trong bảng tự nhỏ / to theo độ rộng bảng**; muốn cỡ chữ
  cố định thì bấm 🎨 rồi bỏ ô *Cỡ chữ theo độ rộng bảng*. Nút A− / A+ vẫn chỉnh thêm được.
- **Điện thoại:** bản đồ ở trên, bảng điều khiển bên dưới; **kéo thanh ngang** dưới bản đồ để đổi chiều cao
  bản đồ.
- **Cỡ chữ:** nút **A−** / **A+** ở đầu bảng điều khiển (90 % – 175 %) phóng to chữ trong bảng điều khiển, ô thông
  tin, chú giải và nhãn trên bản đồ. Lựa chọn được nhớ cho lần sau.
- **Giao diện và độ trong của bảng (🎨 ở đầu bảng điều khiển):**
  - Chọn **Tự động** (theo cài đặt sáng / tối của máy), **☀️ Sáng** (dễ đọc ngoài nắng), **🌙 Tối** **🛰️ HUD** (nền đen
    xanh, nét cyan kiểu bảng điều khiển) **⬡ Đơn sắc** (xám than, nét trắng) hoặc **▦ Điều hành** (đen, xanh lục).
  - **Độ trong của bảng** 0 – 100 %: kéo sang phải thì bản đồ hiện ra phía sau bảng, 0 % là nền đặc như cũ. Dùng được với
    mọi giao diện. Nếu nền đang là bản đồ đường, ứng dụng tự chuyển sang **Vệ tinh** (đổi lại ở mục 🗺️ Bản đồ).
  - *Chỉ xuất điểm trong khung bản đồ* và *Nối điểm theo view* chỉ tính phần bản đồ **không bị bảng che**.
- **Tự sắp xếp màn hình (kéo dấu ⠿):** mỗi người đặt các phần ở chỗ mình thuận tay, ứng dụng tự nhớ.
  - **Bảng điều khiển:** kéo ⠿ ở đầu bảng (máy tính: kéo cả dòng tiêu đề) → bảng thành khung nổi, thả ở đâu nằm ở đó, gần
    mép hoặc góc thì tự hút vào. Kéo **góc bảng** (dấu góc vuông) để đổi rộng, cao. Phần bản đồ không bị bảng che được tính
    lại nên các thanh, nút và tâm bản đồ không nằm khuất dưới bảng.
  - **Thanh biểu tượng:** kéo ⠿ ở đầu thanh sang cạnh trái, phải, trên hoặc dưới màn hình.
  - **⬡ Menu vòng lục giác:** chọn ở 🎨 → *Kiểu xem*. Muốn dùng menu này với màu khác thì chọn màu ở 🎨, hoặc bấm
    *Thanh biểu tượng → ⬡ Vòng lục giác*. Các mục thu lại thành **một nút lục giác** trên bản
    đồ: chạm để toả ra các mục, chạm một mục để mở, chạm ra ngoài (hoặc Esc) để thu lại.
    - **Phóng to, thu nhỏ:** nút **− / +** dưới lục giác, **hai ngón tay** trên điện thoại, **Ctrl + lăn chuột** trên máy tính
      (60 % – 200 %, tối đa theo bề rộng màn hình). Phóng to quá chiều cao màn hình thì lăn chuột, vuốt hoặc bấm ▲ ▼ để xem tiếp.
    - **Dời chỗ:** kéo lục giác. Đặt ở nửa trái thì các mục toả sang phải, đặt ở nửa phải thì toả sang trái.
  - **Thanh tìm thửa, thanh vẽ hình / Modify element / đặt ghim / chọn mốc, thanh ghi lộ trình, cột nút bản đồ:** kéo ⠿ tới
    chỗ muốn đặt.
  - **Thu gọn thanh tìm thửa:** bấm **▴** ở cuối thanh, thanh còn một nút **🔎 Tìm thửa**; bấm nút đó để mở lại. Đang lọc thì
    nút ghi luôn điều kiện (vd *Tờ 7 · Thửa 12*) để biết bản đồ chưa hiện hết thửa. Màu thanh theo giao diện đang chọn. Kéo bảng rộng
    hay hẹp thì thanh tìm và cỡ chữ trong thanh **giãn, co theo phần bản đồ còn lại**; quá hẹp thì tự xếp thành hai hàng.
  - **Bấm đúp ⠿** → riêng phần đó về chỗ cũ. Bấm **🎨** để chọn nhanh góc đặt bảng, cạnh đặt thanh biểu tượng, và
    **↺ Khôi phục bố cục mặc định** để đưa tất cả về như ban đầu (không đổi màu giao diện, không mất dữ liệu).
  - Màn hình lớn và điện thoại (rộng ≤ 820 px) nhớ bố cục riêng.
- **Bản đồ không bị che:** mọi thông tin đều nằm ở **bảng điều khiển**, trên bản đồ chỉ còn các nút nhỏ:
  - **📌 Thông tin** — bấm vào thửa đất, điểm, đoạn đường giá đất, vùng quy hoạch, đối tượng của lớp từ file, ảnh 📷…
    thì ô thông tin hiện ở **đầu bảng điều khiển** (mục nào cũng thấy; máy tính: luôn dính ở trên dù đang cuộn xuống
    dưới); trên bản đồ chỉ có **vòng đỏ nhấp nháy** đánh dấu chỗ đang xem. **⌖** đưa bản đồ về chỗ đó, **✕** đóng; bấm
    chỗ trống trên bản đồ cũng đóng. Bảng đang đóng mà bấm vào một thửa / điểm thì bảng **tự mở ra** và hiện thông tin.
  - **📍 Vị trí của tôi** cũng hiện ở đầu bảng điều khiển.

Lần đầu mở trang, ứng dụng tự chạy một **ví dụ** (4 góc một thửa đất ở Hướng Hóa) để bạn thấy ngay kết quả.

## 2. Chọn kinh tuyến trục

Đây là bước quan trọng nhất — sai kinh tuyến trục thì điểm lệch hàng trăm mét đến hàng km.

- **Tỉnh / thành phố:** chọn tỉnh, ô kinh tuyến tự điền (Quảng Trị là **106,25°**).
- **Kinh tuyến (°):** hoặc gõ tay, từ 102° đến 110°, bước 0,25°.

> Danh sách dùng **63 tỉnh cũ** (trước 01/07/2025). Nếu thửa đất thuộc tỉnh mới sau sáp nhập, hãy chọn
> theo **tỉnh cũ** nơi có thửa đất — kinh tuyến trục gắn với vị trí, không đổi theo tên tỉnh.

## 3. Chọn chiều chuyển đổi

- **VN2000 → WGS84:** từ toạ độ trên sổ đỏ / bản vẽ sang toạ độ GPS (Google Maps, Google Earth).
- **WGS84 → VN2000:** từ toạ độ GPS sang toạ độ VN-2000.

## 4. Nhập toạ độ

Gõ, dán, hoặc bấm **Mở file TXT/CSV**. Mỗi dòng là một điểm.

### Chiều VN2000 → WGS84

Quy ước: **X là hướng Bắc** (số 7 chữ số, vd 1842173), **Y là hướng Đông** (số quanh 500000, vd 546243).

| Dạng | Ví dụ |
|---|---|
| Tên X Y H | `1 1842173.70 546243.50 10` |
| Tên X Y | `1 1842173.70 546243.50` — tên có chữ cũng được: `6A 1904907.32 570103.33` |
| X Y H | `1842173.70 546243.50 10` |
| X Y | `1842173.70 546243.50` |
| Hai dòng X= / Y= | `X=1842173.70` rồi xuống dòng `Y=546243.50` (nhập ngược sẽ tự đảo) |
| Mã N / E | `N01842173 E00546243` (cùng dòng hoặc hai dòng) |
| Ba dòng riêng | dòng 1 là X, dòng 2 là Y, dòng 3 là H |

- Các số cách nhau bằng **dấu cách, tab hoặc dấu phẩy**; dấu thập phân là **dấu chấm**.
- Không có H thì H = 0. Ghi chú sau toạ độ và ký tự `>` `#` đầu tên điểm được tự bỏ qua.
- Điểm ngoài phạm vi Việt Nam bị loại và báo lỗi (X 500 000 – 2 650 000; Y 330 000 – 670 000;
  H −1000 – 3200).

### Chiều WGS84 → VN2000

| Dạng | Ví dụ |
|---|---|
| Vĩ độ Kinh độ | `16.65562529 106.68535922` |
| Vĩ độ Kinh độ H | `16.65562529 106.68535922 -3.6` |
| Tên Vĩ độ Kinh độ [H] | `M1 16.65562529 106.68535922` |
| Độ-phút-giây (như ô tìm kiếm Google Maps) | `16°43'18.2"N 106°46'00.1"E` |
| Độ-phút-giây có tên, độ cao | `M1 16°43'18,2" N, 106°46'00,1" E 12.5` |
| Độ + phút thập phân / độ thập phân có ° | `16°43.303'N 106°46.0017'E` · `16.721722°N 106.766694°E` |

**Vĩ độ** (khoảng 8–23) ghi **trước**, **kinh độ** (khoảng 102–110) ghi **sau**. Ngăn cách bằng dấu
cách, dấu phẩy hoặc dấu chấm phẩy — dán thẳng toạ độ copy từ Google Maps là được.
Dạng **độ-phút-giây**: chữ bán cầu N/E (hoặc B = Bắc, Đ = Đông) ghi trước hoặc sau số đều được — có chữ thì thứ tự
vĩ/kinh không quan trọng; dùng ' ′ cho phút, " ″ hoặc '' cho giây; số lẻ dấu chấm hay dấu phẩy. Lỡ dán toạ độ
độ-phút-giây khi đang ở chiều VN2000 → WGS84, ứng dụng tự chuyển sang chiều WGS84 → VN2000.

### Các nút

- **Ví dụ:** điền dữ liệu mẫu. **Xoá:** xoá ô nhập và kết quả. **Chuyển đổi:** thực hiện.
- **Nhận dạng toạ độ từ ảnh:** chọn một hoặc nhiều ảnh **có in toạ độ** — ảnh chụp màn hình máy RTK / GNSS, bộ điều
  khiển drone (DJI…), sổ đo, bảng toạ độ. Ứng dụng nhận dạng chữ trong ảnh (OCR) rồi tìm các cặp **Vĩ độ – Kinh độ**
  (số thập phân hoặc độ-phút-giây, có N/E) hoặc **X – Y VN-2000** (X 7 chữ số, Y 6 chữ số; nhận cả kiểu 1.842.173,70),
  kèm **độ cao** nếu là số có chữ "m" đứng sau (vd *Ellipsoidal Height 676.421m*). Hộp thoại hiện ảnh với khung màu
  quanh các số nhận được và danh sách `Tên toạ-độ độ-cao` — **kiểm tra, sửa nếu nhận sai**, rồi bấm *Đưa vào khung
  chuyển đổi*: ứng dụng chọn đúng chiều và chuyển đổi bằng thuật toán của ứng dụng. Nhận dạng bằng **Tesseract.js**
  (Apache-2.0, tải từ CDN lần đầu); ảnh chỉ xử lý trên máy. Mẹo: chụp thẳng, rõ nét, tránh loá; màn hình chữ trắng
  trên nền màu cũng đọc được. Độ cao từ máy GNSS là **độ cao elipxoit WGS84** — đúng loại H mà thuật toán dùng.
- Dòng sai hiện trong **khung vàng** kèm lý do; các dòng đúng vẫn được chuyển đổi.

## 5. Đọc và xuất kết quả

Bảng **Kết quả** có đủ hai hệ cho mỗi điểm: Tên, X, Y, Vĩ độ, Kinh độ, H.

- **Bấm vào một dòng:** bản đồ bay tới điểm đó và hiện toạ độ, kèm tuỳ chọn **vẽ vòng tròn bán kính**
  (xem mục 7).
- **Sao chép:** chép kết quả dạng chữ (mỗi điểm một dòng) để dán vào Zalo, Excel…
- **CSV:** file mở bằng Excel, đủ hai hệ, không lỗi font tiếng Việt.
- **KML:** mở bằng Google Earth.
- **DXF:** mở bằng AutoCAD / phần mềm CAD. Mỗi điểm là **dấu +** (lớp `POINTS`, đỏ) và **tên điểm**
  (lớp `TEXT`, xanh lá). Trong CAD: **X = hướng Đông, Y = hướng Bắc**.
- **DGN:** MicroStation V8, ghi vào **bản sao file seed** (.dgn) của bạn — giữ nguyên level, font, bảng màu, đơn vị,
  gốc toạ độ của seed. Lần đầu bấm chọn file seed (lưu trên máy, lần sau không phải chọn lại). Tuỳ chọn: dấu + (như DXF)
  hoặc chấm đậm, tên điểm (cỡ chữ), nối ranh thửa theo thứ tự tên điểm, chiều dài cạnh (tính trên mặt phẳng VN-2000,
  chữ xoay theo cạnh); mỗi mục chọn level riêng. Toạ độ lấy đúng như bảng. Level có dữ liệu mà seed đang tắt trong view
  được bật lên để mở file là thấy ngay.
- **My Maps:** đưa điểm và ranh thửa lên **Google My Maps** để có **đường liên kết** gửi Zalo / email (người nhận mở
  bằng Google Maps, bấm điểm thấy X, Y, H VN-2000, vĩ độ, kinh độ; bấm ranh thấy diện tích, chu vi). Google không có API
  cho My Maps nên ứng dụng không tự tạo bản đồ được — hộp *Đưa lên Google My Maps* làm 3 bước:
  1. đặt tên, tick *Kèm ranh thửa* (nối theo thứ tự tên điểm, như trên bản đồ), bấm **⬇ Tải file KML cho My Maps**;
  2. bấm **↗ Mở Google My Maps** (thẻ mới, cần đăng nhập Google);
  3. trong My Maps: **＋ Tạo bản đồ mới** → ở lớp đầu tiên bấm **Nhập** → chọn file vừa tải → đặt tên bản đồ → **Chia sẻ**
     → bật *Bất kỳ ai có đường liên kết đều có thể xem* → **Sao chép đường liên kết**.

  Dán liên kết vào ô cuối hộp để **Sao chép / Chia sẻ / Mở** lại ngay trong ứng dụng (nhớ liên kết gần nhất trên máy).
  Google không cho tạo bản đồ My Maps trên điện thoại: trên điện thoại vẫn tải được file KML, làm bước 2–3 trên máy tính.
- Tick **Chỉ xuất điểm trong khung bản đồ**: các nút trên chỉ xuất các điểm đang nằm trong khung bản đồ đang xem.

## 6. Thửa đất: nối điểm, cạnh, diện tích

- **Nối điểm:** vẽ ranh thửa màu xanh. Thứ tự nối **theo số trong tên điểm** (1 → 2 → 3 … → 1), không
  theo thứ tự dòng nhập — hãy đặt tên các góc theo thứ tự đi vòng quanh thửa.
- **Chọn phạm vi nối** (hàng nút dưới ô *Nối điểm*; bấm là tự bật Nối điểm):
  - **Tất cả:** mọi điểm trong bảng Kết quả.
  - **Theo view:** chỉ nối các điểm đang nằm trong khung bản đồ. Kéo, phóng bản đồ thì tự nối lại; tick **Giữ ranh khi kéo bản đồ** để
    giữ nguyên ranh vừa nối.
  - **▭ Fence:** bấm hai góc trên bản đồ, các điểm trong khung chữ nhật được nối. **⬠ Fence đa giác:** bấm từng đỉnh, bấm đúp để kết thúc.
- **Thứ tự nối:** *Theo tên điểm* (mặc định) hoặc *Điểm gần nhất* — ứng dụng tự tìm vòng nối ngắn, không cắt nhau, dùng khi tên điểm
  không theo thứ tự đi vòng (tối đa 500 điểm). Bỏ tick **Khép kín** để nối thành đường hở. Khi nối theo view, fence hoặc điểm gần nhất,
  hai điểm đo cách nhau ≤ 5 cm chỉ lấy một. Ranh tự cắt thì ứng dụng cảnh báo vì diện tích khi đó không đúng.
- **✎ Modify element:** sửa ranh vừa nối ngay trên bản đồ:
  - kéo một đỉnh sang chỗ khác: tự bắt vào **điểm đo** (✛) hoặc **góc thửa** của hình thửa đang hiện (◻) trong 12 điểm ảnh;
  - **🔍 Kính lúp:** khi kéo đỉnh hoặc rê chuột sát điểm đo, kính phóng to 5 lần chỗ đang trỏ, khoanh vàng điểm sẽ bắt, kèm tên và
    khoảng cách. Vòng đứt nét là tầm bắt. Nếu có **nhiều điểm sát nhau**, thả tay ra kính vẫn ở lại cho chọn đúng điểm hoặc *Đặt tự do*.
    Tắt / bật ô *Kính lúp*, *Bắt góc thửa* ngay trên thanh Modify element;
  - kéo chấm nhỏ giữa cạnh để thêm đỉnh; chạm một điểm đo chưa nối để đưa nó vào ranh;
  - bấm đúp vào đỉnh, hoặc chọn đỉnh rồi bấm **🗑 Bỏ đỉnh** (phím Delete), để bỏ;
  - **↶ Hoàn tác** (Ctrl+Z), **Huỷ** (Esc), **✓ Xong** (Enter).

  Chỉ ranh nối thay đổi, **toạ độ điểm đo trong bảng giữ nguyên**. Đỉnh đặt ngoài điểm đo là đỉnh tự do (M1, M2…). Diện tích, chiều dài
  cạnh, khoảng cách theo tuyến, file DGN và My Maps theo ranh đã sửa. **Lưu thành hình vẽ** đưa ranh sang mục ✏️ Vẽ hình để giữ lại, xuất
  KML / DXF / DGN. Chuyển đổi bộ toạ độ mới thì ranh đã sửa bị bỏ.
- **Chiều dài cạnh:** hiện độ dài từng cạnh (m) trên bản đồ.
- **Khoảng cách theo tuyến:** chọn *Từ điểm* và *đến điểm* → cộng các cạnh nối tiếp giữa hai điểm theo thứ tự tên điểm. Ví dụ 1 đến 10 =
  cạnh 1–2 + 2–3 + … + 9–10, không phải đường thẳng 1–10 và không tính cạnh khép vòng 10–1. Tuyến đang đo tô cam trên bản đồ; bên dưới có
  bảng từng cạnh, cộng dồn, chiều dài trên mặt phẳng VN-2000 và đường chim bay để so sánh. Đây là khoảng cách ngang, không tính chênh cao.
- Từ 3 điểm trở lên, ứng dụng hiện:
  - **Diện tích VN-2000** — tính trên mặt phẳng chiếu, giống hồ sơ địa chính;
  - **Diện tích WGS84** — tính trên mặt elipxoit;
  - **Chu vi.**

  Hai diện tích thường chênh 0,01–0,05% do phép chiếu — bình thường, không phải lỗi.

## 7. Bản đồ

- **Bản đồ / Vệ tinh / Google** (khung *Lớp bản đồ* trong bảng điều khiển): đổi nền. *Vệ tinh* là ảnh **Esri**; **Google** là ảnh vệ tinh
  **Google** (lấy chính thức qua Google Maps Platform — Map Tiles API, ảnh như trên Google Maps; ở nhiều nơi mới và nét
  hơn Esri). Khi dùng Google, góc dưới trái bản đồ ghi **Google Maps** và nguồn ảnh của vùng đang xem (vd *Ảnh ©2026
  Airbus, Maxar Technologies*) — bấm vào để xem đủ. Chỗ Google chưa có ảnh vẫn thấy ảnh Esri bên dưới. Ảnh Google có
  hạn mức miễn phí mỗi ngày: hết hạn mức thì ứng dụng báo và tự chuyển về ảnh Esri (hôm sau dùng lại được). Nút
  *Google* chỉ hiện khi chủ ứng dụng đã cài khoá Google. Ở vùng nông thôn, ảnh zoom sâu có thể hơi mờ.
- **📅 Phiên bản ảnh vệ tinh (Esri Wayback)** — khi chọn nền *Vệ tinh*, dưới nút nền có ô **Phiên bản ảnh**: xem lại ảnh
  Esri của các năm trước (kho *Esri World Imagery Wayback*, ~200 lần cập nhật từ 2014). Ứng dụng tự dò **các phiên bản có
  ảnh khác nhau tại tâm bản đồ** (thường 5–15 bản) và ghi **ngày chụp** từng bản; **◀ Cũ hơn / Mới hơn ▶** để lật qua các
  năm (so biến động, tìm ảnh ít mây, rõ hơn), **↻** dò lại khi đã kéo bản đồ sang chỗ khác. Dòng dưới ô chọn ghi ảnh tại
  tâm bản đồ: **ngày chụp**, hãng ảnh (vd *Vantor*, *Maxar*), vệ tinh (vd *WorldView-2*, *Legion-3*), **độ phân giải**
  và **độ chính xác vị trí** (thường ~5 m — ảnh chỉ để tham khảo, không thay số liệu đo); góc dưới trái bản đồ cũng ghi
  ngày chụp (bấm vào để mở ô chọn). Chọn *Mới nhất* để về ảnh Esri hiện hành. Ứng dụng nhớ phiên bản đã chọn.
- **◎ Định vị vị trí của tôi** (nút dưới nút la bàn, góc trên bên phải): như Google Maps — chấm xanh là vị trí
  thiết bị, vòng mờ là phạm vi sai số, mũi nhọn là hướng đang nhìn (điện thoại). Bấm lần 1: bay tới vị trí và
  bám theo khi di chuyển; kéo bản đồ thì thôi bám (bấm lại để bám tiếp); bấm khi đang bám để tắt. Ô **📍 Vị trí
  của tôi** hiện toạ độ WGS84, toạ độ **VN-2000** theo kinh tuyến trục đang chọn và độ chính xác (±m); nút
  *Sao chép* để dán vào Zalo, Excel… Lần đầu trình duyệt hỏi quyền **Vị trí** — chọn *Cho phép*. Toạ độ lấy từ
  GPS / Wi-Fi của thiết bị (điện thoại ngoài trời thường ±3–10 m, máy tính có thể sai hàng trăm mét) — **chỉ để
  tham khảo, không thay đo đạc địa chính**.
- **📷 Chụp ảnh có toạ độ** (nút máy ảnh dưới nút định vị, hoặc nút *Chụp ảnh* trong ô *Vị trí của tôi*): trên
  điện thoại mở camera; trên máy tính chọn ảnh có sẵn. Ảnh được in thêm **toạ độ WGS84 (±m), toạ độ VN-2000** theo
  kinh tuyến trục đang chọn, **tỉnh / thành phố**, **ngày giờ** và **ghi chú** (gõ trong hộp thoại, vd "Thửa 125, tờ 45"; ô một dòng,
  gõ nhiều thì tự cao thêm). Nút **Lưu ảnh** luôn hiện ở đáy hộp.
  Vị trí lấy từ **GPS ghi trong ảnh** nếu có, nếu không thì **vị trí thiết bị lúc chụp**; ảnh cũ không có GPS thì không
  gán vị trí hiện tại. **Lưu ảnh** (JPEG kèm toạ độ GPS trong EXIF — Google Photos, Google Earth, QGIS đọc được) hoặc
  **Chia sẻ…** (điện thoại: gửi thẳng qua Zalo…). Ảnh đã lưu hiện biểu tượng 📷 trên bản đồ, bấm để xem. Ảnh chỉ xử lý
  trên máy, không tải lên mạng; toạ độ GPS điện thoại chỉ để tham khảo.
- **🛣 Trục đường gần nhất & giá đất tham khảo**: ô *Vị trí của tôi* và dải chữ trên ảnh chụp có toạ độ có thêm đoạn
  đường gần nhất trong **Bảng giá đất** — tính theo khoảng cách từ toạ độ tới **tuyến đường đã dò** của từng đoạn
  (bỏ các đoạn chỉ nối thẳng 2 điểm), bán kính 500 m — khoảng cách, **giá đất ở VT1–VT4** và **nguồn**: Nghị quyết
  41/2026/NQ-HĐND của HĐND tỉnh Quảng Trị (áp dụng từ 01/01/2027). Trong ô, bấm dòng 🛣 để xem đoạn đường và VT2–VT4; nội dung
  *Sao chép* / *Chia sẻ* cũng kèm các dòng này. Đường gần nhất chưa chắc là đường thửa đất tiếp giáp; vị trí VT1–VT4 của
  thửa do cơ quan có thẩm quyền xác định — **chỉ để tham khảo**.
- **🗺 Lớp bản đồ** (khung trong bảng điều khiển): bấm đầu khung để thu gọn / mở cả nhóm *Bản đồ – Vệ tinh*,
  *Quy hoạch*, *Giá đất*, *Thửa đất*, *Độ đậm lớp phủ* và chú giải. Ứng dụng nhớ lựa chọn; trên điện thoại mặc định thu gọn.
- **Độ đậm lớp phủ** (thanh trượt dưới nút *Giá đất*): giảm độ đậm của lớp **quy hoạch** và **giá đất** để
  nhìn thấy ảnh vệ tinh / bản đồ bên dưới (0 % = trong suốt, 100 % = mặc định). Khi bật *Vệ tinh* mà chỉ thấy
  màu quy hoạch, hãy kéo thanh này xuống khoảng 30–50 % hoặc tắt nút *Quy hoạch*.
- **Đảo, quần đảo luôn được ghi chú** ở mọi mức zoom: QĐ. Hoàng Sa (TP. Đà Nẵng), QĐ. Trường Sa (Khánh Hòa),
  Đ. Bạch Long Vĩ (TP. Hải Phòng — điểm chủ quyền quan trọng ở Vịnh Bắc Bộ), Đ. Phú Quốc (An Giang — quan trọng
  ở vùng biển Tây Nam), QĐ. Thổ Chu (An Giang), QĐ. Côn Sơn (TP. Hồ Chí Minh), Đ. Phú Quý (Lâm Đồng),
  Đ. Lý Sơn (Quảng Ngãi), Đ. Cồn Cỏ (Quảng Trị). Đưa chuột vào tên đảo để xem ý nghĩa.
- **Nền hành chính khi thu nhỏ:** từ mức zoom 9 trở xuống, bản đồ chuyển sang **nền hành chính Việt Nam**
  (34 tỉnh, thành phố mới; biên giới quốc gia; **QĐ. Hoàng Sa** và **QĐ. Trường Sa** tô đỏ). Phóng to qua
  mức 9–10, nền tự chuyển dần về Bản đồ / Vệ tinh. Nguồn: xem mục *Nguồn dữ liệu*.
- **Tỉnh của điểm:** sau khi chuyển đổi, dưới chữ *Kết quả* ghi điểm thuộc **tỉnh / thành phố nào (34 tỉnh
  mới)**, và tỉnh đó được tô hồng trên nền hành chính. Ranh tỉnh lấy từ bản đồ tỷ lệ 1:1.000.000 nên điểm
  **sát ranh tỉnh** (trong vài trăm mét) có thể bị xếp nhầm tỉnh. **Kinh tuyến trục vẫn chọn theo tỉnh cũ**
  (mục 2) — tỉnh mới có thể gồm nhiều tỉnh cũ khác kinh tuyến trục.
- **Bấm vào dấu + của điểm:** hiện toạ độ hai hệ (ở ô *📌 Thông tin* đầu bảng điều khiển).
- **Vòng tròn bán kính:** trong ô thông tin của điểm (bấm dấu + hoặc dòng trong bảng kết quả), gõ bán kính
  (mét, nhận cả dấu phẩy như `25,5`) vào ô **Vòng tròn bán kính** rồi bấm **Vẽ**.
  - Bản đồ vẽ vòng tròn nét đứt màu hồng, **tâm tại điểm đó**, ghi `R = … m` ở mép trên, và tự phóng /
    thu để thấy trọn vòng tròn.
  - Vẽ được nhiều vòng tròn, ở nhiều điểm, nhiều bán kính khác nhau. Bán kính dùng lần trước được nhớ sẵn.
  - Danh sách vòng tròn (kèm diện tích ≈ πR²) nằm dưới bảng kết quả; bấm **Xoá** từng cái hoặc **Xoá tất cả**.
  - Vòng tròn tính trên mặt elipxoit WGS84: mọi điểm trên vòng cách tâm đúng R mét.
- Phóng to / thu nhỏ bằng con lăn chuột hoặc chụm hai ngón tay; nút la bàn đưa bản đồ về hướng Bắc.
- Góc dưới trái có **thước tỉ lệ**.

### Liên kết MicroStation V8i

Nối xong thì **bản vẽ đang mở trong MicroStation hiện nguyên lên bản đồ**. Bấm chuột vào bản vẽ → ứng dụng hiện ngay **toạ độ điểm** và **thửa đất chứa điểm đó** (tờ, thửa, chủ, loại đất, diện tích, GCN, giá đất gần nhất).

1. Ở máy có MicroStation: mục **Bản đồ → Liên kết MicroStation → ⬇ Tải chương trình liên kết**, để file ở đâu cũng được, **bấm đúp để chạy**. Windows hỏi thì chọn *More info → Run anyway* (file chữ, mở bằng Notepad xem được). Không cần cài đặt.
2. Mở bản vẽ, rồi bật **Liên kết MicroStation** trong ứng dụng. Chrome hỏi quyền truy cập thiết bị / ứng dụng trên mạng cục bộ thì chọn **Cho phép**. Dòng chữ xanh *Đã nối: tên bản vẽ* là được.
3. Bấm chuột trái vào bản vẽ. Bắt dính (snap) điểm nào thì lấy đúng toạ độ điểm đó. Lệnh nào không nhận điểm (xem, thu phóng…) thì toạ độ giữ nguyên.

- **Bản vẽ trên bản đồ:** đủ level, màu, kiểu nét, vùng tô, chữ; trùng vị trí vì dùng đúng toạ độ VN-2000 của bản vẽ. Mỗi lần MicroStation ghi bản vẽ xuống file, bản đồ vẽ lại sau khoảng 3 giây (chưa thấy đổi thì lưu bản vẽ: Ctrl+S). Mở bản vẽ khác thì tự đổi theo. **Phóng tới**, **Bật / tắt level** ở ngay dưới tên bản vẽ; không cần thì bỏ tích *Hiện bản vẽ đang mở lên bản đồ*.
- **File tham chiếu** (reference) đang bật, đặt đúng toạ độ gốc cũng hiện; file đặt lệch, xoay hay đổi tỉ lệ thì chỉ ghi tên và lý do. Chưa vẽ được: đường kích thước, ký hiệu riêng (shared cell), ảnh tham chiếu. Bản vẽ nhiều model: lấy model đầu tiên.
- Bấm trúng đường, vùng, chữ nào trong bản vẽ thì ghi thêm **chiều dài, diện tích, nội dung chữ, level** của đối tượng đó.
- Dải thông tin thửa ghi **Điểm vừa bấm** (đúng chỗ bấm) và khoảng cách tới tâm thửa; bấm thửa trên bản đồ thì vẫn ghi tâm thửa.
- **⧉ Cửa sổ nổi** (Chrome, Edge): cửa sổ nhỏ luôn nằm trên MicroStation, khỏi chuyển qua lại.
- **Kinh tuyến trục bản vẽ:** mặc định theo ứng dụng; bản vẽ dùng kinh tuyến khác thì chọn ở đây. Chọn sai là lệch thửa.
- Thửa lấy từ **hình thửa đã nạp trên máy** (Bản đồ → Thửa đất → 📂); chưa nạp thì chỉ có toạ độ. Bản vẽ toạ độ giả định: chỉ hiện toạ độ, không tra được thửa.
- Mở hai MicroStation cùng lúc: chương trình chỉ nối với một, thường là cửa sổ mở trước — xem tên bản vẽ ở dòng *Đã nối*.
- Chương trình chỉ **đọc** điểm bấm và file bản vẽ, không sửa bản vẽ; chỉ trả lời trang của ứng dụng trên chính máy này, không gửi lên mạng. Đóng cửa sổ của nó là ngắt liên kết.

## 8. Lớp quy hoạch Hướng Hóa

Lớp lấy từ **Bản đồ điều chỉnh quy hoạch sử dụng đất đến năm 2030 huyện Hướng Hóa**
(~19 800 thửa), **tô đúng màu của bản đồ quy hoạch gốc**.

- Nút **Quy hoạch** (dưới nút chọn nền): bật / tắt lớp. Màu hiện từ **mức zoom 10**, ranh thửa từ mức 12.
- **Chú giải quy hoạch** (góc dưới bên phải bản đồ): bấm để mở danh sách mã đất, tên loại đất, màu và số thửa.
- **Bấm vào bất kỳ thửa nào** để xem: loại đất (vd *Đất ở tại nông thôn*), mã (vd **ONT**),
  số thửa và diện tích. Chỗ có vùng lớn (đường…) chồng lên thửa nhỏ, ứng dụng chọn thửa nhỏ nhất.
- Sau khi chuyển đổi, bảng điều khiển cho biết **quy hoạch tại vị trí thửa của bạn**, ví dụ:
  *ONT Đất ở tại nông thôn — Thửa số 1 · 2.491,3 m² · chứa tâm thửa*. Thửa chứa **tâm thửa** được
  **viền cam** trên bản đồ (các điểm góc thường nằm đúng trên ranh nên chỉ liệt kê, không viền).
- Loại đất được xác định theo thứ tự:
  1. **nhãn mã đất** ghi trên bản đồ (khoảng một nửa số thửa);
  2. **suy ra từ màu** khi thửa không có nhãn (ghi rõ *"suy ra từ màu"* trong ô thông tin) — ví dụ màu
     cam đậm là đất giao thông (DGT), màu hồng là đất ở nông thôn (ONT);
  3. vài trăm thửa công trình công cộng / sản xuất kinh doanh dùng chung một màu cho nhiều mã → chỉ
     ghi được **tên nhóm**.
- Thông tin chỉ để **tham khảo**; khi giao dịch cần đối chiếu bản đồ, văn bản quy hoạch chính thức.

## 9. Dò giá đất

Mục **💰 Giá đất** dùng **Bảng giá đất tỉnh Quảng Trị theo Nghị quyết 41/2026/NQ-HĐND** ngày 09/12/2026 (sửa đổi Nghị quyết
12/2025/NQ-HĐND): 78 xã, phường, đặc khu, 5.782 đoạn đường, khu kinh tế, khu – cụm công nghiệp.

> **Hiệu lực từ 01/01/2027.** Hồ sơ đến hết 31/12/2026 vẫn theo NQ 12/2025/NQ-HĐND. Trước ngày đó ứng dụng hiện dòng nhắc ở đầu form,
> và ghi kèm giá đất ở VT1 theo NQ 12 khi có.

### 🔎 Đoạn đường

- **Một ô tìm** hiểu nhiều kiểu gõ, không cần dấu: `lê duẩn khe sanh`, `ql9 lao bảo` (QL9 = Quốc lộ 9, ĐT 559B = Tỉnh lộ 559B, HCM),
  `thửa 28 tờ 70` (thửa nêu ở đầu / cuối đoạn), `2-5 triệu`, `dưới 1,5tr`. Gõ sai một ký tự thì tự sửa và ghi rõ đã hiểu là gì.
- Lọc theo xã, loại đất, thay đổi so với NQ 12; sắp theo giá hoặc mức tăng giảm; **📋 Chép bảng** dán vào Excel.
- **Dò quanh** một điểm: 🎯 *Chạm bản đồ*, 📍 *Vị trí của tôi*, ▱ *Tâm thửa vừa đo*, bán kính 100 m – 2 km. Chỉ dò được đoạn đã có hình trên bản đồ
  (khoảng một phần ba số đoạn).
- **Bấm một đoạn** để xem đủ 5 loại đất × 4 vị trí, so với NQ 12, mô tả cũ, 🗺 xem bản đồ, 🧮 tính giá thửa.
- **Đường không có trong danh mục**: chọn xã, nhập mặt cắt ngang (không đều thì nhập hai đầu, lấy trung bình theo Điều 8), tích *đường đất,
  cấp phối* nếu có → ứng dụng chọn đúng dòng "các tuyến đường còn lại".

### 🧮 Tính thửa

- **Diện tích** theo ba cách: rộng × sâu; nhập từng vị trí; hoặc **thửa trên bản đồ** (bảng Kết quả ≥ 3 điểm, hay vùng đã vẽ) — chọn cạnh giáp
  đường, ứng dụng tự cắt thửa theo dải **30 / 60 / 90 m** vuông góc với cạnh đó. Cạnh chọn phải trùng ranh đất giao thông.
- **Trường hợp riêng**: thửa không giáp đường (lùi 1 vị trí), phần bị che khuất, đường đất × 0,9, giáp ranh trong 100 m (bình quân hai đoạn),
  đường gom 80 % / 40 %, giáp nhiều đường (tự xác định 20 / 10 / 5 % theo mặt cắt và mặt đường).
- **Đất vườn cùng thửa đất ở**: 50 % giá đất ở cùng vị trí, không thấp hơn giá đất nông nghiệp của xã.
- **＋ Cộng vào bảng tổng** để gộp nhiều phần đất, nhiều loại đất rồi chép ra.
- Chưa tính: đường nội bộ dự án (Điều 7 khoản 4), hệ số K, miễn giảm và nghĩa vụ tài chính.

### 📊 So với 2026

So giá năm 2027 (NQ 41) với năm 2026 (NQ 12) cho từng đoạn, từng loại đất.

- Chọn xã, loại đất rồi bấm **Tăng / Giảm / Không đổi / Không có giá 2026 / Không còn ở NQ 41** để xem danh sách; sắp theo % hoặc số tiền.
  Bấm một dòng để mở đoạn đó ở thẻ 🔎.
- **Chiều sâu thửa**: để trống thì so giá vị trí 1; nhập số mét thì so **giá bình quân 1 m² của cả thửa**. Với TMDV, SXKD cần nhập, vì NQ 12 tính
  vị trí theo 60/120/180 m còn NQ 41 theo 30/60/90 m: thửa sâu 60 m giảm 15 % dù giá vị trí 1 không đổi.
- Đất công cộng có mục đích kinh doanh, trụ sở, sự nghiệp, tôn giáo: NQ 12 tính 100 % mức tham chiếu, NQ 41 còn 70 %.
- **⬇ Tải Excel** danh sách đang xem; cuối thẻ có bảng tổng hợp theo xã, phường.
- Giá 2026 đã đối chiếu với bản quét gốc Phụ lục II, III của NQ 12. "Không còn ở NQ 41" gồm cả dòng có thể đã gộp hoặc đổi tên.

### 🌾 Nông nghiệp · 🏭 Khu, cụm · 📖 Quy định

Giá đất nông nghiệp, khoáng sản theo xã (NQ 12, không bị sửa đổi); Phụ lục III, IV; tóm tắt quy tắc và nội dung sửa đổi.

### Trên bản đồ

- Nút **Giá đất** trong *Lớp bản đồ*: đoạn đường hiện từ **mức zoom 11**, tô màu theo **giá đất ở Vị trí 1**. Bấm vào đường để xem giá.
- **Giá ghi ngay trên đường** từ mức zoom 13 (triệu đ/m², đất ở VT1): đoạn giá cao được ghi trước, phóng gần để thấy đủ. Tắt ở ô *Ghi giá trên đường*
  trong chú giải.
- **Chỉ xem một đoạn:** bấm một dòng trong danh sách giá đất → bản đồ phóng tới và chỉ hiện đường đó, các đường khác ẩn đi. Thanh dưới bản đồ có
  nút **Cả tuyến** (mọi đoạn cùng tên đường trong xã) và **Hiện tất cả**; bấm lại dòng đang mở cũng hiện lại tất cả.
- **Vùng Hướng Hóa** (Khe Sanh, Lao Bảo, Tân Lập, Lìa, A Dơi, Hướng Phùng): đường chia đúng đoạn theo **số tờ, số thửa** ghi trong bảng giá, ví dụ đường
  Hồ Chí Minh nhánh Tây ở Khe Sanh có 7 đoạn. Chỗ hai bên đường là hai mức giá khác nhau thì vẽ **hai vệt màu song song**, mỗi vệt một bên. Nét đứt = đầu đoạn
  chưa chắc (địa giới xã cũ, mô tả không có thửa).
- **Sau khi chuyển đổi**, dưới bảng kết quả có mục *Giá đất quanh tâm thửa*: các đoạn trong 400 m và giá đất nông nghiệp của xã.

**Vị trí đoạn đường được xác định thế nào:** hình tuyến lấy lại từ bộ dữ liệu trước cho các đoạn trùng xã, tên đường và điểm đầu – cuối. Ở bộ đó mỗi đoạn có liên kết Google Maps nối điểm đầu
→ điểm cuối (đôi khi có điểm giữa). Ứng dụng **dò tuyến theo mạng đường OpenStreetMap** giữa các
điểm đó, nên đoạn vẽ ra bám theo con đường thật, không phải đường thẳng:

1. Tải toàn bộ mạng đường OSM vùng có đoạn giá đất (Overpass API, 39 ô 0,2°, ~69 000 tuyến đường), dựng đồ thị
   và **dò đường ngắn nhất ưu tiên đúng tên**: cạnh trùng tên đường trong bảng giá tính trọng số 1,0, cạnh khác
   tên × 1,6 — tuyến đi theo đúng con đường có tên khi có thể. Điểm đầu/cuối chiếu lên đường trùng tên trong
   60 m, nếu không có thì đường gần nhất trong 150 m.
2. **Đối chiếu tên**: so tên và số hiệu (ref) đường OSM dọc tuyến với tên trong bảng giá (bỏ dấu; *Quốc lộ 9* =
   *QL9* = *QL.9*; *Quốc lộ 1A* = *Quốc lộ 1*). Có thêm tuyến dò OSRM hồ sơ *đi bộ* cho một phần các đoạn; mỗi
   đoạn chọn tuyến đạt hạng tốt nhất, cùng hạng chọn tuyến trùng tên nhiều hơn.
3. Kiểm tra từng đoạn:

| Trên bản đồ | Ý nghĩa |
|---|---|
| Nét liền | Hai đầu bám đường ≤ 30 m, tuyến không vòng quá 2,5 lần đường thẳng, và ≥ 50 % chiều dài nằm trên đường trùng tên (khi OSM có tên đường) |
| Nét đứt | **Cần xem lại**: không đạt một trong các điều kiện trên, hoặc không dò được (nối thẳng các điểm). Khi lý do là khác tên, ô thông tin ghi tên đường OSM mà tuyến nằm trên (thường là phố trong đô thị được OSM ghi theo tên quốc lộ, hoặc OSM chưa có tên) |
| Nét chấm xám | **Chỉ biết tên đường**: mô tả đoạn đã thay đổi. Bấm vào để chọn đúng đoạn; ứng dụng không tự gán giá của một đoạn |

Hình tuyến có cho 1.618 đoạn (77 đoạn vùng Hướng Hóa chia theo số tờ, số thửa), thêm 326 tuyến chỉ biết tên đường. Số còn lại tra cứu được trong form.

> **Lưu ý:** đoạn đường gần nhất chưa chắc là đường mà thửa đất tiếp giáp; vị trí (VT1–VT4) của thửa do cơ
> quan có thẩm quyền xác định theo quy định kèm Nghị quyết. Thông tin chỉ để tham khảo.

## 10. Lớp từ file (KML, KMZ, DWG, DXF, DGN, ảnh trực giao, DEM — xem 3D)

Mục **Lớp từ file** trong bảng điều khiển: bấm **Thêm file KML, DWG, DXF, DGN, ảnh trực giao…** (chọn được nhiều file) hoặc
**kéo thả file vào bản đồ**. File chỉ được đọc trên máy bạn, không tải lên mạng.

| File | Đọc được | Toạ độ |
|---|---|---|
| **.kml, .kmz** (Google Earth) | Điểm, đường, vùng (cả MultiGeometry), tên, mô tả, ExtendedData, màu theo Style | WGS84 — mở thẳng |
| **.dxf** (AutoCAD, mọi phiên bản) | LINE, LWPOLYLINE / POLYLINE (cả cung *bulge*), CIRCLE, ARC, ELLIPSE, SPLINE, POINT, TEXT, MTEXT, ATTRIB, khối INSERT (bung ra đúng vị trí, tỉ lệ, góc xoay, cả khối **lật gương**), kích thước (DIMENSION), đường dẫn (LEADER), mặt tô **HATCH** (đặc và mẫu nét) và SOLID; **màu, kiểu nét, lực nét, lớp tắt / đóng băng như trong AutoCAD** | Hỏi hệ toạ độ |
| **.dgn MicroStation V7** | Line, LineString, Shape, Curve, chuỗi / hình phức, Ellipse, Arc, Text, Cell; lớp = *Level*; **màu (bảng màu của file), lực nét, kiểu nét 0–7, vùng tô** | Hỏi hệ toạ độ |
| **.dgn MicroStation V8** (V8i, CONNECT) | Line, LineString, Shape, chuỗi / hình phức, Ellipse, Arc, Text, Cell, Text node — model mặc định; lớp = *Level*; **màu, lực nét, kiểu nét (cả *ByLevel* — theo level), vùng tô, level ẩn ở View 1**. Chưa vẽ: kích thước (dimension), shared cell, tag, kiểu nét riêng (custom line style — vẽ liền) | Hỏi hệ toạ độ |
| **.dwg** (AutoCAD R13 – 2018+) | Như DXF — file DWG được thư viện mở **LibreDWG** đổi sang DXF ngay trong trình duyệt, rồi đọc như DXF | Hỏi hệ toạ độ |
| **Ảnh bay / ảnh trực giao**: **.tif GeoTIFF** (kể cả BigTIFF), hoặc **.tif / .jpg / .png kèm file world** (.tfw / .jgw / .pgw / .wld), **.ovr**, **.prj** cùng tên | Ảnh RGB / RGBA / xám / bảng màu, 8–16 bit; nén LZW, Deflate, JPEG, PackBits hoặc không nén; dạng ô hoặc dải; overview trong file hoặc file .ovr; vùng trong suốt (kênh alpha, mặt nạ, NoData) | Đọc trong file (EPSG VN-2000 TM-3 9205–9218, TM tự khai báo, .prj), rồi hỏi xác nhận |
| **DEM / DSM** (mô hình số độ cao): **.tif GeoTIFF một kênh** — Metashape, Pix4D, DJI Terra, Global Mapper, QGIS xuất | Số thực 32/64 bit hoặc số nguyên 8–32 bit có dấu; nén LZW, Deflate, PackBits hoặc không nén; predictor 2 / 3; overview; NoData | Như ảnh trực giao |
| **Đám mây điểm .las, .laz, .copc.laz** (Metashape, LiDAR, Pix4D, CloudCompare) | Hiện ngay **trên bản đồ vệ tinh 3D** cùng ảnh trực giao, bản vẽ CAD, ranh thửa; có **khung riêng** như Metashape để đọc toạ độ, đo. File nhiều GB vẫn mở được — xem *Xem đám mây điểm 3D* bên dưới. Bấm **📐 Tính khối lượng** ở dòng lớp để dựng bề mặt | Đọc trong file; không ghi thì theo kinh tuyến trục đang chọn |
| **Đám mây điểm .ply** (và .las / .laz sau khi bấm 📐) | Mở sang mục **📐 Trắc địa** (khung *Bề mặt từ điểm đo / đám mây điểm*): dựng bề mặt, hiện màu thật / màu độ cao trên bản đồ, tính khối lượng (thẻ ☁ Mây điểm theo thuật toán ApLAS, ⛏, ⇄, ✂) — xem mục 14 | VN-2000, kinh tuyến trục chọn ở mục 📐 Trắc địa |

**☁ Xem đám mây điểm 3D (LAS, LAZ, COPC)**

- **Xem chung trên bản đồ:** mở file có toạ độ VN-2000 là đám mây điểm hiện ngay trên bản đồ vệ tinh 3D, đúng vị trí và độ cao; phóng tới đâu nạp đủ điểm tới đó.
  Bản vẽ CAD (DWG, DXF, DGN), KML, ranh thửa, quy hoạch, đường giá đất, Vẽ hình **nằm đè lên trên**; ảnh vệ tinh, ảnh trực giao, DEM nằm dưới.
  - Ở dòng lớp (mục *Lớp file*): ô tích ẩn / hiện, **🗺 Trên bản đồ 3D** bay tới, **Màu** (màu thật, độ cao, lớp phân loại), **Độ rõ**.
  - Dưới đám mây điểm, địa hình 3D lấy theo **điểm thấp nhất** của chính nó, nên các lớp đè lên nằm ở mặt đất, không nằm trên ngọn cây. Nền thế giới xung quanh tự dịch lên / xuống cho khớp.
  - Tắt **3D**: đám mây điểm thành ảnh nhìn thẳng từ trên, khớp với bản vẽ. Mở nhiều file cùng lúc được (số điểm vẽ chia đều).
  - Số điểm vẽ, cỡ điểm, làm nổi khối dùng chung với *☁ Khung riêng → Hiển thị*. Đọc toạ độ đúng từng điểm và đo thì mở **☁ Khung riêng**.
- **Xuất từ Metashape:** *File → Export → Export Point Cloud…*, chọn hệ **VN-2000** đúng kinh tuyến trục, kiểu **COPC (.copc.laz)** (Metashape
  2.1 trở lên) hoặc **LAS / LAZ**. Ứng dụng **không mở được dự án .psx** (định dạng riêng của Agisoft).
- **Nên chọn COPC** khi có hàng trăm triệu điểm: file nhỏ hơn LAS nhiều, mở ra xem được ngay vì điểm đã xếp sẵn theo mức chi tiết. LAS / LAZ thì
  ứng dụng đọc cả file một lượt lúc mở (hình hiện dần, có thanh tiến độ), sau đó phóng tới đâu nạp đủ điểm tới đó.
- **☁ Khung riêng** — **Chuột:** trái xoay, phải (hoặc Shift + trái) dời, con lăn phóng vào chỗ con trỏ, bấm đúp để tới chỗ đó. **Điện thoại:** 1 ngón xoay, 2 ngón dời / phóng.
- **Toạ độ điểm:** bấm một điểm để đọc X, Y, H **đúng số trong file** và WGS84; sao chép, lưu thành mốc, xem trên bản đồ. **Đo:** bấm lần lượt các điểm →
  khoảng cách ngang, nghiêng, chênh cao, độ dốc; từ 3 điểm có diện tích mặt bằng.
- **Lớp Vẽ hình:** các vùng, đường ở mục *Vẽ hình* hiện ngay trên mặt đám mây điểm, đúng màu, độ dày và tên; đoạn bị che khuất vẽ mờ. Ẩn / hiện ở
  *Hiển thị → Lớp Vẽ hình*. Chỉ hiện đường viền, không tô nền. Độ cao của hình lấy theo mặt trên của đám mây điểm (ngọn cây, mái nhà), chỉ để tham chiếu.
- **Vẽ vùng / Vẽ đường** ngay trong khung 3D: bấm từng đỉnh lên đám mây điểm, đặt tên, **Lưu vào Vẽ hình** — hình có ngay trên bản đồ và xuất KML, DXF, DGN như
  hình vẽ khác (lưu mặt bằng, không lưu độ cao đỉnh).
- **Bản đồ vệ tinh 3D** (nút trên cùng): chuyển sang bản đồ vệ tinh 3D đúng chỗ, đúng hướng và độ nghiêng đang nhìn. đám mây điểm vẫn hiện ở đó. Trên bản đồ bấm **☁** ở cột nút bên phải để
  về lại khung riêng, cũng giữ góc nhìn. Bản đồ nghiêng tối đa 85°, không nhìn từ dưới lên được.
- **Hiển thị:** màu thật / theo độ cao / theo lớp phân loại, cỡ điểm, **số điểm vẽ** (máy yếu thì giảm, máy có card màn hình rời có thể tăng), làm nổi khối, nền vệ
  tinh, khung hộp. **Lưu ảnh:** chụp khung nhìn ra PNG.
- Nền vệ tinh là mặt phẳng đặt ở cao độ thấp nhất của đám mây điểm, chỉ để định hướng. File chỉ đọc trên máy, không tải lên mạng.
- **📐 Tính khối lượng** nhận file tới 30 triệu điểm (cần dựng lưới tam giác); file lớn hơn thì xuất thưa điểm hoặc dùng DEM.

- **Mỗi lần mở file CAD** (DXF, DGN) ứng dụng hỏi: toạ độ trong file là **VN-2000** (x = Đông/Y, y = Bắc/X như
  AutoCAD, MicroStation), **VN-2000 đảo trục** hay **WGS84** (độ), và **kinh tuyến trục** (chọn tỉnh hoặc gõ số).
  Ứng dụng đoán sẵn theo phạm vi toạ độ trong file. Toạ độ VN-2000 đổi sang WGS84 bằng **đúng hàm chuyển đổi của
  ứng dụng** (7 tham số QĐ 05/2007/QĐ-BTNMT), độ cao lấy bằng 0.
- **DGN V8**: Bentley không công bố định dạng V8; bộ đọc của ứng dụng được **tự giải mã từ các file mẫu** và
  kiểm tra bằng cách so với file DXF xuất từ chính file DGN đó (tờ DC56 Khe Sanh: 3 386 / 3 386 đoạn thẳng và
  342 / 342 chữ trùng khớp đến 1 cm). Đơn vị (UOR) và gốc toạ độ toàn cục đọc trong file. Phần tử chưa hỗ trợ được
  bỏ qua và ghi số lượng trong danh sách lớp. File lạ hiển thị sai → báo tác giả, tạm thời xuất sang DXF.
- **Chữ tiếng Việt mã TCVN3** (font .VnTime… của bản đồ địa chính cũ) tự đổi sang Unicode.
- **Chữ trong file CAD** hiện đúng chiều cao thật (m) theo mức phóng — như trong CAD: phóng to mới thấy số
  thửa, diện tích; tối đa 400 chữ trong khung nhìn. Chữ trong khối xoay / lật theo khối.
- **Màu và lớp như trong phần mềm CAD** (DXF, DWG, DGN):
  - Mỗi đối tượng lấy **đúng màu trong bản vẽ**: màu theo lớp (*ByLayer*), theo khối (*ByBlock*), đối tượng lớp 0 trong
    khối mang lớp của khối chèn, màu thật (RGB) — như AutoCAD. **Màu 7** (trắng / đen) hiện **đen trên nền Bản đồ**,
    **trắng trên nền Vệ tinh** (như AutoCAD đổi theo nền). Lớp đang **tắt / đóng băng** trong bản vẽ thì ẩn sẵn.
  - **DGN (MicroStation)**: màu theo bảng màu của file (không có thì bảng màu mặc định của MicroStation), cả màu / lực
    nét / kiểu nét *theo level* (ByLevel); màu trắng / đen thuần (vd màu 0) đổi theo nền như màu 7. **Lực nét** 0–31
    vẽ dày dần; **8 kiểu nét chuẩn** (chấm, gạch vừa, gạch dài, chấm gạch, gạch ngắn, gạch hai chấm, gạch dài – gạch
    ngắn) vẽ theo điểm ảnh như MicroStation (không đổi theo mức phóng). Vùng có **tô màu** (Fill) tô kín màu tô, viền
    theo màu phần tử. Level đang **ẩn ở View 1** của bản vẽ thì ẩn sẵn (ghi *ẩn ở View 1* trong ☰ Lớp) — trừ khi các
    level đó chứa quá nửa số đối tượng: khi ấy ứng dụng vẫn hiện và báo để bạn tự tắt.
  - Ô **Màu**: *Theo bản vẽ (như CAD)* (mặc định) · *Một màu cho cả file* (như trước đây) · *Mỗi lớp một màu*.
  - Ô **Hatch** (bản vẽ có mặt tô mẫu, vd bản đồ hiện trạng / quy hoạch sử dụng đất): *Nét như CAD* — phóng tới đủ gần
    thì vẽ đúng nét gạch của mẫu hatch (ANSI31, GRASS, CLAY…) theo màu lớp, xa hơn thì tô màu nhạt; *Tô màu* — chỉ tô
    màu lớp; *Không hiện*. Hatch đặc (SOLID) tô kín như trong CAD.
  - Ô **Lực nét**: nét dày theo lực nét (lineweight) của bản vẽ; bật sẵn nếu bản vẽ đang bật hiển thị lực nét.
    **Kiểu nét** (DASHED, CENTER…) vẽ đúng độ dài nét theo bản vẽ, phóng to thu nhỏ như trong CAD.
  - Nút **☰ Lớp** mở danh sách lớp (DXF, DWG) / level (DGN) có đối tượng: ô đánh dấu **bật / tắt** từng lớp, **ô màu**
    (bấm để đổi màu hiển thị lớp, **↺** trả lại màu bản vẽ), số đối tượng, **◎** chỉ hiện lớp này (bấm lần nữa: hiện
    lại tất cả), **⤢** phóng tới lớp; ô **tìm lớp**, **Bật hết / Tắt hết**, *Lớp trống* (lớp có trong bảng lớp nhưng
    không có đối tượng). Ứng dụng **nhớ** lớp ẩn, màu đổi, cách tô theo tên file cho lần mở sau.
  - Bản vẽ có **khung tên, chú giải, bảng biểu vẽ ở toạ độ riêng** (gần gốc 0,0) cạnh bản đồ VN-2000: ứng dụng đoán hệ
    toạ độ theo phần lớn đối tượng, báo số đối tượng nằm ngoài và không đưa chúng lên bản đồ.
- **Bấm vào đối tượng**: xem tên lớp / Level, thuộc tính KML; bản vẽ CAD có thêm **màu** (vd *theo lớp · màu 3*),
  mẫu hatch, kiểu nét, lực nét và nút **Ẩn lớp này** / **Chỉ hiện lớp này**; vùng khép kín có **diện tích**, đường có
  **chiều dài** (tính trên elipxoit WGS84 — để tham khảo).
- **Màu vùng** (lớp có vùng khép kín): **Không tô (none)** — chỉ vẽ viền; **Phủ màu (overlay)** — tô màu lớp (hoặc
  màu vùng ghi trong KML), kéo thanh **độ đậm** 5–100 % để thấy nền / ảnh vệ tinh bên dưới. Mặc định: bản vẽ CAD
  (DXF, DGN, DWG) không tô; KML / KMZ phủ màu 40 %.
- **Thanh tiến trình** dưới nút *Thêm file…*: tệp thứ mấy / tổng số, đang làm gì (đọc file — có % theo dung lượng
  đã đọc, phân tích, chờ chọn hệ toạ độ, chuyển toạ độ, vẽ lên bản đồ) và % chung; với ảnh trực giao, thanh còn báo
  **số ô ảnh đã vẽ** mỗi khi bản đồ đang vẽ ảnh (lúc mở, phóng to / thu nhỏ, kéo bản đồ).
- **Danh sách lớp**: ô đánh dấu để ẩn / hiện, **⤢** phóng tới lớp, **×** gỡ lớp. Lớp từ file không được lưu
  lại — tải lại trang thì mở lại file.
- **Ảnh bay / ảnh trực giao** (ảnh drone xuất từ Pix4D, Agisoft Metashape, DJI Terra, Global Mapper…):
  - Chọn **cùng lúc** file ảnh và các file đi kèm cùng tên: `anh.tif` + `anh.tfw` (+ `anh.tif.ovr`, `anh.prj` nếu có);
    GeoTIFF đã có toạ độ thì chỉ cần file .tif. Ảnh **chỉ đọc trên máy**, không tải lên mạng; file 0,5–2 GB vẫn mở
    ngay vì ứng dụng chỉ đọc phần ảnh đang xem.
  - Hộp thoại hệ toạ độ chọn sẵn **kinh tuyến trục ghi trong file** (vd EPSG:9212 = VN-2000 TM-3 KTT 106°15′), nếu file
    không ghi thì theo tỉnh đang chọn — kiểm tra rồi bấm *Mở lên bản đồ*. Ảnh ở **UTM** (WGS84 hoặc VN-2000 múi 6°)
    chưa hỗ trợ: xuất lại theo VN-2000 TM-3 của tỉnh hoặc WGS84 độ.
  - **Chọn nhiều tấm một lần** (vd bộ `TC-0-0.tif … TC-2-1.tif`, `LIG1-0-0 … 3-2` do Metashape chia tấm): các tấm ghi
    cùng hệ toạ độ chỉ hỏi kinh tuyến trục **một lần**; tấm không ghi hệ toạ độ vẫn hỏi riêng.
  - Đã thử với ảnh thật xuất từ **Agisoft Metashape** (GeoTIFF nén LZW, 8 hoặc 16 bit, có overview — mở ngay, xem mọi
    mức zoom) và **DJI Terra** (`result.tif`, BigTIFF nén Deflate, **không có overview** — chỉ thấy ảnh từ khoảng zoom 19:
    nên tạo overview trong QGIS như dưới đây).
  - Mỗi ô bản đồ đổi toạ độ bằng **đúng hàm chuyển đổi của ứng dụng** (lưới 9×9 điểm / ô 256 điểm ảnh, nội suy giữa
    các điểm lưới) — kiểm tra trên ảnh thử 5 cm/điểm ảnh: mép vật lệch khoảng 1 cm.
  - **Overview (pyramid)**: ảnh có overview thì xem được ở mọi mức zoom; **không có overview** thì chỉ hiện ảnh khi phóng
    đủ gần (xa hơn chỉ thấy **khung cam** bao ảnh). Tạo overview trong **QGIS**: chuột phải lớp ảnh → *Properties →
    Pyramids* → chọn các mức → *Build pyramids* (QGIS ghi file `anh.tif.ovr` — chọn kèm file này khi mở), hoặc menu
    *Raster → Miscellaneous → Build Overviews*.
  - Trong danh sách lớp: thanh **Độ rõ** 10–100 % để thấy nền / bản vẽ bên dưới; 📦 xuất gói ảnh cho điện thoại
    (xem dưới); ⤢ phóng tới ảnh; × gỡ ảnh.
  - **Vẽ song song**: ảnh TIFF được giải mã và đổi toạ độ trên 2–4 luồng riêng (Web Worker, theo số nhân CPU của máy),
    mỗi luồng dùng cùng thuật toán chuyển đổi của ứng dụng → bản đồ không bị đứng khi vẽ ảnh lớn. Trình duyệt cũ
    không có Web Worker thì vẽ như trước trên luồng chính.
  - **Gói ảnh cho điện thoại (.pmtiles)** — nên làm trên **máy tính** (Chrome / Edge): mở ảnh như thường, bấm **📦**
    ở dòng ảnh trong danh sách lớp. Hộp thoại vẽ thử vài ô rồi ước tính cho từng **mức chi tiết** (zoom, cm/điểm ảnh,
    số ô, dung lượng, thời gian); mức *Giữ đủ chi tiết của ảnh gốc* được chọn sẵn. Bấm **Xuất file .pmtiles**, chọn
    nơi lưu (trình duyệt khác: tải vào thư mục *Tải xuống*). Ứng dụng vẽ sẵn toàn bộ ảnh thành ô bản đồ 256 điểm ảnh
    (WebP chất lượng 85 %, bỏ ô trống) **bằng đúng thuật toán đổi toạ độ của ứng dụng**, các mức zoom nhỏ hơn ghép từ
    4 ô con, rồi gói vào một file theo đặc tả **PMTiles v3**; thanh tiến trình báo số ô, dung lượng, thời gian còn lại,
    có nút **Huỷ**. Chép file .pmtiles sang điện thoại, mở trong *Lớp từ file* như file thường: **không hỏi kinh tuyến
    trục, không giải mã ảnh** — hiện gần như ngay ở mọi mức zoom (từ mức cả ảnh vừa 1 ô tới mức chi tiết đã chọn).
    Ví dụ ảnh Metashape 3,4 cm/điểm ảnh 10 628 × 20 000 điểm ảnh, xuất ở zoom 21 (7 cm/điểm ảnh): 428 ô, khoảng 5 MB.
  - **Xuất đồng loạt nhiều ảnh thành 1 gói**: khi đang mở từ 2 ảnh trở lên, dưới danh sách lớp có nút **📦 Xuất N ảnh
    thành 1 gói .pmtiles…** (hoặc bấm 📦 ở một dòng rồi tích thêm ảnh trong hộp thoại; có *Chọn tất cả* / *Bỏ chọn*).
    Chỉ chọn **mức chi tiết một lần cho cả gói** — ước tính tính trên tất cả ảnh đã chọn, mức *nên chọn* theo ảnh nét nhất.
    Cả bộ (vd `TC-0-0 … TC-2-1` do Metashape chia tấm) ra **một file** (tên theo phần đầu chung, vd `TC_7anh_z22.pmtiles`):
    chỗ các tấm giáp nhau ghép liền trong cùng ô; chỗ chồng nhau, ảnh đứng sau trong danh sách lớp nằm trên (giống trên
    bản đồ). Khung cam của từng tấm vẫn hiện khi mở gói.
    Gói chỉ là ảnh đã đổi sang WGS84 để xem — số đo, toạ độ chính xác vẫn lấy từ ảnh gốc.
  - **Trên điện thoại** (Android), khi chọn file từ **USB OTG, thẻ nhớ, Google Drive**, hệ điều hành phải chép xong cả file
    vào trình duyệt rồi mới trao cho ứng dụng — file TIFF 1–2 GB có thể mất vài phút. Trong lúc đó thanh tiến trình
    báo *Đang lấy file từ bộ nhớ của máy (thời gian chờ)…* để biết máy vẫn đang chạy. Nhanh hơn: chép ảnh vào bộ nhớ
    trong của điện thoại trước, hoặc dùng gói .pmtiles (nhỏ hơn nhiều).
  - Ảnh **ECW, MrSID, JPEG 2000** trình duyệt không đọc được — đổi sang GeoTIFF trước (QGIS: *Raster → Conversion →
    Translate*, nén JPEG hoặc LZW, tick *Create overviews* nếu có).
- **DEM và xem 3D như Global Mapper** (DEM / DSM xuất từ Metashape, Pix4D…, vd `DEM.tif` 6 cm/điểm ảnh cùng bộ ảnh
  `MD2-0-0.tif …`):
  - Mở DEM như ảnh trực giao (chọn **cùng lúc** DEM và các tấm ảnh — cùng hệ toạ độ thì chỉ hỏi kinh tuyến trục một lần;
    file 0,5–1 GB vẫn mở ngay vì chỉ đọc phần đang xem). Ứng dụng tự nhận file **một kênh số thực / số nguyên** là DEM.
  - Trên bản đồ DEM được tô **màu độ cao + bóng đổ** (nắng từ tây bắc), nằm **dưới** các ảnh trực giao: ảnh phủ lên,
    ngoài ảnh mới thấy màu DEM. Dòng DEM trong danh sách lớp: ô **Hiển thị** (*Màu độ cao + bóng đổ*, *Bóng đổ (xám)*,
    *Chỉ màu độ cao*, *Ẩn — chỉ dùng cho 3D*), thang màu (độ cao thấp – cao theo phân vị 1 %–99 %, bỏ điểm nhiễu như
    mặt nước), **Độ rõ**.
  - Bấm **⛰ Xem 3D** (ở dòng DEM, mục 🗺️ Bản đồ, hoặc nút **3D** trên bản đồ): bản đồ dựng **mặt địa hình theo DEM**,
    nghiêng 60° — ảnh trực giao, ảnh vệ tinh, quy hoạch, bản vẽ CAD… đều phủ lên mặt địa hình. Nghiêng / xoay: giữ
    **chuột phải** (hoặc **Ctrl**) rồi kéo; điện thoại: **hai ngón** kéo lên / xuống để nghiêng, xoay hai ngón để xoay;
    nghiêng được tới 85°. **Phóng đại độ cao** ×1 – ×5 (mục 🗺️ Bản đồ) để thấy rõ địa hình thấp. Bấm lại để tắt 3D.
  - **Nền địa hình thế giới ngoài vùng DEM** (bật sẵn): ngoài DEM dùng địa hình toàn cầu *Terrain Tiles* (~30 m) —
    ứng dụng tự so DEM với nền ở ~150 điểm và **dịch nền lên / xuống cho khớp** (ghi số mét đã dịch) để mép DEM không
    thành vách. Tắt ô này thì ngoài DEM là mặt phẳng 0 m (mép DEM thành vách như Global Mapper).
  - Chữ **⛰ H = … m** ở góc dưới trái: độ cao dưới con trỏ chuột (điện thoại: ở tâm bản đồ) theo DEM — đúng giá trị
    trong file (hệ độ cao của file); ngoài DEM (khi bật 3D) theo nền thế giới.
  - Mặt 3D dựng tới khoảng 1 m/điểm (zoom 17) cho nhẹ máy; màu / bóng đổ DEM 2D thì đủ chi tiết như file.
    Đổi toạ độ DEM bằng **đúng thuật toán VN-2000 của ứng dụng** như ảnh trực giao.
- **Xuất DGN**: nút **⬇ Xuất … lớp ra DGN V8 (theo file seed)** dưới danh sách lớp ghi mọi lớp KML / DWG / DXF / DGN
  đang mở (trừ ảnh trực giao) vào bản sao file seed MicroStation V8 — chọn kinh tuyến trục và level cho từng lớp;
  bản vẽ CAD cùng kinh tuyến trục giữ nguyên toạ độ gốc, lớp KML đổi WGS84 → VN-2000 bằng thuật toán của ứng dụng.
  Ô **giữ màu, lực nét, kiểu nét, vùng tô** (bật sẵn): bản vẽ DWG / DXF / DGN xuất đúng **màu đang hiện trên bản đồ**
  (màu gần nhất trong bảng màu của seed; màu 7 / màu 0 trắng – đen ghi thành màu 0, MicroStation cũng đổi theo nền),
  **lực nét** (khi đang bật ô *Lực nét*; DXF 0,50 mm → lực nét 2, 1,00 mm → 6), **kiểu nét** (DGN giữ kiểu 1–7; DXF đổi
  sang kiểu chuẩn gần nhất: DOT → 1, DASHED → 2, DASHDOT → 4, HIDDEN → 5, PHANTOM → 6, CENTER → 7) và **vùng tô**
  (DGN Fill, HATCH / SOLID đặc của DXF → Shape có tô; hatch mẫu chỉ xuất đường biên; lỗ trong hatch xuất thành viền).
  Bỏ chọn: mỗi lớp một màu như trước. Ô **Bỏ các lớp / level đang ẩn trong ☰ Lớp** (bật sẵn): chỉ xuất phần đang thấy.
  Bản vẽ khác kinh tuyến trục giờ cũng xuất từ đối tượng gốc (đổi qua WGS84) nên nét đứt, hatch không bị cắt vụn.
- **File DWG**: lần đầu mở, ứng dụng tải bộ đọc **LibreDWG** (thư viện GNU, giấy phép GPL; bản WebAssembly
  *@mlightcad/libredwg-web 0.9.4*) từ CDN jsDelivr — khoảng 8 MB, cần mạng; trình duyệt lưu lại cho các lần sau.
  File DWG vẫn chỉ xử lý trên máy bạn. Nếu LibreDWG không đọc được một file, mở file trong AutoCAD, *Save As* kiểu
  **AutoCAD DXF**, rồi mở file .dxf tại đây.

## 11. Vẽ vùng, đường (như Google Earth Pro)

Mục **Vẽ vùng, đường** trong bảng điều khiển, hoặc hai nút **⬠** (vùng) và **〰** (đường) ở góc phải bản đồ — giống
*Add Polygon* / *Add Path* của Google Earth Pro.

- **Vẽ:** bấm nút rồi chạm / bấm lên bản đồ để thêm từng đỉnh. Đỉnh **tự bắt** vào điểm kết quả và đỉnh của hình khác
  khi chạm gần (≈ 12 px), cả **góc thửa** của hình thửa đang hiện — vẽ ranh thửa từ các điểm vừa chuyển đổi rất nhanh. Thanh dưới bản đồ hiện diện tích, chu vi
  (vùng) hoặc chiều dài (đường) ngay khi vẽ.
- **🔍 Kính lúp** (như *Modify element*): rê chuột sát một điểm thì hiện kính phóng to 5 lần, khoanh vàng điểm sẽ bắt và
  ghi tên, khoảng cách; nét vẽ thử bắt sẵn vào điểm đó. Trên điện thoại: **giữ ngón tay** trên bản đồ đến khi kính hiện,
  rê tới đúng điểm rồi nhấc tay để đặt đỉnh. Khi sửa đỉnh, kính hiện suốt lúc kéo. Nhiều điểm sát nhau thì kính ở lại cho
  **chọn đúng điểm** hoặc *Đặt tự do*. Dấu trong kính: ✛ điểm kết quả, ◇ đỉnh hình đã vẽ, ◻ góc thửa. Hai ô **Kính lúp**,
  **Bắt góc thửa** trên thanh vẽ dùng chung với *Modify element*.
- **Kết thúc:** bấm đúp, chạm lại đỉnh đầu (vùng), bấm **✓ Xong** hoặc phím Enter. **↶ Bỏ đỉnh cuối** (hoặc phím
  Backspace) xoá đỉnh vừa thêm; **Huỷ** hoặc Esc bỏ hình đang vẽ.
- **Thuộc tính:** sau khi vẽ xong hiện hộp đặt **tên, mô tả, màu đường, độ dày, màu nền, độ đậm nền**, kèm số đo trên
  **mặt phẳng VN-2000** theo kinh tuyến trục đang chọn. Mở lại bằng nút ✎ trong danh sách hoặc chuột phải vào hình.
- **Sửa đỉnh:** trong hộp thuộc tính bấm **✎ Sửa đỉnh trên bản đồ** — kéo đỉnh để di chuyển, kéo chấm nhỏ giữa cạnh để
  thêm đỉnh, bấm đúp vào đỉnh để xoá; **↶ Hoàn tác** từng bước, **Huỷ** trả lại hình như trước khi sửa.
- **Danh sách:** ô tick bật / tắt hình trên bản đồ (hình tắt không được xuất), ⌖ phóng tới hình. Hình lưu trên máy này
  (trình duyệt), không gửi đi đâu; xoá bằng **🗑 Xoá hình** trong hộp thuộc tính.
- **Xuất các hình đang bật:**
  - **KML** — Google Earth (WGS84), giữ tên, mô tả, màu, độ dày, nền.
  - **DXF** — AutoCAD, toạ độ **VN-2000** theo kinh tuyến trục đang chọn: vùng là POLYLINE khép kín (lớp `VUNG`),
    đường là POLYLINE (lớp `DUONG`), tên hình là chữ căn giữa (lớp `TEN_HINH`); màu là màu AutoCAD gần nhất.
  - **DGN** — MicroStation V8 theo file seed (như nút DGN ở Kết quả): vùng → Shape, đường → LineString, tên hình → chữ;
    chọn level cho vùng, đường, tên hình; màu, độ dày theo từng hình.
  - Toạ độ VN-2000 của DXF, DGN đổi bằng thuật toán chuyển đổi của ứng dụng (như bảng Kết quả). Muốn có **DWG**: mở file
    DXF bằng AutoCAD rồi *Save As* DWG.

## 12. Quản lý mốc

Mục **Quản lý mốc** trong bảng điều khiển là sổ mốc đo đạc lưu ngay trên máy (trình duyệt) — không gửi đi đâu. Cách làm
tham khảo trang *Mốc đo* của **App ĐĐBĐ** (TS. Nguyễn Tuấn Anh): quản lý mốc, nhập / xuất toạ độ theo kinh tuyến trục,
gắn ảnh vào điểm.

- **Thêm mốc:** bấm **＋ Thêm mốc** rồi nhập tên / số hiệu (ứng dụng gợi ý tên kế tiếp, vd *GPS-07* → *GPS-08*), loại mốc
  (chọn hoặc gõ: mốc toạ độ quốc gia, mốc địa chính, mốc độ cao, điểm khống chế ảnh GCP, mốc ranh giới…), cấp / hạng,
  tình trạng (**Còn tốt / Hư hỏng / Mất / Chưa kiểm tra**), ghi chú nhiều dòng (vị trí, đường đi tới mốc…). Toạ độ lấy
  bằng một trong các cách:
  - gõ **VN-2000** (X Bắc, Y Đông, H) **theo kinh tuyến trục bất kỳ** — ô *KTT* mặc định là kinh tuyến trục đang chọn ở
    trên; chấp nhận dấu phẩy thập phân, kiểu `1.839.936,234`; X, Y gõ ngược tự đảo;
  - gõ **WGS84** (vĩ độ, kinh độ — số thập phân hoặc độ-phút-giây `16°38'06.8"N`, dán cả cặp vào ô vĩ độ cũng được);
  - **📡 Vị trí của tôi (GPS)** — toạ độ GPS của điện thoại, ghi kèm sai số; GPS điện thoại sai vài mét, mốc chính xác
    nên đo RTK rồi gõ vào;
  - **⌖ Chọn trên bản đồ** (cả nút cùng tên trong mục) — **tâm chữ thập** giữa bản đồ: kéo bản đồ cho tâm vào đúng chỗ,
    thanh dưới bản đồ hiện X, Y đang chỉ, bấm **✓ Chốt** (Enter) hoặc **Huỷ** (Esc);
  - **△ Lưu thành mốc** trong ô thông tin của một điểm ở bảng Kết quả.

  Dòng dưới ô toạ độ hiện ngay toạ độ đổi sang hệ kia. Ô **Nguồn toạ độ** tự ghi (*Nhập tay*, *GPS thiết bị ±4 m …*,
  *Chọn trên bản đồ …*, *File …*, *Bảng Kết quả …*) — sửa lại cho đúng nguồn thật (vd *Đo RTK ngày …*, *hồ sơ mốc do …
  cung cấp*).
- **Toạ độ gốc được giữ nguyên:** mốc lưu đúng toạ độ đã nhập (hệ, kinh tuyến trục). Xem / xuất theo kinh tuyến trục
  khác thì ứng dụng đổi bằng **thuật toán chuyển đổi của ứng dụng** (VN-2000 → WGS84 → VN-2000, sai khác cỡ mm); cùng
  kinh tuyến trục gốc thì ra đúng số gốc. Sửa mốc mà không đụng vào ô toạ độ thì toạ độ gốc không đổi.
- **Ảnh hiện trạng mốc:** trong hộp mốc hoặc ô thông tin bấm **📷 Chụp ảnh** (mở máy ảnh) / **🖼 Chọn ảnh** (chọn
  nhiều ảnh). Ảnh thu về cạnh dài 2048 px; tick **In tên mốc, toạ độ lên ảnh** để in tên, loại mốc, X, Y, WGS84, giờ
  chụp ở đáy ảnh; GPS và giờ trong ảnh gốc được giữ. Bấm ảnh nhỏ để **xem lớn** (‹ ›, phím ← →), **⬇ Tải ảnh**, **🗑 Xoá
  ảnh này** (xem rõ ảnh rồi mới xoá).
- **Trên bản đồ:** mốc là tam giác — đỏ *Còn tốt*, cam *Hư hỏng*, xanh *Chưa kiểm tra*, viền xám đứt *Mất*; phóng to thấy
  tên mốc. Bấm mốc (hoặc tên trong danh sách) → ô thông tin ở đầu bảng điều khiển: X, Y, H theo kinh tuyến trục đang
  chọn, WGS84, ghi chú, nguồn, ảnh; **📡 Khoảng cách, phương vị từ chỗ tôi đứng** tới mốc (mặt phẳng VN-2000, để tìm mốc
  ngoài thực địa); **📋 Sao chép** / **🔗 Chia sẻ** thông tin mốc (kèm liên kết Google Maps) để dán Zalo, tin nhắn.
  Nút **△ Hiện** bật / tắt lớp mốc, **⤢** phóng tới các mốc đang lọc.
- **Danh sách, lọc:** ô tìm (tên, loại, ghi chú, nguồn); sắp **theo tên / gần nhất / mới thêm**; lọc **bán kính 200 m –
  10 km** quanh vị trí của tôi (vòng tròn xanh trên bản đồ; chưa bật định vị thì ứng dụng xin vị trí, tạm tính từ tâm bản
  đồ — **↻** để lấy lại). Bản đồ và nút xuất theo đúng danh sách đang lọc.
- **Nhập file:** **Nhập file…** →
  - **TXT, CSV, DAT** “Tên X Y H” (như ô nhập toạ độ, file máy đo) — chọn **kinh tuyến trục của file**; tự nhận VN-2000
    hay WGS84 (hoặc chọn hẳn);
  - **CSV, Excel .xlsx có dòng tiêu đề** — nhận các cột *Tên / Số hiệu, X, Y, H, KTT, Vĩ độ, Kinh độ, Loại, Cấp hạng,
    Tình trạng, Ghi chú, Nguồn* (tiêu đề có thể ở vài dòng dưới tên bảng); file CSV do ứng dụng xuất nhập lại đúng toạ độ gốc;
  - **KML, KMZ** (Google Earth); **KMZ do ứng dụng xuất** mang theo đủ thông tin và **ảnh** — dùng để chuyển sổ mốc sang
    máy khác hoặc sao lưu;
  - **Lấy từ bảng Kết quả** — các điểm vừa chuyển đổi.

  Hộp nhập hiện trước vài mốc (toạ độ gốc và X, Y theo kinh tuyến trục đang chọn), số dòng bỏ qua và lý do; chọn cách xử lý
  **mốc trùng tên** (bỏ qua / cập nhật / thêm mới) rồi bấm **Nhập**.
- **Xuất các mốc đang lọc:** chọn **kinh tuyến trục** (tỉnh hoặc gõ số), rồi:
  - **TXT** “Tên X Y H” (cách nhau dấu cách) — nạp máy toàn đạc / RTK, dán lại ô nhập toạ độ;
  - **CSV** (Excel) — X, Y, H, KTT, vĩ độ, kinh độ, loại, cấp hạng, tình trạng, ghi chú, nguồn toạ độ, toạ độ gốc, số ảnh;
  - **KML** (Google Earth, WGS84, tam giác màu theo tình trạng) và **KMZ kèm ảnh** (bấm mốc trong Google Earth thấy
    bảng thông tin và ảnh);
  - **DXF** (AutoCAD): tam giác cạnh 1,5 m + điểm tâm (lớp `MOC`), tên mốc (lớp `TEN_MOC`);
  - **DGN** (MicroStation V8 theo file seed, như nút DGN ở Kết quả);
  - **Sao chép** thông tin tất cả mốc đang lọc.
- **Xoá mốc:** nút **🗑 Xoá mốc** trong hộp sửa (xoá cả ảnh của mốc). Sổ mốc nằm trong trình duyệt của máy này: xoá dữ liệu
  trang web là mất — nên **xuất KMZ kèm ảnh** định kỳ để sao lưu.

### Gộp điểm đo từ nhiều file .dat / .txt

Nút **📍 Gộp điểm** trên thanh bên trái gom mọi file điểm đo của máy toàn đạc / GNSS RTK trong **một thư mục**, điểm **trùng toạ độ chỉ giữ 1**:

1. Bấm **📁 Chọn thư mục…** và chọn thư mục chứa file `.dat`, `.txt` (Chrome / Edge trên máy tính nhớ thư mục này; trình duyệt khác chọn cả thư mục qua hộp chọn file, hoặc bấm **Chọn file…** để chọn từng file). Đánh dấu **Cả thư mục con** nếu muốn quét thư mục con.
2. Ứng dụng đọc mọi kiểu ghi thường gặp — `Pt1,,Y,X,H` (file `.dat` máy đo, Đông trước Bắc → tự đảo), `pt1,X,Y,H,`, cách bằng tab hoặc dấu cách, có / không cột mã, dòng tiêu đề `Name N E Z`; điểm `0,0,0` và dòng sai bị bỏ (đếm ở cột *Lỗi*).
3. **Trùng toạ độ**: mặc định X, Y giống nhau đến mm; chọn **1 cm … 10 cm** để coi các lần đo cùng một điểm cách nhau ít hơn ngưỡng đó là trùng. File **cũ nhất** (theo ngày sửa file) giữ tên điểm; điểm đầu tiên thiếu cao độ thì lấy cao độ của lần đo sau. *Chi tiết file* cho biết mỗi file có bao nhiêu điểm và đóng góp bao nhiêu điểm **mới**.
4. Điểm hiện trên bản đồ (cam đậm = gặp ở nhiều lần đo); bấm điểm xem X Y H, WGS84, các file chứa điểm, **△ Lưu thành mốc**. Từ zoom 17 hiện tên điểm.
5. Đo thêm, chép file mới vào thư mục → bấm **⟳ Cập nhật**: ứng dụng quét lại và gộp lại từ đầu. Kết quả gộp lưu trên máy này, mở lại trang vẫn còn; **Gỡ liên kết** xoá khỏi máy.
6. Xuất **TXT** (`Tên X Y H`), **DAT** (kiểu máy đo `Tên,,Y,X,H`), **CSV** (kèm file nguồn, số lần gặp) hoặc **🧭 Đưa vào Chuyển đổi** (tối đa 2 000 điểm một lần — phóng bản đồ vào vùng cần và đánh dấu **Chỉ điểm trong khung bản đồ**). Tên điểm khi xuất: giữ tên gốc và thêm `_2`, `_3`… cho tên trùng (mặc định), giữ nguyên, hoặc đánh số lại.

Chỉ cần gộp và lấy file (không cần bản đồ): mở trang riêng [gop-diem.html](gop-diem.html) — chọn thư mục, xem thống kê, tải TXT / DAT / CSV.

Toạ độ VN-2000 đổi sang WGS84 theo kinh tuyến trục đang chọn lúc gộp (đổi kinh tuyến thì bấm ⟳ Cập nhật). File chỉ đọc trên máy, không tải lên đâu cả.

## 13. Ghi lộ trình (tracklog)

Mục **Ghi lộ trình** trong bảng điều khiển, hoặc nút **●** (đường chấm có chấm đỏ) ở cột nút bên phải bản đồ: ghi đường
đi bằng **GPS của điện thoại** — đi bộ quanh thửa để ước diện tích, hoặc theo một tuyến đường.

- **Trước khi ghi** chọn *Ghi điểm khi đi được* (1 / 2 / 5 / 10 m, mặc định 2 m) và *Bỏ điểm GPS sai số trên* (10 / 20 /
  30 / 50 m, mặc định 30 m). Điểm GPS sai số lớn hơn ngưỡng, hay "nhảy" bất thường (> 60 m/giây) không được ghi.
- **Bấm ● Bắt đầu ghi lộ trình** (trình duyệt hỏi quyền vị trí lần đầu → *Cho phép*). Thanh ở **đầu bản đồ** hiện đồng
  hồ, số điểm, chiều dài, **diện tích tạm tính** và sai số GPS; bản đồ tự đi theo vị trí (kéo bản đồ thì thôi, bấm
  **⌖ Theo tôi** để theo lại). Nút **⏸ Tạm dừng / ▶ Tiếp tục** — đoạn đi trong lúc tạm dừng không tính vào chiều dài;
  **Huỷ** bỏ lộ trình đang ghi; **⏹ Kết thúc** để xong.
- **Giữ màn hình mở khi ghi**: ứng dụng xin giữ màn hình sáng; tắt màn hình hay chuyển sang ứng dụng khác thì trình
  duyệt ngừng nhận GPS (đoạn đó thành đường thẳng). Lộ trình đang ghi được lưu dần trên máy — lỡ tải lại trang / đóng
  trình duyệt thì mở lại ứng dụng, thanh hiện *Đang tạm dừng*, bấm **▶ Tiếp tục** hoặc **⏹ Kết thúc**.
- **Kết thúc** → lộ trình được lưu trong danh sách của mục, và khung **📌 Thông tin** ở **đầu cột trái** (điện thoại:
  dưới bản đồ) hiện thời gian, chiều dài, số điểm, sai số GPS trung bình và **diện tích** (m², ha) — tính khi **nối điểm
  cuối về điểm đầu**, trên **mặt phẳng VN-2000 theo kinh tuyến trục đang chọn** (đổi bằng thuật toán của ứng dụng), kèm
  diện tích trên elipxoit WGS84 và chu vi. Điểm cuối cách điểm đầu trên 10 m thì có cảnh báo. Ngay dưới là **2 lựa chọn**:
  - **💾 Lưu vào máy** — chọn định dạng rồi bấm *Lưu file*: **KML** (Google Earth: đường đi + vùng có ghi diện tích),
    **GPX** (ứng dụng GPS, Garmin, OsmAnd…), **CSV** (Excel: từng điểm, giờ, vĩ độ, kinh độ, sai số, X, Y VN-2000),
    **Ảnh sơ đồ PNG** (đường đi, vùng, diện tích, thước tỉ lệ, hướng Bắc). File vào thư mục *Tải về / Downloads*.
  - **📤 Gửi — ✉ Gmail / 💬 Zalo**:
    - **điện thoại**: mở **bảng chia sẻ của máy** kèm ảnh sơ đồ, file CSV (và KML nếu máy cho) cùng nội dung tóm tắt —
      chạm **Gmail** hoặc **Zalo** trong bảng. (Trình duyệt không tự mở thẳng Gmail / Zalo kèm file được; Chrome trên
      Android không cho chia sẻ file .kml — cần KML thì dùng *Lưu vào máy* rồi gửi file.)
    - **máy tính**: *Gmail* mở thư mới trên Gmail có sẵn tiêu đề và nội dung, đồng thời tải file KML về để kéo vào thư;
      *Zalo* chép **ảnh sơ đồ** vào bộ nhớ tạm — mở Zalo, dán (Ctrl+V) — và tải file KML để gửi kèm.
- **Danh sách**: bấm tên để mở lại khung thông tin (lưu, gửi lại, **đổi tên** ngay ô tên, xoá); ô tick bật / tắt trên bản
  đồ; bấm đường tím trên bản đồ cũng mở khung. Đổi kinh tuyến trục ở trên thì diện tích VN-2000 tính lại.
- **Lưu ý độ chính xác:** GPS điện thoại sai vài mét (dưới tán cây, sát nhà cao còn hơn); diện tích chỉ để **tham khảo**,
  không thay số liệu đo đạc địa chính. Đi chậm, đứng vài giây ở mỗi góc thửa cho kết quả tốt hơn.
- **📂 Nhập GPX, KML** (cạnh nút *Bắt đầu ghi*): muốn **tắt màn hình** khi đi đo thì ghi bằng ứng dụng chạy nền được —
  **Strava** (trang hoạt động trên strava.com → ⋯ → *Export GPX*), **GPSLogger**, OsmAnd… — rồi mở file **.gpx** (hoặc
  **.kml** của Google Earth) ở đây. Mỗi đường đi (`trk` của GPX, Placemark có đường của KML) thành một lộ trình đã lưu, có
  diện tích và đủ các cách lưu file / gửi Gmail, Zalo như trên; dòng *Nguồn* ghi tên file. Chọn được nhiều file một lúc.
  File không có giờ (KML vẽ tay) thì không có dòng *Thời gian*.

### Hoạt động Strava (chủ ứng dụng)

Mục **Hoạt động Strava** chỉ hiện trên máy đã bật chế độ quản trị (như *Thửa đất*) — ứng dụng Strava API của chủ ứng dụng
chỉ cho **chính chủ tài khoản** kết nối. Cách cài phía máy chủ: `cloudflare/HUONG_DAN.md`, mục *Strava*.

- **Kết nối với Strava** → trang của Strava hỏi đăng nhập và cho phép (quyền **chỉ đọc**, gồm cả hoạt động để *Chỉ mình
  tôi*) → quay về ứng dụng. Trước nút có ghi rõ ứng dụng đọc gì, lưu ở đâu, cách rút lại quyền.
- Danh sách **hoạt động** (tối đa 2.000 gần nhất), lọc theo **loại** (đi bộ / leo núi, chạy, đạp xe, khác), **thời gian**
  (7 ngày … tất cả) và **tên** (gõ không dấu được). Đường đi hiện màu cam trên bản đồ (*Hiện trên bản đồ*, *🔍 Phóng tới*).
- Bấm một hoạt động (trong danh sách hoặc trên bản đồ) → khung **📌 Thông tin**: loại, giờ bắt đầu, quãng đường, thời gian,
  leo dốc, tốc độ và **diện tích** khi nối điểm cuối về điểm đầu — mặt phẳng VN-2000 theo kinh tuyến trục đang chọn, tính
  bằng các **điểm GPS chi tiết** đọc từ Strava (lúc đang đọc thì tạm tính theo đường giản lược). **View on Strava** mở hoạt
  động trên Strava; **⬇ Tải GPX từ Strava** tải file của chính Strava — mở file đó bằng **📂 Nhập GPX, KML** ở trên để lưu
  lâu dài, xuất KML / CSV / ảnh, gửi Gmail, Zalo.
- Theo điều khoản Strava API, dữ liệu hoạt động **chỉ hiện cho chính bạn** và **không được lưu**: ứng dụng chỉ giữ trong
  trang đang mở (tải lại trang là đọc lại từ Strava); trên máy chỉ lưu mã truy cập. **Ngắt kết nối**: thu hồi quyền trên
  Strava, xoá mã và dữ liệu Strava trên máy (cũng thu hồi được ở strava.com → *Cài đặt → Ứng dụng của tôi*).

### Trang Hồ sơ (chủ ứng dụng)

Trang riêng **hoso.html** (https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/hoso.html) xem hồ sơ của *Trợ lý hồ sơ* trên điện thoại hoặc máy bất kỳ, không cần trợ lý đang chạy:

- **Bản đồ**: mỗi hồ sơ là một chấm tại tâm thửa, màu theo loại hồ sơ (bỏ tích ở chú giải để ẩn loại đó); bấm chấm xem tên, số biên nhận, tờ/thửa, SĐT (bấm gọi), hẹn trả, 🚗 Chỉ đường.
- **Tìm hồ sơ** theo tên, số biên nhận, SĐT hoặc tờ/thửa (`87/37`); **Tìm thửa** theo xã + tờ + thửa (cả thửa chưa có hồ sơ, kèm chủ sử dụng theo VBDLIS); **bấm lên bản đồ** để xem các thửa có tâm gần điểm đó.
- **Danh sách**: hồ sơ xếp theo hạn trả, bấm để bay tới trên bản đồ.
- **＋ Hồ sơ mới**: nhập ngoài thực địa; toạ độ tự điền tâm thửa theo xã + tờ + thửa. Hồ sơ ghi thẳng lên kho GitHub và hiện ngay (viền đứt, "Chờ trợ lý nhận"); trợ lý trên máy đưa vào QuanLyHoSo.xlsx ở lần bấm ⇅ Đồng bộ GitHub sau, số biên nhận tạm dạng `WEB…`.

Trang không chứa dữ liệu: hồ sơ nằm trong kho GitHub **riêng tư** TROLY_HOSO, trang đọc / ghi thẳng bằng mã truy cập (fine-grained token, chỉ kho TROLY_HOSO, quyền *Contents: Read and write*) mà bạn dán lần đầu — mã chỉ lưu trên máy đó, nút **Đổi mã** để xoá. Dữ liệu cho web (`data/web/hoso.json`) do trợ lý xuất mỗi lần đồng bộ GitHub, không có CCCD, năm sinh, địa chỉ thường trú.

**Trợ lý hồ sơ bản đầy đủ, online:** https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/troly.html (bảng, form, tiến độ, báo cáo, xuất Word / Excel) chạy ngay trong trình duyệt, không cần trợ lý trên máy; dùng chung mã truy cập với hoso.html. Trang này cũng không chứa dữ liệu.

## 14. Công cụ trắc địa (khối lượng, bài toán, công thức)

Bấm biểu tượng **📐 Trắc địa**. Mặc định là **❓ Hỏi từng bước**, trả lời lần lượt năm câu rồi bấm **Tính**:

1. **Phần trước** lấy từ đâu: DEM, bình đồ AutoCAD, hay point cloud / file điểm đo. Mở file ngay tại câu hỏi hoặc chọn bề mặt đang mở. Bình đồ, point cloud: chọn đúng kinh tuyến trục trước khi mở.
2. **Phần sau**: DEM, bình đồ, point cloud, **cos cố định**, hoặc mặt chuẩn theo mép vùng (đống vật liệu, hố đào).
3. **Thuật toán**: **Tất cả, để đối chiếu** (nên dùng), hoặc chỉ một: lưới ô vuông, ApLAS 2025, mặt cắt, so từng điểm bình đồ. Thuật toán không hợp với hai phần đã chọn bị mờ và ghi rõ lý do.
4. **Vùng tính**: cả phần chung, vẽ trên bản đồ, tự nhận, nhập từ file, hoặc vùng đã có. Mặt cắt thì chọn hoặc vẽ tuyến.
5. **Cos và thông số**: cos so sánh, cỡ ô, khoảng cách mặt cắt…

Bấm vào câu đã trả lời để đổi, các câu khác giữ nguyên nếu còn hợp lệ: đổi riêng thuật toán hoặc cos rồi tính lại để đối chiếu. **⇅ Đổi chỗ trước – sau** đảo hai bề mặt. Quy ước chung: đào (dương) là phần trước cao hơn phần sau, tức phần bị lấy đi hoặc nằm trên cos; đắp (âm) là ngược lại.

**Tất cả, để đối chiếu** chạy lưới ô vuông, ApLAS, mặt cắt song song phủ trọn vùng (Điều 12 Thông tư 34/2018/TT-BCT) và đường đồng mức trên cùng một vùng, kèm hai cách lưới thưa để tham khảo. Bảng ghi khối lượng, độ lệch so với lưới ô vuông và diện tích mỗi cách tính được. Khi một bên là bình đồ đang mở thì có thêm chênh cao tại các điểm của bình đồ. Các cách tính khớp nhau chỉ cho thấy phép tính ổn định, không chứng minh độ cao của hai bề mặt là đúng.

Dưới bảng có **📄 Báo cáo Word**, **🖨 Xem, in PDF** và **⬇ Excel**: kết quả, số liệu tính, bảng đối chiếu, bản vẽ chênh cao, mặt cắt điển hình, bảng mặt cắt, cách tính và toạ độ ranh vùng. Mở *Thông tin ghi trên báo cáo* để điền tên công trình, đơn vị, người lập, người kiểm tra (lưu trên máy đang dùng).

**🔎 Kiểm tra độ hợp lý** chạy kèm khi so hai bề mặt (cách tính riêng lưới ô vuông thì bấm nút cùng tên dưới bảng kết quả). Đất ngoài vùng tính coi như không đổi, nên chênh cao ở đó phải quanh 0. Ứng dụng xét:

- Lệch chung giữa hai phần, độ tin của số lệch, và ảnh hưởng tới khối lượng (có dòng tính lại nếu trừ lệch chung).
- Lệch có quy luật: phần sau bị nghiêng, lệch mặt bằng, hoặc chênh theo độ cao địa hình.
- Tản mát lớn, dấu hiệu còn cây cối, nhà cửa.
- Từng chỗ bất hợp lý: cao lên trong vùng khai thác, hạ thấp vượt ra ngoài ranh, thay đổi lớn ngoài vùng, gai nhọn, hố lõm, thiếu số liệu, điểm ghi chú của bình đồ lệch khác thường.

Mỗi chỗ có số trên bản đồ và trong danh sách, bấm vào để xem cao độ trước, sau và cách hiểu. Phần đất ngoài vùng được tô màu: tím là phần sau cao hơn, xanh là thấp hơn. Báo cáo có mục riêng kèm sơ đồ và bảng toạ độ. Ứng dụng chỉ nêu dấu hiệu; muốn biết bề mặt nào sai cần điểm đo kiểm tra trên nền cứng không đổi.

File LAS trên 30 triệu điểm được đọc hết và lấy thưa đều (tên bề mặt ghi rõ 1/mấy điểm); LAZ giới hạn 30 triệu điểm.

Bấm **🧰 Từng công cụ** để dùng các thẻ riêng như trước. Có tám thẻ (⛏ Khối lượng, ⇄ So DEM, 🗺 So bình đồ, ✂ Mặt cắt, 🎯 Kiểm tra DEM, ☁ Mây điểm, 🗺 Bình đồ, 📐 Bài toán); kết quả nào cũng kèm **công thức và số thay vào** (hiển thị bằng KaTeX —
cần mạng lần đầu để tải; không tải được thì công thức hiện dạng chữ).

**⛏ Khối lượng** — khối lượng đào / đắp trong một vùng so với một mặt chuẩn, từ **DEM** đã mở ở mục *Lớp file*:

1. Mở DEM (GeoTIFF độ cao một kênh — Metashape, Pix4D…; nên là DEM mặt đất đã lọc nhà cửa, cây cối) ở mục 10 — hoặc
   **dựng bề mặt từ điểm đo / đám mây điểm** ngay trong thẻ (khung *📍 Bề mặt từ điểm đo*, xem dưới).
2. Chọn **vùng tính**: bấm **⬠ Vẽ vùng** ngay trong thẻ (vẽ xong vùng được chọn sẵn), hoặc chọn một vùng đã vẽ ở mục 11,
   hoặc **ranh thửa ở bảng Kết quả** (các điểm nối theo thứ tự tên điểm).
3. Chọn **mặt chuẩn**: *mặt phẳng qua mép vùng* (bình phương nhỏ nhất qua độ cao dọc ranh — hợp với đống vật liệu, hố
   đào trên nền dốc), *cao trình cố định* (nhập z₀ — vd tính tới cao trình thiết kế), *cao độ thấp nhất* hoặc
   *trung bình* trên mép vùng.
4. **Cỡ ô tính**: *Tự chọn* lấy mức chi tiết nhất mà vẫn ≤ 6 triệu ô; chọn mức thô hơn để tính nhanh vùng rộng.
5. Bấm **Tính khối lượng** → bảng kết quả (khối lượng đào, đắp, chênh lệch, số ô, diện tích, cao độ thấp / cao nhất),
   nút ⤢ phóng tới vùng, 📋 sao chép, ⬇ CSV, và **phân vùng trên bản đồ**:
   - Vùng tính tô theo **cấp chiều cao**: đỏ đậm dần = đào sâu dần (cos tự nhiên cao hơn mặt chuẩn), xanh đậm dần = đắp
     dày dần; bảng các cấp ghi **diện tích và khối lượng từng cấp** (tính đúng tới từng ô DEM). *Phân cấp mỗi*: tự động
     (≤ 6 cấp mỗi phía) hoặc chọn bước 0,05 m … 500 m.
   - **Bấm hàng *Đào* hoặc *Đắp*** trong bảng kết quả (hoặc nút *Chỉ đào / Chỉ đắp*) → bản đồ chỉ hiện phần đó; **bấm một
     cấp** trong bảng các cấp → chỉ cấp đó nổi màu, phần còn lại mờ; bấm lại để bỏ chọn.
   - **Đường đồng mức**: *chênh cao Δz* (đường đen đứt đậm = **ranh giới đào – đắp**, Δz = 0; nhãn +5, −2… m) hoặc
     *cos tự nhiên* (đường đồng mức cao độ DEM, nhãn cos).
   - **Lưới ô vuông cos** (tự động hoặc 1 … 500 m, nút theo toạ độ VN-2000 chẵn): mỗi nút ghi **đào / đắp** (chiều cao
     thi công), **TK** = cos mặt chuẩn / thiết kế, **TN** = cos tự nhiên — như bản vẽ san nền; phóng to bản đồ để thấy nhãn.
     ⬇ *CSV lưới cos* xuất bảng TT, X, Y, Zht, Ztc, Vi như bảng kết quả của VolMining.
   - **Bấm vào bất kỳ chỗ nào trong vùng tính** → ô thông tin (cột trái) ghi cos tự nhiên, cos mặt chuẩn, chiều cao đào /
     đắp tại điểm và thuộc cấp nào.
   - 👁 ẩn / hiện toàn bộ lớp phân vùng.
   - **So sánh phương pháp** (theo Chuyên đề 1 — TS. Trần Trung Anh): lưới ô DEM, đường đồng mức
     V = h·((S₀ + Sₙ)/2 + S₁ + … + Sₙ₋₁), lưới ô vuông thưa lấy giá trị tại tâm ô (như VolMining với Grid = L) và lưới
     ô vuông 4 góc V = S/4·(h₁ + h₂ + h₃ + h₄), kèm % lệch.

Cách tính (**phương pháp lưới ô vuông**): mỗi ô DEM có tâm nằm trong vùng là một lăng trụ đáy *a* (= cỡ ô²), cao
Δz = z − z₀; V<sub>đào</sub> = a·Σ(Δz > 0), V<sub>đắp</sub> = a·Σ|Δz < 0| — như phần mềm *VolMining* của TS. Trần Trung Anh
(ĐH Mỏ - Địa chất). Diện tích, thể tích tính trên mặt phẳng VN-2000 theo kinh tuyến trục của DEM. Kiểm thử: bán cầu
R = 200 m ở ô 1 m sai số 0,0008 % so với lý thuyết (16 755 161 m³); với DEM thật, kết quả khớp tính độc lập bằng Python
tới 0,1 m³.

Mục *Sai số độ cao DEM, thể trọng, hệ số nở rời* (không bắt buộc):
- **σ<sub>h</sub>** — sai số trung phương độ cao của DEM: chọn theo **Bảng 3, Điều 9 Thông tư 07/2021/TT-BTNMT** (ảnh UAV:
  0,125 m / 0,25 m / 0,80 m / 1,70 m ứng với khoảng cao đều 0,5 / 1 / 2,5 / 5 m) hoặc nhập theo kết quả đo kiểm tra DEM.
  Ứng dụng báo hai mức sai số khối lượng: **hệ thống** σ<sub>h</sub>·N·a (cả vùng lệch cùng chiều — giới hạn trên) và
  **ngẫu nhiên** σ<sub>h</sub>·a·√N (sai số từng ô độc lập); thực tế nằm giữa hai số.
- **Thể trọng nguyên khối D** (t/m³) → khối lượng đào tính bằng **tấn**; **hệ số nở rời K<sub>nr</sub>** → thể tích ở
  trạng thái nở rời (định nghĩa: Điều 3 Thông tư 34/2018/TT-BCT; lấy theo tài liệu cơ lý đá).
- Dòng **sai lệch diện tích lưới ô** (N·a − S)/S cho biết lưới ô phủ vùng sát tới đâu (ô càng nhỏ càng sát).

**📍 Bề mặt từ điểm đo / đám mây điểm** (khung ở đầu thẻ ⛏ và ⇄) — như phần mềm **VolMining** (TS. Trần Trung Anh,
ĐH Mỏ - Địa chất): chọn file điểm → ứng dụng dựng **lưới tam giác** (Delaunay) rồi nội suy tuyến tính độ cao tại tâm từng ô
lưới (như `griddata` "linear" của Matlab). File nhận:
- **TXT / CSV / XYZ / DAT** — mỗi dòng có X (Bắc), Y (Đông), Z; tên điểm, mã điểm, thứ tự Đông trước Bắc (file .dat máy đo),
  dấu phẩy thập phân đều tự nhận; dòng không đọc được bị bỏ và báo số dòng.
- **LAS 1.0–1.4** (định dạng điểm 0–10) và **LAZ** (LAS nén — giải nén ngay trên máy bằng **laz-perf** WebAssembly,
  Apache-2.0, tải từ jsDelivr lần đầu; file ≤ 1,5 GB). Ô *chỉ lấy điểm mặt đất (lớp 2)* bật sẵn — nên lọc địa vật trước.
- **PLY** ascii hoặc nhị phân (phần tử vertex x, y, z; x = Đông, y = Bắc — tự nhận nếu ngược). Toạ độ phải là VN-2000 gốc —
  nếu phần mềm đã *dời gốc* (global shift) khi xuất, ứng dụng báo để xuất lại.
Toạ độ theo kinh tuyến trục đang chọn ở mục 🧭 Chuyển đổi. *Cỡ ô lưới* tự động theo mật độ điểm (hoặc chọn 0,1 … 10 m);
*Cạnh tam giác dài nhất*: mặc định **Tự động — bỏ tam giác dài ở mép**: lưới tam giác phủ cả bao lồi nên chỗ lõm, khoảng trống
ngoài khu đo bị lấp bằng tam giác rất dài (màu "lem" ra ngoài phần có số liệu) → bóc dần từ mép vào các tam giác có cạnh mép dài hơn
max(10 × trung vị, 2 × phân vị 99 %) độ dài cạnh (kiểu χ-shape, Duckham và cs., 2008), bỏ cả "cầu" nối tới vài điểm lẻ ở xa; vùng thưa bên trong
không bị khoét. Chọn *Không giới hạn* để phủ cả bao lồi như *griddata*. Bề mặt dựng xong có trong các danh sách DEM, kèm
vùng tính **ranh dữ liệu điểm đo** (hoặc bao lồi); dùng như DEM: khối lượng so với mặt chuẩn, hoặc so 2 bề mặt (hai lần đo, hiện trạng – tham chiếu).
Điểm chỉ đọc trên máy. Thư viện lưới tam giác **Delaunator 5.1.0** (ISC, Mapbox) tải từ jsDelivr khi dùng lần đầu.

**🗺 So bình đồ** — so DEM (ảnh bay, LiDAR) với bình đồ AutoCAD:
1. Mở DEM ở 📂 Lớp file; ở thẻ này bấm **📂 Mở bình đồ (.dwg, .dxf)**, chọn đúng **kinh tuyến trục của bình đồ**. Lớp đồng mức, điểm độ cao tự nhận; nhận sai thì sửa ở thẻ 🗺 Bình đồ.
2. Bấm **So DEM với bình đồ** (cả khu, hoặc vùng chọn / vẽ).

- **Chênh độ cao** v = Z DEM − Z bình đồ tại từng điểm ghi chú và dọc đường đồng mức: lệch trung bình, sai số trung phương, độ tản mát, số điểm trong / vượt sai số cho phép (theo khoảng cao đều của bình đồ, Bảng 3 Điều 9 Thông tư 07/2021/TT-BTNMT). Điểm trên bản đồ: xanh lá trong sai số cho phép, cam tới 2 lần, đỏ vượt; bấm điểm để xem số. ⬇ CSV từng điểm.
- **Khối lượng chênh** giữa hai bề mặt, tô màu chỗ cao hơn / thấp hơn như thẻ ⇄. Chọn bình đồ là địa hình *trước* (bản đồ cũ → hiện trạng) hay *sau* (hiện trạng → thiết kế).
- **Trừ phần lệch đều của DEM:** DEM bay chụp hay lệch cả khu một hằng số (độ cao trắc địa – độ cao thuỷ chuẩn, khác mốc gốc). Đánh dấu ô này thì ứng dụng trừ trung vị chênh cao tại các điểm ghi chú rồi mới tính khối lượng; file DEM không đổi.
- **✂ Mặt cắt DEM – bình đồ:** chuyển sang thẻ ✂, chọn sẵn hai bề mặt; vẽ tuyến là có mặt cắt vẽ cả hai đường (DEM gốc, chưa trừ phần lệch đều).
- Bình đồ cũng có sai số riêng và có thể đo khác thời điểm, nên kết quả để tham khảo, không thay đo kiểm tra thực địa (thẻ 🎯 Kiểm tra DEM).

**⇄ So DEM — chuỗi nhiều lần đo** (khung *📅 Chuỗi nhiều lần đo* trong thẻ ⇄): tích chọn ≥ 3 DEM / bề mặt, xếp theo thứ tự
thời gian (⬆ ⬇), bấm *Tính chuỗi*:
- **CM** (cộng dồn) — trừ từng cặp lần đo liên tiếp (kỳ 1, kỳ 2…) rồi cộng hạ thấp / bồi của các kỳ: thấy cả chỗ đào rồi
  lấp lại giữa các kỳ.
- **FLSM** (đầu – cuối) — chỉ trừ lần đầu với lần cuối: ít cộng dồn sai số DEM khi không có đào lấp lặp lại.
- Bảng từng kỳ + hai cách tính, phần *CM − FLSM* (khối lượng đào rồi lấp lại), **độ khớp thay đổi thuần δ** giữa hai cách
  (về lý thuyết bằng nhau — δ lớn là dấu hiệu DEM lệch nhau). Bấm một kỳ → xem phân vùng của kỳ đó trên bản đồ.
  Theo Wen Y., Yao X. và cs. (2026), *Remote Sensing* 18(4):654.

**⇄ So 2 DEM** — hai lần bay trước / sau cùng một khu (khai thác mỏ, san lấp, sạt lở): Δz = z<sub>trước</sub> − z<sub>sau</sub>;
phần **hạ thấp** (đào, mất đi) và **bồi thêm** (đắp, đổ thải). Hai DEM có thể khác kinh tuyến trục, khác cỡ ô — DEM sau
được đổi toạ độ bằng thuật toán chuyển đổi của ứng dụng rồi nội suy song tuyến vào tâm ô của DEM trước. Vùng tính:
hình vẽ, ranh thửa hoặc *toàn bộ DEM trước* (chỗ DEM sau không có số liệu bỏ qua, báo % thiếu). Với chuỗi nhiều lần bay,
có thể trừ từng cặp liên tiếp rồi cộng dồn (CM) hoặc trừ lần đầu – lần cuối (FLSM) — *Wen, Yao và cs., Remote Sensing
18(4):654, 2026*: cộng dồn bắt được đào – lấp lặp lại, đầu – cuối ít cộng dồn sai số DEM.

**✂ Mặt cắt** — cắt DEM theo một **tuyến** (đường vẽ ở mục ✏️ Vẽ hình, hoặc bấm **〰 Vẽ tuyến** rồi chạm từ đầu tới cuối
tuyến): chọn bề mặt, so với **cao trình cố định** hoặc **bề mặt khác** (lần đo sau), khoảng cách mặt cắt (5 … 50 m — TT 34/2018:
tối đa 10 m với bản đồ 1/500, 20 m với 1/1000) và bề rộng mỗi bên tuyến, bấm *Cắt mặt cắt*:
- **Trắc dọc** dọc tuyến (nâu: mặt đất; đỏ đứt: cao trình; xanh: bề mặt sau; tô đỏ đào / xanh đắp).
- **Mặt cắt ngang** vuông góc tuyến (tại đỉnh gãy lấy phân giác), vẽ từ trái sang phải theo hướng tuyến; diện tích đào / đắp
  từng mặt cắt tính tuyến tính từng đoạn, cắt đúng chỗ Δz = 0; bấm hàng hoặc ◀ ▶ để xem từng mặt cắt (tô đỏ trên bản đồ).
- **Khối lượng** đào / đắp theo Điều 12 TT 34/2018/TT-BCT từ diện tích các mặt cắt, **đối chiếu** với phương pháp lưới ô trên
  đúng dải giới hạn bởi hai đầu các mặt cắt (% lệch).
- ⬇ CSV mặt cắt (lý trình, toạ độ tim, diện tích đào / đắp, cos tim); **➜ Đưa sang bài toán Mặt cắt** để thử công thức khác
  (lăng trụ, trung bình).

**☁ Mây điểm — khối lượng từ đám mây điểm theo thuật toán ApLAS** (phần mềm ApLAS 2025 của TS. Trần Trung Anh, ĐH Mỏ - Địa chất;
làm lại đúng theo mã nguồn hàm tính khối lượng của ApLAS):

1. Chọn **Kinh tuyến trục của file** (ô trong khung *📍 Bề mặt từ điểm đo / đám mây điểm*) — để đặt đám mây điểm đúng chỗ trên bản đồ.
2. Mở các file đám mây điểm **.las / .laz / .ply / .txt** bằng **📂 Mở .las…** (hoặc bấm **📐 Tính khối lượng** ở dòng đám mây điểm trong mục 📂 Lớp file).
   Mở **lần đo trước rồi lần đo sau**: file mở sau tự làm *hiện trạng*, file trước làm *tham chiếu*. File có màu (LAS định dạng 2, 3, 5, 7, 8, 10)
   hiện màu thật trên bản đồ; nút 🎨 / ⛰ / 🙈 đổi giữa màu thật, màu độ cao, ẩn.
3. **Tham chiếu**: đám mây điểm lần đo trước, hoặc **cao trình cố định** (thiết kế).
4. **Vùng bao**: **📂 Nhập…** file Excel như ApLAS (mỗi sheet một vùng bao, 2 cột x y — thứ tự Đông/Bắc tự nhận), CSV / TXT, DXF (đường khép kín),
   hoặc **⬠ Vẽ** trên bản đồ. File Excel nhiều sheet → chọn *tất cả vùng bao* để tính một lượt như ApLAS.
   Hoặc **✨ Tự nhận** — không cần khoanh: ứng dụng tự nhận vùng cần tính, chọn sẵn và **tính ngay** (xem *✨ Tự nhận vùng* dưới đây).

**✨ Tự nhận vùng tính khối lượng** (nút ✨ ở thẻ ☁ Mây điểm, ⛏ Khối lượng, ⇄ So DEM; tuỳ chọn trong *✨ Tự nhận vùng — tuỳ chọn* ở thẻ ☁):
- **Nhận theo**: *tự động* — có bề mặt tham chiếu (lần đo trước) thì nhận **vùng thay đổi giữa hai lần đo**; chỉ một bề mặt / so với cao trình thì
  nhận **khối nổi / hố lõm so với mặt nền** (đống vật liệu, hố, bán cầu như file Cau2.las); hoặc **vùng có dữ liệu chung** của hai bề mặt.
- Cách làm: đọc hai bề mặt trên một lưới ô (tới ~360 000 ô, không mịn hơn ô dữ liệu) → ô có |ΔZ| vượt **ngưỡng** (tự động = 3 lần sai số trung phương nhiễu,
  σ = 1,4826 × trung vị độ lệch tuyệt đối ở phần gần như không đổi, không dưới 0,05 m; *vùng thay đổi* trừ lệch hệ thống giữa hai lần đo) → làm sạch
  (bỏ ô lẻ, lấp khe 2 ô, bỏ cụm nhỏ, lấp lỗ) → **nới ra một lề** (tự động = max(2 ô, 3 khoảng cách điểm)) để không cắt hụt chân đống / mép hố — phần
  |ΔZ| còn dưới ngưỡng — nhưng vẫn trong phần có dữ liệu → lần ranh từng cụm thành **vùng bao** (mỗi cụm một vùng, như file vùng bao nhiều sheet).
- *Khối nổi / hố lõm*: mặt nền phẳng hoặc nghiêng đều, dựng từ mép khu đo rồi khớp bình phương nhỏ nhất có trọng số Tukey (đống, hố chiếm quá nửa vùng
  vẫn không kéo lệch). Nền gồ ghề (đồi núi) thì dùng hai lần đo.
- Thẻ ☁ tính tất cả vùng một lượt; thẻ ⛏ / ⇄ chọn vùng lớn nhất (các vùng khác có trong danh sách *Vùng tính*). Bỏ tích *Tính khối lượng ngay* nếu chỉ muốn
  xem vùng trước. Kiểm chứng: Cau2.las, cao trình 0 m, D 1 m → tự nhận vòng tròn chân bán cầu + lề 18 m (155 398 m²), V′ 17 221 089,35 m³ so với
  đáp án 2/3·π·200³ + 3 × 155 398 = 17 221 354,42 m³ (−0,0015 %); hai chu kỳ ApLAS → 2 vùng thay đổi (ngưỡng tự động 0,22 m, lệch hệ thống −9 cm),
  hạ thấp 57 591 m³ trong 13 679 m² (vùng bao cả khu ApLAS: 58 555 m³ — phần chênh chủ yếu là lệch hệ thống −9 cm ở chỗ không đổi).
5. **Cạnh ô lưới D** (mặc định 5 m) và số chữ số làm tròn → **Tính khối lượng (ApLAS)**.

Cách tính (giống ApLAS): lưới ô vuông cạnh D phủ vùng bao mở rộng thêm D mỗi phía; mỗi ô lấy phần nằm trong vùng bao (diện tích S, trọng tâm);
độ cao hiện trạng / tham chiếu **nội suy lân cận tự nhiên (Sibson)** tại trọng tâm — ngoài bao lồi các điểm lấy điểm gần nhất, điểm trùng toạ độ lấy Z trung bình
(như MATLAB `scatteredInterpolant(…, 'natural', 'nearest')`); ΔZ = Z<sub>ht</sub> − Z<sub>tc</sub>, V = ΔZ·S. **Đào** = tổng V dương, **Đắp** = tổng V âm,
sai lệch diện tích (ΣS − S vùng bao)/S vùng bao. Với hai lần đo: *Đắp (âm)* là khối lượng bị hạ thấp — đã khai thác; *Đào (dương)* là phần bồi thêm.

- Bảng từng ô (tên ô kiểu Excel A1, B1…), ô lưới tô màu trên bản đồ (đỏ ΔZ ≥ 0, xanh ΔZ < 0, đậm theo |ΔZ|), phóng to thấy tên ô và V; bấm ô xem chi tiết.
- **⬇ Excel (ApLAS)** — bảng 9 cột như ApLAS (X tâm ô, Y tâm ô, Z<sub>ht</sub>, Z<sub>tc</sub>, ΔZ, S, V, hàng, cột), mỗi vùng bao một sheet tên `Volume1 "…m3"`;
  **⬇ DXF (ApLAS)** — bản vẽ ô lưới lớp `V1_region`, `V1_Cell`, `V1_Volume` như ApLAS; **⬇ CSV**.
- Dòng **Đối chiếu**: cùng vùng bao tính bằng lưới mịn của ứng dụng (lưới tam giác, nội suy tuyến tính, ô có tâm trong vùng) — để thấy mức chênh do cách nội suy và cỡ ô.
- Kiểm chứng với bộ dữ liệu mẫu ApLAS (2 chu kỳ LAS, vùng bao 9 đỉnh, D = 5 m): 1 239 / 1 239 ô trùng bảng kết quả ApLAS (lệch < 0,0000001 m),
  tổng −58 162,07 m³, đào 392,96 m³, đắp −58 555,03 m³; file DXF xuất ra giống hệt file của ApLAS.
- **Toạ độ giả định**: file điểm / vùng bao có toạ độ ngoài miền VN-2000 (file kiểm tra, toạ độ cục bộ) vẫn mở được — chỉ tính ở thẻ ☁, không hiện trên bản đồ
  (kết quả có hình xem nhanh các ô); vùng bao chọn *⬡ Bao lồi* / *▭ Khung chữ nhật bao điểm đo* của chính đám mây điểm, hoặc file vùng bao cùng hệ.

**🧪 Kiểm tra thuật toán bằng hình mẫu** (trong thẻ ☁, mục gập *Kiểm tra thuật toán…*) — giống kiểm tra *tổng 3 góc tam giác = 180°*:
hình biết trước thể tích **V (đáp án)** → tạo đám mây điểm **mặt trên** (hiện trạng) và **mặt dưới** (tham chiếu) → tính **V′** bằng đúng thuật toán ở trên → so V′ với V.

| Hình mẫu | Đáp án | Kết quả mong đợi |
|---|---|---|
| Cục gạch dài a × rộng b × cao c (xoay tuỳ ý) | V = a·b·c | **V′ = V tuyệt đối** (mặt phẳng nội suy đúng; kiểm phần cắt ô theo vùng bao, V = ΔZ·S) |
| Bán cầu bán kính R | V = ½·4/3·πR³ = 2/3·πR³ | sai số rất nhỏ, chỉ do nội suy mặt cong từ điểm rời rạc |
| Chỏm cầu bán kính R, cao h | V = πh²(3R − h)/3 | như trên |
| Nón bán kính đáy R, cao h | V = πR²h/3 | như trên |

- Nhập kích thước, **khoảng cách điểm**, cao độ mặt đáy → **🧪 Tạo hình mẫu và tính**: hình đặt ở tâm bản đồ (VN-2000 theo kinh tuyến trục đang chọn),
  tự chọn hiện trạng / tham chiếu / vùng bao rồi tính; kết quả có mục **🧪 Kiểm tra thuật toán**: V đáp án, V′, chênh V′ − V, **δ %**, đối chiếu lưới mịn, kết luận.
- **⬇ LAS mặt trên / mặt dưới, ⬇ Vùng bao .xlsx** — chạy thử cùng hình mẫu ở ApLAS, CloudCompare, Global Mapper.
- **◯ Khớp mặt cầu từ đám mây điểm hiện trạng** — cho file thật của một bán cầu / chỏm cầu đặt trên mặt nền phẳng (vd file kiểm tra *Cau2.las*):
  mặt nền = độ cao gặp nhiều nhất; các điểm nhô lên khớp mặt cầu bằng bình phương nhỏ nhất → tâm, **R**, độ lệch điểm so với mặt cầu → V hình; tự thêm vùng bao
  *◯ vòng tròn bao chân cầu* (chân + lề vài khoảng cách điểm). Đáp án khi tham chiếu là cao trình z<sub>tc</sub>: **V = V hình + (z<sub>nền</sub> − z<sub>tc</sub>)·S<sub>vùng bao</sub>**
  (mặt nền cao hơn cao trình thì phần đế cũng là khối lượng).
- Kiểm chứng: *Cau2.las* (10 000 điểm, bán cầu R = 200 m trên mặt nền +3 m) → khớp R = 200,0000 m, lệch điểm ≤ 0,5 mm; cao trình 0 m, lưới 1 m:
  V′ lệch đáp án −0,0015 % (khung bao 600 × 600 m: 17 834 895,35 / 17 835 160,42 m³; cao trình 3 m: 16 754 895,35 / 16 755 160,42 m³ = 2/3·π·200³).
  Cục gạch 20 × 10 × 3 m xoay 30°: V′ = 600,0000 m³ đúng tuyệt đối.

**🗺 Bình đồ — bản đồ địa hình AutoCAD → tập điểm XYZ / LAS**

1. **📂 Mở bình đồ** (.dwg hoặc .dxf; DWG đổi sang DXF ngay trên máy bằng LibreDWG như ở mục Lớp file).
2. Ứng dụng tự nhận **vai trò từng lớp** — sửa trong bảng nếu sai:
   - *Đường đồng mức*: lớp có nhiều đường mang độ cao chẵn bội số một khoảng cao đều, hoặc tên lớp kiểu CONT, C1/C2, DGM, “đồng mức”…
     Cột **kc** là khoảng cao đều của lớp (tự nhận; đường cái và đường con có kc riêng).
   - *Điểm độ cao*: POINT / khối (INSERT) có Z, có thuộc tính số, hoặc có chữ số đứng sát.
   - *Chữ ghi chú độ cao*: chữ số đứng sát ký hiệu điểm; với điểm đã có Z, lớp chữ ghi khác Z (số hiệu điểm, mô tả) bị loại.
   - *Nhãn đồng mức*: chữ số nằm trên đường đồng mức và là bội số khoảng cao đều.
   - **Z = 0 chưa chắc không phải đồng mức**: lớp đường không có cao độ (bản vẽ 2D, vùng đồng bằng, ven biển) vẫn được nhận là đồng mức khi
     phần lớn chữ số của một lớp chữ nằm trên đường của nó, là bội số một khoảng cao đều ≥ 0,5 m (≥ 3 giá trị khác nhau, nằm trong khoảng độ cao
     của các đồng mức có Z nếu có) và các đường không cắt nhau — số ghi bề rộng đường / suối (“1,5”, “2,3”) hay lưới toạ độ không bị nhận nhầm.
3. Chọn **tỷ lệ bản đồ** (đoán sẵn theo cỡ chữ ghi chú ~ 2 mm), **khoảng cách điểm trên đồng mức** 0,5 / 1 / 2 cm trên bản đồ (1:500 → 2,5 / 5 / 10 m),
   kinh tuyến trục, rồi **Xử lý bình đồ**.

Cách lấy độ cao:
- **Điểm**: Z của điểm (POINT / khối) nếu ≠ 0; không có thì thuộc tính số của khối, rồi đến chữ số đứng sát (ghép chữ – điểm một đối một, gần nhất trước;
  điểm có Z ưu tiên ghép với chữ ghi đúng Z). Chữ độ cao không có ký hiệu: lấy vị trí điểm đặt chữ (tuỳ chọn). Điểm có Z khác chữ ghi chú, Z lệch xa độ cao vùng đo → báo.
  Ký hiệu **Z = 0** không thuộc tính, không chữ: **đọc độ cao xung quanh trước** — 0 nằm trong dải giữa hai đồng mức bao quanh (hoặc độ cao nội suy
  xung quanh ≈ 0) thì **giữ 0** (vùng đồng bằng, ven biển), không thì coi là thiếu độ cao.
- **Đường đồng mức có Z = 0** (nét vẽ phẳng), theo thứ tự:
  1. **theo nhãn** nằm trên đường (xét trong hệ trục của chữ: đường đi qua dải chữ, kể cả đường bị ngắt dưới nhãn);
     nhãn trái với đường kề đã có Z sẵn thì bỏ; nhãn của bộ đồng mức khác (bản vẽ chồng nhiều bộ) bị loại;
  2. **theo đường kề**: bắn tia vuông góc hai bên tìm đường liền kề — hai đường kề đã biết chênh 2 khoảng cao đều → lấy giữa;
     biết một bên → ±1 khoảng cao đều, chọn hướng theo độ cao nội suy (lân cận tự nhiên) từ điểm độ cao và đường đã biết; lan dần cho tới hết;
  3. **Z = 0 hợp lý**: Z = 0 trong bản vẽ chưa hẳn là thiếu độ cao — đường chưa gán được theo nhãn / đường kề mà độ cao xung quanh (điểm ghi chú,
     đường đã biết — nội suy lân cận tự nhiên) ≈ 0 và đường kề đã biết cách 0 không quá một khoảng cao đều thì **giữ 0** (màu xanh mòng két), rồi lan tiếp;
     đường kề cho đúng 0 cũng tính là Z = 0 hợp lý;
  4. còn lại: **gợi ý** = độ cao nội suy làm tròn về bội số khoảng cao đều — chỉ gán khi bấm **✓ Nhận gợi ý** (ở tỷ lệ nhỏ kém tin cậy).
- Bấm một đường trên bản đồ để xem nguồn độ cao, nhãn, đường kề hai bên và **gán độ cao tay**; bấm *Xử lý bình đồ* lần nữa để lan sang các đường kề.
  Bản vẽ toạ độ giả định (không phải VN-2000): không hiện trên bản đồ — xem hình nhanh trong khung kết quả, gán tay ngay trong danh sách *Cần xem lại*.
- Màu đường: xanh lá có Z sẵn · xanh dương theo nhãn · cam theo đường kề · hồng theo gợi ý · tím gán tay · **đỏ chưa có độ cao** · xám đường 3D.
- Kiểm tra: hai đường liền nhau chênh hơn một khoảng cao đều (thiếu đường hoặc sai độ cao), Z không chia hết khoảng cao đều, Z khác nhãn.

**Chuẩn hoá — sự hợp lý giữa đồng mức và điểm ghi chú độ cao** (bản đồ nền nhiều khi “lởm khởm”):
- Mỗi điểm ghi chú: bắn tia 8 hướng tìm đồng mức gặp đầu tiên → điểm phải nằm trong **dải giữa hai đường bao quanh** (trong đường khép kín quanh đỉnh / đáy:
  ± một khoảng cao đều), cho phép lệch **2 lần sai số trung phương độ cao** theo khoảng cao đều (0,5 m → ±0,25; 1 m → ±0,5; 2,5 m → ±1,6; 5 m → ±3,4 m —
  bảng sai số độ cao của quy định kỹ thuật bản đồ địa hình, cùng bảng σh Điều 9 TT 07/2021).
  Bản vẽ chồng nhiều bộ đồng mức (đo mới đè bản đồ cũ): hai lớp có đường cắt nhau là hai bộ khác nhau — điểm chỉ xét với bộ của đường gần nhất.
- Điểm lệch ngoài dải được so tiếp với **các điểm ghi chú lân cận**: lệch xa cả đồng mức lẫn điểm xung quanh (> 3 khoảng cao đều) → **sai thô**
  (gõ nhầm số, ghép nhầm chữ) — mặc định bỏ khỏi tập điểm (ô *Bỏ điểm ghi chú sai thô*); khớp điểm xung quanh → **giữ điểm** (số đo đáng tin hơn),
  báo đồng mức quanh đó lệch.
- Mỗi đồng mức: điểm ở hai dải kề phải cách độ cao đường không quá một khoảng cao đều + sai số; trái với phần lớn → **đồng mức nghi sai** (viền đỏ
  trên bản đồ), kèm **độ cao đề xuất** (bội số khoảng cao đều hợp với nhiều điểm nhất, ưu tiên hợp đường kề). Bấm đường để xem và gán,
  hoặc **✓ Nhận đề xuất chuẩn hoá** cho tất cả (thành gán tay rồi xử lý lại).
- DXF đã gán Z ghi đường nghi sai ở lớp `DM_NGHI_SAI`, điểm lệch đồng mức ở lớp `DIEM_TRAI_DM`; CSV đồng mức có cột *Nghi sai*, *Đề xuất*.

**Mật độ điểm ghi chú độ cao — Thông tư 68/2015/TT-BTNMT**: số điểm ghi chú độ cao (gồm cả điểm đặc trưng và điểm độ cao rải đều) trong 1 dm² trên bản đồ
không ít hơn **10 điểm**; vùng bằng phẳng không vẽ được đường đồng mức không ít hơn **25 điểm**. Lưới ô 1 dm² trên bản đồ (1:500 → 50 × 50 m, 1:1000 → 100 m,
1:2000 → 200 m) trên vùng *ranh dữ liệu bình đồ* (mặc định — bỏ chỗ lõm, khoảng trống không có số liệu, như ranh màu bề mặt), *bao lồi dữ liệu* hoặc vùng chọn; ô cắt mép tính yêu cầu theo tỷ lệ diện tích, ô < 25 % không xét. Ô chưa đạt tô đỏ, phóng to thấy
“số điểm / số cần”.

Xuất: **⬇ XYZ** (Đông Bắc Z) hoặc **XYZ (Bắc Đông)**; **⬇ LAS** 1.2 (lớp 2 mặt đất; *User Data* = nguồn: 1 điểm độ cao, 2 đồng mức, 3 đường 3D, 4 chữ độ cao;
ghi hệ VN-2000 TM-3 EPSG khi kinh tuyến trục có mã) — mở thẳng bằng CloudCompare / Global Mapper, không cần đổi XYZ → LAS; **⬇ DXF đã gán Z** (đồng mức là
POLYLINE có cao độ, lớp theo nguồn độ cao; điểm độ cao là POINT có Z; ô mật độ chưa đạt); **⬇ CSV đồng mức**; **➜ Dựng bề mặt** — lưới tam giác từ tập điểm,
dùng ngay ở ⛏ Khối lượng, ⇄ So DEM, ✂ Mặt cắt, ☁ Mây điểm; màu bề mặt chỉ phủ phần có số liệu (bỏ tam giác có cạnh mép dài hơn 6 cm trên bản đồ).
**🗺 Bản vẽ CAD đè lên bề mặt** — mở chính bản vẽ ở 📂 Lớp file (cùng kinh tuyến trục, màu và lớp như AutoCAD): giao thông, thuỷ hệ, nhà, ranh…
nằm trên ảnh bề mặt; bật / tắt, đổi màu từng lớp ở ☰ Lớp. Lớp địa vật (tên có *giao thông, thuỷ hệ, suối, sông, kênh, đường, nhà, tường, ranh, điện,
thực vật…*) không tự nhận là đường đồng mức dù có cao độ.

**🎯 Kiểm tra DEM** — so độ cao DEM với **điểm đo kiểm tra** ngoài thực địa (các điểm có H ở bảng Kết quả, hoặc file TXT / CSV /
DAT X Y Z theo kinh tuyến trục đang chọn) theo **Điều 9 khoản 1 điểm đ, e, g TT 07/2021/TT-BTNMT** (VBHN 104/2026):
- số chênh vᵢ = Z<sub>DEM</sub> − Z<sub>đo</sub> (DEM lấy song tuyến ở mức chi tiết nhất), **sai số trung phương** m = √([vv]/n) so với
  Bảng 3 (chọn khoảng cao đều 0,5 / 1 / 2,5 / 5 m → 0,125 / 0,25 / 0,80 / 1,70 m);
- **sai số giới hạn** Δ = 2·m<sub>cp</sub>: không điểm nào vượt; **số điểm có |v| trong 70–100 % Δ ≤ 10 %**; số trung bình v̄ cho biết
  DEM có lệch hệ thống không. Mỗi tiêu chí ghi ✓ đạt / ✗ không đạt.
- Điểm trên bản đồ: xanh lá |v| ≤ m<sub>cp</sub>, cam ≤ Δ, đỏ > Δ (bấm điểm xem số chênh); bảng 30 điểm chênh nhiều nhất; ⬇ CSV.
- Nút **Dùng m làm σh** đưa sai số trung phương vừa kiểm tra vào ô *Sai số độ cao DEM* để ước sai số khối lượng.

**📐 Bài toán** — nhập toạ độ VN-2000 (X = Bắc, Y = Đông) hoặc chọn điểm từ bảng Kết quả; góc nhập dạng
`125°30'15"`, `125 30 15,5` hoặc độ thập phân:
- **Bài toán thuận / nghịch**: toạ độ từ phương vị + khoảng cách; khoảng cách, phương vị (có góc phần tư) giữa 2 điểm.
- **Giao hội góc** (đo β<sub>A</sub>, β<sub>B</sub> tại 2 điểm đã biết; chọn P bên trái / phải hướng A → B; tự kiểm tra
  tính lại từ B, cảnh báo khi góc tại P ngoài 30°–150°), **giao hội cạnh**, **giao hội nghịch** (Tienstra — đứng máy tại
  P đo 2 góc tới 3 điểm đã biết; cảnh báo khi P gần đường tròn qua A, B, C).
- **Đo cao lượng giác**: h = S·tgV + i − l + f (hoặc S·sinV với khoảng cách nghiêng), f = (1 − k)S²/2R.
- **Diện tích theo toạ độ (Gauss)** các điểm ở bảng Kết quả.
- **Khối lượng theo mặt cắt** (**Thông tư 34/2018/TT-BCT, Điều 12**): mỗi dòng một mặt cắt `[tên] lý trình diện_tích`
  (lý trình dạng `20`, `0+020` hoặc `Km1+250`); S<sub>nhỏ</sub>/S<sub>lớn</sub> ≤ 2/3 → V = h/3·(S₁ + S₂ + √(S₁S₂)), lớn hơn →
  V = h/2·(S₁ + S₂); khối ven rìa V = h′/3·S; cảnh báo khi các mặt cắt cách nhau quá 20 m (bản đồ 1/1000) / 10 m (1/500).
  Ô *Công thức* chọn thêm **lăng trụ** V = D/6·(A₁ + 4M + A₂) (mặt cắt ngang — Chuyên đề 1, mục 1.3.3: mỗi bộ 3 mặt cắt cách
  đều, mặt cắt giữa M; khoảng lẻ còn lại tính theo TT 34) hoặc trung bình hai mặt cắt.
- **Đổi đơn vị góc**: độ phút giây ⇄ độ thập phân, radian, grad.

Điểm mới tính được (giao hội, bài toán thuận) có nút **📍 Hiện trên bản đồ** và **➕ Đưa vào ô nhập toạ độ** (rồi bấm
*Chuyển đổi* để có WGS84, xuất file…).

Nguồn công thức: Trần Trung Anh (2024), *Chuyên đề 1. Nghiên cứu lựa chọn phương pháp tính toán khối lượng khai thác mỏ
bằng công nghệ UAV và công nghệ quét LiDAR mặt đất* và *Chuyên đề 2. Xây dựng module phần mềm tính toán khối lượng khai thác
mỏ…* (VolMining), ĐH Mỏ - Địa chất — mặt cắt ngang, đường đồng mức, lưới ô vuông, đám mây điểm; Ghilani C.D., Wolf P.R., *Elementary Surveying: An Introduction to Geomatics* (Pearson) — bài toán
thuận nghịch, giao hội, đo cao lượng giác, diện tích Gauss, lưới ô vuông; Porta J.M., Thomas F. (2009), *Concise Proof of
Tienstra's Formula*, J. Surv. Eng. 135(4):170–172; Trần Trung Anh (2024), *Xây dựng thuật toán tính khối lượng khai thác
mỏ từ đám mây điểm của LiDAR UAV*, ĐH Mỏ - Địa chất; Yılmaz N. (2018), *Volume Calculation Through Using Digital
Elevation Models Created by Different Interpolation Methods*, FIG Congress 2018 (đổi quy tắc tích phân hình thang /
Simpson không làm đổi sai số — sai số chủ yếu do DEM); Thông tư 34/2018/TT-BCT (Bộ Công Thương); Thông tư
07/2021/TT-BTNMT (VBHN 104/2026/VBHN-TT-BNNMT). Đây là công cụ tính hỗ trợ — số liệu nghiệm thu chính thức theo quy định
của ngành và đơn vị.

## 15. Nguồn dữ liệu

| Dữ liệu | Nguồn | Ghi chú |
|---|---|---|
| Nền hành chính (zoom ≤ 9): 34 tỉnh, biên giới, QĐ. Hoàng Sa, QĐ. Trường Sa, nước láng giềng | **Bản đồ hành chính Việt Nam tỷ lệ 1:1.000.000** — Cục Đo đạc, Bản đồ và Thông tin địa lý Việt Nam (Bộ Nông nghiệp và Môi trường), 02/2025. Ranh giới tỉnh theo **Nghị quyết 202/2025/QH15**. Biên tập: **đề tài KH&CN cấp cơ sở NV25-44** *"Xây dựng chuỗi bản đồ hành chính Việt Nam tỷ lệ nhỏ phục vụ công bố khoa học của Trường Đại học Mỏ - Địa chất"*, chủ nhiệm **TS Trần Trung Anh**, 10/2025 | Chuyển từ hệ Lambert *BD1trieu_VN2000* sang WGS84 bằng chính 7 tham số của ứng dụng; đơn giản hoá ranh ~30 m. Tỷ lệ nhỏ: chỉ để xem tổng quan, **không dùng xác định ranh thửa**. Vị trí các nhãn *Biển Đông* và tên nước láng giềng đặt theo bố cục bản đồ NV25-44 |
| Bản đồ đường phố | © **OpenStreetMap contributors**, giấy phép ODbL | openstreetmap.org/copyright |
| Ảnh vệ tinh | **Esri World Imagery** (Esri, Maxar, Earthstar Geographics) | Độ phân giải tuỳ vùng |
| Địa hình nền 3D (ngoài DEM, khi bật *Xem 3D*) | **Terrain Tiles** — Mapzen (Linux Foundation), Registry of Open Data on AWS (registry.opendata.aws/terrain-tiles), mã hoá Terrarium tới mức 15; dữ liệu SRTM, GMTED2010 (U.S. Geological Survey), ETOPO1 (NOAA)… theo trang ghi công của Tilezen/joerd | ~30 m ở Việt Nam. Chỉ hiển thị, không lưu. Mục 10 |
| Phiên bản ảnh vệ tinh các năm (ô *Phiên bản ảnh*) | **Esri World Imagery Wayback** — livingatlas.arcgis.com/wayback (Esri, Maxar, Earthstar Geographics, and the GIS User Community): danh sách phiên bản `waybackconfig.json`, ô ảnh và *tilemap* của wayback.maptiles.arcgis.com; ngày chụp, hãng ảnh, vệ tinh, độ phân giải, độ chính xác từ lớp siêu dữ liệu **World Imagery Metadata** của từng phiên bản (metadata.maptiles.arcgis.com) | Chỉ hiển thị, không tải trước / lưu ảnh. Độ chính xác vị trí của ảnh thường vài mét — không dùng thay số liệu đo. Mục 7 |
| Ảnh vệ tinh Google (nút *Google*) | **Google Maps Platform — Map Tiles API** (2D Tiles, ảnh vệ tinh); nhà cung cấp ảnh từng vùng theo chuỗi bản quyền Google trả về, hiện ở góc dưới trái bản đồ | Dùng theo điều khoản Google Maps Platform: không tải trước / lưu ảnh; khoá của chủ ứng dụng, giới hạn theo trang web và hạn mức theo ngày. Mục 7 |
| Lớp quy hoạch Hướng Hóa | **Bản đồ điều chỉnh quy hoạch sử dụng đất đến năm 2030 huyện Hướng Hóa** | Chỉ để tham khảo (mục 8) |
| Giá đất | **Nghị quyết 41/2026/NQ-HĐND** ngày 09/12/2026 của HĐND tỉnh Quảng Trị, hiệu lực 01/01/2027 (Phụ lục I đất ở; II TMDV, SXKD phi nông nghiệp; III khu kinh tế, cửa khẩu, cảng hàng không, cao tốc; IV KCN, CCN; V minh hoạ), sửa đổi **Nghị quyết 12/2025/NQ-HĐND** ngày 11/12/2025; giá đất nông nghiệp, khoáng sản và giá so sánh theo NQ 12/2025. Số liệu dạng bảng do chủ ứng dụng cung cấp, đã đối chiếu bản quét các phụ lục của cả hai nghị quyết | Hình đoạn đường dò theo mạng đường © **OpenStreetMap contributors** (ODbL), dữ liệu tải qua **Overpass API** (maps.mail.ru); một phần bằng **OSRM** (routing.openstreetmap.de, FOSSGIS). Vùng Hướng Hóa chia đoạn theo hình thửa **VBDLIS** (chỉ dùng để tìm đầu đoạn, không đưa hình thửa hay tên chủ lên ứng dụng). Mục 9 |
| Tham số chuyển đổi VN-2000 ⇄ WGS84 (7 tham số) | **Quyết định số 05/2007/QĐ-BTNMT** ngày 27/02/2007 của Bộ Tài nguyên và Môi trường *về sử dụng hệ thống tham số tính chuyển giữa Hệ tọa độ quốc tế WGS-84 và Hệ tọa độ quốc gia VN-2000* | Dịch gốc −191,90441429 m; −39,30318279 m; −111,45032835 m · góc xoay −0,00928836″; 0,01975479″; −0,00427372″ · tỉ lệ k = 1,000000252906278 (cũng là bộ EPSG:6960, Coordinate Frame) |
| Nhận dạng chữ (OCR) | **Tesseract.js 7.0.0** (Apache-2.0) và dữ liệu tiếng Anh *eng* của Tesseract, tải từ jsDelivr khi dùng | Mục 4 |
| Ảnh bay / ảnh trực giao, DEM | **File của chính người dùng** (mục *Lớp từ file*) — chỉ đọc trên máy, không tải lên mạng; bộ đọc TIFF / GeoTIFF do ứng dụng tự viết (không thư viện ngoài) | Tên file ghi trong danh sách lớp. Mục 10 |
| Định dạng gói ảnh .pmtiles | **Đặc tả PMTiles phiên bản 3** của Protomaps — github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md (mã ô theo đường Hilbert, thư mục ô, giá trị thử); bộ ghi / đọc do ứng dụng tự viết theo đặc tả | Ảnh trong gói là ảnh của người dùng, vẽ bằng thuật toán của ứng dụng. Mục 10 |
| Bảng màu mặc định MicroStation (DGN không có bảng màu), ký hiệu DGN V7, liên kết tô vùng 0x0041 | Thư viện **GDAL / OGR dgnlib** (`dgnhelp.cpp`, `dgnread.cpp`; giấy phép MIT, © 2000 Avenza Systems). DGN V8: ứng dụng tự giải mã (đối chiếu file MicroStation V8i). Tên 8 kiểu nét chuẩn theo tài liệu Bentley MicroStation | Mục 10 |
| Bảng màu AutoCAD (màu chỉ số ACI 1–255) và luật màu ByLayer / ByBlock | Màu 1–249: bảng màu của thư viện **ezdxf** (Manfred Moitzi, giấy phép MIT), khớp hộp chọn màu AutoCAD; dãy xám 250–255 theo hộp chọn màu AutoCAD (51 / 91 / 132 / 173 / 214 / 255). Luật màu, kiểu nét, lực nét, HATCH theo **Autodesk DXF Reference** | Mục 10 |
| Bộ đọc DWG | **LibreDWG** (GNU, GPL-3.0) bản WebAssembly *@mlightcad/libredwg-web 0.9.4* (GPL-2.0), tải từ jsDelivr khi mở file .dwg | Không nằm trong mã nguồn ứng dụng. Mục 10 |
| Vị trí lượt truy cập (tab Thống kê, chỉ chủ ứng dụng thấy) | **Cloudflare** — quốc gia, thành phố ước tính theo địa chỉ mạng (`request.cf` của Cloudflare Workers) | Mức thành phố, có thể lệch; không lưu IP. Mục 18 |
| Mốc trong *Quản lý mốc* | **Người dùng nhập** (gõ tay, file, bảng Kết quả), **GPS của thiết bị** hoặc **chọn trên bản đồ** — nguồn toạ độ ghi theo từng mốc (ô *Nguồn toạ độ*); cách tổ chức tham khảo trang *Mốc đo* của **App ĐĐBĐ** (TS. Nguyễn Tuấn Anh; tài liệu hội thảo App ĐĐBĐ đăng trên makeinvietnam.mic.gov.vn) | Chỉ lưu trên máy người dùng. Biểu tượng tam giác trong file KML là biểu tượng *shapes/triangle* có sẵn của Google Earth (maps.google.com/mapfiles/kml). Mục 12 |
| Lộ trình trong *Ghi lộ trình* | **GPS của thiết bị** người dùng (Geolocation API của trình duyệt, độ chính xác cao), hoặc **file GPX / KML của người dùng** (nút *Nhập GPX, KML* — vd file *Export GPX* của Strava, GPSLogger) | Chỉ lưu trên máy người dùng; chỉ ra ngoài khi người dùng bấm Gửi (qua Gmail / Zalo họ chọn). Mục 13 |
| Hoạt động trong mục *Hoạt động Strava* (chỉ chủ ứng dụng) | **Strava** — Strava API v3 (`/athlete/activities`, `/activities/{id}/streams`), dữ liệu của chính tài khoản đã kết nối; đăng nhập OAuth 2 của Strava | Theo Strava API Agreement và API Policy: chỉ hiển thị cho chính người kết nối, không lưu / tích luỹ toạ độ; liên kết về Strava ghi *View on Strava* (Strava API Brand Guidelines). Mục 13 |
| Công thức của mục 📐 Trắc địa | **Trần Trung Anh (2024), Chuyên đề 1 và 2** (phương pháp tính khối lượng; VolMining — lưới tam giác, nội suy tuyến tính tại tâm ô, bảng TT/X/Y/Zht/Ztc/Vi), ĐH Mỏ - Địa chất; Ghilani C.D., Wolf P.R., *Elementary Surveying: An Introduction to Geomatics* (Pearson); Porta J.M., Thomas F. (2009) — công thức Tienstra, J. Surv. Eng. 135(4); **Trần Trung Anh (2024)** — thuật toán khối lượng lưới ô vuông (VolMining), ĐH Mỏ - Địa chất; **Thông tư 34/2018/TT-BCT** (mặt cắt, thể trọng, hệ số nở rời); **Thông tư 07/2021/TT-BTNMT** (VBHN 104/2026) Bảng 3 sai số độ cao DEM; Yılmaz N. (2018) FIG Congress; Wen Y., Yao X. và cs. (2026) *Remote Sensing* 18(4):654. Hiển thị công thức: **KaTeX 0.16.47** (MIT) tải từ jsDelivr; lưới tam giác từ điểm đo: **Delaunator 5.1.0** (ISC, Mapbox) tải từ jsDelivr; giải nén LAZ: **laz-perf 0.0.7** (Apache-2.0, Hobu Inc.) tải từ jsDelivr | Mục 14 |
| Điểm kiểm tra DEM | **Điểm đo của chính người dùng** (bảng Kết quả hoặc file) — chỉ đọc trên máy | Mục 14 |
| Xem đám mây điểm 3D | **File của chính người dùng** (LAS, LAZ, COPC) — chỉ đọc trên máy; định dạng theo ASPRS LAS 1.0–1.4, đặc tả **COPC 1.0** (Hobu, Inc., copc.io); giải nén **laz-perf 0.0.7** (Hobu, Apache-2.0); làm nổi khối Eye-Dome Lighting (Boucheny, 2009); nền **Esri World Imagery** | Mục 10 |
| Bề mặt từ điểm đo / đám mây điểm, vùng bao | **File của chính người dùng** (TXT, CSV, XYZ, DAT, LAS, LAZ, PLY; vùng bao Excel / CSV / DXF) — chỉ đọc trên máy | Mục 14 |
| Mật độ điểm ghi chú độ cao (thẻ 🗺 Bình đồ) | **Thông tư 68/2015/TT-BTNMT** quy định kỹ thuật đo đạc trực tiếp địa hình phục vụ thành lập bản đồ địa hình và cơ sở dữ liệu nền địa lý tỷ lệ 1:500, 1:1000, 1:2000, 1:5000 — ≥ 10 điểm / 1 dm² bản đồ, vùng bằng phẳng ≥ 25 điểm | Mục 14 |
| Bình đồ AutoCAD (thẻ 🗺 Bình đồ) | **File của chính người dùng** (.dwg, .dxf) — chỉ đọc trên máy; DWG đổi bằng LibreDWG (`@mlightcad/libredwg-web`, GPL) tải từ jsDelivr khi cần | Mục 14 |
| Thuật toán khối lượng đám mây điểm (thẻ ☁ Mây điểm) | **ApLAS 2025** — TS. Trần Trung Anh, nhóm Địa tin học, Trường ĐH Mỏ - Địa chất: mã nguồn hàm tính khối lượng do chủ ứng dụng cung cấp, làm lại bằng JavaScript (`docs/js/aplas.js`) | Mục 14 |
| Công thức chuyển đổi | Trần Trung Anh, Quách Mạnh Tuấn — *Công tác tính chuyển toạ độ trong công nghệ máy bay không người lái có định vị tâm chụp chính xác*, Hội nghị KH Quốc gia về Công nghệ Địa không gian | |

Tên nguồn cũng ghi ở cuối bảng điều khiển (*Nguồn dữ liệu bản đồ*, có ở mọi mục). Trên bản đồ không còn khung chữ nguồn (nút ⓘ).

## 16. Ứng dụng tự nhớ

Kinh tuyến trục, chiều chuyển đổi, dữ liệu nhập lần trước, nền bản đồ, các ô *Nối điểm*,
*Chiều dài cạnh*, *Khoảng cách theo tuyến*, nút *Quy hoạch* và *Giá đất*, **lớp ẩn / màu đổi của bản vẽ CAD** theo tên file (mục 10), các **hình đã vẽ** (mục 11), thẻ đang mở, mặt chuẩn, σ<sub>h</sub>, thể trọng, hệ số nở rời và số liệu nhập của mục **📐 Trắc địa** (mục 14), **sổ mốc và ảnh mốc** (mục 12), **các lộ trình đã ghi / nhập** và lộ trình đang ghi dở (mục 13), mã truy cập Strava và bộ lọc của mục *Hoạt động Strava* (không lưu hoạt động), **file seed DGN** và tuỳ chọn level khi
xuất DGN, **giao diện và độ trong của bảng**, **bố cục tự sắp xếp** (mục 1), bảng điều khiển **ẩn / hiện**, phần đầu **thu gọn** được nhớ cho lần mở sau. Dữ liệu chỉ lưu trên máy bạn, không gửi đi đâu
(riêng việc đếm lượt mở ứng dụng ẩn danh — xem mục 18).

## 17. Xử lý sự cố

| Hiện tượng | Nguyên nhân thường gặp |
|---|---|
| Điểm lệch xa vài km | Sai kinh tuyến trục, hoặc **đảo X và Y** (X phải là số 7 chữ số) |
| Điểm rơi ra biển / nước khác | Nhập ngược vĩ độ và kinh độ ở chiều WGS84 → VN2000 |
| Thửa vẽ hình chéo, xoắn | Tên điểm không theo thứ tự đi vòng quanh thửa |
| Khung vàng "Không đúng định dạng" | Dùng dấu phẩy làm dấu thập phân, hoặc có chữ lẫn vào số |
| Không thấy nút Quy hoạch | Lớp quy hoạch chưa được tạo, hoặc đang mở file trực tiếp trên máy thay vì qua trang web |
| Lớp quy hoạch không hiện | Zoom quá xa — phóng to tới mức 10 trở lên (ranh thửa từ mức 12) |
| Bản vẽ CAD thiếu một số lớp | Lớp đang **tắt / đóng băng** trong bản vẽ được ẩn sẵn như trong CAD — bật trong **☰ Lớp** |
| Điện thoại báo "Chỉ mở được file .kml, .kmz, .dxf, .dgn, .dwg" khi mở file .pmtiles | Trang trên điện thoại còn là bản cũ — kéo trang xuống để tải lại (hoặc đóng tab, mở lại). Bản mới có dòng "…hoặc gói ảnh .pmtiles…" trong mục *Lớp từ file* |
| Điện thoại: bấm *Thêm file* chọn ảnh lớn xong phải chờ lâu mới có % | Android đang chép cả file (từ USB OTG, thẻ nhớ, Drive) vào trình duyệt — thanh báo *Đang lấy file…*. Chép ảnh vào bộ nhớ trong, hoặc xuất **gói ảnh .pmtiles** (nút 📦) trên máy tính rồi mở gói trên điện thoại |
| Lộ trình có đoạn thẳng dài / mất một quãng | Màn hình tắt hoặc chuyển sang ứng dụng khác khi đang ghi — trình duyệt ngừng nhận GPS. Giữ màn hình mở, không chuyển ứng dụng |
| Thanh ghi lộ trình báo "GPS yếu … chưa ghi" | Sai số GPS lớn hơn ngưỡng đã chọn — ra chỗ thoáng, chờ vài giây, hoặc nới ngưỡng *Bỏ điểm GPS sai số trên* |
| Bấm *Gửi Gmail / Zalo* trên điện thoại không thấy file KML | Chrome Android không cho chia sẻ file .kml — gửi kèm ảnh sơ đồ + CSV; cần KML thì *Lưu vào máy* rồi gửi file từ thư mục Tải về |
| *Hoạt động Strava* báo "Strava giới hạn số lần đọc" | Strava cho mỗi ứng dụng khoảng 100 lần đọc / 15 phút, 1.000 lần / ngày (đọc danh sách 1–10 lần, mở mỗi hoạt động 1 lần) — chờ vài phút rồi bấm *⟳ Tải lại* |
| *Hoạt động Strava* báo "quyền đã hết hoặc bị thu hồi" | Đã thu hồi quyền trên strava.com, hoặc Strava đổi mã — bấm *Kết nối với Strava* lại |
| *Tải GPX từ Strava* mở trang đăng nhập Strava / không tải | Trình duyệt chưa đăng nhập strava.com — đăng nhập rồi bấm lại; trên điện thoại nên làm trên máy tính |
| Không thấy nút *Google*, hoặc báo "hết hạn mức" | Chủ ứng dụng chưa cài khoá Google, hoặc ảnh Google đã dùng hết hạn mức miễn phí trong ngày — dùng *Vệ tinh* (Esri), hôm sau thử lại |

## 18. Thống kê truy cập

Khi chủ ứng dụng đã bật (dòng ghi chú ở cuối bảng điều khiển cho biết), mỗi lần mở ứng dụng được đếm **1 lượt
ẩn danh** qua máy chủ Cloudflare của chủ ứng dụng: chỉ ghi ngày, quốc gia, thành phố (do Cloudflare ước tính theo
địa chỉ mạng). **Không** lưu địa chỉ IP, **không** gửi toạ độ, file hay dữ liệu bạn nhập. Trình duyệt bật
*Do Not Track* (*Không theo dõi*) thì không được đếm.

**Dành cho chủ ứng dụng**: mở ứng dụng bằng đường dẫn có `?thongke`
(<https://guitarkhongem.github.io/vn2000-to-wgs84-Plus/?thongke>) một lần — dòng chữ **📊 Thống kê truy cập** hiện ở
cuối bảng điều khiển (máy đó nhớ). Bấm vào chữ để mở bảng thống kê, nhập khoá quản trị → **Xem**: tổng lượt xem, lượt khách, biểu đồ theo ngày, bảng theo quốc gia / thành phố, chọn khoảng thời
gian, hiện các thành phố trên bản đồ, tải CSV, *Không đếm máy này*. Cách dựng máy chủ (miễn phí):
`cloudflare/HUONG_DAN.md` trong mã nguồn.

## Bản Streamlit

Bản Streamlit (https://vn2000-wgs84.streamlit.app/) dùng **cùng thuật toán**. Khác biệt chính: lần đầu mở
phải chờ app "thức dậy"; lớp quy hoạch chỉ vẽ các thửa trong **bán kính** bạn chọn (mặc định 300 m);
*Nối điểm* và *Hiện cạnh* là nút bấm bật/tắt.

---

Tác giả: **Trần Trường Sinh** · 0917.750.555
