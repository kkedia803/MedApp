import { useCallback, useRef, useState } from 'react';

/**
 * Loads something on demand. A failed reload keeps the last result. `load` must
 * be stable (useCallback), and the component keyed by what it loads.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; failed: boolean }>({ failed: false });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const data = await load();
      if (request === latest.current) setState({ data, failed: false });
    } catch {
      if (request === latest.current) setState((previous) => ({ ...previous, failed: true }));
    }
  }, [load]);

  return { ...state, reload };
}
