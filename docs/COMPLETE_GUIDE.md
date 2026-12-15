# TeamFlow — Complete Technical Documentation & Extensibility Guide

This document explains the full architecture, technology stack, database design, Edge Functions, frontend modules, security model, operational workflows, and step-by-step extensibility patterns for the TeamFlow workspace.

---

## 1. High-Level System Architecture

TeamFlow is a **single-page React application (SPA)** connected directly to **Supabase** (Postgres, Auth, Realtime, Storage, Edge Functions), hosted on **Cloudflare Workers + Static Assets** with an independent **Cloudflare Worker** keeping the free-tier database active.

```mermaid
flowchart TB
  User["Team Member / Admin Browser"] -->|"HTTPS Static SPA"| CF["Cloudflare Workers + Static Assets"]
  User -->|"Auth, REST (PostgREST), Realtime WS"| SB["Supabase API Gateway"]
  User -->|"Signed PUT / Signed GET"| Storage["Supabase Storage (task-attachments)"]
  User -->|"Admin Actions (JWT)"| EdgeAdmin["Edge Functions: admin-create/reset/remove"]

  SB --> PG["Postgres + RLS + Triggers"]
  PG -->|"REPLICA IDENTITY FULL"| Realtime["Supabase Realtime"]
  Realtime -->|"Postgres Changes WS"| User

  PG -->|"AFTER DELETE Trigger"| Queue["storage_delete_queue"]
  PG -->|"pg_cron (*/15) + pg_net"| Janitor["Edge Function: storage-janitor"]
  Janitor -->|"Mark expired + Drain queue"| Storage

  PG -->|"AFTER INSERT/UPDATE + pg_net"| DiscordFn["Edge Function: notify-discord"]
  DiscordFn -->|"Embed Webhook"| Discord["Discord Channel"]

  KeepAlive["Cloudflare Worker (Daily Cron)"] -->|"POST /rest/v1/rpc/ping"| SB
```

### Design Principles
1. **No custom backend server**: Business rules live in Postgres constraints, RLS policies, triggers, and small serverless Edge Functions.
2. **Zero secret exposure**: Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist in the browser bundle; all data access is gated by Postgres Row-Level Security (RLS).
3. **Resilient storage lifecycle**: SQL row deletion never removes files from object storage, so triggers + a delete queue + a scheduled janitor guarantee zero orphaned files.
4. **100% Free-Tier Compatible**: Designed around Supabase Free, Cloudflare Free, and Discord Webhooks with no credit card required.

---

## 2. Technology Stack & Rationale

| Layer | Technology | Role in Project | Why Chosen |
|---|---|---|---|
| **UI Framework** | React 19 + TypeScript 5.8 + Vite 7 | Renders the SPA with strict static typing and fast HMR/builds | Static output deploys cleanly to Cloudflare with zero server cost |
| **Styling & Primitives** | Tailwind CSS v4 + Radix UI (`dialog`, `dropdown-menu`, `popover`, `checkbox`) + `lucide-react` | Compact Monday-style table, accessible menus/modals, icons | Accessible keyboard/focus handling without heavy UI framework lock-in |
| **Server State & Cache** | `@tanstack/react-query` v5 | Caches groups, tasks, attachments, members, and storage usage | Supports optimistic mutations and live Realtime cache patching |
| **Forms & Validation** | `react-hook-form` + `zod` + `@hookform/resolvers` | Client & Edge Function schema validation | Prevents malformed payloads before hitting Postgres |
| **Drag & Drop** | `@dnd-kit/core` + `@dnd-kit/sortable` | Reorders groups and moves/reorders tasks across groups | Lightweight, pointer/keyboard friendly, works with midpoint float positioning |
| **Dates & Calendar** | `date-fns` v4 + `react-day-picker` v9 | Relative timestamps, overdue detection, timeline formatting, Calendar grid | Tree-shakable, reliable date arithmetic |
| **Image Optimization** | `browser-image-compression` + HTML5 Canvas | Compresses uploads to `<=1600 px` and generates `320 px` thumbnails | Cuts storage/egress by ~80–90% to fit comfortably in 1 GB free storage |
| **Notifications (UI)** | `sonner` | Toast feedback for errors and confirmations | Minimal setup, non-blocking |
| **Database & Auth** | Supabase Postgres 17 + Supabase Auth | Relational storage, RLS, triggers, invite-only email/password auth | Built-in auth JWTs integrate directly with `auth.uid()` in RLS |
| **Realtime** | Supabase Realtime (Postgres Changes) | Pushes `INSERT`/`UPDATE`/`DELETE` events to open clients in ~1–2 s | Zero polling needed |
| **Object Storage** | Supabase Storage (`task-attachments` private bucket) | Stores compressed JPG/PNG images, thumbnails, and avatars | Native RLS via `storage.objects` and signed URLs |
| **Serverless Functions** | Supabase Edge Functions (Deno + `zod`) | Privileged admin operations, storage cleanup janitor, Discord webhook sender | Keeps `SUPABASE_SERVICE_ROLE_KEY` and `DISCORD_WEBHOOK_URL` off the client |
| **Hosting & Keep-Alive** | Cloudflare Workers + Static Assets (`wrangler.jsonc`) & `workers/keepalive` | Serves SPA globally + runs daily cron calling `public.ping()` | Unlimited static bandwidth and free cron triggers prevent 7-day Supabase pauses |
| **Testing** | Vitest + Playwright | Unit tests (`dates`, `image`, `groupUtils`) + live browser E2E suite | Verifies multi-user realtime, auth, RLS isolation, uploads, and janitor |

---

## 3. Database Layer (`supabase/migrations/`)

### Migrations Overview
1. `20261215000001_initial_schema.sql` — Extensions (`pgcrypto`, `pg_trgm`), enums, tables, composite FKs, and indexes.
2. `20261215000002_rls_and_storage.sql` — Security helper functions, `ping()` RPC, RLS policies on every table, private `task-attachments` bucket, and `storage.objects` policies.
3. `20261215000003_triggers_and_realtime.sql` — Profile sync, immutable column guard, server-enforced task audit timestamps, attachment expiry calculation, delete queue trigger, and Realtime publication.
4. `20261215000004_discord_notifications.sql` — Best-effort async trigger calling `notify-discord` via `pg_net` when enabled.

### Core Tables & Relationships

- **`profiles`** (`id` PK -> `auth.users(id) on delete cascade`, `display_name`, `email`, `avatar_path`, `must_change_password`, `created_at`)
  - Auto-created by trigger `on_auth_user_created` (`handle_new_user()`).
  - Trigger `trg_guard_profile_immutable` blocks authenticated clients from changing `id` or `email`.
- **`workspaces`** (`id`, `name`, `created_by`, `created_at`)
- **`workspace_members`** (`workspace_id`, `user_id`, `role` in `'admin' | 'member'`, `joined_at`; PK `(workspace_id, user_id)`)
  - Direct client writes are denied by RLS; all mutations go through admin Edge Functions.
- **`workspace_settings`** (`workspace_id` PK, `retention_days` `1..365` default `90`, `storage_quota_bytes` default `1073741824` (1 GB), `chat_link`, `board_name`, `discord_notifications_enabled`)
- **`task_groups`** (`id`, `workspace_id`, `name`, `color`, `position` float, `created_at`; `unique (id, workspace_id)`)
- **`tasks`** (`id`, `workspace_id`, `group_id`, `title`, `owner_id`, `status` enum `todo|working|done|stuck`, `priority` enum `low|medium|high`, `due_date`, `notes`, `timeline_start`, `timeline_end`, `position` float, `created_at`, `created_by`, `updated_at`, `updated_by`)
  - Enforces `timeline_end >= timeline_start` via `CHECK`.
  - Uses **composite foreign key** `(group_id, workspace_id) -> task_groups(id, workspace_id) on delete cascade` so a task can never point to a group in a different workspace.
  - `idx_tasks_title_trgm` (`GIN` index on `lower(title)`) accelerates `ILIKE` search.
- **`task_attachments`** (`id`, `task_id`, `workspace_id`, `uploaded_by`, `original_filename`, `storage_path` unique, `thumb_path`, `mime_type` in `'image/jpeg' | 'image/png'`, `file_size`, `state` enum `pending|ready|expired`, `uploaded_at`, `expires_at`, `deleted_at`)
  - Uses **composite foreign key** `(task_id, workspace_id) -> tasks(id, workspace_id) on delete cascade`.
- **`storage_delete_queue`** (`id` bigserial, `path` unique, `enqueued_at`, `attempts`)
  - RLS enabled with **zero policies**: only service-role Edge Functions (`storage-janitor`) can read or drain it.

### Key SQL Functions & Triggers

| Symbol | Purpose |
|---|---|
| `public.safe_uuid(text)` | Safely parses folder prefixes in `storage.objects` policies without throwing on malformed paths. |
| `public.is_workspace_member(ws uuid)` | `SECURITY DEFINER` check used in RLS policies across workspace tables and storage. |
| `public.is_workspace_admin(ws uuid)` | `SECURITY DEFINER` check restricting workspace rename and settings updates to admins. |
| `public.shares_workspace(other_user_id uuid)` | Restricts `profiles` visibility to teammates in the same workspace. |
| `public.ping()` | Lightweight `select now()` RPC granted to `anon` and `authenticated` for the keep-alive Worker. |
| `tasks_set_audit_fields()` | Forces `updated_at = now()`, `updated_by = auth.uid()`, and on insert `created_by = auth.uid()`. |
| `task_attachments_set_expiry()` | Sets `uploaded_at = now()` and `expires_at = now() + retention_days` from `workspace_settings`. |
| `bump_task_on_attachment_change()` | Bumps parent task `updated_at` / `updated_by` when an attachment becomes `ready` or is deleted (ignored when `storage-janitor` expires old files). |
| `enqueue_attachment_storage_delete()` | Inserts `old.storage_path` and `old.thumb_path` into `storage_delete_queue` whenever a `task_attachments` row is deleted directly or via cascade. |
| `notify_discord_on_task_change()` | Async `net.http_post` to `notify-discord` on task insert or `owner_id`/`status` change when `discord_notifications_enabled = true`. Wrapped in exception handling so saves never fail. |

---

## 4. Edge Functions & Background Workers

### Edge Functions (`supabase/functions/`)

Shared helpers in `_shared/`:
- `cors.ts`: Validates request `Origin` against `ALLOWED_ORIGIN` (comma-separated) and returns standard CORS headers.
- `supabase.ts`: Provides `createAdminClient()`, `requireWorkspaceAdmin(req, workspaceId)` (validates JWT + checks `workspace_members.role = 'admin'`), `constantTimeEqual(a, b)` for `x-janitor-secret`, and `generateTempPassword(14)` using `crypto.getRandomValues`.

| Function | Auth Model | Input / Behavior |
|---|---|---|
| `admin-create-member` | JWT + `is_workspace_admin` | Validates `{workspace_id, email, display_name, role}` with `zod`; creates confirmed Auth user with random 14-char temp password (`must_change_password: true`), upserts profile, inserts membership (rolls back user if insert fails), returns temp password once. |
| `admin-reset-password` | JWT + `is_workspace_admin` | Verifies target belongs to workspace; generates new 14-char temp password, updates Auth user, sets `profiles.must_change_password = true`, returns temp password once. |
| `admin-remove-member` | JWT + `is_workspace_admin` | Supports `action: 'remove' \| 'set_role'`. Blocks removing or demoting the last admin. On removal: unassigns `tasks.owner_id`, deletes membership, and bans the Auth user if they belong to no other workspaces. |
| `storage-janitor` | `--no-verify-jwt` + `x-janitor-secret` | Idempotent cleanup: (1) marks `expires_at < now()` or abandoned `pending` (>1 h) rows as `expired` and enqueues paths; (2) drains up to 500 paths from `storage_delete_queue` via `storage.from('task-attachments').remove()`, incrementing `attempts` on any storage failure. |
| `notify-discord` | `--no-verify-jwt` + `x-janitor-secret` | Skips cleanly if `DISCORD_WEBHOOK_URL` is unset or notifications are disabled. Formats a Discord embed with status color, due date, and app link (`allowed_mentions: { parse: [] }`), respecting 429 `retry_after` once. |

### Scheduled Jobs & Keep-Alive

1. **Cleanup Cron (`docs/cron-setup.sql`)**: Uses `pg_cron` (`*/15 * * * *`) + `pg_net` + Supabase Vault (`project_url`, `janitor_secret`) to invoke `storage-janitor` every 15 minutes inside Postgres.
2. **Keep-Alive Worker (`workers/keepalive/`)**: A Cloudflare Worker on cron `0 8 * * *` (daily 08:00 UTC) calling `POST /rest/v1/rpc/ping` with `SUPABASE_ANON_KEY` so the free-tier project is never auto-paused for inactivity.

---

## 5. Frontend Architecture (`src/`)

### Directory & Responsibility Map

- **`src/lib/` (Infrastructure & Typed Data Layer)**
  - `supabase.ts`: Initializes singleton typed `SupabaseClient<Database>`.
  - `db.types.ts`: Generated directly via `supabase gen types typescript` so every query is compile-time checked against the live Postgres schema.
  - `api/`: Centralized data access (`auth.ts`, `workspace.ts`, `groups.ts`, `tasks.ts`, `attachments.ts`). UI components never import `supabase` directly.
  - `realtime.ts`: `subscribeWorkspaceRealtime(workspaceId, queryClient)` patches TanStack Query caches for `tasks`, `task_groups`, `task_attachments`, `workspace_members`, and `profiles`, avoids echo flicker using `updated_at` comparisons, and invalidates active queries upon WebSocket reconnect.
  - `storage.ts`: `StorageProvider` interface + `SupabaseStorageProvider` (XHR PUT upload with real progress events + 1-hour in-memory signed URL cache with 5-minute refresh buffer).
  - `image.ts`: Validates extensions (`.jpg/.jpeg/.png`), 10 MB raw limit, and magic bytes (`FF D8 FF` for JPEG, `89 50 4E 47` for PNG); compresses to `<=1600 px`, converts opaque PNGs to JPEG if smaller, and builds `320 px` thumbnails; also resizes user avatars to `256 px` JPEG.
  - `dates.ts`: Local date helpers (`todayIsoDate`, `formatDueDate`, `isTaskOverdue`, `formatTimelineRange`, `getTimelineVariant`, `formatRelativeTime`).
  - `constants.ts`: Status/Priority/Group color palettes, column definitions (`HIDEABLE_COLUMNS`), and initials helpers.

- **`src/features/` (Domain Hooks & State Logic)**
  - `auth/useAuth.tsx`: `AuthProvider` managing session, profile, and workspace context with a monotonic `loadSeqRef` guard so out-of-order `onAuthStateChange` events cannot overwrite newer profile updates (such as clearing `must_change_password`).
  - `board/useBoardData.ts`: TanStack Query hooks + optimistic mutations (`useTaskMutations`, `useGroupMutations`) with automatic rollback and toast errors.
  - `board/useBoardPreferences.ts`: Persists hidden columns and collapsed groups per workspace in `localStorage`.
  - `board/groupUtils.ts`: Transforms tasks into sections for `Group by` modes (`group`, `status`, `owner`, `due_date`) and calculates midpoint float positions (`computeMidPosition`) for drag-and-drop.
  - `attachments/useAttachmentUpload.ts`: Concurrent upload queue (limit 3) tracking per-file progress (`queued`, `uploading`, `done`, `error`) and supporting per-file retry.

- **`src/components/` (Presentational & Interactive UI)**
  - `ui/`: Radix-wrapped accessible primitives (`button`, `input`, `dialog`, `dropdown-menu`, `popover`, `checkbox`, `confirm-dialog`, `user-avatar`, `skeleton`, `error-boundary`).
  - `board/`: `WorkspaceHome`, `BoardPage`, `Toolbar`, `GroupSection`, `TaskRow`, `MobileTaskCards`, `BulkActionsBar`, and `cells/*`.
  - `task/`: `NewTaskModal` and `TaskPanel` (uses a serialized promise chain `saveChainRef` + pending-patch flush on close so rapid field edits never race or get lost).
  - `attachments/`: `Uploader`, `Gallery`, `Lightbox`.
  - `calendar/`: `CalendarView` (monthly grid plotting tasks by `due_date`).
  - `members/`: `MembersPage`, `WorkspaceSettingsPage`, `ProfileDialog`, `ChangePasswordDialog`.
  - `auth/`: `LoginPage`, `ForcePasswordChangePage`.

---

## 6. Local Scripts & Operations (`scripts/`)

- **`npm run bootstrap-admin`** (`scripts/bootstrap-admin.ts`): Idempotently creates the first admin user (`must_change_password: false`), workspace, `workspace_settings`, admin membership, and default `To-Do` (`#579BFC`) + `Completed` (`#00C875`) groups using `.env.local`.
- **`npm run backup`** (`scripts/backup.ts`): Paginates and exports all workspace tables to `backups/backup-<timestamp>.json` (gitignored) using `SUPABASE_SERVICE_ROLE_KEY`.
- **`npm run gen:types`**: Regenerates `src/lib/db.types.ts` from the linked Supabase database.

---

## 7. Extensibility Guide

This codebase is structured so new capabilities plug into well-defined extension points without rewriting existing components.

### A. Swap Storage Backend to Cloudflare R2 (Zero Component Changes)
When storage grows beyond Supabase Free's 1 GB / 5 GB egress limits:
1. Create an Edge Function or Cloudflare Worker that verifies the user's Supabase JWT + `is_workspace_member`, then returns S3 presigned PUT/GET URLs for your R2 bucket (using `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`).
2. In `src/lib/storage.ts`, create `R2StorageProvider implements StorageProvider` implementing `createSignedUploadUrl`, `uploadWithProgress`, `uploadDirect`, `getSignedUrl`, and `remove`.
3. Export `export const storageProvider: StorageProvider = new R2StorageProvider();`.
4. Update `storage-janitor` to delete R2 objects via the S3 API when draining `storage_delete_queue`.

### B. Add a New Task Column (e.g., `Estimated Hours` or `Tags`)
1. **Database**: Add a new migration in `supabase/migrations/` altering `public.tasks` (add column + `CHECK`/index as needed) and push via `npx supabase db push --remote`.
2. **Types**: Run `npm run gen:types` to update `src/lib/db.types.ts`, and add the field to `CreateTaskInput` / `UpdateTaskInput` in `src/types/board.ts`.
3. **Column Config**: Add the key to `BoardColumnKey` and `HIDEABLE_COLUMNS` in `src/lib/constants.ts`.
4. **Cell Component**: Create `src/components/board/cells/MyNewCell.tsx` and render its `<th>` in `GroupSection.tsx` and `<td>` in `TaskRow.tsx`.
5. **Forms**: Add the field to `NewTaskModal.tsx` (Zod schema + form input) and `TaskPanel.tsx` (`persistPatch` or `scheduleAutosave`).

### C. Support Multiple Boards per Workspace
Currently `workspace_settings.board_name` names the single board per workspace:
1. Create a `boards` table (`id`, `workspace_id`, `name`, `position`, `unique (id, workspace_id)`).
2. Add `board_id` with composite FK `(board_id, workspace_id) -> boards(id, workspace_id)` to `task_groups` (and optionally `tasks`).
3. Add `src/lib/api/boards.ts`, list boards in `Sidebar.tsx`, and scope `fetchGroups` / `fetchTasks` by `boardId` in `BoardPage.tsx`.

### D. Add Task Comments or Activity History
1. Add a `task_comments` table with composite FK `(task_id, workspace_id) -> tasks(id, workspace_id) on delete cascade` and `is_workspace_member(workspace_id)` RLS.
2. Add `task_comments` to `supabase_realtime` publication and patch the query cache in `src/lib/realtime.ts`.
3. Render a comment thread section inside `TaskPanel.tsx` below Attachments.

### E. Add New Notification Channels (Slack, Microsoft Teams, Email)
- Reuse the exact pattern in `20261215000004_discord_notifications.sql` and `supabase/functions/notify-discord`:
  - Add a toggle in `workspace_settings`, keep webhook/API secrets in `supabase secrets set` (never in DB or frontend), trigger asynchronously via `pg_net`, and protect the endpoint with `x-janitor-secret`.

### F. Enable Custom Groups / Views or Subtasks
- **Kanban View**: Add a `'kanban'` tab in `BoardPage.tsx` reusing `useTasksQuery`, `useTaskMutations`, and `@dnd-kit` grouped by `status`.
- **Subtasks**: Add nullable `parent_task_id uuid` self-referencing `tasks(id, workspace_id)` on `tasks` and render nested rows in `TaskRow.tsx` / `TaskPanel.tsx`.
