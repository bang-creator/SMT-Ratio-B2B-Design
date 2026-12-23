# SMT Ratio B2B · Audit kiến trúc và kế hoạch chỉnh Design System

**Phase 1–7 hoàn tất.** [Kết quả Phase 3](#phase-3-baseline). [Kết quả Phase 4](#phase-4-results). [Kết quả Phase 5](#phase-5-results). [Kết quả Phase 6](#phase-6-results). [Nghiệm thu Phase 7](#phase-7-results). Các con số ở mục 1 là mốc trước khi dọn.

Mốc audit là `main` tại `66e2369` cộng 4 file KNIA đang sửa trong working tree. Chúng gồm `app/features/modals/case-dialogs.js`, `app/features/workbench/step4-export.js`, `app/shared/ratio-math.js` và `app/styles/workbench-step4.css`. Giữ nguyên cả bốn khi thực thi. Không reset về HEAD để chụp baseline.

**Phương án:** Giữ Lit, cấu trúc app và ba template. Sửa cách ba loại field nhận màu từ container, xử lý focus và lỗi bên trong component. Dọn phần dư có bằng chứng, siết kiểm tra và đồng bộ tài liệu. Không đổi palette gốc, bố cục hay luồng nghiệp vụ.

## 1. Phase 1 · Kết quả kiểm tra

Đã quét nguồn trong `src/`, `app/`, HTML prototype, đối chiếu catalog, scripts, tests và đo computed styles bằng Chromium tại port 4173. Các số đếm tĩnh không chứng minh mọi đường chạy đều đã được thử. Phép đo tương tác tập trung vào Reason và Create Case.

### 1.1. Điều đang ảnh hưởng trực tiếp tới người dùng

Giá trị dưới đây là mức xám sRGB 0–255 làm tròn, dùng để so sánh kết quả đo, không đưa trực tiếp vào CSS. Khi đo focus, đưa chuột ra ngoài field, chờ transition kết thúc. Cột cuối bật thuộc tính `invalid` trên instance trong trình duyệt thử nghiệm, không lưu dữ liệu.

| Ngữ cảnh | Theme | Bình thường | Hover | Focus | Focus + invalid |
|---|---|---:|---:|---:|---:|
| Step 4 · Reason, nền cha 236 | Light | 255 | 242 | 242 | Chưa đo |
| Step 4 · Reason, nền cha 28 | Dark | 48 | 60 | 60 | Chưa đo |
| Create Case · Customer | Light | 243 | 241 | 243 | 243 |
| Create Case · Customer | Dark | 40 | 47 | 40 | 40 |
| Party statements · title, body, party | Light | 255 | 249 | 249 | 249 |
| Party statements · title, body, party | Dark | 57 | 65 | 65 | 65 |

- **P1 · Reason.** Khoảng cách màu với nền cha ở light giảm từ 19 xuống 6 mức khi focus. Input dùng cùng màu cho hover và focus. Không thấy outline trên control, input con hay host khi thử. [Rule cục bộ](../app/styles/workbench-step4.css#L658) chỉ thay nền mặc định, [công thức chung](../src/styles/shared.ts#L9) pha 6% text và [input](../src/components/input/ds-input.ts#L71) dùng kết quả cho cả hai trạng thái.
- **P1 · Modal.** [Modal](../app/styles/modals-tables.css#L12) và [card lồng](../app/styles/forms-slots.css#L928) đặt background trực tiếp lên part. Ở cả ba loại field lồng, thuộc tính invalid đã phản chiếu trên host nhưng nền lỗi bị che. Kết luận chỉ áp dụng cho màu nền, không suy ra validation hay thông báo lỗi hỏng.
- **P1 · Toolbar.** [Selector tại Home](../app/styles/shell-home.css#L59) đặt `::part()` trong `:is()`. Chromium trả false khi thử selector này. Kiểm tra allowlist vẫn cho qua. Đo ring thực tế trước khi bỏ rule, tránh vô tình thêm viền thường trực.

### 1.2. Component, pattern và template

| Lớp | Bằng chứng | Kết luận |
|---|---|---|
| Component | 23 module dưới `src/components`, 28 tag trong Atoms. Cộng `ds-icon`, `ds-popover`, `ds-listbox` là 31 tag toàn package. | Hai con số đúng theo hai phạm vi. Ghi rõ primitives riêng, không tạo thêm 3 atom trùng. |
| Ranh giới DS | 10 biến `--ux-*` được đọc trong [stepper](../src/components/stepper/ds-stepper.ts#L33), [command palette](../src/components/command-palette/ds-command-palette.ts#L35), [dialog](../src/components/dialog/ds-dialog.ts#L34). [Shell](../src/styles/shell.css#L220) có 2 selector cho spinner của app. | Có fallback nhưng DS còn biết tên của app. Chuyển mapping ra app, giữ reduced motion. |
| Pattern | Catalog có 53 dòng pattern và 36 dòng one-off. [ui-patterns.js](../app/shared/ui-patterns.js) có 4 renderer dùng thật ở ít nhất 2 nơi mỗi loại. | Giữ empty state, upload, modifier card và Suggested. One-off là danh mục cần xem xét khi tái sử dụng, không phải 36 lỗi. |
| Template | Home, workbench và governance là 3 cấu trúc layout. Home, History, Archived, Rules, Quality cùng dùng `createTablePagination`. Bốn màn dựng pagination bằng helper, Home có markup tĩnh. | Có quy ước layout chung, không có một renderer duy nhất cho toàn bộ bảng. Giữ cột, query, quyền và empty state theo nghiệp vụ. |
| Trùng hành vi | [Rules](../app/features/rules/rule-management.js#L335) và [Quality](../app/features/rules/ai-quality.js#L144) đều nối reset ở toolbar và empty state. Quality có mặc định 30 ngày. | Có thể dùng chung phần bind khi sửa flow này. Chưa gộp reset state, bảng, KPI hay drawer. |

### 1.3. Phần dư và giới hạn của kiểm tra tự động

| Kết quả quét | Cách xử lý đề nghị |
|---|---|
| 1.241 tên class `.ux-*` trong CSS app. Chỉ `.ux-page-container` không có tên tương ứng trong HTML/JS. Có trong baseline của [checker](../scripts/check-ui-catalog.mjs#L345). | Kiểm tra class ghép động và DOM trước khi bỏ. Ở selector ghép bằng dấu phẩy, chỉ bỏ nhánh không dùng. Kiểm tra [table](../app/styles/modals-tables.css#L279), tokens-app và reduced-motion. |
| 6/166 biến `--ux-*` chỉ thấy khai báo trong [tokens-app.css](../app/styles/tokens-app.css). | Rà `--ux-rule-panel-bg`, `--ux-surface-modal-menu`, `--ux-surface-header`, `--ux-card-secondary-btn-bg`, `--ux-card-secondary-btn-hover`, `--ux-ai-hud-danger-soft`. Kiểm tra tên ghép, CSSOM, tài liệu/API trước khi xóa cả light, dark và system. |
| 6 export trong `app/shared/` chưa thấy nơi gọi ngoài khai báo. | [table-pagination](../app/shared/table-pagination.js) có `renderTableCountBadgeHtml`, `syncTableCountBadge`. [case-facts](../app/shared/case-facts.js) có `getCaseInputMode`, `getSelectedReportExcerptsFromFacts`. [formatters](../app/shared/formatters.js) có `isSituationalFactor`. [party-statements](../app/shared/party-statements.js) có `evaluateStatementAgainstCase`. Chỉ tự dọn cặp badge nếu xác nhận không dùng. Giữ 4 hàm nghiệp vụ để review riêng. |
| [Catalog](UI_CATALOG.md#L43) ghi badge đang dùng ở 4 màn. Thực tế class `.ux-table-count-badge` chỉ xuất hiện trong helper và CSS. Catalog ghi `renderRatioBarHtml` nhưng mã có [renderSplitBarHtml](../app/shared/formatters.js#L143). | Sửa catalog theo caller thật. Không thêm badge để khớp tài liệu. Checker đếm chuỗi nên có thể bỏ sót cả cụm helper + CSS không còn caller. |
| Có 184 cặp khai báo trùng giá trị giữa dark tường minh và system dark trong [tokens-app.css](../app/styles/tokens-app.css#L335). | Hai nhánh có điều kiện khác nhau. Giữ cả hai, kiểm tra parity, không xóa một nhánh vì trùng văn bản. |
| 197 lượt selector `::part` theo parser hiện tại, 187 selector riêng biệt trong 22 file CSS, khớp allowlist. 61 selector nhắc tới ba field. | 187 là số ngoại lệ được cho phép, không phải 187 lỗi. Phân loại theo thuộc tính. Không xóa các override kích thước hợp lệ. |
| [Tài liệu component](COMPONENTS.md) còn nhắc `vanilla/` đã vắng mặt và ngân sách cũ. [Thông báo checker](../scripts/check-ui-catalog.mjs#L254) trỏ tới JSON không tồn tại. | Cập nhật nguồn chuẩn. Allowlist nằm trong JS. [Budget thật](../scripts/check-bundle-size.mjs#L5) là 6.144 byte gzip/chunk, standalone 46.080. Bản đo 45.260, còn 820 byte. |

**Baseline kiểm tra:** `ds:check` đạt, small-btn 72/74 ngoài video, small-badge 0. `ds:audit` đạt 34/34 dark + light, tập trung Home, header, Versions, dialog xóa. `check:bundle` đạt trên dist hiện có. Chưa chạy lại build hay WC đầy đủ trong lượt lập kế hoạch. [WC test](../tests/wc.spec.mjs#L7) đang cố định port 4175, cần xử lý trước khi chạy theo quy ước 4173.

## 2. Phase 2 · Thiết kế đề xuất

### 2.1. Quyền quyết định màu

1. **Theme** cung cấp palette và semantic token hiện có. Không đổi nền canvas, modal, sidebar hoặc giá trị token toàn cục để chữa một màn.
2. **Surface gần nhất** chọn cặp màu nền field. Cùng một component có thể nằm trên toolbar, modal hoặc card lồng. Không suy luận độ nổi bằng cách đếm cấp DOM, đọc pixel hay dùng JS theo dõi theme.
3. **Component** sở hữu hover, focus, invalid và disabled. App giữ quyền quyết định bố cục, kích thước ngoại lệ, nội dung và hành vi nghiệp vụ.
4. **Pattern và template** chỉ đặt ngữ cảnh tại ranh giới cần thiết. Những nơi đã đúng giữ fallback. Không thêm wrapper, class, thuộc tính đánh số layer hay component mới.

**Hợp đồng CSS** cho `ds-input`, `ds-textarea`, trigger mặc định của `ds-select`. Đây là hai custom property của component, chưa cần tạo thêm palette trong DTCG.

| Biến | Quy tắc |
|---|---|
| `--ds-field-bg` | Không đặt mặc định trên `:host` vì sẽ che giá trị được thừa kế. Resolve tại control, fallback về `--color-semantic-background-surface-secondary`. |
| `--ds-field-hover-bg` | Tùy chọn. Fallback pha 6% text primary trên **nền đã resolve**. Khi surface con đổi nền mà không định nghĩa hover, reset biến hover bằng `initial` để không lấy hover từ cha. |
| Nền focus | Dùng nền nghỉ của trạng thái hiện tại. Không tạo token thứ ba nếu chưa có trường hợp thứ hai cần khác. |
| Ring | Dùng `--color-semantic-ring-focus`, ưu tiên outline 2px offset 2px như button. Chỉ một ring trên khung khi focus-visible. Nếu bị cắt, kiểm tra inset trên chính khung hoặc chuyển quyền vẽ cho container nhúng. |
| Nền lỗi | Tính từ token danger và nền đã resolve theo công thức hiện có. Không để app ghi đè bằng `::part`. Giữ thông báo, ARIA, điều kiện nhập liệu như cũ. |

Tính fallback ngay nơi sử dụng, chẳng hạn `var(--ds-field-bg, var(--color-semantic-background-surface-secondary))`. Không định nghĩa alias phụ thuộc token con ở root. Nếu dùng biến riêng trong Shadow DOM, đặt ở control, không truyền ngược cho component khác. Không đổi toàn cục `--_ds-tonal-hover` vì date-picker cũng dùng biến này.

### 2.2. Thứ tự trạng thái và tiêu chí hành vi

| Khi nhiều trạng thái cùng xuất hiện | Kết quả phải thấy |
|---|---|
| Disabled | Giữ opacity, disabled semantics và hình học của DS. Không phản ứng hover, không nhận focus mới. |
| Readonly | Không có hover gợi ý chỉnh sửa. Nếu field vẫn nhận focus hoặc cho chọn văn bản, giữ chỉ báo focus. |
| Invalid + focus/hover | Giữ nền lỗi, thêm ring khi focus-visible. Không che lỗi bằng hover. Không đổi validation, không tự thêm gate. |
| Filter đã chọn | Giữ màu active, pill và nút clear. Lỗi ưu tiên cao hơn active. Không đổi màu menu/listbox khi chỉ định nền trigger. |
| Focus + hover | Nền nghỉ hoặc nền lỗi/active thắng hover kể cả con trỏ còn nằm trong ô. Khi blur, trở về hover nếu chuột vẫn ở trên ô. |
| Hover riêng | Chỉ bật trên thiết bị có hover. Với Reason sáng, thử token gray-50 hiện có thay cho pha 6%. Nếu nhìn chìm hơn nền cha, giữ nền nghỉ. |
| Nút clear, tăng/giảm, mở select | Phân biệt focus của hành động con và focus của field. Không viền kép, không mất vị trí nhập, không giữ ring sai sau Escape hoặc đóng popover. |

Tách nền khỏi ring. Input áp dụng ring lên `.control` khi input con focus-visible, textarea lên chính textarea, select lên trigger. Kiểm tra host có nhận thêm outline từ [shell](../src/styles/shell.css#L19) không. Giữ assertion trong [wc.spec](../tests/wc.spec.mjs#L166) rằng input con không tự vẽ outline.

### 2.3. Bản đồ migration

Các đường dẫn CSS dưới đây nằm trong `app/styles/`. Cột số lượng đếm selector riêng biệt có nhắc ba tag theo parser của repo. Các override biến trực tiếp như Reason không nằm trong 61 selector.

| File | Số | Thay đổi và phần giữ |
|---|---:|---|
| [workbench-step4](../app/styles/workbench-step4.css#L658) | 0 | Pilot tại Reason. Đổi override semantic rộng thành cặp field token cục bộ. Giữ nền nghỉ `--ux-surface-modal-thumb`. Không sửa picker, báo cáo, KNIA hay copy. |
| [modals-tables](../app/styles/modals-tables.css#L12) | 4 | Modal mặc định dùng `--ux-surface-modal-item` và công thức hover hiện có. Không cho biến lan sang popup, search hoặc footer ngoài dự kiến. |
| [forms-slots](../app/styles/forms-slots.css#L928) | 9 | Slot và statement dùng cặp `--ux-modal-nested-field-bg/hover`. Giữ stepper, summary, radius, padding và ring nổi tĩnh nếu cần. |
| [shell-home](../app/styles/shell-home.css#L55) | 1 | Áp dụng `--ux-toolbar-field-bg` cho field, kiểm tra filter active. Loại selector vô hiệu sau đối chiếu. |
| [rule-management](../app/styles/rule-management.css#L350) | 4 | Rule detail và Quality drawer dùng `--rule-panel-item` cùng hover hiện có. Giữ màu chip, button và kích thước split view. |
| [agent-cards](../app/styles/agent-cards.css#L311) | 28 | Chuyển các nền lặp cho light/dark/system vào mapping. Giữ 36px, radius, ngoại lệ sm, ratio input. Không áp cho mọi field bên trong agent. |
| [workbench-step2](../app/styles/workbench-step2.css#L967) | 1 | Override box dùng `--ux-fact-field-bg`. Kiểm tra `.ux-s2-ref-form` có đổi biến semantic ở dòng 1099. Không sửa gate. |
| [workbench-step3](../app/styles/workbench-step3.css#L433) | 2 | Giữ style hình học của note. Chỉ chuyển nền recovery nếu đạt parity. |
| [reanalyse-sheet](../app/styles/reanalyse-sheet.css#L233) | 4 | Title 36px. Composer textarea trong suốt 80px, overflow hidden. Khung ngoài chịu trách nhiệm focus nếu outline trong bị cắt. |
| [agent-qpop](../app/styles/agent-qpop.css#L539), [agent-turns](../app/styles/agent-turns.css#L255) | 5 + 3 | Composer trong suốt, placeholder, resize, padding là ngoại lệ. Giữ layout. Không áp màu đặc lên nền trong suốt. |

**Ngoài pilot.** Button, date-picker, segmented, checkbox, radio, switch, badge, tooltip, popover, menu và overlay có trạng thái riêng. Kiểm tra hồi quy trên cùng surface, không tự áp hợp đồng field cho chúng. Đặc biệt giữ segmented dark, motion, video HUD, dock đen, tỷ lệ trước/sau mapping, Step 4 pills, Report Preview và Bucket 2. Không có bản `scratch/full-audit/orphan-consolidation-plan.md` trong checkout này, nên không suy đoán danh sách ngoại lệ để gộp.

### 2.4. Chuẩn để thêm hoặc sửa UI sau này

- **Atom:** chỉ thêm trong `src/` khi có semantics, tương tác hoặc accessibility dùng độc lập. Tag mới phải có entry, export và test. Không dùng tên nghiệp vụ.
- **Pattern:** tra catalog trước. Khi có caller thứ hai với cùng hành vi, trích phần giống nhau, truyền dữ liệu và callback. Giữ logic từng màn tại feature. Mỗi dòng catalog phải chỉ tới helper hoặc selector thật và caller đang hoạt động.
- **Template:** ghi rõ vùng cố định, vùng scroll, slot hành động, responsive và chủ thể giữ state. Home giữ list/grid và filter. Workbench giữ video, panel, dock và FAB. Governance giữ bảng và drawer. Chỉ trích shell nếu không làm mất focus, scroll hoặc thay cả cây DOM khi click.
- **One-off:** ghi lý do, nơi dùng và điều kiện xét lại. Không lấy số lượng one-off làm KPI xóa. Không thêm abstractions cho bộ lọc chỉ vì hai hàm cùng tên.

## 3. Kế hoạch thực thi sau khi duyệt

**Cách giao việc:** Một model ghi file tại một thời điểm. Mỗi lỗi cần bằng chứng trước/sau. Trước mỗi đợt, lưu danh sách file đang thay đổi và diff theo phạm vi, để tách riêng phần KNIA chưa commit. Không dùng reset, checkout đè hoặc stash tự động. Không sửa repo tham chiếu, không dùng port 4174, không commit/push khi chưa được yêu cầu.

| Phase | Model và effort | Đầu ra / điều kiện chuyển bước |
|---|---|---|
| 1 · Audit, đã xong | Astra tổng hợp, GPT-6 Luna Medium kiểm tra template qua CLI | Inventory, phép đo runtime, phân biệt lỗi, ngoại lệ và ứng viên dọn ở mục 1. |
| 2 · Spec, đã xong | GPT-6.3 Astra High phản biện qua CLI, GPT-6.1 Sol Max cho Subtract-First | Mục 2 và 3. Đã duyệt Phase 3. |
| 3 · Dọn và khóa baseline | GPT-6 Luna Medium | Đã dọn mục chắc chắn, sửa docs/checker và đo baseline. Luna thực thi phần tài liệu và URL test, Astra hoàn tất phần còn lại và kiểm tra. |
| 4 · Component và pilot, đã xong | GPT-6.2 Sol High (đã chạy) | Ba field + Reason, test trước/sau, không tăng phạm vi khi pilot chưa đạt. |
| 5 · Áp dụng vào app, đã xong | GPT-6.1 Sol Medium | Chuyển theo từng nhóm ở mục 2.3, thu nhỏ allowlist tương ứng, loại phụ thuộc app khỏi DS riêng một đợt. |
| 6 · Kiểm thử độc lập, đã chạy | GPT-6 Luna Medium | Kết quả lệnh, bảng lỗi và ảnh có khác biệt. Không tự sửa thiết kế hoặc nới ngưỡng. |
| 7 · Nghiệm thu, đã xong | GPT-6.1 Sol High | Đọc diff, các ca thất bại, mẫu ảnh điểm nóng. Đánh giá phạm vi, rủi ro và báo người dùng. |

### Phase 3 · Dọn có kiểm soát

1. Chụp baseline từ working tree hiện tại. Dùng 4173 cho preview. Cho [wc.spec.mjs](../tests/wc.spec.mjs#L7) dùng base URL cấu hình được và truyền 4173. Xác nhận cả playground và prototype trả đúng trang. Không bật server thứ hai cho preview.
2. Kiểm tra lại 6 biến, cặp helper badge và `.ux-page-container` ở mục 1.3, kể cả source động và accessibility/reduced motion. Không có bằng chứng đủ thì giữ kèm lý do. Dọn theo cụm caller → CSS → allowlist → docs. Không xóa API công khai.
3. Sửa [COMPONENTS.md](COMPONENTS.md), [UI_CATALOG.md](UI_CATALOG.md) và thông báo của [check-ui-catalog.mjs](../scripts/check-ui-catalog.mjs). Phân biệt 28 tag và 3 primitive, mô tả đúng helper bảng, đường dẫn, tag và ngân sách. Ưu tiên tên symbol thay vì giữ số dòng dễ trôi.
4. Thêm kiểm tra allowlist hai chiều, báo selector đã mất; chặn phụ thuộc `ux-*` mới trong src bằng danh sách tạm ghi đúng 12 vị trí cũ, về 0 sau Phase 5. Biến hoặc export nghi dư chỉ cảnh báo khi chưa loại được tham chiếu động. Không tự sửa baseline để qua test.
5. Thu phép đo field bằng Playwright trước migration. Tách lỗi có sẵn khỏi lỗi mới, không biến trạng thái lỗi hiện tại thành tiêu chuẩn phải giữ. Không gộp với refactor field.

### Phase 4 · Pilot có giới hạn

- Tạo phần style Lit dùng chung chỉ cho ba component nếu giúp giảm lặp và đạt budget. Đặt tại [shared.ts](../src/styles/shared.ts) hoặc module riêng nếu cần cô lập bundle. Không đưa CSS field vào mọi component. Không thay đổi token build nếu hai biến CSS là đủ.
- Áp dụng cho [input](../src/components/input/ds-input.ts), [textarea](../src/components/textarea/ds-textarea.ts), [select](../src/components/select/ds-select.ts) rồi Reason. Dùng CSS, không remount và không thêm listener. Tách trigger khỏi panel của select. Nếu chưa thể bảo toàn variant filter thì giữ rule variant và ghi lại.
- Test trạng thái ở playground, Home và Reason. Đối chiếu các selector đang ép outline hoặc background ở app. Mọi ca modal đang lỗi phải có fixture và được đóng ở Phase 5. Dừng nếu bundle vượt ngưỡng, rò nền vào popover, mất focus hay làm thay đổi control ngoài pilot.

### Phase 5 · Migration và ranh giới

| Đợt | Phạm vi | Điều kiện đạt |
|---|---|---|
| A | Modal phẳng → video slot & statement lồng → Home → Rules/Quality | Kiểm tra lồng hai lớp, invalid/readonly và filter active. Khi đổi theme trực tiếp không còn màu của theme trước. |
| B | Workbench 2–3 → Reanalyse → agent cards → composer | Không mất màu lỗi, ring rõ, nội dung trong suốt đúng chỗ, gõ không nhảy dòng hoặc mất caret. Không thay action bar, layout hay interaction. |
| C | Ba Lit component còn đọc biến app, hai selector reduced-motion trong shell | Dùng public hook `--ds-*` đã có nếu phù hợp, nếu thiếu mới tạo hook theo vai trò. Ánh xạ `--ux-*` ở app, giữ fallback standalone. Chuyển spinner về [reduced-motion.css](../app/styles/reduced-motion.css). Bỏ ngoại lệ tạm khi src sạch. |

Sau mỗi đợt, liệt kê selector xóa, giữ và lý do. Giữ lại các part cho geometry, typography, slot hoặc ngoại lệ đã xác nhận. Không đặt chỉ tiêu giảm % tùy ý. Chỉ can thiệp màu cho control đã có phép đo. Không gộp template trong đợt này.

### Phase 6–7 · Tiêu chuẩn nghiệm thu

| Nhóm | Bằng chứng bắt buộc |
|---|---|
| Field | Rest → hover → click khi chuột còn trong ô → di chuột ra → gõ → blur. Thử Tab, Shift+Tab, Escape, disabled, readonly, invalid + focus, filter active, clear và stepper số khi có. Ghi màu thực, focus target và kích thước. |
| Ngữ cảnh | Playground, Home, Create Case, Party statements, Step 4 Reason, drawer, Reanalyse và Agent. Thử explicit light/dark, system theo OS và đổi theme ngay khi focus. Fixture lồng đổi nền con nhưng không truyền hover, xác nhận không rò hover của cha. |
| Hiển thị | 1440×900 và 1280×800, thêm 1920×955 cho Step 4. Reason focus bằng nền nghỉ, màu lỗi phải khác bình thường, ring nhìn rõ không cắt, không xuất hiện viền kép. Giữ chiều cao, vị trí, scroll, caret. Đo contrast trên màu đã composite, mục tiêu chữ thường ≥4,5:1 và ring ≥3:1 với nền tiếp giáp. Không dùng ngưỡng của chữ cho chênh lệch hai nền. |
| Regression | Giữ Step 2 gate, đổi mode không remount, chọn scenario, Versions, keyboard, reduced motion và các ngoại lệ ở TASTE. Giữ ảnh trước/sau vùng thay đổi và ca lỗi. Không so pixel của video đang phát. |
| Kiến trúc | Không còn `--ux-*` hoặc selector `.ux-*` trong src sau đợt C. Không có orphan mới, catalog trỏ tới nơi dùng thật. Kiểm tra dark có chỉ định và theo hệ thống. Không xóa các template dùng một lần đã duyệt. |

**Lệnh kiểm tra sau mỗi thay đổi code/CSS/token.** Chạy `npm run ds:verify` rồi `npm run ds:audit`. Mọi check cũ phải giữ xanh, nếu thêm test thì báo số check mới riêng. JS app cần `node --check` từng file. Thay WC hoặc tests chạy `node tests/wc.spec.mjs` với cấu hình 4173 ở Phase 3. Nếu phải chạm DTCG, sửa nguồn JSON rồi chạy `npm run tokens:build`, `npm run tokens:check` trước chuỗi trên. Giữ small-btn ≤74, small-badge 0, không màu raw/inline style. Không tăng budget hoặc bỏ test khi gặp lỗi.

**Dừng và bàn giao.** Nếu fail, giữ nguyên phần người dùng đã có, khoanh vùng delta của đợt, sửa và chạy lại nhóm liên quan. Nếu cần hoàn tác, chỉ hoàn tác từng hunk do đợt đó tạo. Báo rõ nếu localhost/Chromium bị chặn. Không triển khai đợt tiếp theo khi chưa phân loại được lỗi.

**Tiết kiệm token.** Mỗi lượt CLI nhận đường dẫn plan, phần việc, file được sửa và tiêu chí đạt. Không truyền lịch sử chat hay toàn bộ logs. Gộp cùng model/effort khi an toàn, chạy phép đo bằng script. Trả về danh sách file, số kiểm tra, lỗi mới, đường dẫn ảnh và việc còn mở. Từ sau Phase 4 chỉ gọi GPT-6.1 Sol hoặc GPT-6 Luna qua CLI. Không gọi lại để đọc cùng dữ liệu. Model thực thi phải xác nhận chạy được trước khi ghi file. Nếu không khả dụng, báo để đổi model.

<a id="phase-3-baseline"></a>

## 4. Phase 3 · Kết quả và baseline trước migration

- Đã bỏ 6 biến app (18 khai báo), hai helper badge không có caller, CSS badge và các nhánh `.ux-page-container`. Kiểm tra Home, History, Archived, Rules, Quality khi giảm chuyển động không tìm thấy hai class này trước và sau. Giữ selector đồng hành của dialog.
- 187 selector `::part` khớp hai chiều. Còn 12 ngoại lệ app trong DS tại 4 file, chặn phát sinh mới. Đã thử trong bản sao với 5 lỗi gồm selector thừa, selector thiếu, dependency mới, dependency lặp và class orphan. Cả 5 bị chặn.
- Chạy `node scripts/check-ui-catalog.mjs --inventory` để xem cảnh báo tĩnh. Giữ 4 export nghiệp vụ ở mục 1.3 cho đến khi có quyết định riêng.
- WC E2E dùng `SMT_BASE_URL` (mặc định 4173). Test lịch chọn ngày 22 của tháng đang hiển thị và đặt rõ 14:30. Test phiên bản tạo draft từ v1, xác nhận v2, kiểm tra preview v2 sau khi sửa draft mới, trở lại draft và dùng Create update cho notice đã gửi. Không thay đổi hành vi ứng dụng.
- `ds:verify`, `ds:audit` 34/34, `node tests/wc.spec.mjs` và syntax JS đều đạt. Standalone gzip 45.260/46.080 byte. 72/74 small buttons, 0 small badge.

### Phép đo có thể chạy lại

Dùng server sẵn có trên 4173. Chạy `node tests/measure-field-states.mjs` để lấy JSON. Script dùng browser context sạch, đặt invalid trực tiếp trong trang kiểm thử và bỏ context sau khi đo. Không gửi form. Chạy từ working tree Phase 3 trước khi đổi màu. So sánh 10 field × 2 theme × 5 trạng thái, **100/100 mẫu giữ nguyên** về nền, outline, shadow, focus, invalid và chiều cao.

Bảng dưới ghi sRGB làm tròn, một số với màu xám, ba số R/G/B với màu khác. Thứ tự trong mỗi ô là nghỉ → hover → focus khi còn hover → focus khi ra ngoài → invalid khi focus. Số liệu phục vụ đối chiếu, không phải mục tiêu màu phải giữ.

| Selector | Light | Dark | Cao (px) |
|---|---|---|---:|
| `#inp-case` | 243 → 229 → 229 → 229 → 233/222/221 | 48 → 60 → 60 → 60 → 66/48/47 | 32 |
| `#txt-note` | 243 → 229 → 229 → 229 → 233/222/221 | 48 → 60 → 60 → 60 → 66/48/47 | 79 |
| `#sel-stage` | 243 → 229 → 229 → 229 → 233/222/221 | 48 → 60 → 60 → 60 → 66/48/47 | 32 |
| `#sel-filter-active` | 209/228/245 → 229 → 229 → 209/228/245 → 209/228/245 | 42/60/77 → 60 → 60 → 42/60/77 → 42/60/77 | 32 |
| `[data-case-search]` | 255 → 242 → 242 → 242 → 248/233/233 | 40 → 53 → 53 → 53 → 61/49/49 | 32 |
| `#ux-cc-customer` | 243 → 241 → 241 → 243 → 243 | 40 → 47 → 47 → 40 → 40 | 32 |
| `[data-ux-stmt-title]` | 255 → 249 → 249 → 249 → 249 | 57 → 65 → 65 → 65 → 65 | 32 |
| `[data-ux-stmt-body]` | 255 → 249 → 249 → 249 → 249 | 57 → 65 → 65 → 65 → 65 | 41 |
| `[data-ux-stmt-party]` | 255 → 249 → 249 → 249 → 249 | 57 → 65 → 65 → 65 → 65 | 32 |
| `[data-ux-s4-knia-reason]` | 255 → 242 → 242 → 242 → 248/233/233 | 48 → 60 → 60 → 60 → 69/57/56 | 32 |

**Ghi nhận trước Phase 4.** Reason vẫn chìm ở light khi focus. Customer và ba field statement vẫn che nền lỗi. Filter active ở playground đổi nền khi hover và không chuyển sang nền lỗi trong phép đo. Cần kiểm tra riêng thao tác bàn phím và điểm đặt ring. Không khóa các lỗi này thành giá trị mong đợi của test.

<a id="phase-4-results"></a>

## 5. Phase 4 · Kết quả thử nghiệm

- Input, textarea và select dùng chung `dsFieldStyles`. Reason ở KNIA Step 4 giữ nền khi nhập. Theo thứ tự nghỉ → hover → focus, light là 255 → 249 → 255 và dark là 48 → 60 → 48.
- Đối chiếu 100 trạng thái với Phase 3. Chiều cao và nền lúc nghỉ giữ nguyên. Đã kiểm tra focus bàn phím, filter active và invalid, nút xóa, popover của select.
- `ds:verify`, `ds:audit` 34/34 và `tests/wc.spec.mjs` đều đạt. Standalone gzip 45.434/46.080 byte.
- Khi kết thúc Phase 4, CSS `::part` che nền lỗi của Customer trong Create Case và ba trường trong Party statements.

<a id="phase-5-results"></a>

## 6. Phase 5 · Kết quả chuyển đổi

GPT-6.1 Sol Medium thực hiện A và B qua CLI. Đợt C dùng script để chuyển tên biến và giữ nguyên fallback. Không thay đổi template, sự kiện hay điều kiện nhập liệu.

| Đợt | Đã bỏ | Giữ lại và lý do |
|---|---|---|
| A | 13 selector `::part` gồm 4 của modal, 4 hover/focus của slot và statement, 1 selector Home vô hiệu, 4 của Rules và Quality. | 2 selector giữ bóng tĩnh cho slot và statement, 3 giữ kích thước summary và stepper số. Các field nhận màu trực tiếp trên host. |
| B | 31 selector gồm 24 trạng thái và theme của Agent card, 1 nền recovery và 6 hover/focus của ba composer. | 12 selector cho override Step 2, note Step 3, title và composer Reanalyse, hình học Agent card, ratio, placeholder và resize. Reanalyse vẽ một viền bên trong khung để tránh bị cắt. |
| C | 10 tham chiếu biến app trong Lit, 2 selector spinner trong shell và danh sách ngoại lệ tạm. | [Các biến công khai](COMPONENTS.md#css-customization) giữ fallback standalone. Spinner theo cài đặt giảm chuyển động của hệ điều hành và app. |

- 187 → 143 selector `::part` riêng biệt, trong đó 61 → 17 cho ba loại field. Không còn `ux-*` trong `src/`. Không có class orphan.
- Đối chiếu 100 trạng thái với Phase 4. Nền nghỉ, hover và chiều cao giữ nguyên. Customer và ba trường Party statements hiện màu lỗi cả khi focus. Đã thử đổi theme khi focus, readonly và disabled trong modal.
- 14 mẫu DOM dùng CSS và component thật kiểm tra drawer, Workbench, Reanalyse, Agent và filter. Đã đối chiếu kích thước, màu, thao tác gõ và vị trí con trỏ. Toolbar, dialog, command palette và stepper giữ màu khi chuyển light, dark và system. Kiểm thử độc lập toàn luồng thuộc Phase 6.
- Cả ba đợt đạt `ds:verify` và `ds:audit` 34/34. WC E2E đạt sau đợt C. Standalone gzip 45.428/46.080 byte. 72/74 small buttons, 0 small badge.

<a id="phase-6-results"></a>

## 7. Phase 6 · Kiểm thử độc lập

**Ghi nhận trước khi sửa ở Phase 7.** Không đổi giao diện, token, mã ứng dụng hoặc ngưỡng. Các lệnh tự động đều đạt. Kết quả đo dưới đây tách nội dung đã nhập khỏi chữ gợi ý khi ô trống.

### Phạm vi và kết quả

- Chromium trên 4173, 14 trường ở Playground, Home, Create Case, Party statements, Quality drawer, Reanalyse, Agent edit và KNIA Reason. Light và dark tại 1440×900, 1280×800 và thêm Reason tại 1920×955. 28 mẫu đối chứng tại 1440×900 dùng WC dựng từ `66e2369` cùng CSS app và shell đã lưu trước Phase 4. Không thay working tree để dựng bản cũ.
- 58/58 ca giữ nền nghỉ khi focus, đổi nền khi invalid, giữ kích thước và vị trí. Không thấy dịch scroll khi nhập hoặc viền kép. Kiểm tra bốn cạnh viền trên ảnh. Tương phản thấp nhất của nội dung là 9,79:1 và viền focus là 3,19:1. 42 ô nhập giữ caret khi chuyển theme. 16 ca select kiểm tra trigger bằng bàn phím. Disabled 28/28 và readonly 20/20 không đổi nền khi hover.
- Reason khi nhập giữ mức xám 255 ở light và 48 ở dark. Trước Phase 4 là 242 và 60. Ô Home giữ focus và caret khi đổi OS light → dark → light ở chế độ system. Filter active, clear, Escape, Tab, Shift+Tab, stepper số và reset hover ở surface con đều đạt.
- Step 3 và Negotiation cùng bị khóa khi còn conflict và khi đã gõ lý do nhưng chưa xác nhận override. Cả hai mở lại sau xác nhận. Ca thiếu xác nhận dùng bản sao seed 0147 trong trình duyệt, bỏ lựa chọn có sẵn. Đổi scenario, mode Reanalyse, list/grid và KNIA giữ node. Versions và cập nhật báo cáo qua WC E2E đạt. Đã đối chiếu màu tỷ lệ, tab, khoảng cách hero, thanh thao tác và hai cách bật giảm chuyển động.
- `ds:verify`, `ds:audit` 34/34, WC E2E, `git diff --check` đạt. 0 tham chiếu `ux-*` trong `src/`, 0 class orphan, 143 selector được kiểm tra, 68 đường dẫn nguồn trong catalog tồn tại, giữ 3 template. 72/74 small buttons, 0 small badge. Bundle gzip 45.428/46.080 byte.

### VISUAL-BUG · Chữ gợi ý trong ô trống

Đo riêng 7 ô × 2 theme × 4 trạng thái tại 1440×900. Dùng màu chữ tính bởi trình duyệt và pixel nền đã tổng hợp bên trong ô. Ngưỡng 4,5:1. Trạng thái invalid được bật trong test, không thay đổi điều kiện nhập của prototype.

| Trạng thái | Dưới ngưỡng trước Phase 4 | Dưới ngưỡng sau Phase 5 |
|---|---:|---:|
| Nghỉ | 5/14 | 5/14 |
| Hover | 10/14 | 10/14 |
| Focus | 10/14 | 5/14 |
| Invalid + focus | 10/14 | 10/14 |

Không có tổ hợp mới từ đạt thành trượt. Tuy nhiên 10/14 phép đo trên nền lỗi giảm tương phản so với trước, kể cả một số ô vẫn đạt. Ở light, Customer và Quality note giảm từ 4,09 xuống 3,48. Không che lại nền lỗi để nâng tương phản.

| Vùng | Theme | Nghỉ | Hover | Focus | Invalid + focus | Ảnh trong thư mục `shots/` |
|---|---|---:|---:|---:|---:|---|
| Quality · Evaluation note | light | 4,09 | 4,02 | 4,09 | 3,48 | `ph-after-1440-light-drawer-0-invalid.png` |
| Home · Search | light | 4,54 | 4,06 | 4,54 | 3,85 | `ph-after-1440-light-home-0-invalid.png` |
| Create Case · Customer | light | 4,09 | 4,02 | 4,09 | 3,48 | `ph-after-1440-light-modal-0-invalid.png` |
| Party statements · Title | light | 4,54 | 4,31 | 4,54 | 3,85 | `ph-after-1440-light-modal-1-invalid.png` |
| Party statements · Statement | light | 4,54 | 4,31 | 4,54 | 3,85 | `ph-after-1440-light-modal-2-invalid.png` |
| Reanalyse · Context | light | 4,09 | 4,09 | 4,09 | 3,48 | `ph-after-1440-light-reanalyse-0-invalid.png` |
| KNIA · Reason | light | 4,54 | 4,31 | 4,54 | 3,85 | `ph-after-1440-light-reason-0-invalid.png` |
| Party statements · Title | dark | 4,36 | 3,86 | 4,36 | 3,70 | `ph-after-1440-dark-modal-1-invalid.png` |
| Party statements · Statement | dark | 4,36 | 3,86 | 4,36 | 3,70 | `ph-after-1440-dark-modal-2-invalid.png` |
| KNIA · Reason | dark | 4,99 | 4,17 | 4,99 | 4,19 | `ph-after-1440-dark-reason-0-invalid.png` |

GPT-6 Luna Medium qua CLI đã kiểm tra độc lập trạng thái 58 ca. Mẫu Customer của CLI dùng nền trắng ngoài ô. Đo lại vùng giữa ô trong `ph-after-1440-light-modal-0-rest.png` cho mức xám 243, tương phản 4,09:1. Số liệu bảng dựa trên vùng bên trong ô. Đề xuất xem xét màu chữ gợi ý theo nền ở Phase 7. Chưa áp dụng thay đổi.

<a id="phase-7-results"></a>

## 8. Phase 7 · Nghiệm thu và sửa tương phản placeholder

Đã xử lý lỗi Phase 6. Input, textarea và select dùng chung `--color-semantic-text-secondary` trong [dsFieldStyles](../src/styles/shared.ts). Đã bỏ override placeholder của Agent và mục tương ứng trong allowlist. Không đổi palette, nền lỗi, viền focus, nội dung hoặc logic nhập liệu.

| Trạng thái ô trống | Dưới 4,5:1 ở Phase 6 | Dưới 4,5:1 ở Phase 7 | Thấp nhất light | Thấp nhất dark |
|---|---:|---:|---:|---:|
| Nghỉ | 5/14 | 0/14 | 7,38:1 | 7,27:1 |
| Hover | 10/14 | 0/14 | 7,25:1 | 6,42:1 |
| Focus | 5/14 | 0/14 | 7,38:1 | 7,27:1 |
| Invalid + focus | 10/14 | 0/14 | 6,28:1 | 6,16:1 |

- Đo lại đúng 7 ô trên 2 theme ở 1440×900, lấy pixel bên trong ô. Cả 56 phép đo đạt. Kiểm tra thêm 32 tổ hợp trong Playground và mẫu Agent Q&A trên nền trong suốt, thấp nhất 5,00:1.
- 58/58 ca hồi quy ở 1440×900, 1280×800 và thêm Reason ở 1920×955 đạt. Nội dung nhập tối thiểu 9,79:1 và viền focus tối thiểu 3,19:1. Kết quả gate Step 2, scenario, mode, bàn phím, filter và chuyển theme hệ thống khớp Phase 6.
- `ds:verify` và WC E2E đạt. `ds:audit` đạt 46/46, gồm 34 kiểm tra cũ và 12 kiểm tra mới trên Stage, Customer và Statement ở trạng thái nghỉ và invalid. 142 selector `::part`, 0 orphan, 72/74 small buttons, 0 small badge. Standalone 45.437/46.080 byte gzip, còn 643 byte.
- GPT-6.1 Sol High rà diff, số đo và ảnh trước/sau của Customer, Statement và Reason qua CLI. Không phát hiện lỗi chặn nghiệm thu trong phạm vi ba component. Các placeholder riêng của component khác nằm ngoài đợt đo này.
