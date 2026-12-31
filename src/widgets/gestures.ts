import type { SnapshotItem } from './snapshot';

/**
 * Gestes faits sur le widget, app fermée. Ils sont gardés à part, visibles et annulables sur le
 * widget, puis appliqués à l'ouverture de l'app : la base, le foyer et la synchro sont alors prêts.
 */
export interface WidgetGesture {
  id: string;
  /** Quantité affichée avant la première touche. */
  from: number;
  /** Ce qu'il en reste (0 : fini). */
  left: number;
  /** Moment de la dernière touche : c'est lui qui compte, pas l'ouverture de l'app. */
  at: number;
}

export const WIDGET_GESTURES_KEY = 'gaspalli.widget.gestures';
export const TAKE_ACTION = 'PRENDRE';
export const UNDO_ACTION = 'ANNULER';

/** « Fini » ou « −1 » : un de moins si ça se compte, sinon tout. */
export function takeGesture(list: WidgetGesture[], item: SnapshotItem, countable: boolean, now: Date): WidgetGesture[] {
  if (!item.id || !item.quantity) return list;
  const before = list.find((g) => g.id === item.id);
  const left = before?.left ?? item.quantity;
  // Double touche sur « Fini » : déjà fini.
  if (left <= 0) return list;
  const next: WidgetGesture = { id: item.id, from: before?.from ?? item.quantity, left: countable && left > 1 ? left - 1 : 0, at: now.getTime() };
  return [...list.filter((g) => g.id !== item.id), next];
}

export const undoGesture = (list: WidgetGesture[], id: string): WidgetGesture[] => list.filter((g) => g.id !== id);

/** Ce qu'il restera vraiment : l'autre personne du foyer a pu en prendre entre-temps. */
export function remainingAfter(g: WidgetGesture, inStock: number): number {
  if (g.left <= 0) return 0;
  return Math.max(0, Math.round((inStock - (g.from - g.left)) * 100) / 100);
}

export function parseGestures(raw: string | null): WidgetGesture[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as WidgetGesture[];
    return Array.isArray(list) ? list.filter((g) => typeof g?.id === 'string' && Number.isFinite(g.left) && Number.isFinite(g.from) && Number.isFinite(g.at)) : [];
  } catch {
    return [];
  }
}
