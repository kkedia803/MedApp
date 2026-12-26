// The logic of the send-push function, without Deno or network code, so that Jest
// can test it. Never put names of people or medicines in a message.

export type Push = {
  id: number;
  token: string;
  kind: 'missed' | 'resync' | 'nudge';
  dose_id: string | null;
  group_id: string | null;
  /** The receiving phone's language; English when it has not said. */
  language?: string;
};

export type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };

export type Deps = {
  /** The shared secret the database sends. Empty or short refuses every call. */
  secret: string;
  claim: (limit: number) => Promise<Push[]>;
  /** One ticket per message, in order. Throws when the whole request failed. */
  send: (messages: Message[]) => Promise<Ticket[]>;
  finish: (done: number[], deadTokens: string[]) => Promise<void>;
  log: (text: string) => void;
};

/** Expo's limit for one request. */
const BATCH = 100;
const MAX_BATCHES = 20;
const MIN_SECRET = 32;
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[^\]]+\]$/;

// The app's own words are in src/i18n, which a function cannot import.
const TEXT = {
  en: {
    nudge: { title: 'Dose nudge', body: 'Someone in your group nudged you to check a dose.' },
    missed: { title: 'Missed dose', body: 'A dose in your group was marked missed.' },
  },
  hi: {
    nudge: { title: 'खुराक की याद', body: 'आपके ग्रुप में किसी ने आपको एक खुराक देखने को कहा है।' },
    missed: { title: 'छूटी हुई खुराक', body: 'आपके ग्रुप की एक खुराक छूट गई है।' },
  },
};

export function toMessage(push: Push) {
  const text = TEXT[push.language === 'hi' ? 'hi' : 'en'];
  if (push.kind === 'resync') {
    // No title or body: nothing is shown, the app just syncs.
    return { to: push.token, data: { kind: 'resync' }, priority: 'high' as const };
  }
  if (push.kind === 'nudge') {
    return {
      to: push.token,
      ...text.nudge,
      data: { kind: 'nudge', doseId: push.dose_id, groupId: push.group_id },
      channelId: 'group-alerts',
      priority: 'high' as const,
      tag: `nudge-${push.dose_id}`,
      ttl: 60 * 60,
    };
  }
  return {
    to: push.token,
    ...text.missed,
    data: { kind: 'missed', doseId: push.dose_id, groupId: push.group_id },
    channelId: 'group-alerts',
    priority: 'high' as const,
    // Replaces an alert still showing for the group, also one sent twice.
    tag: `missed-${push.group_id}`,
    // Seconds. Not worth showing much later.
    ttl: 6 * 60 * 60,
  };
}

export type Message = ReturnType<typeof toMessage>;

function sameSecret(given: string, expected: string): boolean {
  let different = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) {
    different |= (given.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  }
  return different === 0;
}

export async function handle(
  request: { method: string; secret: string | null },
  deps: Deps,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (deps.secret.length < MIN_SECRET || !sameSecret(request.secret ?? '', deps.secret)) {
    return { status: 401, body: { error: 'unauthorized' } };
  }
  if (request.method !== 'POST') return { status: 405, body: { error: 'use POST' } };

  let sent = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const pushes = await deps.claim(BATCH);
    if (pushes.length === 0) break;

    // One malformed token can make Expo refuse the whole request.
    const valid = pushes.filter((push) => EXPO_TOKEN.test(push.token));
    const dead = pushes.filter((push) => !EXPO_TOKEN.test(push.token));
    let tickets: Ticket[] = [];
    if (valid.length > 0) {
      try {
        tickets = await deps.send(valid.map(toMessage));
      } catch (error) {
        deps.log(`send failed: ${error instanceof Error ? error.message : 'unknown'}`);
        // Stays claimed and is retried later.
        return { status: 502, body: { error: 'send failed', sent } };
      }
    }

    const done = dead.map((push) => push.id);
    valid.forEach((push, index) => {
      const ticket = tickets[index];
      if (ticket?.status === 'ok') {
        done.push(push.id);
        sent++;
      } else if (ticket?.details?.error === 'DeviceNotRegistered') {
        dead.push(push);
      } else {
        // The error code only: messages can quote the token.
        deps.log(`push refused: ${ticket?.details?.error ?? 'no reason'}`);
      }
    });
    await deps.finish(done, dead.map((push) => push.token));
  }
  return { status: 200, body: { sent } };
}
