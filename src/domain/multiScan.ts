import { getCategory, type CategoryId, type Location } from './categories';
import type { DateType } from './freshness';
import { defaultExpiry } from './inventory';
import type { ScannedProduct } from './offProduct';

/**
 * Scan de plusieurs produits d'affilée : chaque code scanné rejoint une liste, modifiable,
 * puis tout est ajouté d'un coup.
 */
export interface MultiEntry {
  /** Une ligne ; le même code peut en avoir deux, si les dates diffèrent. */
  id: string;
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
  /** Nombre d'achats précédents dont vient la date proposée (0 : durée du rayon). */
  learnedFrom: number;
  /** Prix d'un exemplaire (dernier prix payé), ou null. */
  unitPrice: number | null;
  /** Fiche d'origine, pour repérer les corrections. */
  product: ScannedProduct | null;
}

/** Date proposée d'après les achats précédents (cf. `suggestExpiry`). */
export interface ProposedDate {
  expiresAt: Date;
  dateType: DateType;
  from: number;
}

let seq = 0;
const nextId = (code: string) => `${code}-${++seq}`;

function datesFor(category: CategoryId, today: Date): Pick<MultiEntry, 'location' | 'dateType' | 'expiresAt'> {
  const c = getCategory(category);
  return { location: c.location, dateType: c.dateType, expiresAt: defaultExpiry(category, c.location, today) };
}

/**
 * Ajoute un code scanné : nouvelle ligne (en tête), ou +1 si le code y est déjà. Si la date de cette
 * ligne a été lue, l'exemplaire suivant a peut-être la sienne : il prend sa propre ligne.
 */
export function addScan(list: MultiEntry[], code: string, today: Date = new Date()): { list: MultiEntry[]; isNew: boolean } {
  const open = list.find((e) => e.code === code && !e.dateTouched);
  if (open) return { list: list.map((e) => (e.id === open.id ? { ...e, count: e.count + 1 } : e)), isNew: false };
  const dated = list.find((e) => e.code === code);
  if (dated) {
    const c = getCategory(dated.category);
    return { list: [{ ...dated, id: nextId(code), count: 1, dateTouched: false, dateType: c.dateType, expiresAt: defaultExpiry(dated.category, dated.location, today), learnedFrom: 0 }, ...list], isNew: false };
  }
  const entry: MultiEntry = {
    id: nextId(code),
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
    learnedFrom: 0,
    product: null,
    ...datesFor('autre', today),
  };
  return { list: [entry, ...list], isNew: true };
}

/** Résultat de la recherche du produit (Open Food Facts ou fiche déjà enregistrée). */
export function resolveScan(
  list: MultiEntry[],
  code: string,
  found: { product: ScannedProduct; productId: string; unitPrice: number | null; date?: ProposedDate } | null,
  today: Date = new Date(),
): MultiEntry[] {
  return list.map((e) => {
    if (e.code !== code || e.status !== 'loading') return e;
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
      product: p,
      ...(e.dateTouched ? {} : { ...datesFor(p.category, today), ...(found.date ? { expiresAt: found.date.expiresAt, dateType: found.date.dateType, learnedFrom: found.date.from } : {}) }),
    };
  });
}

/** Deux paquets identiques, deux dates : sort un exemplaire dans sa propre ligne. */
export function splitEntry(list: MultiEntry[], id: string): MultiEntry[] {
  return list.flatMap((e) => (e.id === id && e.count > 1 ? [{ ...e, id: nextId(e.code), count: 1 }, { ...e, count: e.count - 1 }] : [e]));
}

/** Au moment d'ajouter : les lignes du même produit à la même date n'en font qu'une. */
export function mergeEntries(list: MultiEntry[]): MultiEntry[] {
  const out: MultiEntry[] = [];
  for (const e of list) {
    const same = out.findIndex((o) => o.code === e.code && o.name === e.name && o.location === e.location && o.dateTouched === e.dateTouched && o.expiresAt.getTime() === e.expiresAt.getTime() && o.packQuantity === e.packQuantity && o.packUnit === e.packUnit && o.unitPrice === e.unitPrice);
    if (same >= 0) out[same] = { ...out[same]!, count: out[same]!.count + e.count };
    else out.push(e);
  }
  return out;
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
