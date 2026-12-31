import { useLiveQuery as useLive } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

type Query = Parameters<typeof useLive>[0] & { all: () => unknown[] };

/**
 * Requête suivie en direct, avec ses données dès le premier affichage : la base est sur le téléphone,
 * il n'y a rien à attendre (sinon chaque écran montre un instant « frigo vide »).
 */
export function useLiveQuery<T extends Query>(query: T, deps: unknown[] = []): { data: ReturnType<T['all']> | undefined; updatedAt: Date | undefined } {
  const live = useLive(query, deps);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const first = useMemo(() => query.all(), deps);
  return { updatedAt: live.updatedAt, data: (live.updatedAt ? live.data : first) as ReturnType<T['all']> };
}
