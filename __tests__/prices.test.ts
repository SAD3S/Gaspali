import { finishMessage, itemWorth, moneyPhrase, parsePrice, priceInput, summarizeOpenPrices } from '@/domain/prices';

describe('prix', () => {
  it('lit un prix saisi', () => {
    expect(parsePrice('3,49')).toBe(3.49);
    expect(parsePrice(' 3.5 € ')).toBe(3.5);
    expect(parsePrice('12')).toBe(12);
    expect(parsePrice('')).toBeNull();
    expect(parsePrice('abc')).toBeNull();
    expect(parsePrice('0')).toBeNull();
    expect(priceInput(3.5)).toBe('3,50');
  });

  it('résume les relevés Open Prices (médiane, hors promo, magasin le plus récent)', () => {
    const json = {
      items: [
        { price: 3.29, currency: 'EUR', date: '2026-10-01', location: { osm_name: 'Lidl' } },
        { price: 3.49, currency: 'EUR', date: '2026-11-12', location: { osm_name: 'Carrefour' } },
        { price: 2.1, currency: 'EUR', date: '2026-11-01', price_is_discounted: true },
        { price: 3.99, currency: 'EUR', date: '2026-09-20' },
        { price: 5, currency: 'CHF', date: '2026-11-20' },
        { price: 'oups' },
      ],
      total: 6,
    };
    expect(summarizeOpenPrices(json)).toEqual({ amount: 3.49, label: 'Prix relevés par la communauté · Carrefour' });
    expect(summarizeOpenPrices({ items: [] })).toBeNull();
    expect(summarizeOpenPrices(null)).toBeNull();
  });

  it('phrase les montants', () => {
    expect(moneyPhrase(4.2, false, 'sauve')).toBe('4,20 € sauvés');
    expect(moneyPhrase(5, true, 'perdu')).toBe('≈ 5,00 € perdus');
  });
});

it('valeur d’un produit et message de fin', () => {
  expect(itemWorth({ price: 3.2, category: 'viande' })).toEqual({ value: 3.2, estimated: false });
  expect(itemWorth({ price: null, category: 'viande' })).toEqual({ value: 5, estimated: true });
  expect(finishMessage('Steak haché', 'consomme', { price: 4.2, category: 'viande' })).toBe('Steak haché : consommé · 4,20 € sauvés');
  expect(finishMessage('Yaourts', 'jete', { price: null, category: 'laitier' })).toBe('Yaourts : jeté · ≈ 1,80 € perdus');
});

it('prix au kilo, au litre ou à l’unité', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { unitPriceLabel } = require('@/domain/prices');
  expect(unitPriceLabel(3.1, 2, 250, 'g')).toBe('6,20 €/kg');
  expect(unitPriceLabel(1.5, 1, 1.5, 'L')).toBe('1,00 €/L');
  expect(unitPriceLabel(2.4, 1, 20, 'cl')).toBe('12,00 €/L');
  expect(unitPriceLabel(3, 6, 1, 'pièce')).toBe('0,50 € l’unité');
  expect(unitPriceLabel(3, 1, 1, 'pièce')).toBeNull();
  expect(unitPriceLabel(null, 1, 250, 'g')).toBeNull();
});

it('total approximatif du panier', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { basketEstimate, shoppingCount } = require('@/domain/prices');
  expect(shoppingCount(5, null)).toBe(5);
  expect(shoppingCount(500, 'g')).toBe(1);
  expect(shoppingCount(null, null)).toBe(1);
  expect(shoppingCount(2, 'bouteille')).toBe(2);
  expect(
    basketEstimate([
      { unit: 1.2, source: 'paye', fallback: 2, count: 5 },
      { unit: null, source: null, fallback: 1.8, count: 1 },
      { unit: 3.49, source: 'open-prices', fallback: 2, count: 1 },
    ]),
  ).toEqual({ total: 11.29, known: 2, averaged: 1 });
});

describe('prix d’un article qui correspond à plusieurs produits', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { median, pickPrice } = require('@/domain/prices');
  const c = (productId: string, price: number | null, source: string | null) => ({ productId, name: productId, price, source, at: null });
  it('médiane', () => {
    expect(median([3.2, 5.9, 4.1])).toBe(4.1);
    expect(median([3, 5])).toBe(4);
    expect(median([])).toBeNull();
  });
  it('prix du milieu des achats, sinon des relevés, sinon rien ; un produit lié l’emporte', () => {
    const list = [c('charal', 3.2, 'paye'), c('bio', 5.9, 'paye'), c('marque', 4.1, 'paye'), c('autre', 2.5, 'open-prices')];
    expect(pickPrice(list, null)).toMatchObject({ unit: 4.1, source: 'paye' });
    expect(pickPrice(list, null).basis).toHaveLength(3);
    expect(pickPrice([c('a', 2.5, 'open-prices'), c('b', 3.5, 'open-prices')], null)).toMatchObject({ unit: 3, source: 'open-prices' });
    expect(pickPrice(list, 'bio')).toMatchObject({ unit: 5.9, source: 'lie' });
    expect(pickPrice([], null)).toMatchObject({ unit: null, source: null });
  });
});

it('prix de repli à la pièce pour les fruits et légumes comptés à l’unité', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fallbackUnitPrice } = require('@/domain/prices');
  expect(fallbackUnitPrice('fruits', 'pomme', 4, null, 2.2)).toBe(0.4); // 4 pommes ≈ 1,60 €
  expect(fallbackUnitPrice('legumes', 'poireau', 1, 'pièce', 2)).toBe(0.7);
  expect(fallbackUnitPrice('fruits', null, 3, null, 2.2)).toBe(0.45); // fruit non listé
  expect(fallbackUnitPrice('fruits', 'pomme', 1, null, 2.2)).toBe(2.2); // « pommes » sans nombre : un sachet
  expect(fallbackUnitPrice('fruits', 'pomme', 1, 'kg', 2.2)).toBe(2.2); // au poids : prix moyen d'un achat
  expect(fallbackUnitPrice('boissons', null, 5, null, 2)).toBe(2); // 5 bouteilles : prix d'un achat chacune
});
