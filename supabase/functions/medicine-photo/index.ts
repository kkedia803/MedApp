// Stores and serves medicine photos in the private Supabase Storage bucket `medicine-photos`.
// The bucket has no policies, so the app cannot reach it: this function is the only door. The
// phone calls it with the user's sign-in; the database calls it (x-photo-secret) to delete
// files nobody needs any more. Deployed with verify_jwt = false (supabase/config.jsonc): the
// sign-in is checked here, against Supabase Auth, because the database's call has none.
//
// Secrets (docs/SETUP.md): PHOTO_FUNCTION_SECRET. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// are set by Supabase itself.

import { handle, MAX_BYTES, type Deps, type Visible } from './handler.ts';

const env = (name: string) => Deno.env.get(name) ?? '';

const BUCKET = 'medicine-photos';

/** For calls only this function may make: the bucket and the purge queue. */
const asService = (contentType?: string) => {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...(contentType ? { 'Content-Type': contentType } : {}),
  };
};

async function rest(name: string, init: RequestInit): Promise<Response> {
  return fetch(`${env('SUPABASE_URL')}${name}`, init);
}

function depsFor(apikey: string, secret: string): Deps {
  const asUser = (token: string) => ({ apikey, Authorization: `Bearer ${token}` });

  return {
    secret,
    configured: env('SUPABASE_URL') !== '' && env('SUPABASE_SERVICE_ROLE_KEY') !== '',
    userFor: async (token) => {
      const response = await rest('/auth/v1/user', { headers: asUser(token) });
      if (!response.ok) return null;
      const user = (await response.json()) as { id?: string };
      return user.id ?? null;
    },
    visible: async (token, ids) => {
      // The ids are checked to be UUIDs by the handler. Row Level Security shows only
      // medicines in the caller's groups.
      const response = await rest(
        `/rest/v1/medicines?select=id,photo_key&id=in.(${ids.join(',')})`,
        { headers: asUser(token) },
      );
      // An error must not read as "no such medicine".
      if (!response.ok) throw new Error(`lookup answered ${response.status}`);
      return (await response.json()) as Visible[];
    },
    setPhoto: async (userId, medicineId, key) => {
      const response = await rest('/rest/v1/rpc/set_medicine_photo', {
        method: 'POST',
        headers: asService('application/json'),
        body: JSON.stringify({ p_medicine_id: medicineId, p_photo_key: key, p_user_id: userId }),
      });
      // A 4xx is a refusal; anything else may or may not have been written.
      if (!response.ok && response.status >= 500) {
        throw new Error(`recording answered ${response.status}`);
      }
      return response.ok;
    },
    reserve: async (key) => {
      const response = await rest('/rest/v1/rpc/reserve_photo_upload', {
        method: 'POST',
        headers: asService('application/json'),
        body: JSON.stringify({ p_photo_key: key }),
      });
      if (!response.ok) throw new Error(`reserve answered ${response.status}`);
    },
    newKey: (medicineId) => {
      const random = crypto.getRandomValues(new Uint8Array(16));
      const hex = Array.from(random, (byte) => byte.toString(16).padStart(2, '0')).join('');
      return `medicines/${medicineId}/${hex}.jpg`;
    },
    put: async (key, bytes) => {
      const response = await rest(`/storage/v1/object/${BUCKET}/${key}`, {
        method: 'POST',
        headers: asService('image/jpeg'),
        body: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      });
      if (!response.ok) throw new Error(`storage answered ${response.status}`);
    },
    remove: async (key) => {
      // A file already gone counts as deleted: the answer is then an empty list.
      const response = await rest(`/storage/v1/object/${BUCKET}`, {
        method: 'DELETE',
        headers: asService('application/json'),
        body: JSON.stringify({ prefixes: [key] }),
      });
      if (!response.ok) throw new Error(`storage answered ${response.status}`);
    },
    link: async (key, seconds) => {
      const response = await rest(`/storage/v1/object/sign/${BUCKET}/${key}`, {
        method: 'POST',
        headers: asService('application/json'),
        body: JSON.stringify({ expiresIn: seconds }),
      });
      if (!response.ok) throw new Error(`storage answered ${response.status}`);
      const { signedURL } = (await response.json()) as { signedURL: string };
      // A path, not an address: inside the function SUPABASE_URL can name a host the phone
      // cannot reach (locally it does). The app puts its own project address in front.
      return `/storage/v1${signedURL}`;
    },
    claim: async (limit) => {
      const response = await rest('/rest/v1/rpc/claim_photo_purges', {
        method: 'POST',
        headers: asService('application/json'),
        body: JSON.stringify({ p_limit: limit }),
      });
      if (!response.ok) throw new Error(`claim answered ${response.status}`);
      return (await response.json()) as { id: number; photo_key: string }[];
    },
    finish: async (done) => {
      const response = await rest('/rest/v1/rpc/finish_photo_purges', {
        method: 'POST',
        headers: asService('application/json'),
        body: JSON.stringify({ p_done: done }),
      });
      if (!response.ok) throw new Error(`finish answered ${response.status}`);
    },
    log: (text) => console.warn(text),
  };
}

/** The 50 ids of one `view` call, with room to spare. */
const MAX_VIEW_BODY = 8 * 1024;

/** The body, or undefined when it is longer than `limit` bytes (reading stops there). */
async function readUpTo(request: Request, limit: number): Promise<Uint8Array | undefined> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}

Deno.serve(async (request) => {
  try {
    const action = request.headers.get('x-action');
    const bearer = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '');
    let bytes: Uint8Array | undefined;
    let json: unknown;

    // A body is read only for a caller who sent a token, and never beyond its limit,
    // whatever Content-Length claims (it may be absent).
    if (request.method === 'POST' && bearer && action === 'upload') {
      bytes = await readUpTo(request, MAX_BYTES + 1);
      if (!bytes) return Response.json({ error: 'the photo is too large' }, { status: 413 });
    } else if (request.method === 'POST' && bearer && action === 'view') {
      const text = await readUpTo(request, MAX_VIEW_BODY);
      if (!text) return Response.json({ error: 'too much sent' }, { status: 413 });
      try {
        json = JSON.parse(new TextDecoder().decode(text));
      } catch {
        json = undefined;
      }
    }

    const { status, body } = await handle(
      {
        method: request.method,
        action,
        token: bearer?.[1] ?? null,
        secret: request.headers.get('x-photo-secret'),
        medicineId: request.headers.get('x-medicine-id'),
        bytes,
        json,
      },
      depsFor(request.headers.get('apikey') ?? '', env('PHOTO_FUNCTION_SECRET')),
    );
    return Response.json(body, { status });
  } catch (error) {
    // Never the message: it can quote a key.
    console.error(error instanceof Error ? error.name : 'unknown error');
    return Response.json({ error: 'failed' }, { status: 500 });
  }
});
