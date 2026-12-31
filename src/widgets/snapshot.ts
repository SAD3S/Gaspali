import { compareAisles } from '@/domain/aisles';
import { assess, isUnsafe, type DateType, type FreshnessInput } from '@/domain/freshness';
import { formatLongDate } from '@/domain/dates';
import { dayKey } from '@/domain/planner';
import type { FreshnessState } from '@/theme/tokens';
import { normalizeText } from '@/domain/inventory';
import { isCountUnit } from '@/domain/quantity';
import type { WidgetGesture } from './gestures';

/**
 * Données des widgets de l'écran d'accueil. L'app les enregistre à chaque changement ;
 * le widget les relit (même app fermée) et recalcule les jours restants au moment de l'affichage.
 */
export interface WidgetSnapshot {
  version: 1;
  items: SnapshotItem[];
  shopping: { name: string; detail: string | null }[];
  shoppingTotal: number;
  /** L'arbre du mois ; absent des anciens enregistrements. */
  tree?: SnapshotTree;
}

export interface SnapshotTree {
  /** « 2026-12 » : le mois suivant, un nouvel arbre est planté même sans ouvrir l'app. */
  month: string;
  grown: number;
  rescued: number;
}

export interface SnapshotItem {
  /** Absents des anciens enregistrements : pas de bouton « Fini ». */
  id?: string;
  quantity?: number;
  unit?: string;
  name: string;
  expiresAt: string;
  dateType: DateType;
  /** Absents des anciens enregistrements. */
  estimated?: boolean;
  category?: string;
  location?: FreshnessInput['location'];
  openedAt?: string | null;
  thawed?: boolean;
}

export const WIDGET_SNAPSHOT_KEY = 'gaspalli.widget.snapshot';
export const WIDGET_MAX_ROWS = 12;

/** « 2026-12 » */
export const monthKey = (d: Date) => dayKey(d).slice(0, 7);
/** « décembre » */
export const monthName = (d: Date) => formatLongDate(d).split(' ')[2]!;

export function emptySnapshot(): WidgetSnapshot {
  return { version: 1, items: [], shopping: [], shoppingTotal: 0 };
}

interface ItemLike extends FreshnessInput {
  id?: string;
  quantity?: number;
  unit?: string;
  name: string;
  status?: string;
}
interface ShoppingLike {
  name: string;
  quantity: number | null;
  unit: string | null;
  aisle: string;
  checked: boolean;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

export function buildSnapshot(items: ItemLike[], shopping: ShoppingLike[], aisleOrder: string[] = [], tree?: SnapshotTree): WidgetSnapshot {
  const soonest = [...items]
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())
    .slice(0, 60)
    .map((i) => ({
      id: i.id, quantity: i.quantity, unit: i.unit,
      name: i.name, expiresAt: i.expiresAt.toISOString(), dateType: i.dateType, estimated: !!i.expiryEstimated,
      category: i.category, location: i.location, openedAt: i.openedAt?.toISOString() ?? null, thawed: !!i.thawedAt,
    }));
  const byAisle = compareAisles(aisleOrder);
  const open = shopping
    .filter((s) => !s.checked)
    .sort((a, b) => byAisle(a.aisle, b.aisle) || normalizeText(a.name).localeCompare(normalizeText(b.name)));
  return {
    version: 1,
    items: soonest,
    shopping: open.slice(0, WIDGET_MAX_ROWS).map((s) => ({
      name: s.name,
      detail: s.quantity != null ? `${fmt(s.quantity)}${s.unit ? ` ${s.unit}` : ''}` : null,
    })),
    shoppingTotal: open.length,
    ...(tree ? { tree } : {}),
  };
}

export interface UrgentRow {
  name: string;
  label: string;
  state: FreshnessState;
  /** Absent : ancien enregistrement, la ligne n'a pas de bouton. */
  id?: string;
  /** Ce qu'il en reste après les touches du widget (null : inconnu). */
  left: number | null;
  /** « Fini », « −1 », ou « Annuler » une fois fini. */
  action: 'fini' | 'moins_un' | 'annuler' | null;
}

function evaluate(snapshot: WidgetSnapshot, today: Date) {
  return snapshot.items.map((i) => ({
    item: i,
    f: assess(
      {
        expiresAt: new Date(i.expiresAt), dateType: i.dateType, expiryEstimated: i.estimated, category: i.category,
        location: i.location, openedAt: i.openedAt ? new Date(i.openedAt) : null, thawedAt: i.thawed ? today : null,
      },
      today,
    ),
  }));
}

/** Produits à finir dans les 5 jours, du plus pressé au moins pressé. Jamais un produit à risque. */
export function urgentRows(snapshot: WidgetSnapshot, today: Date = new Date(), pending: WidgetGesture[] = []): UrgentRow[] {
  return evaluate(snapshot, today)
    .filter(({ f }) => f.state === 'urgent' || f.state === 'bientot')
    .map(({ item, f }) => {
      const left = pending.find((p) => p.id === item.id)?.left ?? item.quantity ?? null;
      const action = !item.id || left === null ? null : left <= 0 ? 'annuler' : isCountUnit(item.unit) && left > 1 ? 'moins_un' : 'fini';
      return { name: item.name, label: f.label, state: f.state, id: item.id, left, action };
    });
}

/** Produits dépassés, douteux ou sans date : annoncés à part, « à trier ». */
export function toSortCount(snapshot: WidgetSnapshot, today: Date = new Date()): { total: number; unsafe: number } {
  const list = evaluate(snapshot, today).filter(({ f }) => f.state === 'perime' || f.state === 'a_verifier');
  return { total: list.length, unsafe: list.filter(({ f }) => isUnsafe(f)).length };
}

export function parseSnapshot(raw: string | null): WidgetSnapshot {
  if (!raw) return emptySnapshot();
  try {
    const s = JSON.parse(raw) as WidgetSnapshot;
    return s && s.version === 1 && Array.isArray(s.items) && Array.isArray(s.shopping) ? s : emptySnapshot();
  } catch {
    return emptySnapshot();
  }
}
