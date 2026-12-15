# Deployment Guide (100% Free Tier, No Credit Card)

## 1. Supabase Setup

1. Create a free project at [supabase.com](https://supabase.com). Note your **Project Ref**, **Project URL**, **Publishable/Anon Key**, and **Service Role/Secret Key**.
2. In the Supabase Dashboard:
   - Go to **Authentication -> Providers -> Email** and turn **OFF** *"Allow new users to sign up"*.
   - Go to **Database -> Extensions** and ensure `pg_cron` and `pg_net` are enabled (or let [cron-setup.sql](cron-setup.sql) enable them).
3. Link the CLI and push migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   ```
4. Verify in the Supabase Dashboard under **Storage -> Buckets** that the private `task-attachments` bucket exists.

## 2. Deploy Supabase Edge Functions & Secrets

Generate a strong random `JANITOR_SECRET` (e.g. `openssl rand -hex 32`), then set secrets and deploy all 5 functions:

```bash
npx supabase secrets set \
  JANITOR_SECRET=<RANDOM_64_CHAR_HEX> \
  ALLOWED_ORIGIN=https://<YOUR_SITE>.pages.dev

npx supabase functions deploy admin-create-member
npx supabase functions deploy admin-reset-password
npx supabase functions deploy admin-remove-member
npx supabase functions deploy storage-janitor --no-verify-jwt
npx supabase functions deploy notify-discord --no-verify-jwt
```

If using Discord task notifications, also set the webhook secret:
```bash
npx supabase secrets set DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
```

## 3. Configure `pg_cron` Janitor Schedule

Open the **Supabase SQL Editor** and run [docs/cron-setup.sql](cron-setup.sql) with your `<PROJECT_REF>` and the exact same `<JANITOR_SECRET>`.

## 4. Bootstrap First Admin & Workspace

Create `.env.local` with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`, `WORKSPACE_NAME`, and `BOARD_NAME`, then run once:

```bash
npm run bootstrap-admin
```

## 5. Deploy Frontend to Cloudflare Pages

1. Push this repository to GitHub.
2. In the [Cloudflare Dashboard](https://dash.cloudflare.com) -> **Workers & Pages -> Create -> Pages -> Connect to Git**:
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variables:
     - `NODE_VERSION` = `22`
     - `VITE_SUPABASE_URL` = `https://<PROJECT_REF>.supabase.co`
     - `VITE_SUPABASE_ANON_KEY` = `<YOUR_ANON_KEY>`
     - `VITE_COMPRESS_IMAGES` = `true`
3. After the Pages URL is live (`https://<YOUR_SITE>.pages.dev`):
   - Set **Supabase Dashboard -> Authentication -> URL Configuration -> Site URL** to `https://<YOUR_SITE>.pages.dev`.
   - Confirm `ALLOWED_ORIGIN` in Supabase secrets matches `https://<YOUR_SITE>.pages.dev`.

## 6. Deploy Keep-Alive Cloudflare Worker

Prevents Supabase Free from pausing after 7 days of low activity:

```bash
cd workers/keepalive
# Update SUPABASE_URL in wrangler.toml first
npx wrangler login
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler deploy
```

Ensure your Supabase account email notifications are enabled so you also receive any pause-warning emails.
