# Tóm tắt Cập nhật Giao diện SMT Ratio (10/12 – 11/12/2026)

> **Lưu ý phạm vi:** Bản nối tiếp của *Tóm tắt 08/12 – 09/12*. Chỉ liệt kê các thay đổi mới so với lần push trước, nhìn thấy trực tiếp trên giao diện.

---

## 1. Sidebar, Danh sách Case (Home) & Điều hướng
- **Khung tài khoản ở sidebar** (*Thai Bang · Organization*): Bấm vào mở pop-out có nút **Log out** để quay về màn Login.
- Tooltip tên **Scenario** trên bảng case chỉ hiện khi chữ bị cắt ngắn.
- **Grid view**: Bỏ hiệu ứng nhấc thẻ lên khi hover, chỉ đổi nền.

---

## 2. Các Cửa sổ Pop-up / Modal
- **Camera sources**:
  - Bỏ nhãn phụ **CAM 01 / CAM 02 / CAM 03 / CAM 04**.
  - File đã upload chỉ hiện **thời lượng**, không hiện dung lượng.
  - Giãn khoảng cách giữa các thẻ, giữa dòng file và nút **Replace / Remove**, chữ thoáng hơn.
- **Confirm report** (Bước 4): Mở rộng khung để xem trước toàn bộ báo cáo trước khi chốt.
- Thanh cuộn trong các popup gọn gàng, sát lề phải.

---

## 3. Video & AI Analysis
- **AI analysis overlay trên video**: Trong lúc AI phân tích, video có lớp phủ tối và một khung kính tối hiển thị kết quả sau từng bước, gồm 5 trạng thái **FACTS → ACCIDENT TYPE → CANDIDATE COMPARISON → SIMILAR CASE SEARCH → FAULT ADJUSTMENT**.
  - Phân cấp thông tin chính to, phụ nhỏ; lược bớt chữ.
  - **Fault adjustment** chia 2 cột: mức căn cứ bên trái (**Supported / Possible / No basis**), chi tiết yếu tố bên phải, tỷ lệ `%` là badge nhỏ cuối dòng.
  - Hiệu ứng **chữ chạy từng từ** (streaming) và các mục hiện **lần lượt, tuần tự**, không nhảy vào cùng lúc.
- **Chế độ xem 3D**: Thêm tab **3D** cạnh *1 video / Grid*, mô phỏng tai nạn 3D chạy đồng bộ với thanh timeline.
- **Khung video bên trái**: Giới hạn chiều rộng tối đa và đóng/mở mượt hơn.

---

## 4. Màn hình Chi tiết Case (Bước 1–4)
- **Bước 1 – Compare scenarios**: Nút **Compare** có mũi tên, mở/thu gọn trượt mượt; bỏ tiêu đề và nút **Hide** thừa.
- **Bước 4 – Export** (làm mới theo wireframe *Export & Notice*):
  - Hai tab **Internal report** và **Customer notice**.
  - Quản lý **version**: bản đã confirm chỉ đọc, tạo bản nháp mới không ảnh hưởng bản cũ.
  - Sửa trực tiếp (**Edit** tại chỗ) các mục báo cáo và từng **keyframe event**, không cần mở popup riêng.
  - Xem chi tiết **Accident scenario**, **Selected evidence**, **Adjustment factors** ngay trong Bước 4; xem trước báo cáo dạng trang giấy (PDF) và link kết quả gửi khách hàng.
  - Trạng thái **AI ready / AI analyzing** cho các phần AI tự soạn.
  - Hiện lại **thanh thao tác nổi** ở Bước 4 (có nút **Confirm report**); ẩn khung video mặc định để tập trung vào báo cáo.
