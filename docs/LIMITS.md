# Free-Tier Limits, Capacity Math & Upgrade Paths

Verified against provider documentation on 15 Dec 2026.

## Current Free-Tier Limits

| Provider & Service | Free-Tier Limit | Notes |
|---|---|---|
| **Cloudflare Pages** | Unlimited bandwidth, 500 builds/month, 1 concurrent build, 25 MiB max asset | No credit card required |
| **Cloudflare Workers** | 100,000 requests/day, 10 ms CPU/invocation, 5 Cron Triggers/account | Used by `workers/keepalive` daily cron |
| **Supabase Database** | 500 MB storage, shared CPU, max 2 active projects | No automated backups on Free plan |
| **Supabase File Storage** | 1 GB storage, 50 MB max upload (app caps at 5 MB compressed) | Private bucket `task-attachments` |
| **Supabase Egress** | 5 GB/month database/storage egress (+ 5 GB cached egress) | Shared across DB queries, signed downloads/views, and Realtime |
| **Supabase Realtime** | 200 concurrent connections, 2,000,000 messages/month | Sufficient for small/medium teams |
| **Supabase Auth** | 50,000 MAU | Invite-only; built-in SMTP (~2/hr) bypassed |
| **Supabase Edge Functions** | 500,000 invocations/month | Admin actions, janitor, Discord notifications |
| **Supabase Inactivity** | Pauses after ~7 days of low user activity | Mitigated by `workers/keepalive` calling `ping()` daily |
| **Discord Webhooks** | ~30 messages/minute/channel, $0 | Rate-limit (429) handled gracefully |
| **WhatsApp Cloud API** | 1,000 free service messages/number/month; templates billed per message | Not implemented in V1 |

## Attachment Capacity Math

- Raw uploads are capped at **10 MB** and validated for JPEG/PNG magic bytes.
- Client compression resizes longest edge to `<= 1600 px` (JPEG quality `0.82`) plus a `320 px` thumbnail (`~25 KB`).
- **Average stored footprint**: `~380 KB` per attachment (`~355 KB` main + `~25 KB` thumbnail).
- **1 GB storage capacity**: `1,048,576 KB / 380 KB ≈ 2,759 images` (~**2,600+ images** with overhead).
- **Sustained daily upload rate**:
  - At **90-day retention**: `~2,600 / 90 ≈ 29 uploads/day` sustained without hitting quota.
  - At **30-day retention**: `~2,600 / 30 ≈ 87 uploads/day` sustained.
- **Storage guardrails**: The UI displays a warning at **80%** usage and pauses new uploads at **95%** so uploads do not fail midway.

## Known Bottlenecks & Upgrade Paths

1. **1 GB File Storage / 5 GB Egress**:
   - **Upgrade path 1 (Free/Low-cost)**: Implement `R2StorageProvider` in `src/lib/storage.ts` using **Cloudflare R2** (10 GB/month free, zero egress fees; requires a payment method on file for account verification).
   - **Upgrade path 2 (Turnkey)**: Upgrade to **Supabase Pro ($25/month)** for 8 GB DB, 100 GB storage, 250 GB egress, daily backups, and no inactivity pausing.
2. **No Automated Backups on Free**: Run `npm run backup` on a schedule locally or upgrade to Supabase Pro for automated daily backups / PITR.
3. **200 Concurrent Realtime Connections**: Sufficient for teams up to ~150 concurrent open tabs; beyond that, upgrade to Supabase Pro.
