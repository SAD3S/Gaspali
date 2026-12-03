/** Formatage et arithmétique des quantités (fractions lisibles : ½, ¼, ¾). */

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

/** Unités comptables qui prennent un « s » au pluriel. */
const PLURALIZABLE = new Set(['pièce', 'pot', 'tranche', 'filet', 'sachet', 'paquet', 'boîte', 'bouteille', 'portion', 'bouquet', 'gousse', 'botte', 'cube']);

/** Unité au compte (pièce, pot, tranche…) : on peut en retirer une à la fois. */
export function isCountUnit(unit: string | null | undefined): boolean {
  return !!unit && PLURALIZABLE.has(unit);
}

/** Arrondi au quart le plus proche. */
export function roundQuarter(n: number): number {
  return Math.round(n * 4) / 4;
}

export function formatNumber(n: number): string {
  const r = roundQuarter(n);
  // Fraction seulement si c'est vraiment un quart, une moitié… (0,54 kg reste « 0,54 », pas « ½ »).
  if (Math.abs(n - r) < 0.005) {
    const whole = Math.floor(r);
    const frac = FRACTIONS[(r - whole).toFixed(2).replace(/0$/, '')];
    if (frac) return whole === 0 ? frac : `${whole}${frac}`;
  }
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ',');
}

/** Arrondi adapté à l'unité : au gramme ou au centilitre, au centième de kg ou de litre, au quart sinon. */
export function roundForUnit(q: number, unit: string | null): number {
  if (unit === 'g' || unit === 'cl' || unit === 'ml') return Math.round(q);
  if (unit === 'kg' || unit === 'L') return Math.round(q * 100) / 100;
  return roundQuarter(q);
}

const MASS: Record<string, number> = { g: 1, kg: 1000 };
const VOLUME: Record<string, number> = { ml: 1, cl: 10, L: 1000 };

/**
 * Changement d'unité d'un produit : on convertit quand c'est possible (250 g → 0,25 kg, 1 L → 100 cl) ;
 * entre familles différentes (pièce ↔ g), une valeur plausible pour la nouvelle unité.
 */
export function changeUnit(quantity: number, from: string, to: string): number {
  if (from === to) return quantity;
  if (MASS[from] && MASS[to]) return roundForUnit((quantity * MASS[from]!) / MASS[to]!, to);
  if (VOLUME[from] && VOLUME[to]) return roundForUnit((quantity * VOLUME[from]!) / VOLUME[to]!, to);
  if (!MASS[from] && !VOLUME[from] && !MASS[to] && !VOLUME[to]) return quantity; // 2 pièces → 2 pots
  return to === 'g' ? 250 : to === 'cl' ? 20 : to === 'ml' ? 200 : 1;
}

/** « 2 filets », « 300 g », « ½ pot », « 1 » (unité « pièce » masquée au singulier). */
export function formatQuantity(quantity: number, unit: string): string {
  const n = formatNumber(quantity);
  if (!unit) return n;
  if (unit === 'pièce') return quantity > 1 ? `${n} pièces` : n;
  const u = PLURALIZABLE.has(unit) && quantity > 1 ? `${unit}s` : unit;
  return `${n} ${u}`;
}

/** Pas d'incrément du sélecteur selon l'unité. */
export function stepFor(unit: string): number {
  switch (unit) {
    case 'g': return 50;
    case 'cl': return 5;
    case 'kg':
    case 'L': return 0.25;
    default: return 1;
  }
}
