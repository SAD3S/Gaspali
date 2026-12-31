import { compareAisles } from '@/domain/aisles';
import { assess, isUnsafe, type DateType, type FreshnessInput } from '@/domain/freshness';
import type { FreshnessState } from '@/theme/tokens';
import { normalizeText } from '@/domain/inventory';

/**
 * Données des widgets de l'écran d'accueil. L'app les enregistre à chaque changement ;
 * le widget les relit (même app fermée) et recalcule les jours restants au moment de l'affichage.
 */
export interface WidgetSnapshot {
  version: 1;
  items: SnapshotItem[];
  shopping: { name: string; detail: string | null }[];
  shoppingTotal: number;
}

interface SnapshotItem {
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

export function emptySnapshot(): WidgetSnapshot {
  return { version: 1, items: [], shopping: [], shoppingTotal: 0 };
}

interface ItemLike extends FreshnessInput {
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

export function buildSnapshot(items: ItemLike[], shopping: ShoppingLike[], aisleOrder: string[] = []): WidgetSnapshot {
  const soonest = [...items]
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())
    .slice(0, 60)
    .map((i) => ({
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
  };
}

export interface UrgentRow {
  name: string;
  label: string;
  state: FreshnessState;
}

function evaluate(snapshot: WidgetSnapshot, today: Date) {
  return snapshot.items.map((i) => ({
    name: i.name,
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
export function urgentRows(snapshot: WidgetSnapshot, today: Date = new Date()): UrgentRow[] {
  return evaluate(snapshot, today)
    .filter(({ f }) => f.state === 'urgent' || f.state === 'bientot')
    .map(({ name, f }) => ({ name, label: f.label, state: f.state }));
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
