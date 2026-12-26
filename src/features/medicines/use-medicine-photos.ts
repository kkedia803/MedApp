import { useEffect, useState } from 'react';

import { fetchPhotoLinks } from './photo-api';

type Wanted = { id: string; photoKey: string | null };

/** Links last an hour; one is reused for 50 minutes, so a screen never shows a dead one. */
const REUSE_MS = 50 * 60 * 1000;
/** How often a mounted screen looks again: renews links that are about to expire, and retries a failed fetch. */
const CHECK_MS = 5 * 60 * 1000;
/** By photo name. A replaced photo has a new name, so it can never show the old picture. */
const known = new Map<string, { url: string; until: number }>();

/**
 * The picture link for each medicine that has a photo, by medicine id. A medicine whose
 * link has not arrived (or never will: no storage, no network) is simply missing, and the
 * screen shows its pill picture instead.
 */
export function useMedicinePhotos(medicines: Wanted[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [tick, setTick] = useState(0);
  const wanted = medicines.filter((medicine) => medicine.photoKey);
  const signature = wanted.map((medicine) => `${medicine.id}:${medicine.photoKey}`).join(',');

  useEffect(() => {
    const current = () => {
      const now = Date.now();
      const found: Record<string, string> = {};
      for (const [key, entry] of known) {
        if (entry.until > now) found[key] = entry.url;
      }
      return found;
    };
    const missing = wanted
      .filter((medicine) => !current()[medicine.photoKey!])
      .map((medicine) => medicine.id);
    let cancelled = false;
    // Not at once: a link we already have shows on the next tick, not as a second render here.
    queueMicrotask(() => {
      if (!cancelled) setUrls(current());
    });
    if (missing.length === 0) {
      return () => {
        cancelled = true;
      };
    }

    // At most 50 a call.
    const batches: string[][] = [];
    for (let i = 0; i < missing.length; i += 50) batches.push(missing.slice(i, i + 50));
    Promise.all(
      batches.map((ids) =>
        fetchPhotoLinks(ids)
          .then((links) => {
            for (const link of Object.values(links)) {
              known.set(link.key, { url: link.url, until: Date.now() + REUSE_MS });
            }
          })
          .catch(() => {}),
      ),
    ).then(() => {
      if (!cancelled) setUrls(current());
    });
    return () => {
      cancelled = true;
    };
    // `signature` stands for `wanted`; `tick` says it is time to look again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, tick]);

  useEffect(() => {
    if (!signature) return;
    const timer = setInterval(() => setTick((value) => value + 1), CHECK_MS);
    return () => clearInterval(timer);
  }, [signature]);

  const byMedicine: Record<string, string> = {};
  for (const medicine of wanted) {
    const url = urls[medicine.photoKey!];
    if (url) byMedicine[medicine.id] = url;
  }
  return byMedicine;
}
