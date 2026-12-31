import { useMemo } from 'react';
import { checkupQuery } from '@/db/inventoryRepo';
import { useLiveQuery } from '@/db/useLiveQuery';
import { checkupDue, doubtfulItems } from '@/domain/checkup';
import { useInventory } from '@/features/inventory/hooks';
import { useSettings } from '@/features/settings/settings';

/** Les produits dont Pépin doute, et si c'est le moment d'en parler. */
export function useCheckup() {
  const items = useInventory();
  const { data } = useLiveQuery(checkupQuery());
  const { lastCheckup, loaded } = useSettings();
  const doubts = useMemo(() => doubtfulItems(items, data ?? []), [items, data]);
  return { doubts, due: loaded && checkupDue(doubts.length, lastCheckup) };
}
