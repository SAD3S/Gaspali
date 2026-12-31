import * as Haptics from 'expo-haptics';
import { useCallback } from 'react';
import { useSnackbar } from '@/components/ui';
import { fractionOf, rowToItem, setStatus, setWasteCause } from '@/db/inventoryRepo';
import type { InventoryRow } from '@/db/schema';
import { assess, isUnsafe } from '@/domain/freshness';
import { finishMessage } from '@/domain/prices';
import { WASTE_CAUSES } from '@/domain/progress';
import { GrowthLine } from '@/features/progress/GrowthLine';

/**
 * Finir ou jeter un produit, de la même façon partout : retour tactile, message avec « Annuler »,
 * et pour un produit jeté une question facultative (« Pourquoi ? ») en une touche.
 */
export function useFinish() {
  const { show } = useSnackbar();
  return useCallback(
    (row: InventoryRow, status: 'consomme' | 'jete', placement: 'bottom' | 'top' = 'bottom', extra: { late?: boolean } = {}) => {
      // Un produit à risque est noté, jamais fêté.
      const grows = status === 'consomme' && !isUnsafe(assess(rowToItem(row)));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const undo = setStatus(row.id, status, extra);
      const { eventId } = undo;
      show(
        status === 'jete' ? `${finishMessage(row.name, status, row)}. Pourquoi ?` : finishMessage(row.name, status, row),
        undo,
        placement,
        status === 'jete' && eventId ? WASTE_CAUSES.map((c) => ({ label: c.label, onPress: () => setWasteCause(eventId, c.id) })) : undefined,
        grows ? <GrowthLine amount={fractionOf(row, row.quantity)} /> : undefined,
      );
      return undo;
    },
    [show],
  );
}
