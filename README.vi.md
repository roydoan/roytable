<p align="center">
  <img src="apps/web/public/logo.png" alt="RoyTable Logo" width="96" />
</p>

<h1 align="center">RoyTable</h1>

<p align="center">
  <strong>Không gian làm việc & ERP kiểu Airtable — Tự lưu trữ, thuần Offline, không cần Docker.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Nuxt-3-00DC82?style=flat-square&logo=nuxt.js&logoColor=white" alt="Nuxt 3" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Zero--Docker-Windows-166EE1?style=flat-square" alt="Zero-Docker" />
  <img src="https://img.shields.io/badge/MCP-Server-6E56CF?style=flat-square" alt="MCP Server" />
</p>

<p align="center"><a href="README.md">English</a> · <strong>Tiếng Việt</strong></p>

---

## Tính năng nổi bật

- **8 chế độ xem dữ liệu:**
  - **Lưới (Grid):** Nhóm bản ghi thông minh, màu nền pill pastel, định dạng tiền tệ VNĐ, hộp kiểm đồng nhất, tự động nhận diện liên kết URL/email.
  - **Kanban:** Kéo thả thẻ giữa các cột trạng thái mượt mà.
  - **Lịch (Calendar):** Hiển thị tiến độ theo tháng/tuần với kéo thả đổi ngày.
  - **Dòng thời gian (Timeline):** Thanh lịch trình pastel theo thời gian thực.
  - **Gantt:** Biểu đồ tiến độ công việc trực quan.
  - **Thư viện thẻ (Gallery):** Xem bản ghi dạng thẻ ảnh trực quan.
  - **Danh sách (List):** Phân cấp nhóm gọn gàng, rõ ràng.
  - **Biểu mẫu (Form):** Thu thập dữ liệu trực tiếp vào bảng.
- **Trình dựng Giao diện (`Interfaces`) & Bảng điều khiển (`Dashboards`):**
  - Thiết kế bố cục đa trang kéo thả, bộ lọc trực tiếp theo thẻ tab hoặc danh sách thả xuống, chế độ xem trước toàn màn hình theo vai trò.
- **Tệp đính kèm chuẩn Airtable:**
  - Tự động lưu ngay khi tải lên, hỗ trợ **dán nhanh ảnh chụp màn hình (`Ctrl+V`)** trực tiếp vào ô, phóng to ảnh toàn màn hình (**Lightbox**), và cảnh báo an toàn trước khi chuyển đổi loại cột dữ liệu.
- **RoyAI & Máy chủ MCP nội bộ (`/mcp`):**
  - Hỗ trợ **Antigravity CLI (`agy`)** không cần API key (tự động tải toàn bộ mô hình live, tách riêng chọn **Mô hình** & **Mức độ suy luận**), cùng OpenAI, Anthropic Claude, Google Gemini và Ollama.
  - Tích hợp công cụ **thống kê SQL toàn bảng (`aggregate_records`)** trả về số liệu `COUNT`/`SUM`/`AVG`/`MIN`/`MAX` chính xác 100% không bị cắt dữ liệu.
  - Hỗ trợ **thêm/sửa bản ghi hàng loạt** (`bulk_create_records`, `bulk_update_records`) với **hộp xác nhận an toàn** khi tác động `> 5` dòng hoặc khi xóa dữ liệu.
  - Tích hợp máy chủ **`/mcp`** (18 công cụ) để kết nối trực tiếp với Antigravity, Claude, Cursor và các công cụ hỗ trợ MCP khác.
- **Thuần Offline, Không cần Docker:**
  - Chạy mặc định bằng **Portable PostgreSQL 16** + lưu tệp trên ổ cứng + bộ nhớ trong ngay trên Windows.
  - Dễ dàng chuyển sang chế độ **Nhiều máy / Đội nhóm** (PostgreSQL LAN / Neon / Supabase + S3 / Cloudflare R2) ngay trong **`Cài đặt → Hệ thống & Lưu trữ`**.
- **Quản lý Trang chủ & Dữ liệu an toàn:**
  - Gắn sao dự án, **Thùng rác** (tự động xóa vĩnh viễn sau 30 ngày), **Hoàn tác (`UNDO`)** thao tác, tự động xoay vòng log khi khởi động.
  - Nút **`Mở thư mục dữ liệu`** và **`Dọn rác & Tối ưu ngay` (`VACUUM`)** ngay trong phần cài đặt hệ thống.

---

## Ảnh minh họa

### 1. Trang chủ Không gian làm việc (`Workspace Home`)
![Trang chủ RoyTable](docs/screenshots/01-workspace-home.png)

### 2. Chế độ xem Lưới (`Grid View`)
![Chế độ xem Lưới](docs/screenshots/02-grid-view.png)

### 3. Bảng Kanban (`Kanban View`)
![Bảng Kanban](docs/screenshots/03-kanban-view.png)

### 4. Tiến độ (`Timeline View`)
![Tiến độ Timeline](docs/screenshots/04-timeline-view.png)

### 5. Trình dựng Giao diện (`Interfaces`)
![Giao diện Interfaces](docs/screenshots/05-interfaces.png)

### 6. Trợ lý AI (`RoyAI`)
![Trợ lý RoyAI](docs/screenshots/06-royai-assistant.png)

### 7. Hệ thống & Lưu trữ (`Không cần Docker`)
![Hệ thống và Lưu trữ](docs/screenshots/07-system-storage.png)

---

## Yêu cầu hệ thống & Cài đặt lần đầu (Windows — 1 Click)

- **Hệ điều hành:** Windows 10 / 11 (64-bit)
- **Dung lượng trống:** ~1.5 GB (cho thư viện & Portable PostgreSQL 16)
- **Không cần cài Docker, không yêu cầu quyền Administrator.**

### Bước 1: Tải mã nguồn
```bash
git clone https://github.com/roydoan/roytable.git
cd roytable
```

### Bước 2: Chạy trình cài đặt tự động
Nhấp đúp vào **`Setup-RoyTable-FirstTime.bat`**. Trình cài đặt sẽ tự động thực hiện 6 bước:
1. Kiểm tra / cài đặt **Node.js 20+** và **pnpm**.
2. Tải và khởi tạo **Portable PostgreSQL 16** tại `data/postgres16` (không cần Docker hay cài dịch vụ hệ thống).
3. Tạo file cấu hình `.env` thuần offline với khóa bảo mật cục bộ.
4. Cài đặt toàn bộ thư viện (`pnpm install`) và build bản production (`pnpm build`).
5. Khởi chạy Migration & nạp sẵn dự án mẫu **`Dự án Mẫu — Quản lý Công việc`** (14 công việc, đủ 8 chế độ xem & Giao diện).
6. Tự động biên dịch **`RoyTable.exe`** (nếu chưa có) và tạo lối tắt **`RoyTable`** ngay trên màn hình Desktop.

---

## Hướng dẫn sử dụng hằng ngày

### Mở & dừng phần mềm
- **Mở phần mềm:** Nhấp đúp **`RoyTable.exe`** (hoặc lối tắt trên Desktop). Hệ thống khởi động ngầm PostgreSQL, API (`:8080`) và Web (`:3000`), sau đó tự mở trình duyệt tại `http://localhost:3000` mà không hiện cửa sổ CMD.
- **Dừng phần mềm:** Chạy **`Stop-RoyTable.bat`** để tắt sạch toàn bộ tiến trình.

### Phím tắt nhanh
| Phím tắt | Chức năng |
| --- | --- |
| `Ctrl + K` | Mở Bảng lệnh nhanh (tìm kiếm dự án, chuyển bảng, mở cài đặt) |
| `Ctrl + F` | Tìm kiếm & tô sáng trực tiếp trong chế độ xem hiện tại |
| `Ctrl + V` | Dán nhanh ảnh chụp màn hình trực tiếp vào ô Tệp đính kèm |
| `Esc` | Đóng hộp thoại / popover / thanh tìm kiếm đang mở |

### Cấu hình RoyAI & Máy chủ MCP (`/mcp`)
1. Vào **`Tích hợp`** ở thanh bên trái của Không gian làm việc.
2. **Antigravity CLI (`agy`):** Không cần API key — đăng nhập 1 lần bằng lệnh `agy login` trong terminal. RoyTable tự động tải toàn bộ danh sách mô hình live và cho phép chọn riêng **Mô hình** + **Mức độ suy luận**.
3. **OpenAI / Anthropic Claude / Google Gemini / Ollama:** Nhập khóa API (hoặc địa chỉ Ollama nội bộ), nhấn **`Tải danh sách`** để lấy danh sách mô hình mới nhất, chọn **`Nhà cung cấp mặc định`** và nhấn **`Lưu`**.
4. **Kết nối MCP (`/mcp`):** Chuyển sang tab **`Máy chủ MCP tích hợp (/mcp)`** để sao chép cấu hình JSON kết nối với Antigravity, Claude Desktop hoặc Cursor.

### Chuyển sang Nhiều máy / Đội nhóm & Sao lưu dữ liệu
- Vào **`Cài đặt → Hệ thống & Lưu trữ`** để:
  - Đổi giữa **`1 máy (Thuần Offline)`** và **`Nhiều máy / Đội nhóm`** (PostgreSQL LAN / Neon / Supabase + S3 / Cloudflare R2).
  - Xem dung lượng đĩa theo từng thư mục (`PostgreSQL`, `Uploads`, `Backups`, `Logs`), nhấn **`Mở thư mục dữ liệu`**, hoặc chạy **`Dọn rác & Tối ưu ngay` (`VACUUM`)**.
  - Sao lưu / khôi phục toàn bộ cơ sở dữ liệu & tệp đính kèm khi cần chuyển máy.

---

## Dành cho lập trình viên (Development)

### Các lệnh thường dùng
```bash
pnpm install       # Cài đặt dependencies cho toàn bộ monorepo
pnpm dev           # Chạy chế độ phát triển (Web + API)
pnpm lint          # Kiểm tra ESLint
pnpm typecheck     # Kiểm tra TypeScript (Turborepo)
pnpm build         # Build production cho tất cả packages & apps
```

### Cấu trúc thư mục
```text
roytable/
├── apps/
│   ├── web/              # Frontend Nuxt 3 + Vue 3 + Pinia + HTML5 Grid Canvas
│   └── api/              # Backend NestJS + PostgreSQL (Knex) + AI Gateway + /mcp
├── packages/
│   ├── shared/           # Kiểu dữ liệu, catalog 38 loại trường & AI providers
│   ├── formula-engine/   # Bộ tính toán công thức, Lookup & Rollup
│   ├── script-runtime/   # Môi trường chạy script tự động hóa
│   └── sdk/              # SDK nội bộ cho RoyTable
├── docs/screenshots/     # Ảnh minh họa giao diện công khai
├── launcher/             # Mã nguồn trình mở trực tiếp RoyTable.exe
└── scripts/              # Script khởi động, cài đặt lần đầu, sao lưu & tiện ích
```
