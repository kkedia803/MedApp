// The logic of the medicine-photo function, without Deno or network code, so that Jest
// can test it. The photos sit in a private bucket; this function is the only door to it.
// A photo can show a pharmacy label: never log a key, a name or a link.

export type Action = 'upload' | 'view' | 'remove' | 'purge';

export type Request = {
  method: string;
  action: string | null;
  /** The caller's sign-in token (Authorization: Bearer ...). */
  token: string | null;
  /** The shared secret the database sends for `purge`. */
  secret: string | null;
  medicineId: string | null;
  /** The body: raw JPEG bytes for `upload`, parsed JSON for `view`. */
  bytes?: Uint8Array;
  json?: unknown;
};

export type Visible = { id: string; photo_key: string | null };

export type Deps = {
  /** The shared secret for `purge`. Empty or short refuses it. */
  secret: string;
  /** False without the project's service key: every action then answers "not-configured". */
  configured: boolean;
  /** The user the token belongs to, or null when it is not a valid sign-in. */
  userFor: (token: string) => Promise<string | null>;
  /** Of these medicines, those the token's user can see (the database decides). */
  visible: (token: string, ids: string[]) => Promise<Visible[]>;
  /**
   * Records the medicine's photo for this user; false when the database refuses, and throws
   * when it is not known whether it was recorded.
   */
  setPhoto: (userId: string, medicineId: string, key: string | null) => Promise<boolean>;
  newKey: (medicineId: string) => string;
  /** Notes a file about to be stored, so that it is swept if it never gets recorded. */
  reserve: (key: string) => Promise<void>;
  put: (key: string, bytes: Uint8Array) => Promise<void>;
  remove: (key: string) => Promise<void>;
  /** A link (a path on the project) to the stored file, dead after `seconds`. */
  link: (key: string, seconds: number) => Promise<string>;
  claim: (limit: number) => Promise<{ id: number; photo_key: string }[]>;
  finish: (done: number[]) => Promise<void>;
  log: (text: string) => void;
};

export type Reply = { status: number; body: Record<string, unknown> };

export const MAX_BYTES = 1024 * 1024;
export const LINK_SECONDS = 60 * 60;
const MAX_VIEW = 50;
const MIN_SECRET = 32;
const PURGE_BATCH = 50;
const MAX_BATCHES = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const fail = (status: number, error: string, extra: Record<string, unknown> = {}): Reply => ({
  status,
  body: { error, ...extra },
});

function sameSecret(given: string, expected: string): boolean {
  let different = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) {
    different |= (given.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  }
  return different === 0;
}

/**
 * A JPEG starts FF D8 FF and ends FF D9. The phone sends one it made itself; this keeps
 * anything else out, and a photo cut short on the way up (which would replace a good one).
 */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  const n = bytes.length;
  return (
    n > 4 &&
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
    bytes[n - 2] === 0xff && bytes[n - 1] === 0xd9
  );
}

export async function handle(request: Request, deps: Deps): Promise<Reply> {
  if (request.method !== 'POST') return fail(405, 'use POST');

  if (request.action === 'purge') {
    if (deps.secret.length < MIN_SECRET || !sameSecret(request.secret ?? '', deps.secret)) {
      return fail(401, 'unauthorized');
    }
    if (!deps.configured) return fail(503, 'not-configured');
    return purge(deps);
  }

  if (request.action !== 'upload' && request.action !== 'view' && request.action !== 'remove') {
    return fail(400, 'unknown action');
  }
  const token = request.token;
  const userId = token ? await deps.userFor(token) : null;
  if (!token || userId === null) return fail(401, 'unauthorized');
  if (!deps.configured) return fail(503, 'not-configured');

  if (request.action === 'view') return view(request, token, deps);

  const medicineId = request.medicineId;
  if (!medicineId || !UUID.test(medicineId)) return fail(400, 'a medicine is required');
  if (request.action === 'upload') return upload(request, { token, userId }, medicineId, deps);
  return removePhoto({ token, userId }, medicineId, deps);
}

type Caller = { token: string; userId: string };

// Nothing is deleted here. A file is noted before it is stored, and the database sweeps it
// unless it was recorded: deleting on a doubtful answer could destroy a photo in use.
async function upload(
  request: Request,
  { token, userId }: Caller,
  medicineId: string,
  deps: Deps,
): Promise<Reply> {
  const bytes = request.bytes;
  if (!bytes || bytes.length === 0) return fail(400, 'no photo sent');
  if (bytes.length > MAX_BYTES) return fail(413, 'the photo is too large');
  if (!looksLikeJpeg(bytes)) return fail(415, 'only JPEG photos');

  // The database says whether this person may change this medicine.
  const found = await deps.visible(token, [medicineId]);
  if (found.length === 0) return fail(404, 'medicine not found');

  const key = deps.newKey(medicineId);
  try {
    await deps.reserve(key);
    await deps.put(key, bytes);
  } catch {
    deps.log('storing a photo failed');
    return fail(502, 'could not store the photo');
  }
  let recorded: boolean;
  try {
    recorded = await deps.setPhoto(userId, medicineId, key);
  } catch {
    // The request may have reached the database before it failed: ask, instead of guessing.
    deps.log('recording a photo failed');
    const now = await deps.visible(token, [medicineId]).catch(() => null);
    if (now?.[0]?.photo_key === key) return { status: 200, body: { photo_key: key } };
    return fail(502, 'could not save the photo');
  }
  if (!recorded) return fail(409, 'could not save the photo');
  return { status: 200, body: { photo_key: key } };
}

async function removePhoto({ token, userId }: Caller, medicineId: string, deps: Deps): Promise<Reply> {
  const found = await deps.visible(token, [medicineId]);
  if (found.length === 0) return fail(404, 'medicine not found');
  // The file itself is deleted by the purge, which the database queues.
  if (!(await deps.setPhoto(userId, medicineId, null))) return fail(409, 'could not remove the photo');
  return { status: 200, body: { ok: true } };
}

async function view(request: Request, token: string, deps: Deps): Promise<Reply> {
  const ids = (request.json as { medicine_ids?: unknown } | null)?.medicine_ids;
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > MAX_VIEW ||
    !ids.every((id) => typeof id === 'string' && UUID.test(id))
  ) {
    return fail(400, `between 1 and ${MAX_VIEW} medicine ids are required`);
  }
  const found = await deps.visible(token, ids as string[]);
  const links: Record<string, { key: string; url: string }> = {};
  let failed = 0;
  for (const medicine of found) {
    if (!medicine.photo_key) continue;
    try {
      links[medicine.id] = {
        key: medicine.photo_key,
        url: await deps.link(medicine.photo_key, LINK_SECONDS),
      };
    } catch {
      // One missing file must not take the other pictures with it.
      failed++;
      deps.log('making a photo link failed');
    }
  }
  if (failed > 0 && Object.keys(links).length === 0) return fail(502, 'could not make photo links');
  return { status: 200, body: { links, expires_in: LINK_SECONDS } };
}

async function purge(deps: Deps): Promise<Reply> {
  let removed = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const waiting = await deps.claim(PURGE_BATCH);
    if (waiting.length === 0) break;
    const done: number[] = [];
    for (const item of waiting) {
      try {
        await deps.remove(item.photo_key);
        done.push(item.id);
      } catch {
        // Stays claimed and is handed out again later.
        deps.log('deleting a stored photo failed');
      }
    }
    if (done.length > 0) await deps.finish(done);
    removed += done.length;
    // Everything left failed: asking again now would only repeat it.
    if (done.length === 0) break;
  }
  return { status: 200, body: { removed } };
}
