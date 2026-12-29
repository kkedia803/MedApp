// Reads what the `send-push` function puts in a missed-dose alert or a nudge: ids only.

type Raw = {
  notification?: { request?: { content?: { data?: unknown; dataString?: unknown } } };
};

type Data = { kind?: unknown; doseId?: unknown; groupId?: unknown };

function dataOf(response: unknown): Data | null {
  const content = ((response ?? {}) as Raw).notification?.request?.content;
  let data = content?.data as Data | null | undefined;
  if (!data && typeof content?.dataString === 'string') {
    try {
      data = JSON.parse(content.dataString) as typeof data;
    } catch {
      return null;
    }
  }
  return data ?? null;
}

/** A tap on a low-stock or expiry alert. */
export const isStockAlert = (response: unknown) => dataOf(response)?.kind === 'stock';

/** The group a tapped low-stock or expiry alert is about, if it says. */
export function stockAlertGroup(response: unknown): string | null {
  const data = dataOf(response);
  return data?.kind === 'stock' && typeof data.groupId === 'string' ? data.groupId : null;
}

export type Alert = { kind: 'missed' | 'nudge'; doseId: string | null; groupId: string | null };

/** A tapped missed-dose alert or nudge, or null for any other notification. */
export function readAlert(response: unknown): Alert | null {
  const data = dataOf(response);
  if (data?.kind !== 'missed' && data?.kind !== 'nudge') return null;
  const id = (value: unknown) => (typeof value === 'string' ? value : null);
  return { kind: data.kind, doseId: id(data.doseId), groupId: id(data.groupId) };
}
