import { addScan, entryReady, entryToItem, mergeEntries, resolveScan, splitEntry, unitPriceFromLast } from '@/domain/multiScan';
import type { ScannedProduct } from '@/domain/offProduct';

const today = new Date(2026, 11, 3);
const yaourts: ScannedProduct = {
  barcode: '3033490004743',
  name: 'Yaourts nature',
  brand: 'Danone',
  category: 'laitier',
  packQuantity: 4,
  packUnit: 'pièce',
  imageUrl: 'https://images.openfoodfacts.org/x.jpg',
  nutriscore: null,
  allergens: [],
};

describe('scan de plusieurs produits', () => {
  it('ajoute un nouveau code en tête, en attente de la recherche', () => {
    const { list, isNew } = addScan([], '3033490004743', today);
    expect(isNew).toBe(true);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ status: 'loading', count: 1 });
    expect(entryReady(list[0]!)).toBe(false);
  });

  it('le même code scanné deux fois : quantité +1, pas de doublon', () => {
    const first = addScan([], '3033490004743', today).list;
    const second = addScan(first, '3033490004743', today);
    expect(second.isNew).toBe(false);
    expect(second.list).toHaveLength(1);
    expect(second.list[0]!.count).toBe(2);
  });

  it('remplit la ligne avec le produit trouvé, date estimée selon la catégorie', () => {
    const list = resolveScan(addScan([], yaourts.barcode, today).list, yaourts.barcode, { product: yaourts, productId: 'p1', unitPrice: 1.8 }, today);
    expect(list[0]).toMatchObject({ status: 'found', name: 'Yaourts nature', category: 'laitier', location: 'frigo', productId: 'p1' });
    expect(list[0]!.expiresAt.getTime()).toBeGreaterThan(today.getTime());
    expect(entryReady(list[0]!)).toBe(true);
  });

  it('produit inconnu : à nommer avant l’ajout', () => {
    const list = resolveScan(addScan([], '96385074', today).list, '96385074', null, today);
    expect(list[0]!.status).toBe('unknown');
    expect(entryReady(list[0]!)).toBe(false);
    expect(entryReady({ ...list[0]!, name: 'Biscuits' })).toBe(true);
  });

  it('garde la date choisie à la main quand la recherche arrive après', () => {
    const chosen = new Date(2026, 11, 20);
    const pending = addScan([], yaourts.barcode, today).list.map((e) => ({ ...e, expiresAt: chosen, dateTouched: true }));
    const list = resolveScan(pending, yaourts.barcode, { product: yaourts, productId: 'p1', unitPrice: null }, today);
    expect(list[0]!.expiresAt).toEqual(chosen);
  });

  it('enregistre nombre × contenance et le prix du dernier achat', () => {
    let list = addScan([], yaourts.barcode, today).list;
    list = addScan(list, yaourts.barcode, today).list;
    list = resolveScan(list, yaourts.barcode, { product: yaourts, productId: 'p1', unitPrice: 1.8 }, today);
    expect(entryToItem(list[0]!)).toMatchObject({ quantity: 8, unit: 'pièce', price: 3.6, expiryEstimated: true });
  });

  it('prix d’un exemplaire d’après le dernier achat', () => {
    expect(unitPriceFromLast({ value: 6, quantity: 12 }, 4)).toBe(2);
    expect(unitPriceFromLast({ value: 2.5, quantity: null }, 4)).toBe(2.5);
    expect(unitPriceFromLast(null, 4)).toBeNull();
  });

  it('deux paquets identiques, deux dates : une ligne chacun', () => {
    let list = addScan(addScan([], yaourts.barcode, today).list, yaourts.barcode, today).list;
    list = resolveScan(list, yaourts.barcode, { product: yaourts, productId: 'p1', unitPrice: null }, today);
    list = splitEntry(list, list[0]!.id);
    expect(list.map((e) => e.count)).toEqual([1, 1]);
    expect(new Set(list.map((e) => e.id)).size).toBe(2);
    // Restées à la même date : une seule ligne à l'ajout. Dates différentes : deux produits.
    expect(mergeEntries(list)).toMatchObject([{ count: 2 }]);
    list = list.map((e, i) => (i ? e : { ...e, expiresAt: new Date(2026, 11, 9), dateTouched: true }));
    expect(mergeEntries(list)).toHaveLength(2);
  });

  it('un exemplaire scanné après la lecture d’une date a sa propre ligne', () => {
    const dated = resolveScan(addScan([], yaourts.barcode, today).list, yaourts.barcode, { product: yaourts, productId: 'p1', unitPrice: null }, today).map((e) => ({ ...e, dateTouched: true }));
    const { list } = addScan(dated, yaourts.barcode, today);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ dateTouched: false, status: 'found', count: 1 });
  });

  it('propose la date apprise des achats précédents', () => {
    const learned = new Date(2026, 11, 10);
    const [e] = resolveScan(addScan([], yaourts.barcode, today).list, yaourts.barcode, { product: yaourts, productId: 'p1', unitPrice: null, date: { expiresAt: learned, dateType: 'DLC', from: 3 } }, today);
    expect(e).toMatchObject({ expiresAt: learned, learnedFrom: 3, dateTouched: false });
  });
});
