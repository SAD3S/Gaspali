import { getCategory, type CategoryId, type Location } from './categories';
import type { DateType } from './freshness';
import { defaultExpiry } from './inventory';
import type { ScannedProduct } from './offProduct';

/**
 * Scan de plusieurs produits d'affilée : chaque code scanné rejoint une liste, modifiable,
 * puis tout est ajouté d'un coup.
 */
export interface MultiEntry {
  code: string;
  /** `loading` : recherche du produit en cours ; `unknown` : à nommer avant l'ajout. */
  status: 'loading' | 'found' | 'unknown';
  name: string;
  category: CategoryId;
  brand: string | null;
  imageUrl: string | null;
  productId: string | null;
  packQuantity: number;
  packUnit: string;
  /** Nombre d'exemplaires (même code scanné deux fois = 2). */
  count: number;
  location: Location;
  dateType: DateType;
  expiresAt: Date;
  /** Date choisie à la main : sinon estimée selon la catégorie. */
  dateTouched: boolean;
  /** Prix d'un exemplaire (dernier prix payé), ou null. */
  unitPrice: number | null;
}

function datesFor(category: CategoryId, today: Date): Pick<MultiEntry, 'location' | 'dateType' | 'expiresAt'> {
  const c = getCategory(category);
  return { location: c.location, dateType: c.dateType, expiresAt: defaultExpiry(category, c.location, today) };
}

/** Ajoute un code scanné : nouvelle ligne (en tête) ou +1 si le code est déjà dans la liste. */
export function addScan(list: MultiEntry[], code: string, today: Date = new Date()): { list: MultiEntry[]; isNew: boolean } {
  if (list.some((e) => e.code === code)) {
    return { list: list.map((e) => (e.code === code ? { ...e, count: e.count + 1 } : e)), isNew: false };
  }
  const entry: MultiEntry = {
    code,
    status: 'loading',
    name: '',
    category: 'autre',
    brand: null,
    imageUrl: null,
    productId: null,
    packQuantity: 1,
    packUnit: 'pièce',
    count: 1,
    dateTouched: false,
    unitPrice: null,
    ...datesFor('autre', today),
  };
  return { list: [entry, ...list], isNew: true };
}

/** Résultat de la recherche du produit (Open Food Facts ou fiche déjà enregistrée). */
export function resolveScan(
  list: MultiEntry[],
  code: string,
  found: { product: ScannedProduct; productId: string; unitPrice: number | null } | null,
  today: Date = new Date(),
): MultiEntry[] {
  return list.map((e) => {
    if (e.code !== code) return e;
    if (!found) return { ...e, status: 'unknown' };
    const p = found.product;
    return {
      ...e,
      status: 'found',
      name: p.name,
      category: p.category,
      brand: p.brand ?? null,
      imageUrl: p.imageUrl ?? null,
      productId: found.productId,
      packQuantity: p.packQuantity,
      packUnit: p.packUnit,
      unitPrice: found.unitPrice,
      ...(e.dateTouched ? {} : datesFor(p.category, today)),
    };
  });
}

/** Prix d'un exemplaire d'après le dernier achat (« 3 packs pour 6 € » → 2 €). */
export function unitPriceFromLast(last: { value: number; quantity: number | null } | null, packQuantity: number): number | null {
  if (!last) return null;
  const packs = last.quantity && packQuantity > 0 ? last.quantity / packQuantity : 1;
  return Math.round((last.value / Math.max(1, Math.round(packs))) * 100) / 100;
}

/** Une ligne peut être ajoutée : produit trouvé (ou nommé) et nombre positif. */
export function entryReady(e: MultiEntry): boolean {
  return e.status !== 'loading' && e.name.trim().length > 0 && e.count > 0;
}

/** Ce qui sera enregistré dans l'inventaire pour une ligne. */
export function entryToItem(e: MultiEntry) {
  return {
    name: e.name.trim(),
    category: e.category,
    brand: e.brand,
    imageUrl: e.imageUrl,
    productId: e.productId,
    // Quantité = nombre d'exemplaires × contenance (« 2 × 20 cl » → 40 cl).
    quantity: e.count * e.packQuantity,
    unit: e.packUnit,
    location: e.location,
    dateType: e.dateType,
    expiresAt: e.expiresAt,
    expiryEstimated: !e.dateTouched,
    price: e.unitPrice != null ? Math.round(e.unitPrice * e.count * 100) / 100 : null,
  };
}
