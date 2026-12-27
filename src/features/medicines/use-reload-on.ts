import { useEffect, useRef } from 'react';

/** Reloads when `key` changes from one value to another; the first one loads by itself. */
export function useReloadOn(key: number | undefined, reload: () => unknown): void {
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) return;
    const first = seen.current === undefined;
    seen.current = key;
    if (!first) reload();
  }, [key, reload]);
}
