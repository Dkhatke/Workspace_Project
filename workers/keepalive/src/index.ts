export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

async function pingSupabase(env: Env): Promise<{ ok: boolean; status: number; body: string }> {
  const url = `${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/ping`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
    },
    body: '{}',
  });
  const body = await res.text();
  return { ok: res.ok, status: res.status, body };
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext): Promise<void> {
    const result = await pingSupabase(env);
    if (!result.ok) {
      throw new Error(`Keep-alive ping failed (${result.status}): ${result.body}`);
    }
    console.log(`Keep-alive ping succeeded (${result.status}): ${result.body}`);
  },

  async fetch(_req: Request, env: Env): Promise<Response> {
    const result = await pingSupabase(env);
    return new Response(JSON.stringify(result), {
      status: result.ok ? 200 : 502,
      headers: { 'Content-Type': 'application/json' },
    });
  },
};
