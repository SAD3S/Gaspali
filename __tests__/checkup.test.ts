import { checkupDue, doubtfulItems, doubtText, usualDays, type CheckupEvent } from '@/domain/checkup';
import type { Item } from '@/domain/inventory';
import { toActs } from '@/domain/progress';

const now = new Date(2026, 10, 25, 12);
const day = (n: number) => new Date(2026, 10, 25 + n, 10);
const item = (id: string, name: string, added: number, over: Partial<Item> = {}): Item =>
  ({ id, name, category: 'laitier', quantity: 1, unit: 'pièce', location: 'frigo', dateType: 'DLC', expiresAt: day(10), expiryEstimated: false, addedAt: day(added), openedAt: null, status: 'en_stock', ...over }) as Item;
const bought = (itemId: string, name: string, from: number, to: number, detail: string | null = null): CheckupEvent[] => [
  { itemId, type: 'ajout', productName: name, createdAt: day(from), detail: null },
  { itemId, type: 'consomme', productName: name, createdAt: day(to), detail },
];
const history = [...bought('a', 'Yaourts', -60, -54), ...bought('b', 'yaourts', -40, -34), ...bought('c', 'Yaourts', -30, -25)];

describe('le point du frigo', () => {
  it('apprend la durée habituelle à partir de deux achats finis', () => {
    expect(usualDays(history).get('yaourts')).toBe(6);
    expect(usualDays(bought('a', 'Lait', -20, -15)).size).toBe(0);
    // Noté après coup : le jour réel est inconnu.
    expect(usualDays([...bought('a', 'Lait', -20, -2, '{"late":true}'), ...bought('b', 'Lait', -40, -35)]).size).toBe(0);
  });

  it('doute quand l’habitude est dépassée, pas avant', () => {
    expect(doubtfulItems([item('x', 'Yaourts', -9)], history, now)).toMatchObject([{ doubt: { why: 'habitude', days: 6 } }]);
    expect(doubtfulItems([item('x', 'Yaourts', -7)], history, now)).toEqual([]);
  });

  it('doute d’un produit ouvert ou oublié, selon l’endroit', () => {
    const list = [
      item('o', 'Crème', -8, { openedAt: day(-7), category: 'fromage', dateType: 'DDM' }),
      item('f', 'Beurre', -12),
      item('r', 'Riz', -30, { location: 'placard', category: 'epicerie_salee' }),
      item('n', 'Jambon', -3),
    ];
    expect(doubtfulItems(list, [], now).map((d) => [d.item.id, d.doubt.why])).toEqual([['o', 'ouvert'], ['f', 'ancien']]);
  });

  it('laisse au tri ce qui est dépassé, et tranquille ce qui vient d’être confirmé', () => {
    expect(doubtfulItems([item('p', 'Yaourts', -20, { expiresAt: day(-2) })], history, now)).toEqual([]);
    const seen: CheckupEvent = { itemId: 'x', type: 'modif', productName: 'Yaourts', createdAt: day(-2), detail: '{"seen":true}' };
    expect(doubtfulItems([item('x', 'Yaourts', -9)], [...history, seen], now)).toEqual([]);
  });

  it('se propose une fois par semaine au plus, et pas pour un seul produit', () => {
    expect(checkupDue(1, null, now)).toBe(false);
    expect(checkupDue(3, null, now)).toBe(true);
    expect(checkupDue(3, '2026-11-20', now)).toBe(false);
    expect(checkupDue(3, '2026-11-18', now)).toBe(true);
  });

  it('dit pourquoi, et ne compte pas comme sauvé un produit noté après coup', () => {
    expect(doubtText({ why: 'habitude', days: 6 })).toBe('D’habitude, tu finis ça en 6 jours.');
    const act = (detail: string) => toActs([{ type: 'consomme', category: 'laitier', value: null, createdAt: now, detail }])[0]!;
    expect(act('{"f":1,"left":1,"sure":true}').rescued).toBe(true);
    expect(act('{"f":1,"left":1,"sure":true,"late":true}').rescued).toBe(false);
  });
});
