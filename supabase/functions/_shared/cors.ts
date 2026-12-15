const DEFAULT_DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

export function getCorsHeaders(req: Request): Record<string, string> {
  const requestOrigin = req.headers.get('origin') ?? '';
  const configuredRaw = Deno.env.get('ALLOWED_ORIGIN') ?? '';
  const allowLocalhost = (Deno.env.get('ALLOW_LOCALHOST_CORS') ?? 'false').toLowerCase() === 'true';

  const allowed = configuredRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (allowed.length === 0 || allowLocalhost) {
    allowed.push(...DEFAULT_DEV_ORIGINS);
  }

  const matchedOrigin = allowed.includes(requestOrigin)
    ? requestOrigin
    : allowed[0] ?? '*';

  return {
    'Access-Control-Allow-Origin': matchedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-janitor-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders,
    },
  });
}
