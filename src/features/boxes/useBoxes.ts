import { useMemo } from 'react';
import { boxesQuery } from '@/db/inventoryRepo';
import { useLiveQuery } from '@/db/useLiveQuery';
import { boxContents } from '@/domain/boxes';
import { useInventory } from '@/features/inventory/hooks';
import { useSettings } from '@/features/settings/settings';

/** Boîtes à restes du foyer et leur contenu. */
export function useBoxes() {
  const items = useInventory();
  const { boxCount } = useSettings();
  const { data } = useLiveQuery(boxesQuery());
  return useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    const contents = boxContents(data ?? [], new Set(byId.keys()));
    // Étiquettes imprimées sur l'autre téléphone : la plus haute boîte déjà utilisée compte aussi.
    const highest = Math.max(0, ...(data ?? []).map((e) => Number(/"box":(\d+)/.exec(e.detail ?? '')?.[1] ?? 0)));
    const count = Math.max(boxCount, highest);
    const boxOfItem = new Map([...contents].map(([n, id]) => [id, n]));
    return {
      count,
      highest,
      itemIn: (n: number) => byId.get(contents.get(n) ?? ''),
      boxOfItem,
      free: Array.from({ length: count }, (_, i) => i + 1).filter((n) => !contents.has(n)),
      /** Restes au frais qui ne sont dans aucune boîte. */
      loose: items.filter((i) => i.category === 'restes' && !boxOfItem.has(i.id)),
    };
  }, [items, data, boxCount]);
}
