import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useAuth } from '@/features/auth/auth-provider';

import { fetchGroups, type Group } from './groups-api';

type Groups = {
  /** Null until the first successful load. */
  groups: Group[] | null;
  /** The group the shared tabs show; null when there is none. */
  activeGroup: Group | null;
  /** The last load failed; `groups` keeps the last good list. */
  failed: boolean;
  reload: () => Promise<void>;
  select: (groupId: string) => void;
  /** Drops a group the user has just left, then reloads. */
  forget: (groupId: string) => Promise<void>;
};

const GroupsContext = createContext<Groups | null>(null);

export function useGroups(): Groups {
  const groups = useContext(GroupsContext);
  if (!groups) throw new Error('useGroups needs a GroupsProvider');
  return groups;
}

export const activeGroupKey = (userId: string) => `medapp.activeGroup.${userId}`;

type Loaded = { userId: string; groups: Group[] | null; failed: boolean };
type Selected = { userId: string; groupId: string };

export function GroupsProvider({ children }: { children: ReactNode }) {
  const { status, profile } = useAuth();
  const userId = status === 'ready' ? profile?.id : undefined;
  // Both are tagged with their user, so another account never sees them.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!userId) return;
    const request = ++latest.current;
    try {
      const groups = await fetchGroups();
      if (request === latest.current) setLoaded({ userId, groups, failed: false });
    } catch {
      if (request !== latest.current) return;
      setLoaded((previous) => ({
        userId,
        groups: previous?.userId === userId ? previous.groups : null,
        failed: true,
      }));
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    // The remembered choice first, so another group does not flash up.
    AsyncStorage.getItem(activeGroupKey(userId))
      .catch(() => null)
      .then((groupId) => {
        if (!active) return;
        if (groupId) {
          setSelected((current) => (current?.userId === userId ? current : { userId, groupId }));
        }
        reload();
      });
    return () => {
      active = false;
    };
  }, [userId, reload]);

  const select = useCallback(
    (groupId: string) => {
      if (!userId) return;
      setSelected({ userId, groupId });
      // Remembering the choice is a convenience; failing to is not worth an error.
      AsyncStorage.setItem(activeGroupKey(userId), groupId).catch(() => {});
    },
    [userId],
  );

  const forget = useCallback(
    async (groupId: string) => {
      setLoaded(
        (current) =>
          current && {
            ...current,
            groups: current.groups?.filter((group) => group.id !== groupId) ?? null,
          },
      );
      await reload();
    },
    [reload],
  );

  const mine = loaded && loaded.userId === userId ? loaded : null;
  const groups = mine?.groups ?? null;
  const selectedId = selected?.userId === userId ? selected?.groupId : undefined;
  const activeGroup = groups?.find((group) => group.id === selectedId) ?? groups?.[0] ?? null;

  return (
    <GroupsContext.Provider
      value={{ groups, activeGroup, failed: mine?.failed ?? false, reload, select, forget }}>
      {children}
    </GroupsContext.Provider>
  );
}
