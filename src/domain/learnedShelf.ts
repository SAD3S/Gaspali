import type { Location } from './categories';
import { daysBetween } from './dates';
import type { DateType } from './freshness';
import { normalizeText } from './inventory';

/**
 * Le frigo qui apprend : quand une date a été lue ou choisie pour un produit, sa durée sert
 * d'estimation la fois suivante. Prudent : la plus courte des durées récentes, et toujours une
 * estimation à confirmer, jamais présentée comme une date limite.
 */
export interface ShelfSample {
  name: string;
  productId: string | null;
  location: Location;
  dateType: DateType;
  addedAt: Date;
  expiresAt: Date;
}

export interface LearnedShelf {
  days: number;
  dateType: DateType;
  /** Nombre d'achats qui ont servi. */
  from: number;
}

const RECENT = 5;
const MAX_DAYS = 3 * 365;

export function learnedShelf(samples: ShelfSample[], target: { name: string; productId?: string | null; location: Location }): LearnedShelf | null {
  // Un congélateur prolonge les dates : rien à en apprendre.
  if (target.location === 'congelo') return null;
  const name = normalizeText(target.name);
  const same = samples
    .filter((s) => s.location === target.location && ((!!target.productId && s.productId === target.productId) || (!!name && normalizeText(s.name) === name)))
    .map((s) => ({ ...s, days: daysBetween(s.addedAt, s.expiresAt) }))
    .filter((s) => s.days >= 1 && s.days <= MAX_DAYS)
    .sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime())
    .slice(0, RECENT);
  if (!same.length) return null;
  // Un achat isolé très court (produit en promotion proche de sa date) ne fait pas la règle.
  const days = same.map((s) => s.days).sort((a, b) => a - b);
  const robust = days.length >= 4 && days[0]! < days[1]! / 2 ? days[1]! : days[0]!;
  return { days: robust, dateType: same[0]!.dateType, from: same.length };
}
