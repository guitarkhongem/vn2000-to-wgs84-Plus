# Tư liệu lịch sử công khai (`docs/data/tulieu/`)

Các file ở đây được lớp **Tư liệu** của WebGIS (`docs/js/tulieu.js`) đọc nguyên trạng và phủ lên bản đồ.
Ứng dụng không sửa nội dung file; toạ độ trong file đã là WGS 84, toạ độ VN-2000 hiện trong ô thông tin
được tính bằng `VN.wgs84ToVn2000` (thuật toán của ứng dụng).

## Huong_Hoa_XD837362.kmz — Hướng Hóa • Đối chiếu hồ sơ XD837362

- **Người cung cấp**: chủ ứng dụng (22/12/2026), đồng ý đưa công khai.
- **Nội dung** (theo chính mô tả trong file): các ô lưới 100 m / 1 000 m và điểm đọc từ tư liệu thời chiến
  1968–1971 ở Hướng Hóa (ảnh bản dịch P22, báo cáo của các đơn vị được nêu trong mô tả từng ô, hồ sơ 16, hồ sơ 03,
  sơ đồ Trung đoàn 45), chia 4 thư mục; mỗi ô ghi góc tây nam theo **Indian 1960 / UTM 48N**.
- **Mức tin cậy**: file ghi rõ **chưa xác minh trên thực địa**, "chỉ dùng đối chiếu tư liệu"; các ô là tham chiếu
  lưới trong tư liệu, không phải vị trí đã xác định.
- **Ảnh nền** (3 GroundOverlay): bản đồ địa hình **L7014, tờ 6342 III Hướng Hóa, tỷ lệ 1:50.000, năm 1971**
  (Indian 1960, UTM 48N), nắn theo lưới kilômét và chuyển sang WGS 84 theo phép **EPSG 1542** như ghi trong file.
- **Hiển thị**: thư mục 01 bật sẵn, 02–04 tắt (như trong file); mô tả HTML được lọc chỉ giữ chữ đậm / nghiêng,
  xuống dòng và liên kết http(s).
