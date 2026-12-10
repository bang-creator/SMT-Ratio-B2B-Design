# Tóm tắt Cập nhật Giao diện SMT Ratio (08/12 – 09/12/2026)

> **Lưu ý phạm vi:** Chỉ liệt kê các thay đổi đã hoàn thiện và nhìn thấy trực tiếp trên giao diện (chưa bao gồm phần audit Light Mode đang làm).

---

## 1. Màn hình Login, Danh sách Case (Home) & Tìm kiếm nhanh
- **Thêm mới màn hình Login**.
- **Accident case — Grid view mode**: Cập nhật lại phần **thumbnail** và **trạng thái hover** trên thẻ case.
- Chuyển nút **Create new case** xuống cùng hàng với thanh Search & Filter, đặt ngay bên trái cụm tabs chuyển đổi **List / Grid** (căn cao bằng nút `32px`).
- Nâng cấp nút **Ask AI** sang kiểu nút viền gradient xoay nổi bật.
- Giữ nguyên kích thước ảnh thumbnail video của từng dòng khi mở khung AI bên phải (không còn bị thu nhỏ).
- Đổi icon trạng thái **Closed** sang kiểu đặc (filled).
- Khôi phục kích thước bảng tìm kiếm nhanh (**Command palette**) to rộng như bản chuẩn.

---

## 2. Các Cửa sổ Pop-up / Modal
- **Đồng bộ nền & độ nổi**: Chỉnh nền tối đồng nhất giữa các modal và tăng độ nổi của ô nhập liệu, thẻ, nút bấm bên trong.
- **Create new case**:
  - Tăng chiều cao ô nhập mô tả **Summary** để nhận biết rõ là đoạn văn.
  - Giãn khoảng cách trong form và kéo dài các ô tải video cho thoáng hơn; bỏ chữ *"Drop clip or upload"*.
  - Bỏ ví dụ mẫu trong câu báo lỗi verify mã hợp đồng ở chân modal và đẩy dòng báo lỗi sang hẳn bên trái.
  - Chỉnh nút **Done** trong bảng chọn ngày/giờ nổi rõ hơn trên nền.
- **Camera sources**: Mở rộng khung, giãn khoảng cách thoáng hơn, lược bớt chữ thừa và tách rõ nhãn phụ / tên camera.
- **Add accident scenario**: Chỉnh lại bố cục gọn gàng hơn, đổi nút chọn thành nút chính (primary), và đổi màu thanh tỷ lệ trên các thẻ sang **vàng – tím** đồng bộ với hình mô phỏng.
- **Xem khung hình chi tiết (Lightbox)**: Sửa nút chuyển **1 cam / 4 cams**, bỏ nhãn mô tả đè trên góc ảnh và bỏ dòng phụ đếm số keyframe dưới tiêu đề.

---

## 3. Màn hình Chi tiết Case (Video & Các bước 1–4)
- **Thanh tiêu đề & cảnh báo**: Chỉnh lại hành vi và mũi tên nút chuyển nhanh giữa các case cho mượt; đổi banner **Closed (Mutual settlement) · Read-only** sang màu vàng cảnh báo, rộng hết chiều ngang và căn thẳng chữ.
- **Video Timeline & Track**: Cập nhật lại giao diện thanh **video track**; giãn padding trái/phải thẳng hàng với khung video phía trên; đổi nút Clear sang kiểu nút ghost màu đỏ.
- **Bước 1 (Accident scenario)**:
  - **Compare scenarios**: Đổi từ cửa sổ pop-up sang một **section nằm ở phía dưới có thể ẩn/thu gọn được**.
  - Sửa lỗi nút phát lại mô phỏng; làm tối giản thẻ trạng thái **Paused**; khôi phục ô hiển thị kết quả khi xổ danh sách các bước AI đang chạy.
  - Với **Scenario thêm thủ công (`Manual`)**: Chỉ gắn nhãn **Manual**, không hiện điểm confidence `%`, và phần **Applicability criteria** chỉ hiển thị chữ thường (không gắn link bấm nhảy tới đoạn video).
- **Khung Re-analyse**: Giãn khoảng cách tổng thể, tăng độ cao ô nhập hướng dẫn, sửa lỗi lệch padding nút **Add another moment**, chỉnh lại trạng thái hover/chọn chip thời gian, và sửa lỗi bấm Save không tạo context mới.
- **Bước 2 (Evidence & References)**:
  - Chỉnh lại khoảng cách giữa nút **Add evidence** và thẻ bên dưới; căn thẳng hàng nút Edit cạnh chỉ số `%` và sửa lỗi bấm không mở cửa sổ sửa.
  - Sửa lỗi nhảy khung khi tick/bỏ tick chọn evidence.
  - Chỉnh lại khoảng cách và phân cấp chính/phụ cho danh sách **Corroborating settled cases** và **Supporting dispute decisions / court precedents**.
- **Bước 3 & Bước 4**: Sửa lỗi kéo thả thẻ modifier nhưng thanh **Negotiated fault split** không tự chạy; sửa lỗi thanh tiến độ các bước bị tràn/scroll ngang ở bước 4.

---

## 4. Khung Trợ lý AI (`Ask AI` bên phải)
- Thu gọn chiều rộng khung AI xuống **500px**; làm dịu ánh sáng nền (aura) lúc mới mở và giảm độ chói sau khi ổn định.
- Bỏ gợi ý tính năng **Confirm fault ratio**; đổi nút gợi ý nổi bật (như **Add modifier**) sang nút phụ có viền màu giống nút Ask AI ở trạng thái tĩnh (không chạy hiệu ứng).
- Các nút thao tác bên dưới tin nhắn chỉ hiển thị **1 lần duy nhất ở cuối mỗi tác vụ**.
- **Khung hỏi làm rõ (`Clarifying question`)**:
  - Giãn khoảng cách thoáng hơn, hiển thị đủ toàn bộ danh sách case để chọn (không bị cắt ngắn).
  - Nâng nền tối sáng hơn một chút (`#303030`) cho dễ nhìn và giữ ánh sáng glow nhẹ phía sau.
  - Tự động điền sẵn giá trị hiện tại của case khi chỉnh sửa và bỏ dòng chữ hướng dẫn dư thừa bên dưới; bỏ thời gian gợi ý viết sẵn trong ô nhập khoảng thời gian (`Start` / `End (optional)`).
- **Khung xác nhận hành động (`Pending action confirmation`)**:
  - Tách khỏi dòng chat thành popup cố định ngay trên ô nhập chat, đồng bộ màu nền `#303030`, khôi phục ánh sáng glow phía sau và bổ sung icon dấu hỏi (`?`) cạnh tiêu đề.
  - Chia cụm và phân cấp thông tin rõ hơn (không còn phẳng); bổ sung đầy đủ thông tin khi đổi Scenario (tỷ lệ gốc, nhóm, vai trò 2 bên và toàn bộ điều kiện áp dụng).
  - Bỏ kiểu gạch ngang chữ cũ khi đang chỉnh sửa; đồng bộ chiều cao và màu nền dropdown.
  - Thêm thanh tỷ lệ dự kiến dạng **xanh dương / trung tính** (không dùng tím/vàng).
- **Thẻ hành động đã áp dụng (`Applied`)**: Tự động thu gọn lại và làm dịu màu khung trong luồng chat để không còn gây rối mắt.
