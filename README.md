# TeamFlow — Multi-User Real-Time Team Task Workspace

A production-ready, invite-only team task workspace built with React, TypeScript, Vite, Tailwind CSS, TanStack Query, and Supabase (Postgres, Auth, Realtime, Storage, Edge Functions), hosted on Cloudflare Pages with a Cloudflare Worker keep-alive.

## Key Features

- **Monday-style Main Table & Calendar Views**: Grouped tasks with collapsible colored sections, drag-and-drop task/group reordering (`@dnd-kit`), inline title editing, bulk move/delete, and a month-grid Calendar view.
- **Columns**: Task, Owner, Status (`To-Do`, `Working on it`, `Done`, `Stuck`), Due date (automatic overdue & done indicators), Notes popover, Timeline range pill, Files (JPG/PNG), Priority (`Low`, `Medium`, `High`), and automatic DB-enforced Last updated (`updated_at` / `updated_by`).
- **Server-Side Search, Filter & Sort**: Debounced search, multi-owner & multi-status filters, due-date presets, column hiding (persisted per user in `localStorage`), and `Group by` (`Group`, `Status`, `Owner`, `Due date`).
- **Real-Time Sync**: Supabase Realtime Postgres Changes patch TanStack Query caches in ~1–2 s with reconnect refetch.
- **Optimized Image Attachments & Retention**: Client-side magic-byte validation, compression (`<=1600 px`, `~320 px` thumbnail), XHR progress bars, signed URL caching, lightbox + download, 80% warning / 95% upload block storage meter, and automated `pg_cron` + `storage-janitor` cleanup (`30` or `90` days).
- **Invite-Only Auth & Admin Controls**: Admin-created members with one-time temporary passwords, forced password change on first login, role management, password resets, member removal, optional sidebar Team Chat link, and optional async Discord task notifications.

## Folder Structure

```text
.
├── docs/                    # Setup, Deployment, Architecture, Limits, cron-setup.sql
├── e2e/                     # Playwright E2E tests (run against deployed URL)
├── scripts/                 # bootstrap-admin.ts, backup.ts
├── src/
│   ├── app/                 # App shell and Providers (QueryClient, Auth, Toaster)
│   ├── components/          # ui/, layout/, board/ (Toolbar, GroupSection, TaskRow, cells/),
│   │                        # task/, attachments/, calendar/, members/, auth/
│   ├── features/            # auth, board, attachments hooks & utils
│   ├── lib/                 # supabase client, api/, realtime.ts, storage.ts, image.ts, dates.ts, db.types.ts
│   └── types/               # Shared frontend TypeScript models
├── supabase/
│   ├── config.toml          # Supabase CLI configuration
│   ├── migrations/          # Schema, RLS, storage bucket/policies, triggers, Discord trigger
│   ├── functions/           # _shared, admin-create-member, admin-reset-password,
│   │                        # admin-remove-member, storage-janitor, notify-discord
│   └── tests/               # SQL-level RLS isolation tests (rls.sql)
└── workers/keepalive/       # Cloudflare Worker daily Cron Trigger calling public.ping()
```

## Quick Commands

```bash
npm install
npm run dev              # Local Vite dev server (requires .env.local)
npm run typecheck        # TypeScript check
npm run lint             # ESLint
npm test                 # Vitest unit tests
npm run build            # Production SPA build -> dist/
npm run bootstrap-admin  # One-time creation of first admin + workspace + default groups
npm run backup           # Export all Postgres tables to backups/backup-<timestamp>.json
npm run test:e2e         # Playwright E2E suite (set E2E_BASE_URL, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD)
```

## Documentation

- [**Complete Technical Documentation & Extensibility Guide**](docs/COMPLETE_GUIDE.md)
- [Local Setup & Admin Guide](docs/SETUP.md)
- [Free-Tier Deployment Guide](docs/DEPLOYMENT.md)
- [Architecture & Data Flow](docs/ARCHITECTURE.md)
- [Free-Tier Limits, Capacity Math & Upgrade Paths](docs/LIMITS.md)
