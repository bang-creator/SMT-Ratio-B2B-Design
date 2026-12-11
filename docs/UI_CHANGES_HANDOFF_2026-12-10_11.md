# Tóm tắt Cập nhật Giao diện SMT Ratio (10/12 – 11/12/2026)

> **Lưu ý phạm vi:** Tổng hợp toàn bộ các thay đổi giao diện và tương tác đã hoàn thiện từ sau mốc `09/12/2026` (bao gồm nhánh `design/mimimi` và các cập nhật trên `main` tới `11/12/2026`).

---

## 1. Màn hình Login (Nhánh `design/mimimi`)
- **Làm mới panel giới thiệu bên phải**: Chuyển sang nền 3D sọc xanh (`assets/login/gradient-blue.jpg` / `gradient-silk.jpg`) với chuyển động trôi chậm mượt mà, bỏ lớp phủ tối và bỏ 4 thẻ feature + badge cũ phía trên.
- **Tiêu đề & Story sản phẩm**: Đặt tiêu đề hero cỡ lớn cao hơn trên panel (nhấn màu xanh nhạt ở vế thứ hai), kết hợp danh sách các bước dùng đĩa số tròn trắng.
- **Laptop mockup đồng bộ 5 bước**: Hiển thị khung laptop có viền ring trắng bo trọn cả phần đế, tự động chuyển qua 5 màn hình prototype (`assets/login/laptop/step-1..5.jpg`) đồng bộ với hiệu ứng progress-line từng bước và không bị chớp tối khi đổi màn.

---

## 2. Danh sách Case & Điều hướng chung
- **Tooltip cột Scenario thông minh**: Chỉ bật tooltip mô tả khi tên scenario bị cắt ngắn (`truncate`) trên bảng danh sách case và khung tìm kiếm (`ds-tooltip`), tránh hiện tooltip thừa ở dòng ngắn.
- **Thẻ Grid view**: Bỏ hiệu ứng nhấc thẻ (`translateY`) khi hover để lưới case ổn định hơn, chỉ đổi nền và độ nổi.
- **Thanh cuộn trong pop-up (`ds-dialog`)**: Tinh chỉnh scrollbar `.body.ds-scroll` (`8px`) gọn sát lề phải bên trong các cửa sổ dialog.

---

## 3. Các Cửa sổ Pop-up / Modal
- **Camera sources (`#modal-manage-videos`)**:
  - Bỏ các nhãn phụ `CAM 01`, `CAM 02`, `CAM 03`, `CAM 04` ở phần đầu thẻ camera.
  - File đã upload chỉ hiển thị **thời lượng** (`24s`, `18s`, `13.5s`, `30s`), bỏ thông số dung lượng (`MB`).
  - Mở rộng chiều rộng modal (`740px`), tăng khoảng trắng lề hộp thoại (`24px`), khoảng cách giữa các card (`20px`), padding trong card (`20px`), tăng khoảng cách từ dòng file tới nút `Replace` / `Remove` (`24px`), và nới giãn dòng/chữ nhẹ để dễ đọc hơn.
- **Xác nhận & Xem trước báo cáo (Bước 4)**: Nâng kích thước modal **Confirm report** lên `lg` (`#modal-export-confirm`) để xem rõ bản xem trước trước khi chốt; đưa nút xác nhận báo cáo về thanh thao tác nổi (floating bar) thay vì đặt trong modal PDF preview.

---

## 4. Video, 3D Reconstruction & AI Analysis Overlay
- **Chế độ xem 3D (`3D view`)**: Thêm tab **3D** (icon khối lập phương) ngay cạnh chế độ `1 video` và `Grid` trong thanh điều khiển video, nhúng mô phỏng tai nạn 3D (`assets/reconstruction-3d/index.html`) đồng bộ trực tiếp thời gian tua/phát với master timeline.
- **Khung panel Video bên trái**: Giới hạn chiều rộng tối đa `760px` và thêm hiệu ứng đóng/mở mượt mà (ẩn mặc định khi sang Bước 4 không giật layout; tắt transition trong lúc kéo thanh chia cột).
- **Hiệu ứng Video AI Analysis Overlay (lúc Analysis)**: Nâng cấp chuyển động **streaming text từng từ** và **tuần tự từng nhịp** trên cả 5 trạng thái (`FACTS`, `ACCIDENT TYPE`, `CANDIDATE COMPARISON`, `SIMILAR CASE SEARCH`, `FAULT ADJUSTMENT`), giữ nguyên 100% nội dung:
  - **`FACTS`**: Hiện tag + mốc giờ rồi mới stream nội dung từng từ kèm con trỏ nhấp nháy, hoàn tất xong mới chuyển sang dòng tiếp theo.
  - **`ACCIDENT TYPE`**: Xử lý lần lượt từng ứng viên (tên scenario → thanh tiến trình và điểm số chạy đồng bộ 1:1 → chốt highlight ứng viên dẫn đầu).
  - **`CANDIDATE COMPARISON`**: Đánh giá lần lượt từng tiêu chí của thẻ thứ nhất rồi mới chuyển sang thẻ thứ hai, cuối cùng mới bật badge `SELECTED`.
  - **`SIMILAR CASE SEARCH`**: Chạy bộ đếm & thanh quét case (`0 -> 2,460`) xong trước rồi mới hiện thẻ case tương đồng và stream tiêu đề.
  - **`FAULT ADJUSTMENT`**: Hiện cột trạng thái bên trái (`Supported` / `Possible` / `No basis`) trước, sau đó stream từng yếu tố bên phải rồi mới bật badge `%`.
  - Bổ sung vạch scan 1px dưới header khi đang phân tích, làm nổi dịu dòng đang reasoning (`data-reasoning="active"`), giữ ẩn hoàn toàn các dòng chưa tới lượt, chỉnh neo tự cuộn chính xác và hỗ trợ đầy đủ `reduced-motion`.

---

## 5. Chi tiết Case — Bước 1 & Bước 4 (`Report` & `Customer notice`)
- **Bước 1 (Compare scenarios)**: Chuyển cụm so sánh ngay dưới toolbar sang hiệu ứng mở/đóng trượt mượt (`collapse` kèm xoay mũi tên chevron), bỏ thanh header phụ và nút `Hide` thừa.
- **Bước 4 (`Export` — Internal report & Customer notice)**:
  - Tổ chức lại giao diện khu vực báo cáo Bước 4, hiện lại thanh thao tác nổi (**floating bar**) ở Bước 4, và ẩn khung video mặc định để tập trung không gian đọc/sửa báo cáo.
  - **Chỉnh sửa nội dung trực tiếp (inline)**: Hỗ trợ bấm `Edit` để sửa ngay tại chỗ các mục báo cáo (`Employee explanation`, `Next action`, `Internal notes`) và từng dòng **Keyframe event** mà không cần mở thêm modal chỉnh sửa riêng.
  - **Xem trước & chi tiết cấu phần**: Bổ sung thẻ trạng thái cập nhật kèm chấm báo (`AI ready` / `AI analyzing`), xem trước **Internal report** dạng trang giấy báo cáo, xem chi tiết **Accident scenario** (kèm stage mô phỏng, tỷ lệ, điều kiện áp dụng) và danh sách **Selected evidence** ngay trong Bước 4.
  - **Đồng bộ Customer notice & Version**: Giữ nguyên tính bất biến của các version đã confirm khi tạo nháp mới, đồng thời tự động cập nhật tóm tắt AI và `Next action` sang Customer notice khi chưa chỉnh sửa tay.
