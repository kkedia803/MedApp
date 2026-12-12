import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';

type PendingInvite = {
  /** A code from an invite link that arrived before the user could use it. */
  code: string | null;
  remember: (code: string) => void;
  clear: () => void;
};

const PendingInviteContext = createContext<PendingInvite | null>(null);

export function usePendingInvite(): PendingInvite {
  const pending = useContext(PendingInviteContext);
  if (!pending) throw new Error('usePendingInvite needs a PendingInviteProvider');
  return pending;
}

/** Holds the code in memory through sign-in and profile setup. */
export function PendingInviteProvider({ children }: { children: ReactNode }) {
  const [code, setCode] = useState<string | null>(null);
  const clear = useCallback(() => setCode(null), []);
  const value = useMemo(() => ({ code, remember: setCode, clear }), [code, clear]);

  return <PendingInviteContext.Provider value={value}>{children}</PendingInviteContext.Provider>;
}
