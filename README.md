<p align="center">
  <img src="apps/web/public/logo.png" alt="RoyTable Logo" width="96" />
</p>

<h1 align="center">RoyTable</h1>

<p align="center">
  <strong>Self-hosted, local-first Airtable-style workspace & ERP — zero Docker required.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Nuxt-3-00DC82?style=flat-square&logo=nuxt.js&logoColor=white" alt="Nuxt 3" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Zero--Docker-Windows-166EE1?style=flat-square" alt="Zero-Docker" />
  <img src="https://img.shields.io/badge/MCP-Server-6E56CF?style=flat-square" alt="MCP Server" />
</p>

<p align="center"><strong>English</strong> · <a href="README.vi.md">Tiếng Việt</a></p>

---

## Key Features

- **8 Data Views:**
  - **Grid:** Smart grouping, pastel select pills, currency formatting, consistent checkboxes, and auto-linkified URLs/emails.
  - **Kanban:** Smooth drag-and-drop cards across status stacks.
  - **Calendar:** Month/week schedule view with drag-and-drop rescheduling.
  - **Timeline:** Pastel schedule bars across a scrollable timeline.
  - **Gantt:** Visual project progress chart.
  - **Gallery:** Card-based record browser with clean cover/field previews.
  - **List:** Compact hierarchical grouped list view.
  - **Form:** Collect records directly into your table.
- **Interface Builder (`Interfaces`) & Dashboards (`Dashboards`):**
  - Multi-page drag-and-drop layouts, live tab/dropdown user filters, and full-width role-based preview mode.
- **Airtable-Grade Attachments:**
  - Auto-save on upload, direct **clipboard screenshot paste (`Ctrl+V`)** into cells, fullscreen **Lightbox** preview, and safe conversion warnings when changing field types.
- **RoyAI & Built-in MCP Server (`/mcp`):**
  - First-class **Antigravity CLI (`agy`)** integration with zero API key required (auto-loads live models with split **Model** & **Thinking Effort** selectors), plus OpenAI, Anthropic Claude, Google Gemini, and Ollama.
  - Exact full-table **SQL aggregation (`aggregate_records`)** for `COUNT`/`SUM`/`AVG`/`MIN`/`MAX` with zero truncation.
  - **Bulk write tools** (`bulk_create_records`, `bulk_update_records`) with an explicit **confirmation guardrail** for `> 5` affected rows or destructive actions.
  - Built-in **`/mcp`** server (18 tools) to connect Antigravity, Claude Desktop, Cursor, and other MCP clients.
- **Pure Offline, Zero-Docker:**
  - Runs out of the box with **Portable PostgreSQL 16**, local disk storage, and in-memory queues on Windows.
  - Switch seamlessly to **Multi-Machine / Team Mode** (LAN PostgreSQL / Neon / Supabase + S3 / Cloudflare R2) right inside **`Settings → System & Storage`**.
- **Safe Workspace & Storage Management:**
  - Starred projects, **Trash** (auto-purged after 30 days), **Undo** support, automatic startup log rotation, **`Open Data Folder`**, and 1-click **`Cleanup & VACUUM`**.

---

## Screenshots

### 1. Workspace Home
![RoyTable Workspace Home](docs/screenshots/01-workspace-home.png)

### 2. Grid View
![RoyTable Grid View](docs/screenshots/02-grid-view.png)

### 3. Kanban View
![RoyTable Kanban View](docs/screenshots/03-kanban-view.png)

### 4. Timeline View
![RoyTable Timeline View](docs/screenshots/04-timeline-view.png)

### 5. Interface Builder (`Interfaces`)
![RoyTable Interfaces](docs/screenshots/05-interfaces.png)

### 6. RoyAI Assistant
![RoyTable RoyAI Assistant](docs/screenshots/06-royai-assistant.png)

### 7. System & Storage (`Zero-Docker`)
![RoyTable System and Storage](docs/screenshots/07-system-storage.png)

---

## Requirements & First-Time Setup (Windows — 1 Click)

- **OS:** Windows 10 / 11 (64-bit)
- **Disk Space:** ~1.5 GB (for dependencies and Portable PostgreSQL 16)
- **No Docker and no Administrator privileges required.**

### Step 1: Clone the repository
```bash
git clone https://github.com/roydoan/roytable.git
cd roytable
```

### Step 2: Run the automated installer
Double-click **`Setup-RoyTable-FirstTime.bat`**. The installer automatically runs 6 steps:
1. Checks / installs **Node.js 20+** and **pnpm**.
2. Downloads and initializes **Portable PostgreSQL 16** under `data/postgres16` (no Docker or Windows service required).
3. Generates an offline `.env` file with fresh local cryptographic secrets.
4. Installs all dependencies (`pnpm install`) and builds the production bundles (`pnpm build`).
5. Runs database migrations and seeds the sample base (**`Dự án Mẫu — Quản lý Công việc`**, 14 records across all 8 views and an Interface).
6. Compiles **`RoyTable.exe`** automatically (if not present yet) and creates a **`RoyTable`** Desktop shortcut.

---

## Daily Usage

### Start & Stop
- **Start:** Double-click **`RoyTable.exe`** (or the Desktop shortcut). It silently starts PostgreSQL, API (`:8080`), and Web (`:3000`), then opens `http://localhost:3000` with no visible console window.
- **Stop:** Run **`Stop-RoyTable.bat`** to cleanly shut down all running processes.

### Keyboard Shortcuts
| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Open Command Palette (search bases, switch tables, open settings) |
| `Ctrl + F` | Find & highlight directly inside the active view |
| `Ctrl + V` | Paste a screenshot straight into an Attachment cell |
| `Esc` | Close the active modal, popover, or find bar |

### Configuring RoyAI & MCP (`/mcp`)
1. Open **`Integrations`** from the left workspace sidebar.
2. **Antigravity CLI (`agy`):** Zero API key needed — run `agy login` once in your terminal. RoyTable auto-fetches live models and splits them into **Model** and **Thinking Effort** selectors.
3. **OpenAI / Anthropic Claude / Google Gemini / Ollama:** Enter your API key (or local Ollama URL), click **`Fetch models`** to load the latest list, check **`Default workspace provider`**, and click **`Save`**.
4. **Connect MCP (`/mcp`):** Switch to the **`Built-in MCP Server (/mcp)`** tab to copy the JSON snippet for Antigravity, Claude Desktop, or Cursor.

### Switching to Multi-Machine / Cloud & Storage Maintenance
- Open **`Settings → System & Storage`** to:
  - Toggle between **`Single Machine (Pure Offline)`** and **`Multi-Machine / Team`** (LAN PostgreSQL / Neon / Supabase + S3 / Cloudflare R2).
  - Inspect disk usage per folder (`PostgreSQL`, `Uploads`, `Backups`, `Logs`), click **`Open Data Folder`**, or run **`Cleanup & VACUUM`**.
  - Back up or restore your database and attachments when migrating machines.

---

## Development

### Common Commands
```bash
pnpm install       # Install dependencies across the monorepo
pnpm dev           # Run Web + API in development mode
pnpm lint          # Run ESLint
pnpm typecheck     # Run TypeScript checks (Turborepo)
pnpm build         # Build production bundles for all packages & apps
```

### Monorepo Structure
```text
roytable/
├── apps/
│   ├── web/              # Nuxt 3 + Vue 3 + Pinia + HTML5 Grid Canvas
│   └── api/              # NestJS + PostgreSQL (Knex) + AI Gateway + /mcp
├── packages/
│   ├── shared/           # Shared types, 38 field definitions & AI provider catalog
│   ├── formula-engine/   # Formula, Lookup & Rollup evaluator
│   ├── script-runtime/   # Automation script runtime
│   └── sdk/              # Internal RoyTable SDK
├── docs/screenshots/     # Public showcase screenshots
├── launcher/             # Source code for RoyTable.exe direct launcher
└── scripts/              # Startup, first-time setup, backup & utility scripts
```
