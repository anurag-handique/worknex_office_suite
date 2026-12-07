<div align="center">

<img src=".github/assets/banner.svg" alt="WorkNex — Workforce Management, Simplified." width="100%" />

<br />

**One workspace for attendance, tasks, standups, meetings, leave and reports.**<br />
Ships as a desktop app for Windows and macOS and as an installable web app, backed by Supabase.

<br />

![Version](https://img.shields.io/badge/version-2.0.0-4f46e5?style=for-the-badge)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0a84ff?style=for-the-badge&logo=windows&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-Intel%20%7C%20Apple%20Silicon-111827?style=for-the-badge&logo=apple&logoColor=white)
![PWA](https://img.shields.io/badge/Web-PWA-7c3aed?style=for-the-badge&logo=pwa&logoColor=white)

![React](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-44-47848f?style=flat-square&logo=electron&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?style=flat-square&logo=supabase&logoColor=white)
![Cloudflare R2](https://img.shields.io/badge/Cloudflare-R2-f38020?style=flat-square&logo=cloudflare&logoColor=white)

[Features](#features) ·
[Screenshots](#screenshots) ·
[Architecture](#architecture) ·
[Getting started](#getting-started) ·
[Desktop builds](#desktop-builds) ·
[Project structure](#project-structure) ·
[License](#license)

> [!CAUTION]
> **Proprietary software. All rights reserved.**
> WorkNex is designed, developed and owned by **Anurag Handique**. This code is public for viewing only. Copying, cloning for reuse, forking, rebranding or redistributing any part of it without written permission is prohibited. See [LICENSE](LICENSE).

</div>

---

<a id="features"></a>

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🕘 My Day
A personal cockpit for the day: punch status, assigned work, today's standups, leave balance and a Monday–Sunday timesheet tracker against your weekly target.

</td>
<td width="50%" valign="top">

### ⏱️ Attendance
Punch in and out, take breaks and track shift hours. You can turn on location capture with a map view from the admin panel. A reminder fires when your shift ends.

</td>
</tr>
<tr>
<td valign="top">

### ✅ Tasks & Kanban
Drag-and-drop boards per project, task keys such as `WNX-1A2B`, an activity audit trail, and a team capacity heatmap.

</td>
<td valign="top">

### 🗣️ Daily Standups
Yesterday, today and blockers in one form, with a configurable meeting link, time and cutoff.

</td>
</tr>
<tr>
<td valign="top">

### 📅 Meetings & Leave
Schedule meetings with participants and decline reasons. Apply for leave, track balances, and view company holidays.

</td>
<td valign="top">

### 📊 Reports
Organization-wide attendance and timesheet reports, with CSV export and print-ready output.

</td>
</tr>
<tr>
<td valign="top">

### 🏢 People & Organization
Employee onboarding, departments, designations and seniority tiers, all behind role-based access.

</td>
<td valign="top">

### 🔔 Native notifications
Notifications appear in Windows Action Center or macOS Notification Center. Web Push works through a Supabase Edge Function, and data updates live over Supabase Realtime.

</td>
</tr>
<tr>
<td valign="top">

### ⌨️ Keyboard-first
<kbd>Ctrl</kbd> + <kbd>K</kbd> opens the command palette. <kbd>?</kbd> opens the shortcuts hub.

</td>
<td valign="top">

### 📦 Self-serve downloads
A public download page serves the latest Windows and macOS installers. Admins upload new versions to Cloudflare R2 from Settings.

</td>
</tr>
</table>

### 🔐 Roles

| Role | What they can do |
|---|---|
| **Super Admin** | Everything, including system settings, releases and managing admins. Super Admin accounts can't be removed. |
| **Admin** | Manage the team, the organization structure, attendance policy and reports. |
| **Manager** | Run standups and meetings, and oversee their team's tasks and attendance. |
| **Employee** | Their own day: attendance, tasks, standups, meetings and leave. |

Postgres Row-Level Security enforces these permissions in the database, not only in the UI.

---

<a id="screenshots"></a>

## 🖼️ Screenshots

<div align="center">
<img src=".github/assets/screenshot-login.webp" alt="WorkNex sign-in screen" width="49%" />
<img src=".github/assets/screenshot-download.webp" alt="WorkNex desktop download page" width="49%" />
<br />
<sub>Sign-in screen · Desktop download page</sub>
</div>

---

<a id="architecture"></a>

## 🧭 Architecture

<div align="center">
<img src=".github/assets/architecture.svg" alt="Desktop and web clients talk to Supabase for data, auth, realtime and push; installers are stored on Cloudflare R2" width="100%" />
</div>

- **Client.** A single React + TypeScript codebase runs in the browser (as an installable PWA) and inside Electron for the Windows and macOS desktop apps. Zustand holds app state, and React Query handles server data.
- **Supabase.** Postgres with Row-Level Security policies, Supabase Auth for sign-in, Realtime channels for live updates, and the `send-push` Edge Function for Web Push.
- **Cloudflare R2.** Stores the desktop installers. The download page and the in-app Desktop App button serve the latest release.

---

<a id="getting-started"></a>

## 🚀 Getting started

### Prerequisites

- **Node.js 20.19+** (22 LTS recommended) and npm
- A **Supabase** project
- *(Optional)* a **Cloudflare R2** bucket for desktop installer downloads

### 1. Clone and install

```bash
git clone https://github.com/anurag-handique/worknex_office_suite_v1.git
cd worknex_office_suite_v1/frontend
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

```ini
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-api-key-here
```

### 3. Set up the database

In the Supabase dashboard, go to **SQL Editor → New query** and run the scripts from [`scripts/`](scripts):

| Step | Script | Purpose |
|---|---|---|
| 1 | [`fresh_database_setup.sql`](scripts/fresh_database_setup.sql) | Full schema, RLS policies and the first Super Admin |
| 2 | [`seed_data.sql`](scripts/seed_data.sql) | Leave types and other bootstrap data (no dummy records) |
| 3 | [`complete_rbac_rls_setup.sql`](scripts/complete_rbac_rls_setup.sql) | Complete role-based access policies |
| 4 | [`create_employee_account.sql`](scripts/create_employee_account.sql) | Function that lets admins onboard employees |
| 5 | [`setup_app_releases.sql`](scripts/setup_app_releases.sql) | Release metadata for the download page |
| 6 | [`setup_web_push_notifications.sql`](scripts/setup_web_push_notifications.sql) + [`setup_automatic_push_trigger.sql`](scripts/setup_automatic_push_trigger.sql) | Web Push subscriptions and the trigger that sends them |
| 7 | [`enable_realtime_replication.sql`](scripts/enable_realtime_replication.sql) | Live updates over Supabase Realtime |

The default Super Admin login is defined in [`create_super_admin.sql`](scripts/create_super_admin.sql). **Change that password immediately after your first sign-in.**

### 4. Deploy the push function *(optional)*

```bash
supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
supabase functions deploy send-push
```

### 5. Run it

```bash
npm run dev            # web app at http://localhost:5173
npm run electron:dev   # desktop app with hot reload
```

---

<a id="desktop-builds"></a>

## 🖥️ Building the desktop app

```bash
npm run electron:build:win   # Windows: NSIS installer + portable .exe
npm run electron:build:mac   # macOS: universal .dmg + .zip (run on a Mac)
```

The output goes to `frontend/release/`:

| Platform | File |
|---|---|
| Windows installer | `WorkNex_Setup_2.0.0.exe` |
| Windows portable | `WorkNex_2.0.0_Portable.exe` |
| macOS | `WorkNex_2.0.0.dmg`, `WorkNex_2.0.0.zip` |

To publish a release, upload the installer from **Settings → Desktop releases** in the app, or run:

```bash
npm run upload:r2
```

> [!NOTE]
> The GitHub Actions workflows in `.github/workflows/` can build both platforms in CI. They are set to **manual dispatch only** for now: open the **Actions** tab and click *Run workflow*.

> [!TIP]
> The installers are not code-signed yet, so Windows SmartScreen and macOS Gatekeeper will warn on first launch. Sign the builds with a certificate before distributing them widely.

---

<a id="project-structure"></a>

## 🗂️ Project structure

```text
worknex_office_suite_v1/
├── frontend/
│   ├── brand/               # Source logo art (mark, wordmark)
│   ├── electron/            # Electron main + preload (desktop shell)
│   ├── public/              # Icons, PWA manifest, service worker
│   ├── scripts/             # Release upload to Cloudflare R2
│   ├── src/
│   │   ├── components/      # Layout (sidebar, top bar, command palette), shared modals, UI kit
│   │   ├── features/        # attendance · tasks · standups · meetings · leave · projects
│   │   │                    # reports · employees · organization · settings · downloads · dashboard
│   │   ├── hooks/           # Attendance reminders and other hooks
│   │   ├── lib/             # Supabase client, push, notifications, exports, R2
│   │   └── stores/          # Zustand stores (auth, data, UI)
│   └── electron-builder.json
├── scripts/                 # Supabase SQL: schema, RLS, seeds, migrations
├── supabase/functions/      # Edge Functions (send-push)
└── documents/               # Build guides and technical notes
```

### npm scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check and build the web app to `dist/` |
| `npm run lint` | Lint with Oxlint |
| `npm run preview` | Serve the production build locally |
| `npm run electron:dev` | Run the desktop app against the dev server |
| `npm run electron:build:win` / `:mac` | Package desktop installers |
| `npm run upload:r2` | Upload built installers to Cloudflare R2 |

---

<a id="license"></a>

## ⚖️ License & ownership

**WorkNex is proprietary software. It is not open source.**

© 2026 **Anurag Handique**. All rights reserved. The source code, database scripts, documentation, the **WorkNex** name, the logo and the UI designs all belong to Anurag Handique.

| ✅ Allowed | 🚫 Not allowed without written permission |
|---|---|
| Viewing the code on GitHub | Cloning, downloading, forking or mirroring it for reuse |
| Using official WorkNex builds | Modifying it or building derivative products from it |
| | Removing or changing the "Developed by Anurag Handique" credit, copyright notices or branding |
| | Rebranding, white-labelling or presenting it as someone else's work |
| | Selling, hosting, sublicensing or redistributing it |
| | Using the WorkNex name or logo |

Every source file carries a copyright header, and the notice is kept in the compiled app as well. Unauthorized use will be pursued, including DMCA takedown requests to the hosting platform.

Full terms are in [LICENSE](LICENSE) and [NOTICE](NOTICE). For licensing or partnership enquiries, contact [Anurag Handique on GitHub](https://github.com/anurag-handique).

---

<div align="center">

<img src="frontend/public/icon.png" alt="WorkNex" width="64" />

**WorkNex** · Workforce Management, Simplified.

Designed and developed by **Anurag Handique**

<sub>© 2026 Anurag Handique. All rights reserved. Proprietary software. See <a href="LICENSE">LICENSE</a>.</sub>

</div>
