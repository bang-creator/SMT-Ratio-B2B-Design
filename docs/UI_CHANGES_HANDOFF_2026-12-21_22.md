# Tóm tắt Cập nhật Giao diện SMT Ratio (21/12 – 22/12/2026)

> **Cập nhật lúc:** 22/12/2026 11:30 (+07:00)  
> **So với lần push trước:** `origin/main` (`474995d`) — tổng hợp trạng thái giao diện cuối cùng từ cả 2 luồng làm việc (bao gồm triển khai CR-2026-018, tinh chỉnh từ Codex Inspector, gỡ chặn prototype, đồng bộ upload và chuyển chart sang `1:1`).

---

## 1. Modal Tạo & Chỉnh sửa Case (`Create / Edit case`)
- **Đồng bộ khu vực upload Camera clips & Field report**: Dùng chung dropzone `.ux-upload-zone` (`112px`, icon + tiêu đề căn giữa + dòng mô tả định dạng/dung lượng), bỏ dòng `.ux-hint` bị lặp ở header, bỏ nút `Replace` trùng lặp trên header **Field report**, và chỉ hiện nút **Add video** sau khi đã có ít nhất 1 clip.
- **Thẻ Field report đã tải**: Đồng bộ bố cục, padding (`16px`), màu nền, thanh file pill (`36px`) và nút `size="sm"` (`Open file`, `Retry`, `Replace`, `Remove`) khớp với thẻ video; hỗ trợ kéo-thả thay file trực tiếp; bỏ hiển thị thời điểm upload trong metadata (chỉ còn `PDF · 640 KB`).
- **Tách riêng Party statements**: Đưa xuống dưới khu vực **Summary** với badge `Optional · Reference`.
- **Xác nhận thay báo cáo & nới chặn cho prototype**: Thêm dialog xác nhận `#modal-replace-report` (giữ file cũ + `Retry` nếu đọc lỗi); mở khoá nhập tay `Customer` & `License plate`; bỏ chặn cứng định dạng/dung lượng/field trống (`accept`, `required`, fallback tự động gán slot camera) trên toàn bộ form & upload.
- **Tooltip Auto mode**: Thêm `<ds-tooltip>` giải thích chức năng cho cả công tắc **Auto mode** ở header workbench và trong modal tạo case.

## 2. AI Chat (`Ask AI`)
- **Upload trực tiếp Field report**: Thêm vùng **Upload field report** trong quick-pop khi tạo case và các nút **Upload / Replace / Remove report** ngay trên thẻ xác nhận `uc50`.
- **Phân tách nguồn**: Thẻ `uc50` tách rõ 2 nhóm `Primary sources` (Video + Field report) và `Reference (Optional)` (Party statements).

## 3. Workbench (Bước 1–4, Auto mode & Case Versioning)
- **Đồng bộ thuật ngữ**: Đổi nhãn hiển thị `KNIA chart` / `Accident scenario` → **`Accident case`** (không dùng `Claim`).
- **Bước 1 (`Accident case`)**: Khi case chưa có video, panel trái hiển thị **Field report**; tooltip điều kiện `Matched / Unmatched / Unknown` gắn căn cứ & tag nguồn Video/Field report; thêm khối gập **Party statements · Reference**.
- **Bước 2 (`Validate evidence`)**: Bố trí `<ds-tabs>` 2 tab **Case facts | Party statements** (đã sửa `ds-tabs` không trượt thanh gạch chân khi mount lần đầu); thẻ tình tiết gắn tag nguồn Video/Field report và xử lý mâu thuẫn **trực tiếp inline** trên thẻ (yêu cầu nhập căn cứ khi chọn ghi đè video); tab **Party statements** cho thêm/sửa trực tiếp kèm thông báo `Saved for reference`.
- **Bước 3 (`Negotiation`)**: Lấy căn cứ từ tình tiết Video/Field report đã chọn, tách khối gập **Party statements · Reference**, và hiện banner chờ chạy lại Bước 1 khi báo cáo thay đổi trong lúc AI đang chạy.
- **Bước 4 (`Export`)**: Mục `Report status` hiện file **Field report** đang gắn + nút **View versions**; thêm card riêng **Party statements · Reference** tách khỏi tình tiết đã xác minh + banner nhắc rà lại khi lời khai đổi trên bản nháp; đóng băng snapshot `fieldReport` và `partyStatements` theo từng phiên bản `reportVersions`; cập nhật PDF preview & modal Accident info.
- **Auto mode**: Thêm callout dừng khi báo cáo lỗi đọc (`Replace report` / `Continue with video`) và khi toàn bộ tiêu chí ứng viên top 1 đều `Unknown`.
- **Case Versioning**: Gia cố fallback hộp thoại xác nhận xoá draft và tự kẹp (clamp) bước active hợp lệ sau khi xoá (`25dea46`).

## 4. Biểu đồ minh hoạ Accident Scenario (`1:1`)
- **Chuyển tỉ lệ ở component gốc**: Đổi `viewBox` từ `0 0 320 180` (`16:9`) → `0 -70 320 320` (`1:1`, `preserveAspectRatio="xMidYMid meet"`), kéo dài nhánh đường dọc/red corridor/quỹ đạo dọc và giữ nguyên toạ độ va chạm.
- **Cân chỉnh bố cục tất cả màn dùng chung**:
  - **Step 1 & modal tham chiếu**: `220×220`
  - **Step 2 header card**: `176×176` (mobile `120×120`)
  - **Step 4 hero & mini row**: hero `176×176`, mini `56×56`
  - **Accident case library**: `284×284` (lưới 3 cột)
  - **Rule Management detail**: `248×248` (căn giữa)
