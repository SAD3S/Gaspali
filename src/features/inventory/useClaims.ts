import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';
import { claimsQuery } from '@/db/inventoryRepo';
import { currentClaims } from '@/domain/claims';
import { useAuth } from '@/features/account/AuthProvider';
import { useAuthorName, useMembers } from '@/features/account/hooks';

/** « Je m'en occupe » : n'existe que dans un foyer à plusieurs. */
export function useClaims() {
  const { session } = useAuth();
  const shared = useMembers().length > 1;
  const nameOf = useAuthorName();
  const { data } = useLiveQuery(claimsQuery());
  return useMemo(() => {
    const me = session?.user.id ?? null;
    const claims = shared ? currentClaims(data ?? []) : new Map<string, string>();
    return {
      shared,
      mine: (itemId: string) => !!me && claims.get(itemId) === me,
      /** « tu t'en occupes », « Léa s'en occupe », ou null. */
      label: (itemId: string): string | null => {
        const by = claims.get(itemId);
        if (!by) return null;
        if (by === me) return 'tu t’en occupes';
        return `${nameOf(by) ?? 'quelqu’un'} s’en occupe`;
      },
      /** Pris en charge par quelqu'un d'autre. */
      others: new Set([...claims].filter(([, by]) => by !== me).map(([id]) => id)),
    };
  }, [data, session?.user.id, shared, nameOf]);
}
