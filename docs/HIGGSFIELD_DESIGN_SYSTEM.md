# Higgsfield Web (Sep 2026) — Design System Reference

> Tài liệu tham khảo được chưng cất từ **557 ảnh màn hình (`549.4 MB`, `1920×1205`)** trong `/Users/bangworkinghub/Downloads/Higgsfield Web Sep 2026` thông qua gom cụm dHash, trích xuất bảng màu pixel thuần (flat-run) và phân tích `6 Contact Sheet` (`36` cụm đại diện) + `2 Micro-UI Sheet` crop 1:1.
>
> Mục tiêu: Cho phép AI tra cứu và áp dụng chính xác ngôn ngữ thiết kế Higgsfield vào từng phần của **SMT-Ratio-B2B-Design** theo yêu cầu mà **không cần đọc lại ảnh gốc** (`0` vision token). Xem bộ token JSON đầy đủ tại [higgsfield-tokens.json](./higgsfield-tokens.json).

---

## 1. Số liệu tổng quan & Độ phủ nguồn

- **Tổng ảnh quét**: `557` PNG (`1920×1205`), trong đó `551` màn hình **Dark Obsidian (`98.9%`)** và `6` màn hình sáng.
- **Nhóm màn hình chính**: Media/Video Studio (`#039`, `#088`, `#101`, `#146`, `#216`), Supercomputer AI Agent & Workspace (`#279`, `#284`, `#314`), Marketing Studio & Cinema Studio (`#354`, `#389`, `#417`), Canvas cộng tác (`#452`–`#481`), Account/Usage/Billing Table (`#528`, `#538`), Onboarding & Auth (`#002`, `#007`).

---

## 2. Nguyên lý thiết kế cốt lõi (Obsidian + Razor Hairline)

1. **Thang bề mặt 5 cấp độ sâu (không phẳng lỳ như xám `#212121`)**:
   - Nền sân khấu media (`#0b0d0e` / `#000000`) → Canvas chính (`#0f1112`) → Sidebar (`#111314`) → Card/Modal/Table (`#151719`) → Nested stat card / Menu (`#181a1c`) → Input / Nút phụ (`#1c1e21`) → Hover (`#25272a`).
2. **Phân lớp bằng Hairline siêu mảnh (Crisp Edge Separation)**:
   - Thay vì chỉ dựa vào đổ bóng hoặc chênh lệch xám lớn, hầu hết card, input, nút phụ, modal và bảng dùng viền `1px solid rgba(255, 255, 255, 0.07–0.10)` và đường kẻ dòng bảng `rgba(255, 255, 255, 0.05)`.
   - *Lưu ý tương thích SMT Ratio*: `AGENTS.md` quy định `zero-border` mặc định cho input/dropzone của OpenAI DS — khi áp dụng có chọn lọc sang phong cách Higgsfield, chỉ dùng hairline ở đúng khu vực người dùng yêu cầu hoặc cập nhật token/contract có kiểm soát.
3. **Phân cấp nút bấm 3 tầng rõ rệt**:
   - **Tầng 1 — Signature AI / Primary Action**: Acid Lime `#d1fe17` + chữ đen `#0a0b0c` (`Generate`, `Motion`, `Recreate`, `+ Create`, `Next`, nút gửi chat).
   - **Tầng 2 — System Primary**: Trắng tinh `#ffffff` + chữ đen `#0a0b0c` (`Create`, `Save`, `Top-up`, `Go to collab`). Dùng cho thao tác hệ thống/CRUD để **Acid Lime không bị loãng**.
   - **Tầng 3 — Secondary / Utility**: Nền than `#1c1e21` (hover `#25272a`) + viền mảnh `rgba(255, 255, 255, 0.10)` (`Cancel`, `Learn more`, `Download`, `Animate`).
4. **Mật độ Studio gọn & High Tabular Clarity**:
   - Bo góc dứt khoát theo cấp: Input/Button `10px`, Stat/Menu `12px`, Floating Dock `14px`, Modal/Table/Composer `16px`, Chip/Badge `9999px`.

---

## 3. Component Pattern Cookbook

### 3.1. Sidebar & Shell 3 cột (`#279`, `#314`, `#389`)
- **Kích thước**: Rail trái `220–240px`, nền `#111314`, viền phải `1px solid rgba(255, 255, 255, 0.07)`.
- **Header rail**: Workspace switcher dạng row gọn (`icon + title + chevron-up-down`) kèm nút collapse rail bên phải (`32px`).
- **Nav items**: Chiều cao `36px`, bo `8–10px`, icon `16px` monochrome `#9aa1a8`; item active dùng nền `#1f2225` chữ trắng `#f4f6f8`.
- **Micro-badge**: Nhãn `NEW` nhỏ bo `4–6px` nền `#d1fe17` chữ đen `#0a0b0c` hoặc chấm lưới 4 điểm xanh lá cho phiên đang chạy (`#314`).

### 3.2. Filter Bar & Pill Chips (`#314`, `#335`)
- **Dạng pill toàn phần (`radius: 9999px`)**, cao `32px`, padding ngang `12px`, gap `6px`.
- **Idle**: nền `#16181a` + `1px solid rgba(255, 255, 255, 0.08)`, chữ `#9aa1a8`, icon dẫn `14px`.
- **Active**: nền `#2a2d31` (hoặc `#ffffff` chữ `#0a0b0c` ở filter bar dạng toggle tab), viền `rgba(255, 255, 255, 0.16)`, chữ `#ffffff`.
- **Header bên phải**: Search pill đồng bộ chiều cao + nút `+ Create` pill `#d1fe17`.

### 3.3. Matrix nút bấm (`#039`, `#146`, `#528`, `#538`)
- **AI Primary**: `background: #d1fe17; color: #0a0b0c; font-weight: 500–600; border-radius: 10px–9999px;`.
- **System Primary**: `background: #ffffff; color: #0a0b0c; border-radius: 8–10px;` (nổi bật sạch khi đứng cạnh nút phụ tối).
- **Secondary Action**: `background: #1c1e21; border: 1px solid rgba(255, 255, 255, 0.10); color: #f4f6f8; border-radius: 10px;`.
- **Icon-only Action Tiles**: Hình vuông bo `10px` (`32×32px` hoặc `36×36px`) nền `#181a1c` + viền `1px` cho các nút như Heart / Share / More (`#146`).
- **Destructive Confirm (`#538`)**: Modal xác nhận gõ `"Delete"` — nút confirm màu tối mờ disabled khi chưa khớp text, chỉ sáng đỏ (`#e5484d` / `#91342f`) khi hợp lệ.

### 3.4. Data Table, Nested Stat Cards & Pagination (`#528`)
- **Vỏ Card bọc bảng**: Nền `#151719`, bo `16px`, viền `1px solid rgba(255, 255, 255, 0.07)`, header trên gồm icon + tiêu đề trái và cụm nút `Learn more` (`#1c1e21`) + `Go to ...` (`#ffffff`) bên phải.
- **Cụm KPI lồng bên trong**: Hàng grid `3` thẻ con nền `#181a1c`, bo `12px`, viền `rgba(255, 255, 255, 0.06)`, bên trái có tile icon vuông bo `8px`, bên phải là số lớn + sub-label xám `#9aa1a8`.
- **Bảng dữ liệu**:
  - Header cột nằm trong vùng padding nhẹ, chữ `12px`, màu `#9aa1a8`, weight `400`, **không có viền dọc**.
  - Đường chia hàng `1px solid rgba(255, 255, 255, 0.05)`.
  - Status badge dạng pill thấp (`radius: 6–8px`) nền tint `rgba(74, 205, 254, 0.14)`, viền mảnh `rgba(74, 205, 254, 0.25)`, chữ + icon cyan `#4acdfe` (ví dụ `+10`).
- **Footer Pagination**: Trái là nút `Show all` (`#1c1e21` bo `8px`), giữa là `Page 1` chữ mờ `#9aa1a8`, phải là 2 nút tròn/bo góc `<` `>`.

### 3.5. Select Dropdown / Rich Option Menu (`#039`)
- **Surface**: `#181a1c`, bo `12px`, viền `1px solid rgba(255, 255, 255, 0.10)`, shadow `0 16px 40px rgba(0, 0, 0, 0.6)`.
- **Mỗi Option**: Bố cục 3 phần: Thumbnail/Icon vuông (`32–36px` bo `8px` nền `#26282c`) + Tiêu đề (`#f4f6f8`) + Mô tả 1 dòng (`12px`, `#9aa1a8`).
- **Trạng thái Selected**: Nền row `#222528`, badge/icon bên trái sáng màu `#d1fe17`, kèm dấu checkmark `#d1fe17` ở mép phải.

### 3.6. Modal & Split Form (`#104`, `#538`)
- **Container**: `#151719`, bo `16px`, viền `1px solid rgba(255, 255, 255, 0.08)`, scrim tối `rgba(0, 0, 0, 0.72)` làm mờ nhẹ nền sau.
- **Create Modal chia 2 cột (`#104`)**:
  - Trái: Input text/textarea nền `#1c1e21` bo `10px`, viền `1px solid rgba(255, 255, 255, 0.08)`, label nằm phía trên hoặc row select có icon dẫn trái + chevron phải.
  - Phải: Upload Dropzone bo `12px`, nền `#181a1c`, viền mảnh (`1px solid/dashed rgba(255, 255, 255, 0.12)`), icon `+` tròn nhỏ ở giữa + preview thumbnail bo góc `12px` đặt ngay bên cạnh khi đã có media.
- **Modal Footer**: Ngăn cách bằng `1px solid rgba(255, 255, 255, 0.06)`, căn phải `Cancel` (`#1c1e21`) + CTA chính (`#ffffff` hoặc `#d1fe17`).

### 3.7. Stepper & Selected Media Ring (`#185`)
- **Vertical Stepper bên trái modal**: Nền tách biệt nhẹ, bước hoàn thành/đang chọn hiển thị vòng tròn nhỏ `18–20px` màu `#d1fe17` chữ đen; bước đang active có pill nền `#1e2022` chữ trắng; bước chờ dùng chữ xám `#687078`.
- **Selected Frame Strip**: Dải thumbnail `4–5` khung hình vuông bo `10px`; item đang chọn có viền nổi `2px solid #d1fe17` rất rõ ràng (hiệu quả cao cho khu chọn Evidence Keyframes).

### 3.8. Floating Action Dock & Video Trimmer (`#146`, `#216`)
- **Floating Bottom Dock (`#146`)**: Capsule/bar lơ lửng (`rgba(20, 22, 24, 0.92)`, bo `14px`, viền `1px solid rgba(255, 255, 255, 0.09)`), chứa các action chip ngang (`Overview`, `Color Grading [New]`, `Upscale`, `Relight`, `Inpaint`, `Angles`).
- **Video Range Trimmer (`#216`)**: Filmstrip ngang hiển thị dải frame video, khung vùng chọn có thanh viền + tay nắm bo tròn màu `#d1fe17` nổi bật trên nền tối, kèm nút Play/Pause tròn bên trái và thời lượng `0:08` bên phải.

### 3.9. AI Agent Panel & Composer (`#279`, `#284`)
- **Reasoning / Thinking indicator**: Tối giản tối đa — icon trạng thái nhỏ + `Working for 1s · Thinking it through >` (chữ xám `#9aa1a8`, có thể bấm mở rộng).
- **Prompt Composer (`#279`, `#284`)**: Box lớn bo `16px`, nền `#151719`, viền `1px solid rgba(255, 255, 255, 0.08)`, dưới đáy trái là nút tròn `+` (đính kèm/context) + selector model/mode pill nhỏ, dưới đáy phải là nút gửi hình tròn đặc `#d1fe17` icon mũi tên đen.

---

## 4. Hướng dẫn áp dụng có chọn lọc cho SMT Ratio

Khi bạn yêu cầu áp dụng bất kỳ phần nào bên trên vào **SMT-Ratio-B2B-Design**, quy trình chuẩn sẽ là:
1. Chỉ chọn đúng component/vùng được chỉ định (ví dụ: chỉ Data Table, chỉ Sidebar/Shell, chỉ Stepper, hoặc chỉ Video Trimmer).
2. Map màu từ [higgsfield-tokens.json](./higgsfield-tokens.json) vào [tokens/tokens.json](../tokens/tokens.json) rồi chạy `npm run tokens:build` — **tuyệt đối không viết hex/rgba trực tiếp vào `src/`** để vẫn pass `check-css-hygiene.mjs` và `ds:verify`.
3. Chủ động giữ bảng màu **Light mode** sạch tương phản (vì Higgsfield là Dark-first `98.9%`).

| Vùng SMT Ratio | Pattern Higgsfield tương ứng | File cần chạm khi áp dụng |
| :--- | :--- | :--- |
| **Cases Table / Modals Table** | Unified `#151719` `16px` card + KPI row + hairline dividers + `#4acdfe` badge | [cases-queue.css](../app/styles/cases-queue.css), [modals-tables.css](../app/styles/modals-tables.css) |
| **Video Trimmer / Timeline & Keyframes** | `#d1fe17` frame handles + `2px solid #d1fe17` active frame ring | [video-timeline.css](../app/styles/video-timeline.css), [workbench-step2.css](../app/styles/workbench-step2.css) |
| **Floating Step Bar (`ux-float-bar`)** | Frosted Obsidian capsule `rgba(20,22,24,0.92)` + 3-tier CTA | [workbench-flow.css](../app/styles/workbench-flow.css) |
| **Select / Menu (`ds-menu`, `ds-select`)** | `#181a1c` + rich icon/description rows + `#d1fe17` check | [ds-menu.ts](../src/components/menu/ds-menu.ts), [ds-listbox.ts](../src/primitives/ds-listbox.ts) |
| **Stepper (`ds-stepper`)** | `#d1fe17` active badge + `#1e2022` active pill | [ds-stepper.ts](../src/components/stepper/ds-stepper.ts), [workbench-stepper.css](../app/styles/workbench-stepper.css) |
| **Agent Panel & Composer** | Minimal `Thinking` line + `16px` composer + tròn `#d1fe17` send button | [shell-agent.css](../app/styles/shell-agent.css), [agent-panel.css](../app/styles/agent-panel.css) |

---

## 5. Bản đồ tra cứu ảnh gốc theo nhu cầu (On-Demand)

Nếu sau này cần kiểm tra pixel chi tiết của 1 màn hình cụ thể trong `/Users/bangworkinghub/Downloads/Higgsfield Web Sep 2026/`:
- `#002`: Welcome Auth Modal split layout + SSO buttons
- `#007`: Fullscreen Onboarding Quiz cards (`For personal use` / `With my team`)
- `#036`: Media Detail View (2 cột: preview + inspector + `Recreate` Lime CTA)
- `#039`: Right Inspector + Rich Dropdown Menu có mô tả (`Topaz`, checkmark `#d1fe17`)
- `#101`, `#104`: Image Gallery Grid + `New Element` Split Modal (form + upload dropzone)
- `#135`: AI Influencer Parameter Builder (accordion + card icon selector)
- `#146`: Dark Lightbox + Floating Bottom Action Dock (`Overview`, `Color Grading`, `Inpaint`, `Angles`)
- `#185`: Multi-step Modal + Vertical Stepper + Active Frame `#d1fe17` border
- `#216`: Video Upload / Trim Modal với thanh timeline frame
- `#279`, `#284`: Supercomputer 3-pane Workspace, Agent Chat, Thinking row, Home prompt composer
- `#314`: Marketplace Skills Grid + Filter Pill Bar + Left Sidebar rail
- `#354`, `#389`: Marketing Studio Hero Gradient + Cinema Studio Editor
- `#452`, `#481`: Freeform Canvas + Sticky Notes + Team Chat Drawer
- `#528`: Usage / Credits / Collab Karma Dashboard + Table + Stat Cards + Pagination
- `#538`: Account Deletion Confirmation Modal
