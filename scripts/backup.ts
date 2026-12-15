import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

const TABLES = [
  'profiles',
  'workspaces',
  'workspace_members',
  'workspace_settings',
  'task_groups',
  'tasks',
  'task_attachments',
  'storage_delete_queue',
] as const;

async function fetchAllRows(supabase: SupabaseClient, table: string) {
  const pageSize = 1000;
  let from = 0;
  const allRows: unknown[] = [];

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Failed exporting ${table}: ${error.message}`);
    }

    const rows = data ?? [];
    allRows.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local',
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const exportedAt = new Date().toISOString();
  const payload: Record<string, unknown> = {
    exported_at: exportedAt,
    supabase_url: supabaseUrl,
    tables: {},
  };

  const tablesData: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const rows = await fetchAllRows(supabase, table);
    tablesData[table] = rows;
    console.log(`Exported ${rows.length} rows from ${table}`);
  }
  payload.tables = tablesData;

  const outDir = path.resolve(process.cwd(), 'backups');
  await fs.mkdir(outDir, { recursive: true });
  const stamp = exportedAt.replace(/[:.]/g, '-');
  const outPath = path.join(outDir, `backup-${stamp}.json`);
  await fs.writeFile(outPath, JSON.stringify(payload, null, 2), 'utf8');

  console.log(`Backup written to ${outPath}`);
}

main().catch((err) => {
  console.error('backup failed:', err);
  process.exit(1);
});
