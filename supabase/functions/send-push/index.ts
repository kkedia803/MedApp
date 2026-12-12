// Sends the queued pushes. Only the database calls it (private.send_pushes), with
// the shared secret. Deployed with verify_jwt = false (supabase/config.jsonc).

import { handle, type Message, type Push, type Ticket } from './handler.ts';

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';

const env = (name: string) => Deno.env.get(name) ?? '';

async function rpc(name: string, args: Record<string, unknown>): Promise<Response> {
  // Both are set by Supabase for every function.
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  return response;
}

async function send(messages: Message[]): Promise<Ticket[]> {
  // Only needed with "Enhanced push security" turned on at expo.dev.
  const token = env('EXPO_ACCESS_TOKEN');
  const response = await fetch(EXPO_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(messages),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Expo answered ${response.status}`);
  const { data } = (await response.json()) as { data?: Ticket[] };
  if (!Array.isArray(data)) throw new Error('Expo sent no tickets');
  return data;
}

Deno.serve(async (request) => {
  try {
    const { status, body } = await handle(
      { method: request.method, secret: request.headers.get('x-push-secret') },
      {
        secret: env('PUSH_FUNCTION_SECRET'),
        claim: async (limit) =>
          (await (await rpc('claim_pushes', { p_limit: limit })).json()) as Push[],
        send,
        finish: async (done, deadTokens) => {
          await rpc('finish_pushes', { p_done: done, p_dead_tokens: deadTokens });
        },
        log: (text) => console.warn(text),
      },
    );
    return Response.json(body, { status });
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'unknown error');
    return Response.json({ error: 'failed' }, { status: 500 });
  }
});
