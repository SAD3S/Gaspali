import type { CategoryId } from './categories';

/**
 * Prix moyen estimé d'un article par catégorie (€), utilisé quand aucun prix n'a été saisi
 * ni lu sur un ticket. Ordre de grandeur pour un achat courant en France.
 */
export const AVERAGE_PRICE: Record<CategoryId, number> = {
  viande: 5,
  poisson: 6,
  laitier: 1.8,
  fromage: 3.5,
  oeufs: 2.8,
  fruits: 2.2,
  legumes: 2,
  boulangerie: 1.5,
  traiteur: 4,
  restes: 2.5,
  surgeles: 3.5,
  epicerie_salee: 1.8,
  epicerie_sucree: 2.5,
  conserves: 2,
  boissons: 2,
  condiments: 2.5,
  autre: 2.5,
};

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

/** « 4,80 € » */
export function formatEuros(v: number): string {
  return `${v.toFixed(2).replace('.', ',')} €`;
}

/** Graduations « rondes » d'un axe qui part de 0 (1, 2 ou 5 × 10ⁿ), au moins jusqu'à `max`. */
export function niceTicks(max: number, target = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / target;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow);
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}
