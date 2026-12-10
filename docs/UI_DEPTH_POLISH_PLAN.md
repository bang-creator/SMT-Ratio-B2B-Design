# SMT Ratio — UI Depth, Hierarchy & Visual Polish Plan

> **Tài liệu theo dõi tiến độ nâng cấp giao diện** (cập nhật ngày 2026-12-09).
> Tham chiếu nguồn học tại [HIGGSFIELD_DESIGN_SYSTEM.md](./HIGGSFIELD_DESIGN_SYSTEM.md) và [higgsfield-tokens.json](./higgsfield-tokens.json).

---

## 1. Nguyên tắc bắt buộc (Guardrail sau phản hồi Wave 1)

1. **KHÔNG chuyển nền gốc & KHÔNG đụng các component cơ bản**:
   - Giữ nguyên hoàn toàn bảng màu nền gốc hiện tại của app (Canvas, Sidebar, Surface, Modal, Menu, Button cơ bản `primary`/`secondary`/`accent`) ở cả Dark mode và Light mode.
   - *(Ghi chú: Đã khôi phục hoàn toàn các thay đổi nền/component cơ bản của Wave 1 cũ về đúng nguyên bản).*
2. **Chỉ thêm điểm nhấn & visualize có chiều sâu ở đúng những mục trọng tâm**:
   - Tông điểm nhấn: **B2B Blue → Electric Cyan (`#0285ff → #38bdf8`)**, đồng bộ với nút `Ask AI` (hiệu ứng Coursera) và AI Aura hiện tại.
   - Quy tắc tiết chế **90 / 8 / 2**: không tô màu rực tràn lan; chỉ dùng gradient nhẹ, specular edge hoặc thanh/thẻ visualize ở các điểm neo quan trọng nhất để tạo chiều sâu và làm đầy thị giác.
3. **Ràng buộc kỹ thuật**: Không đặt hex/rgb/rgba trực tiếp vào `src/`; toàn bộ token đi qua [tokens.json](../tokens/tokens.json) / [tokens-app.css](../app/styles/tokens-app.css); luôn pass `npm run ds:verify` và `node tests/wc.spec.mjs`; không đụng `OpenAI Design System`.

---

## 2. Lộ trình đề xuất mới (Chỉ nhấn điểm trọng tâm, giữ nguyên nền gốc)

### [x] Bước 0 — Khôi phục nền & component cơ bản về nguyên bản (`done`)
- [x] Khôi phục `app/styles/tokens-app.css`, `src/components/button/ds-button.ts` (giữ nguyên `variant="ai"`), `src/components/menu/ds-menu.ts`, `src/components/dialog/ds-dialog.ts`, `app/styles/workbench-flow.css`.

### [ ] Đợt 1 — Điểm nhấn & Visualize màn Home (`Cases`) (`pending`)
- [ ] Bổ sung **KPI Summary Strip (4 thẻ gọn)** phía trên bảng (`Total Cases`, `Negotiating`, `Needs Input`, `Settled / Avg Ratio`) với micro-bar trực quan và click-to-filter nhanh (giữ nguyên nền app, chỉ nhấn ánh sáng/accent nhẹ trên thẻ).
- [ ] Nâng cấp cột **Base ratio** trong bảng thành **dual-segment gradient bar** dày và sắc nét hơn để mắt đọc được ngay tỷ lệ lỗi A/B.
- [ ] Thêm viền/chiều sâu nhẹ cho thumbnail video 16:9 và trạng thái hover từng dòng (không đổi nền bảng gốc).

### [ ] Đợt 2 — Điểm nhấn Hero cho `Case Detail` (`Steps 1–4`) (`pending`)
- [ ] **Stepper**: đường nối tiến độ có gradient nhẹ + halo nổi quanh bước đang active.
- [ ] **Step 1 — Selected Scenario Card**: nhấn thành **Hero Focal Card** (subtle ambient gradient wash nhẹ ở góc + viền accent chọn + thanh tỷ lệ `30% : 70%` dày/gradient rõ hơn + confidence ring sắc nét).
- [ ] **Video Timeline**: nhấn playhead `Impact` và clip track đang active.
- [ ] **Step 2 (Evidence) & Step 3 (Kanban)**: viền highlight rõ cho evidence/keyframe đang chọn + subtle header tint phân biệt 2 phe A/B và thanh delta `Base → Negotiated`.

---

## 3. Lịch sử kiểm chứng

- **2026-12-09 (Khôi phục Wave 1)**: Đã khôi phục toàn bộ nền & component cơ bản về đúng trạng thái trước Wave 1 (giữ nguyên nút `Ask AI` Coursera & AI Aura); cập nhật plan theo hướng chỉ nhấn & visualize điểm trọng tâm.
