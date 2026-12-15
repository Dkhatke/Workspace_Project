# Setup & Operations Guide

## 1. Environment Variables

Copy `.env.example` to `.env.local` for local scripts and development. **Never commit `.env*` files.**

| Variable | Where | Secret? | Purpose |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Frontend / Cloudflare Pages | No | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend / Cloudflare Pages | No | Supabase publishable/anon key (protected by RLS) |
| `VITE_COMPRESS_IMAGES` | Frontend / Cloudflare Pages | No | `true` (default) to resize/compress images before upload |
| `SUPABASE_URL` | Local scripts + Edge Functions | No | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions + local `.env.local` ONLY | **YES** | Bypasses RLS for bootstrap, backup, and admin Edge Functions |
| `JANITOR_SECRET` | Edge Function secret + Supabase Vault | **YES** | Authenticates `storage-janitor` and `notify-discord` calls from `pg_net` |
| `ALLOWED_ORIGIN` | Edge Function secret | No | Comma-separated allowed CORS origins (production Pages URL) |
| `DISCORD_WEBHOOK_URL` | Edge Function secret (optional) | **YES** | Incoming Discord channel webhook URL |

## 2. How to Add Team Members (Invite-Only, No Email Required)

Because Supabase Free's built-in email rate limit (~2 emails/hour) is unsuitable for production team invites, this app does not send invite or password-reset emails:

1. Sign in as a workspace **Admin**.
2. Open **Members** in the left sidebar.
3. Under **Add workspace member**, enter the member's **Email address**, **Full name**, and **Role** (`Member` or `Admin`), then click **Create member**.
4. A blue banner appears **once** displaying their randomly generated 14-character temporary password with a **Copy** button.
5. Share the email and temporary password privately with your teammate (e.g., via Discord, Slack, Signal, or in person).
6. When the member signs in for the first time, the app forces them onto the **Set your password** screen (minimum 10 characters) before granting access to the workspace.
7. If a member forgets their password, click **Reset password** next to their name in **Members** to issue a new one-time temporary password.

## 3. How Automatic File Cleanup Works (Plain Language)

Supabase Storage gives 1 GB for free, and SQL deletes on database rows do **not** automatically remove files from object storage. To prevent orphaned files from filling your quota:

1. **Every uploaded image gets an expiration date** (`uploaded_at + retention_days`, defaulting to 90 days; admins can switch between 30 and 90 days in **Settings**). Changing retention affects only new uploads.
2. **Whenever an attachment row, task, or group is deleted**, a database trigger automatically places the full image path and thumbnail path into a hidden queue table (`storage_delete_queue`). The UI also tries to delete the files immediately, and the queue acts as a safety net if the network drops.
3. **Every 15 minutes**, an automated timer inside Postgres (`pg_cron` + `pg_net`) wakes up the `storage-janitor` Edge Function.
4. **The janitor does two things**:
   - Marks any attachments past their expiration date (or abandoned `pending` uploads older than 1 hour) as `expired` and puts their file paths into the delete queue.
   - Reads up to 500 paths from the delete queue and removes them from the `task-attachments` bucket via the Storage API.
5. **Tasks stay intact**: expired attachments show a clean **"Image expired"** placeholder instead of a broken image, and all task titles, notes, statuses, and dates remain untouched.

## 4. Database Backups (Manual Local Export)

Supabase Free does not include automated backups. Run the following locally whenever you want a snapshot:

```bash
npm run backup
```

This writes a timestamped JSON export of all workspace tables to `backups/backup-<timestamp>.json` (which is gitignored).
