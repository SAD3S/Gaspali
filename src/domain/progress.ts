import { boxOf } from './boxes';
import { claimOf } from './claims';
import { isDinnerEvent } from './dinner';
import type { FreshnessInput } from './freshness';
import { assess, isUnsafe } from './freshness';
import { addDays, startOfDay } from './dates';
import { AVERAGE_PRICE } from './stats';
import type { CategoryId } from './categories';

/**
 * Le seul calcul des chiffres de Gaspalli : écran Progrès, bilan à partager, défis et badges.
 * Principe : un chiffre ne s'affiche que s'il est vrai. Un produit dépassé jamais traité compte,
 * et dire « je l'ai jeté » ne coûte jamais plus que se taire.
 */

// ─── Ce qui est noté avec chaque action ──────────────────────────────────────

export type WasteCause = 'oublie' | 'trop_achete' | 'trop_cuisine' | 'pas_aime' | 'abime';
export const WASTE_CAUSES: { id: WasteCause; label: string; tip: string }[] = [
  { id: 'oublie', label: 'Oublié', tip: 'Range ces produits devant, à hauteur des yeux : c’est ce qu’on voit qu’on mange.' },
  { id: 'trop_achete', label: 'Trop acheté', tip: 'La prochaine fois, prends le format en dessous.' },
  { id: 'trop_cuisine', label: 'Trop cuisiné', tip: 'Congèle une part le soir même, avant de l’oublier.' },
  { id: 'pas_aime', label: 'Pas aimé', tip: 'Retire-le de tes produits habituels.' },
  { id: 'abime', label: 'Abîmé', tip: 'Vérifie son rangement : bac à légumes, placard, ou à l’écart des fruits mûrs.' },
];

/** Contexte d'une action, gardé dans `events.detail` (JSON) : ce qu'on ne pourra plus recalculer ensuite. */
export interface EventFacts {
  /** Part du produit d'origine concernée (1 yaourt sur 4 : 0,25). */
  f?: number;
  /** Jours restants à ce moment-là (négatif : date passée). */
  left?: number;
  /** La date était confirmée. */
  sure?: boolean;
  /** Produit à risque (date limite passée, ouvert trop longtemps). */
  risk?: boolean;
  /** Mis au congélateur. */
  frozen?: boolean;
  /** Noté après coup, au point du frigo : le vrai jour n'est pas connu. */
  late?: boolean;
  cause?: WasteCause;
}

export function parseFacts(detail: string | null | undefined): EventFacts {
  if (!detail || !detail.startsWith('{')) return {};
  try {
    return JSON.parse(detail) as EventFacts;
  } catch {
    return {};
  }
}

export function factsFor(item: FreshnessInput, fraction: number, now: Date = new Date()): EventFacts {
  const f = assess(item, now);
  return { f: Math.round(Math.max(0, Math.min(1, fraction)) * 1000) / 1000, left: f.daysLeft, sure: !f.estimated, risk: isUnsafe(f) };
}

// ─── Actions normalisées ─────────────────────────────────────────────────────

export interface ProgressEvent {
  type: string;
  category: string;
  value: number | null;
  createdAt: Date;
  authorId?: string | null;
  deletedAt?: Date | null;
  detail?: string | null;
}

export interface Act {
  kind: 'mange' | 'jete' | 'congele' | 'autre';
  /** Jour de l'action. */
  at: Date;
  /** Jour qui compte : un produit jeté après sa date a été perdu à sa date, pas le jour du tri. */
  day: Date;
  /** Part de produit (0 à 1). */
  amount: number;
  value: number;
  estimated: boolean;
  /** Utilisé ou congelé dans les 2 derniers jours d'une date connue. */
  rescued: boolean;
  cause: WasteCause | null;
  category: string;
  /** Produit à risque au moment du geste : noté, jamais récompensé. */
  risk: boolean;
  /** Membre du foyer. */
  by: string | null;
}

export const RESCUE_DAYS = 2;

export function toActs(events: ProgressEvent[]): Act[] {
  const out: Act[] = [];
  for (const e of events) {
    if (e.deletedAt || e.detail === 'demo') continue;
    // « Je m'en occupe » et le numéro de boîte ne sont pas des gestes.
    if (claimOf(e.detail) !== null || boxOf(e.detail) !== undefined || isDinnerEvent(e.detail)) continue;
    const facts = parseFacts(e.detail);
    const old = facts.f === undefined;
    const kind = e.type === 'consomme' || e.type === 'partiel' ? 'mange' : e.type === 'jete' ? 'jete' : facts.frozen ? 'congele' : 'autre';
    // Anciennes prises partielles : la part n'était pas notée, et le produit compte déjà quand il est fini.
    const amount = kind === 'autre' ? 0 : (facts.f ?? (e.type === 'partiel' ? 0 : 1));
    const average = AVERAGE_PRICE[e.category as CategoryId] ?? AVERAGE_PRICE.autre;
    const left = facts.left ?? null;
    const at = e.createdAt;
    out.push({
      kind,
      at,
      day: kind === 'jete' && left !== null && left < 0 ? addDays(at, left) : startOfDay(at),
      amount,
      value: e.value ?? average * amount,
      estimated: e.value == null,
      rescued: !old && !facts.late && (kind === 'mange' || kind === 'congele') && !!facts.sure && !facts.risk && left !== null && left >= 0 && left <= RESCUE_DAYS,
      cause: facts.cause ?? null,
      category: e.category,
      risk: !!facts.risk,
      by: e.authorId ?? null,
    });
  }
  return out;
}

// ─── Produits dépassés jamais traités ────────────────────────────────────────

export interface Overdue {
  day: Date;
  category: string;
  /** Jours depuis la date. */
  late: number;
}

export function overdueStock(items: (FreshnessInput & { status: string; category: string })[], now: Date = new Date()): Overdue[] {
  return items
    .filter((i) => i.status === 'en_stock')
    .map((i) => ({ i, f: assess(i, now) }))
    .filter(({ f }) => isUnsafe(f) && f.daysLeft < 0)
    .map(({ i, f }) => ({ day: startOfDay(i.expiresAt), category: i.category, late: -f.daysLeft }));
}

// ─── Chiffres d'une période ──────────────────────────────────────────────────

/** Au-delà de 3 jours sans réponse, un produit dépassé compte comme perdu. */
export const GRACE_DAYS = 3;
/** Il faut au moins 5 produits terminés et 80 % de produits traités pour afficher un taux. */
export const MIN_FINISHED = 5;
export const MIN_COVERAGE = 0.8;

export interface PeriodProgress {
  /** En produits (les parts s'additionnent). */
  eaten: number;
  /** Mangés sans risque : ce qui fait pousser l'arbre du mois. */
  grown: number;
  wasted: number;
  /** Produits dépassés de la période, encore à trier. */
  pending: number;
  /** Part mangée, ou null tant que le chiffre serait trompeur. */
  rate: number | null;
  rescued: number;
  rescuedValue: number;
  rescuedEstimated: boolean;
  wastedValue: number;
  wastedEstimated: boolean;
  causes: { cause: WasteCause; count: number }[];
  /** Produits jetés sans cause indiquée. */
  unexplained: number;
  byCategory: { category: string; count: number; value: number }[];
}

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function periodProgress(acts: Act[], overdue: Overdue[], from: Date, to: Date = new Date(8.64e15)): PeriodProgress {
  const within = (d: Date) => d >= from && d < to;
  const list = acts.filter((a) => within(a.day));
  const eatenActs = list.filter((a) => a.kind === 'mange');
  const wastedActs = list.filter((a) => a.kind === 'jete');
  const rescuedActs = list.filter((a) => a.rescued);
  const sum = (l: Act[], k: 'amount' | 'value') => l.reduce((s, a) => s + a[k], 0);
  const pendingList = overdue.filter((o) => within(o.day));
  const late = pendingList.filter((o) => o.late > GRACE_DAYS).length;
  const eaten = sum(eatenActs, 'amount');
  const wasted = sum(wastedActs, 'amount');
  const finished = eaten + wasted;
  const enough = finished >= MIN_FINISHED && finished / (finished + pendingList.length) >= MIN_COVERAGE;

  const causes = new Map<WasteCause, number>();
  const cats = new Map<string, { category: string; count: number; value: number }>();
  for (const a of wastedActs) {
    if (a.cause) causes.set(a.cause, (causes.get(a.cause) ?? 0) + 1);
    const c = cats.get(a.category) ?? { category: a.category, count: 0, value: 0 };
    c.count++;
    c.value = round(c.value + a.value, 2);
    cats.set(a.category, c);
  }
  return {
    eaten: round(eaten),
    grown: round(sum(eatenActs.filter((a) => !a.risk), 'amount')),
    wasted: round(wasted),
    pending: pendingList.length,
    rate: enough ? Math.round((eaten / (finished + late)) * 100) : null,
    rescued: round(sum(rescuedActs, 'amount')),
    rescuedValue: round(sum(rescuedActs, 'value'), 2),
    rescuedEstimated: rescuedActs.some((a) => a.estimated),
    wastedValue: round(sum(wastedActs, 'value'), 2),
    wastedEstimated: wastedActs.some((a) => a.estimated),
    causes: [...causes].map(([cause, count]) => ({ cause, count })).sort((a, b) => b.count - a.count),
    unexplained: wastedActs.filter((a) => !a.cause).length,
    byCategory: [...cats.values()].sort((a, b) => b.count - a.count || b.value - a.value),
  };
}

/** Pourquoi le taux n'est pas affiché (null : il l'est). */
export function rateMissingReason(p: PeriodProgress): string | null {
  if (p.rate !== null) return null;
  const finished = p.eaten + p.wasted;
  if (p.pending > 0 && finished + p.pending > 0 && finished / (finished + p.pending) < MIN_COVERAGE) {
    return 'Des produits dépassés attendent ta réponse : trie-les pour connaître ton mois.';
  }
  const missing = Math.ceil(MIN_FINISHED - finished);
  return `Encore ${missing} produit${missing > 1 ? 's' : ''} fini${missing > 1 ? 's' : ''} pour un chiffre qui veut dire quelque chose.`;
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export interface MonthProgress extends PeriodProgress {
  start: Date;
  short: string;
  /** « décembre 2026 » */
  long: string;
}

/** Les `count` derniers mois, du plus ancien au mois en cours. */
export function monthlyProgress(acts: Act[], overdue: Overdue[], count = 6, now: Date = new Date()): MonthProgress[] {
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
    return { ...periodProgress(acts, overdue, start, end), start, short: MONTHS_SHORT[start.getMonth()]!, long: `${MONTHS_LONG[start.getMonth()]} ${start.getFullYear()}` };
  });
}

/** « 2,5 » */
export function formatCount(n: number): string {
  return String(round(n)).replace('.', ',');
}

// ─── Le tri ──────────────────────────────────────────────────────────────────

/** « Toujours bon » sur une date « de préférence » : quand en reparler (jours). */
export function recheckDays(i: Pick<FreshnessInput, 'category' | 'location'>): number {
  if (i.location === 'congelo') return 30;
  return i.category === 'fruits' || i.category === 'legumes' || i.category === 'boulangerie' ? 2 : 14;
}

