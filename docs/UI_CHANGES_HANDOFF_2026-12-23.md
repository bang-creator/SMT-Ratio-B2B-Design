# SMT Ratio B2B · Bàn giao thay đổi UI ngày 23/12/2026

**Phạm vi** gồm 4 commit thay đổi UI trên `main` sau lần push `e50b20c` đến hết `a6d2338`. Xem toàn bộ thay đổi bằng `git diff e50b20c..a6d2338`.

| Commit UI | Nội dung chính |
| --- | --- |
| `852a943` | Đối chiếu KNIA, badge ở Home, điều kiện mở Step 3, chuẩn hóa component và chuyển động |
| `66e2369` | Versions, AI overlay, evidence tag và thư viện scenario dùng chung |
| `99c493b` | Trạng thái field, tương phản placeholder và kiểm tra ranh giới Design System |
| `a6d2338` | Đồng bộ + Draft, bổ sung 3 gợi ý KNIA, sửa viền focus và chấm màu Adjustment factors |

Các chức năng upload Field report, Party statements và minh họa vuông đã có ở [đợt trước](UI_CHANGES_HANDOFF_2026-12-21_22.md). Tài liệu này chỉ ghi phần thay đổi tiếp theo.

## 1. Home và Create / Edit case

- **Home** hiển thị Case ID ở cả bảng và lưới bằng chữ 12px, weight 400. Giữ nguyên độ rộng cột bảng split view. Hai chế độ lấy badge KNIA từ cùng một hàm, theo quy tắc ở mục 2.
- **Camera clips và Field report** dùng chung mẫu vùng upload. Mỗi clip có bộ chọn nguồn camera, vô hiệu hóa nguồn đã dùng ở dòng khác và giữ hai thao tác `Replace`, `Remove`.
- **Party statements** dùng chung một mẫu thẻ khi trống và khi đã có dữ liệu. Khi đổi bên liên quan, tiêu đề hoặc nội dung, cập nhật `Ready` / `Not ready` ngay trên thẻ. Giữ con trỏ và nội dung đang nhập.
- **Evidence timeline** khi thiếu cả video và báo cáo, hiển thị hướng dẫn cùng nút `Upload report` mở form chỉnh sửa. Trong lightbox, nút chuyển ảnh hiện khi rê chuột hoặc focus vào vùng xem.

## 2. Workbench

### Step 1 · Chọn scenario và phân tích

- Căn lại vùng nhìn SVG để minh họa chiếm khung vuông hợp lý. Dừng mô phỏng khi phần chứa bị ẩn hoặc tháo khỏi DOM. Tôn trọng tùy chọn giảm chuyển động.
- Thẻ scenario và khung `Suggested` dùng chung với Step 4. Step 1 giữ bộ lọc loại tai nạn và ô tìm theo tình huống hoặc mã tham chiếu.
- Ở light mode, bảng AI trên video dùng nền sáng gần đặc, chữ tối, màu trạng thái và đường phân cách riêng. Trong bảng phân tích lại, evidence tag pha 18% màu accent vào nền thẻ để dễ phân biệt và dùng con trỏ mặc định.

### Step 2 → Step 3 · Điều kiện mở Negotiation

Với case đang chỉnh sửa, kiểm tra theo scenario đang áp dụng. Cả stepper và nút chuyển bước phải phản ánh trạng thái hiện tại, kể cả khi đã có phiên bản trước đó.

| Trạng thái | Phản hồi cần thấy |
| --- | --- |
| Còn conflict chưa xử lý | Khóa chuyển bước, hiện `Resolve conflict first` |
| Đang mở override chưa xác nhận | Khóa chuyển bước, ưu tiên `Confirm choice first` |
| Hết hai vướng mắc trên nhưng chưa chọn fact | Nút tiếp tục bị khóa, hiện `Select ≥1 fact` |
| Đã chọn fact và xác nhận báo cáo evidence hợp lệ cho scenario hiện tại | Mở Step 3 |

Step 3 dùng chung mẫu thẻ modifier, giữ badge và nội dung theo dữ liệu thương lượng. Đường nối giữa các bước của stepper đã được chỉnh để loại bỏ khe hở.

### Step 4 · Đối chiếu KNIA và trả kết quả về Home

Trong phần báo cáo, `Aligns with official KNIA scenario` dùng `ds-segmented`. **Report Preview vẫn là mockup.** Không dùng bản preview để suy ra nội dung PDF thực tế.

| Lựa chọn | Hành vi khi chỉnh sửa | Kết quả khi xác nhận |
| --- | --- | --- |
| `Yes` | Ẩn phần chọn đối chiếu và Reason | Ghi mã scenario đang áp dụng |
| `No` | Hiện `Select scenario` và `Reason`. Khi đã chọn, hiện minh họa, tên, mã và nút `Change` | Ghi mã đối chiếu và lý do. Chỉ hiện badge mismatch khi có mã khác mã đang áp dụng |
| `Unknown` | Ẩn phần thông tin bổ sung | Không ghi mã đối chiếu, không có badge |

- **Thư viện Step 4** mở `Choose KNIA scenario`, ẩn bộ lọc loại và tìm theo `Search KNIA scenario...`. Hiện 3 thẻ Suggested trước khi tìm kiếm. Ưu tiên gợi ý AI, bổ sung từ catalog nếu thiếu để minh họa prototype. Loại scenario đang áp dụng khỏi cả hai nhóm và không lặp gợi ý trong danh sách còn lại. Chọn ở đây chỉ đổi mã đối chiếu, giữ nguyên lựa chọn Step 1.
- **Phiên bản** lưu và khôi phục `kniaReconciliation` cùng snapshot. Trong Versions, nút `+ Draft` dùng kiểu primary và bị khóa khi case đã đóng. Thanh thao tác báo cáo phân biệt `draft`, `confirmed` và `stale` khi nguồn thay đổi.
- **Badge Home** đọc snapshot đã xác nhận mới nhất. Bản nháp không được thay badge. Với `match = no` và mã khác, hiện `KNIA mismatch` màu cảnh báo. Dữ liệu cũ có `undetermined = true` và `match = no` hiện `No KNIA` trung tính. Nếu thiếu danh sách phiên bản, chỉ dùng dữ liệu trực tiếp của case ở trạng thái `agreed` hoặc `closed`.

## 3. Design System và điểm tích hợp

| Phạm vi | Yêu cầu triển khai |
| --- | --- |
| Input, textarea, select | Dùng `dsFieldStyles` trong [shared.ts](../src/styles/shared.ts). Nền theo ngữ cảnh qua `--ds-field-bg` và `--ds-field-hover-bg`. Khi focus, giữ nền cơ sở của ngữ cảnh và hiện viền. Kiểm tra riêng Reason trên thẻ KNIA. |
| Placeholder | Dùng `--color-semantic-text-secondary` với opacity 1. Áp dụng cả select chưa có giá trị và ô hỏi nhanh của Agent. Kiểm tra tương phản tối thiểu 4.5:1 trên nền thực tế. |
| Checkbox, radio, segmented, switch | Checkbox vẽ dấu tích bằng SVG. Giữ chuyển động khi đổi lựa chọn bằng cách cập nhật phần tử hiện có. Segmented dark mode dùng nền gray-250 và nút trượt gray-350. |
| Mẫu dùng chung | [ui-patterns.js](../app/shared/ui-patterns.js) cung cấp empty state, upload zone, modifier card và khung Suggested. Tra [UI Catalog](UI_CATALOG.md) trước khi tạo mẫu mới. CSS nghiệp vụ nằm trong `app/`, component dùng chung nằm trong `src/`. |

Chi tiết kỹ thuật và số đo từng giai đoạn nằm trong [kế hoạch kiến trúc DS](DS_ARCHITECTURE_PLAN.md). Kiểm tra mẫu trùng và CSS không còn sử dụng đã được tích hợp vào `ds:check`.

## 4. Các chỉnh sửa cuối trong `a6d2338`

| File so với `99c493b` | Thay đổi giao diện |
| --- | --- |
| [ui-patterns.js](../app/shared/ui-patterns.js) và [workbench-step3.css](../app/styles/workbench-step3.css) | Khôi phục chấm màu Insured (xanh) và Counterparty (xám) theo `data-side` trên thẻ Step 3 và Adjustment factors ở Step 4. Padding 12px, khoảng cách giữa các hàng 8px. |
| [case-versioning.js](../app/features/workbench/case-versioning.js) | Graph và List dùng chung nút primary `+ Draft`. |
| [case-dialogs.js](../app/features/modals/case-dialogs.js) | Step 4 bổ sung đủ 3 thẻ Suggested và dùng `Use scenario` giống Step 1. Nhóm còn lại mang tên `All accident scenarios`. Thẻ đã chọn giữ `Selected`. |
| [step4-export.js](../app/features/workbench/step4-export.js) và [ratio-math.js](../app/shared/ratio-math.js) | Bỏ khởi tạo và lưu nháp cờ không xác định trong luồng mới. Khi sửa dữ liệu cũ cho phép chọn lại scenario. Chỉ hiện dòng `No matching KNIA scenario` ở chế độ chỉ đọc cho dữ liệu cũ tương ứng. |
| [workbench-step4.css](../app/styles/workbench-step4.css) và step4-export.js | Minh họa đã chọn dùng chung khung `ux-s4-row-sim`, bỏ khung riêng 44px và chỉnh khoảng đệm dọc. |
| [modals-tables.css](../app/styles/modals-tables.css) | Modal thư viện Step 1 và 4 dùng `overflow: clip` cùng `overflow-clip-margin: var(--space-1)` để viền focus ô tìm kiếm hiện đủ bốn cạnh, giữ nguyên kích thước field. |

## 5. Checklist nghiệm thu

- [ ] Chuyển Graph ↔ List, kiểm tra nút primary `+ Draft` ở cùng phiên bản và trạng thái khóa khi case đã đóng.
- [ ] Mở thư viện KNIA khi chưa nhập tìm kiếm. Kiểm tra 3 gợi ý khác nhau, không trùng danh sách bên dưới và không có mã đang áp dụng.
- [ ] Đối chiếu thẻ Adjustment factors với Step 3. Kiểm tra chấm màu, lề 12px và khoảng cách hàng 8px ở cả hai theme.

- [ ] Kiểm tra light và dark ở cả Home table và grid. Sửa nháp KNIA, xác nhận phiên bản mới rồi so sánh badge trước và sau.
- [ ] Thử từng điều kiện khóa Step 2 bằng cả stepper và CTA, kể cả mở lại override sau khi đã xác nhận.
- [ ] Từ Step 4 chọn `No`, tìm và đổi scenario, nhập Reason, chuyển qua `Yes` rồi quay lại `No`. Kiểm tra dữ liệu nháp và scenario gốc Step 1.
- [ ] Dùng Tab vào ô tìm kiếm ở cả hai thư viện. Kiểm tra viền, cuộn danh sách, độ tương phản placeholder và nền khi nhập.
- [ ] Kiểm tra animation khi đổi lựa chọn liên tiếp, trạng thái giảm chuyển động và khả năng giữ focus khi nhập Party statements.

**Kết quả kiểm tra mã nguồn tại `a6d2338`** — `npm run ds:verify` đạt, `npm run ds:audit` đạt 46/46 trên dark và light. Checklist trên dành cho nghiệm thu thủ công.
