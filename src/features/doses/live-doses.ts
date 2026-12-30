import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

/** One save changes many doses; they are reloaded once. */
export const SETTLE_MS = 250;
/** The most values Realtime takes in one filter. */
const MAX_PEOPLE = 100;

let channels = 0;

/**
 * Calls `onChange` when these people's doses or medicines change, when a permission of yours
 * changes, and each time database changes start arriving again, to catch what was missed.
 * Row level security decides what is sent: a row that stops being visible sends nothing.
 * `onLive` says whether changes are arriving. Returns how to stop.
 */
export function watchDoses(
  userIds: string[],
  onChange: () => void,
  onLive: (live: boolean) => void,
): () => void {
  let stopped = false;
  let channel: RealtimeChannel | undefined;
  let settling: ReturnType<typeof setTimeout> | undefined;

  const changed = () => {
    settling ??= setTimeout(() => {
      settling = undefined;
      onChange();
    }, SETTLE_MS);
  };
  const report = (live: boolean) => {
    if (!stopped) onLive(live);
  };

  function subscribe() {
    if (stopped) return;
    const filter = `for_user_id=in.(${userIds.slice(0, MAX_PEOPLE).join(',')})`;
    // A new name each time: a channel still closing would otherwise be handed back.
    channel = supabase.channel(`doses:${++channels}`);
    for (const table of ['doses', 'medicines']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, changed);
    }
    channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'care_permissions' }, changed)
      // The database changes start a little after the channel is joined.
      .on('system', {}, (message: { extension?: string; status?: string }) => {
        if (message.extension !== 'postgres_changes') return;
        report(message.status === 'ok');
        // Only here: reloading on the join too would load everything twice.
        if (!stopped && message.status === 'ok') changed();
      })
      .subscribe((status) => report(status === 'SUBSCRIBED'));
  }

  // The token first: without it, row level security hides every change. If it
  // cannot be read now, supabase-js sends it on once it can.
  if (userIds.length > 0) supabase.realtime.setAuth().then(subscribe, subscribe);

  return () => {
    stopped = true;
    clearTimeout(settling);
    if (channel) supabase.removeChannel(channel);
  };
}
