import { assess, isUnsafe, type FreshnessInput } from './freshness';
import { AVERAGE_PRICE, formatEuros } from './stats';
import type { CategoryId } from './categories';
import { PIECE_PRICE, PIECE_PRICE_BY_CATEGORY } from '@/data/piecePrices';

/** « 3,49 », « 3.49 € », « 3 » → 3.49 ; vide ou illisible → null. */
export function parsePrice(text: string): number | null {
  const m = text.replace(/\s/g, '').replace('€', '').replace(',', '.').match(/^\d{1,4}(?:\.\d{0,2})?$/);
  if (!m) return null;
  const v = Math.round(parseFloat(m[0]) * 100) / 100;
  return v > 0 ? v : null;
}

/** 3.5 → « 3,50 » (pour remplir un champ). */
export function priceInput(v: number | null | undefined): string {
  return v == null ? '' : v.toFixed(2).replace('.', ',');
}

/** Prix suggéré au moment d'ajouter un produit (touché pour remplir le champ). */
export interface PriceHint {
  amount: number;
  /** « Ton dernier prix (12 nov.) », « Open Prices · Carrefour » */
  label: string;
}

/** Prix d'un relevé Open Prices (API publique d'Open Food Facts), champs tolérés manquants. */
interface OpenPrice {
  price?: unknown;
  currency?: unknown;
  date?: unknown;
  price_is_discounted?: unknown;
  location?: { osm_name?: unknown; osm_address_city?: unknown } | null;
}

/**
 * Résume les derniers relevés d'un produit : médiane des prix en euros (hors promotions si possible),
 * et le magasin du relevé le plus récent.
 */
export function summarizeOpenPrices(json: unknown): PriceHint | null {
  const items = (json as { items?: unknown })?.items;
  if (!Array.isArray(items)) return null;
  const valid = (items as OpenPrice[])
    .filter((p) => p && typeof p.price === 'number' && p.price > 0 && p.price < 1000 && (p.currency ?? 'EUR') === 'EUR')
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
    .slice(0, 10);
  if (!valid.length) return null;
  const regular = valid.filter((p) => p.price_is_discounted !== true);
  const pool = (regular.length ? regular : valid).map((p) => p.price as number).sort((a, b) => a - b);
  const mid = Math.floor(pool.length / 2);
  const median = pool.length % 2 ? pool[mid]! : (pool[mid - 1]! + pool[mid]!) / 2;
  const store = valid[0]!.location?.osm_name;
  const where = typeof store === 'string' && store.trim() ? ` · ${store.trim()}` : '';
  return { amount: Math.round(median * 100) / 100, label: `Prix relevé${valid.length > 1 ? 's' : ''} par la communauté${where}` };
}

/** « +4,20 € sauvés » / « −4,20 € perdus », avec ≈ quand c'est une estimation. */
export function moneyPhrase(value: number, estimated: boolean, kind: 'sauve' | 'perdu'): string {
  return `${estimated ? '≈ ' : ''}${formatEuros(value)} ${kind === 'sauve' ? 'sauvés' : 'perdus'}`;
}

/** Valeur d'un produit en stock : son prix s'il est connu, sinon une estimation par catégorie. */
export function itemWorth(item: { price: number | null; category: string }): { value: number; estimated: boolean } {
  if (item.price != null) return { value: item.price, estimated: false };
  return { value: AVERAGE_PRICE[item.category as CategoryId] ?? AVERAGE_PRICE.autre, estimated: true };
}

/** « Steak haché : consommé · 4,20 € sauvés » */
export function finishMessage(name: string, status: 'consomme' | 'jete', item: { price: number | null; category: string } & Partial<FreshnessInput>): string {
  // Mangé après sa date limite : noté, sans féliciter.
  if (status === 'consomme' && item.expiresAt && item.dateType && isUnsafe(assess(item as FreshnessInput))) return `${name} : noté comme mangé`;
  const w = itemWorth(item);
  return `${name} : ${status === 'consomme' ? 'consommé' : 'jeté'} · ${moneyPhrase(w.value, w.estimated, status === 'consomme' ? 'sauve' : 'perdu')}`;
}

/**
 * Prix ramené au kilo, au litre ou à l'unité, pour comparer : 3,10 € pour 2 × 250 g → « 6,20 €/kg ».
 * null si le prix ou la contenance manque.
 */
export function unitPriceLabel(total: number | null | undefined, count: number, packQuantity: number, packUnit: string): string | null {
  if (total == null || total <= 0 || count <= 0 || packQuantity <= 0) return null;
  const amount = count * packQuantity;
  const per = (v: number, unit: string) => `${formatEuros(Math.round(v * 100) / 100)}/${unit}`;
  switch (packUnit) {
    case 'g': return per((total / amount) * 1000, 'kg');
    case 'kg': return per(total / amount, 'kg');
    case 'cl': return per((total / amount) * 100, 'L');
    case 'ml': return per((total / amount) * 1000, 'L');
    case 'L': return per(total / amount, 'L');
    default: return amount > 1 ? `${formatEuros(Math.round((total / amount) * 100) / 100)} l’unité` : null;
  }
}

/** Prix estimé d'un article de la liste de courses. */
export interface ShoppingPrice {
  /** Prix unitaire connu (dernier prix payé ou relevé Open Prices), sinon null. */
  unit: number | null;
  source: 'paye' | 'open-prices' | 'lie' | null;
  /** Prix moyen de la catégorie, utilisé pour le total quand rien n'est connu. */
  fallback: number;
  /** Nombre d'exemplaires (« × 3 ») ; 1 si la quantité est un poids ou un volume. */
  count: number;
}

export interface BasketEstimate {
  total: number;
  /** Articles dont le prix vient d'un vrai prix (payé ou relevé). */
  known: number;
  /** Articles comptés au prix moyen de leur catégorie. */
  averaged: number;
}

/** Total approximatif du panier : prix connus, sinon moyenne de la catégorie. */
export function basketEstimate(lines: ShoppingPrice[]): BasketEstimate {
  let total = 0;
  let known = 0;
  let averaged = 0;
  for (const l of lines) {
    if (l.unit != null) {
      total += l.unit * l.count;
      known++;
    } else {
      total += l.fallback * l.count;
      averaged++;
    }
  }
  return { total: Math.round(total * 100) / 100, known, averaged };
}

/** Nombre d'exemplaires d'un article : « × 3 » compte, « 500 g » ou « 2 L » vaut un article. */
export function shoppingCount(quantity: number | null, unit: string | null): number {
  if (quantity == null || quantity <= 0) return 1;
  if (!unit || unit === 'pièce' || unit === 'pot' || unit === 'paquet' || unit === 'boîte' || unit === 'bouteille' || unit === 'sachet') {
    return Math.max(1, Math.round(quantity));
  }
  return 1;
}

/** Un produit qui pourrait correspondre à un article de courses, avec son prix connu. */
export interface PriceCandidate {
  productId: string | null;
  name: string;
  /** Prix d'un exemplaire, ou null si inconnu. */
  price: number | null;
  source: 'paye' | 'open-prices' | null;
  /** Date du dernier achat (prix payé). */
  at: Date | null;
}

/** Médiane (le prix « du milieu » : un achat inhabituel ne fausse pas l'estimation). */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return Math.round((v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2) * 100) / 100;
}

/**
 * Prix retenu pour un article : produit lié s'il y en a un ; sinon médiane des prix payés des produits
 * correspondants, à défaut médiane des relevés Open Prices.
 */
export function pickPrice(candidates: PriceCandidate[], linkedId: string | null): { unit: number | null; source: ShoppingPrice['source'] | 'lie'; basis: PriceCandidate[] } {
  if (linkedId) {
    const linked = candidates.find((c) => c.productId === linkedId);
    if (linked) return { unit: linked.price, source: linked.price != null ? 'lie' : null, basis: [linked] };
  }
  const paid = candidates.filter((c) => c.source === 'paye' && c.price != null);
  if (paid.length) return { unit: median(paid.map((c) => c.price!)), source: 'paye', basis: paid };
  const open = candidates.filter((c) => c.source === 'open-prices' && c.price != null);
  if (open.length) return { unit: median(open.map((c) => c.price!)), source: 'open-prices', basis: open };
  return { unit: null, source: null, basis: [] };
}

/**
 * Prix de repli d'un article sans prix connu, pour le total : à la pièce pour les fruits, légumes,
 * œufs et pain comptés à l'unité (« 4 pommes »), sinon prix moyen d'un achat de la catégorie.
 */
export function fallbackUnitPrice(category: string, ingredientId: string | null, count: number, unit: string | null, categoryAverage: number): number {
  const byPiece = count > 1 || unit === 'pièce' || !unit;
  if (byPiece) {
    const piece = (ingredientId ? PIECE_PRICE[ingredientId] : undefined) ?? PIECE_PRICE_BY_CATEGORY[category];
    if (piece != null && (count > 1 || unit === 'pièce')) return piece;
  }
  return categoryAverage;
}
