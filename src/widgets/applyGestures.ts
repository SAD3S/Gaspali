import { consumePart, getItem, setStatus } from '@/db/inventoryRepo';
import { remainingAfter, type WidgetGesture } from './gestures';

/** Applique les gestes du widget à la base, à l'heure où ils ont été faits. */
export function applyGestures(list: WidgetGesture[]): { names: string[]; undo: () => void } {
  const names: string[] = [];
  const undos: (() => void)[] = [];
  for (const g of [...list].sort((a, b) => a.at - b.at)) {
    const row = getItem(g.id);
    // Déjà fini, jeté ou supprimé, par exemple depuis l'autre téléphone.
    if (!row || row.deletedAt || row.status !== 'en_stock') continue;
    const at = new Date(g.at);
    const left = remainingAfter(g, row.quantity);
    undos.push(left > 0 ? consumePart(g.id, left, { open: false, at }) : setStatus(g.id, 'consomme', {}, at));
    names.push(row.name);
  }
  return { names, undo: () => undos.reverse().forEach((u) => u()) };
}
