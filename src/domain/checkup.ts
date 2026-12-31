import { daysBetween } from './dates';
import { assess } from './freshness';
import { productKey } from './habits';
import type { Item } from './inventory';
import { parseFacts } from './progress';

/**
 * « Le point du frigo » : une fois par semaine, les produits que l'app croit encore là alors qu'ils
 * sont sans doute partis. Les produits dépassés n'y sont pas : c'est le rôle du tri.
 */
export interface CheckupEvent {
  itemId: string;
  type: string;
  productName: string;
  createdAt: Date;
  detail: string | null;
}

/** Pourquoi on doute : durée habituelle dépassée, ouvert depuis un moment, ou oublié là. */
export type Doubt =
  | { why: 'habitude'; days: number }
  | { why: 'ouvert'; days: number }
  | { why: 'ancien'; days: number };

export interface DoubtfulItem<T extends Item = Item> {
  item: T;
  doubt: Doubt;
}

export const CHECKUP_MAX = 6;
export const CHECKUP_EVERY_DAYS = 7;
/** En dessous, pas de quoi déranger. */
const CHECKUP_MIN = 2;
/** Après un geste ou une réponse, on laisse le produit tranquille. */
const REST_DAYS = 6;
const MIN_SAMPLES = 2;
const RECENT = 5;

/** Durée habituelle d'un produit, de l'achat à la fin : la médiane des derniers achats finis. */
export function usualDays(events: CheckupEvent[]): Map<string, number> {
  const added = new Map(events.filter((e) => e.type === 'ajout').map((e) => [e.itemId, e.createdAt]));
  const samples = new Map<string, { at: number; days: number }[]>();
  for (const e of events) {
    const from = added.get(e.itemId);
    // Noté après coup : le vrai jour n'est pas connu, il n'apprend rien.
    if (e.type !== 'consomme' || !from || parseFacts(e.detail).late) continue;
    const key = productKey(e.productName);
    samples.set(key, [...(samples.get(key) ?? []), { at: e.createdAt.getTime(), days: daysBetween(from, e.createdAt) }]);
  }
  const out = new Map<string, number>();
  for (const [key, list] of samples) {
    if (list.length < MIN_SAMPLES) continue;
    const days = list.sort((a, b) => b.at - a.at).slice(0, RECENT).map((s) => s.days).sort((a, b) => a - b);
    out.set(key, Math.max(1, days[Math.floor(days.length / 2)]!));
  }
  return out;
}

/** Sans habitude connue : au bout de combien de jours sans geste on se pose la question. */
function patience(item: Item): number {
  if (item.location === 'congelo') return 90;
  if (item.location === 'placard') return item.category === 'fruits' || item.category === 'legumes' || item.category === 'boulangerie' ? 7 : 90;
  return 10;
}

export function doubtfulItems<T extends Item>(items: T[], events: CheckupEvent[], now: Date = new Date()): DoubtfulItem<T>[] {
  const usual = usualDays(events);
  const touched = new Map<string, number>();
  for (const e of events) touched.set(e.itemId, Math.max(touched.get(e.itemId) ?? 0, e.createdAt.getTime()));

  const found: (DoubtfulItem<T> & { rank: number; left: number })[] = [];
  for (const item of items) {
    if (item.status !== 'en_stock') continue;
    const f = assess(item, now);
    if (f.state === 'perime' || f.state === 'a_verifier') continue;
    const last = Math.max(item.addedAt.getTime(), item.openedAt?.getTime() ?? 0, touched.get(item.id) ?? 0);
    const quiet = daysBetween(new Date(last), now);
    if (quiet < REST_DAYS) continue;
    const age = daysBetween(item.addedAt, now);
    const typical = usual.get(productKey(item.name));
    if (typical !== undefined) {
      // Une habitude connue tranche dans les deux sens : tant qu'on est dans les temps, on ne demande rien.
      if (age >= Math.max(typical * 1.3, typical + 2)) found.push({ item, doubt: { why: 'habitude', days: typical }, rank: 0, left: f.daysLeft });
    } else if (item.openedAt && item.location === 'frigo') {
      found.push({ item, doubt: { why: 'ouvert', days: daysBetween(item.openedAt, now) }, rank: 1, left: f.daysLeft });
    } else if (quiet >= patience(item)) {
      found.push({ item, doubt: { why: 'ancien', days: age }, rank: 2, left: f.daysLeft });
    }
  }
  return found
    .sort((a, b) => a.rank - b.rank || a.left - b.left || a.item.name.localeCompare(b.item.name, 'fr'))
    .map(({ item, doubt }) => ({ item, doubt }));
}

/** « D'habitude, tu finis ça en 6 jours. » */
export function doubtText({ why, days }: Doubt): string {
  const n = `${days} jour${days > 1 ? 's' : ''}`;
  switch (why) {
    case 'habitude': return `D’habitude, tu finis ça en ${n}.`;
    case 'ouvert': return `Ouvert il y a ${n}.`;
    case 'ancien': return `Rangé il y a ${n}, plus de nouvelles depuis.`;
  }
}

/** Le point est-il à proposer ? Une fois par semaine au plus, et seulement s'il y a de quoi. */
export function checkupDue(count: number, lastDay: string | null, now: Date = new Date()): boolean {
  if (count < CHECKUP_MIN) return false;
  if (!lastDay) return true;
  const [y, m, d] = lastDay.split('-').map(Number);
  return daysBetween(new Date(y!, m! - 1, d!), now) >= CHECKUP_EVERY_DAYS;
}
