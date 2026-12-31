import { addDays } from '@/domain/dates';
import { alreadyMessage } from '@/domain/duplicates';
import type { Item } from '@/domain/inventory';
import { planNotifications, DEFAULT_NOTIFICATION_SETTINGS } from '@/domain/notifications';
import { finishMessage } from '@/domain/prices';
import { fridgeGroups, fridgeSituation, rowAction, situationMessage } from '@/domain/situation';

const today = new Date();
const item = (name: string, days: number, over: Partial<Item> = {}): Item => ({
  id: name, name, category: 'viande', quantity: 1, unit: 'pièce', location: 'frigo', dateType: 'DLC',
  expiresAt: addDays(today, days), addedAt: today, openedAt: null, status: 'en_stock', ...over,
});

describe('fridgeSituation', () => {
  it('le cas des captures : 18 produits devinés, dépassés de 22 à 26 jours', () => {
    const items = Array.from({ length: 18 }, (_, i) => item(`P${i}`, i < 15 ? -22 - (i % 5) : 20, { expiryEstimated: true }));
    const s = fridgeSituation(items, today);
    expect(s).toMatchObject({ level: 'verifier', attention: 15 });
    expect(s.toCheck).toHaveLength(15);
    expect(situationMessage(s).title).toBe('15 produits à vérifier');
  });

  it('« rien ne presse » exige zéro dépassé, zéro à finir et zéro date devinée qui compte', () => {
    expect(fridgeSituation([item('A', 20)], today).level).toBe('tranquille');
    expect(fridgeSituation([item('A', 20), item('B', 20, { expiryEstimated: true })], today).level).toBe('dates');
    expect(fridgeSituation([item('A', 20), item('B', 1)], today).level).toBe('finir');
    expect(fridgeSituation([item('A', 20), item('B', -1)], today).level).toBe('danger');
    expect(fridgeSituation([], today).level).toBe('vide');
    for (const days of [-60, -1, 0, 2]) expect(fridgeSituation([item('X', days)], today).level).not.toBe('tranquille');
  });

  it('ignore ce qui n’est plus en stock', () => {
    expect(fridgeSituation([item('A', -5, { status: 'jete' })], today).level).toBe('vide');
  });
});

describe('jamais d’incitation à manger un produit à risque', () => {
  it('« Déjà au frigo » ne dit pas de finir un produit dépassé', () => {
    const m = alreadyMessage([item('Jambon', -4)], today)!;
    expect(m).toContain('à vérifier avant d’en manger');
    expect(m).not.toContain('à finir');
  });

  it('pas de « sauvés » pour un produit mangé après sa date limite', () => {
    expect(finishMessage('Jambon', 'consomme', { ...item('Jambon', -4), price: 3 })).toBe('Jambon : noté comme mangé');
    expect(finishMessage('Jambon', 'consomme', { ...item('Jambon', 1), price: 3 })).toContain('sauvé');
  });

  it('les notifications d’un produit dépassé proposent seulement Jeté et Déjà mangé', () => {
    const now = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 9);
    const plan = planNotifications([item('Jambon', 0)], DEFAULT_NOTIFICATION_SETTINGS, now, 9);
    expect(plan.map((p) => p.actions)).toEqual(['a_finir_congelable', 'a_ecarter', 'a_ecarter', 'a_ecarter']);
    expect(plan[1]!.title).toBe('1 produit à vérifier ou à écarter');
  });
});

describe('le Frigo rangé par geste', () => {
  const groups = (items: Item[]) => Object.fromEntries(fridgeGroups(items, today).map((g) => [g.id, g.list.map((a) => a.item.name)]));

  it('met chaque produit dans un seul groupe, le plus pressé d’abord', () => {
    const items = [
      item('Poulet passé', -2),
      item('Poisson deviné', -2, { expiryEstimated: true }),
      item('Steak', 1),
      item('Crème ouverte', 8, { category: 'laitier', openedAt: addDays(today, -1) }),
      item('Gratin', 4, { category: 'restes' }),
      item('Jambon', 4),
      item('Riz', 200, { category: 'epicerie_salee' }),
    ];
    expect(groups(items)).toEqual({
      ecarter: ['Poulet passé'], verifier: ['Poisson deviné'], finir: ['Steak'],
      entames: ['Gratin', 'Crème ouverte'], semaine: ['Jambon'], tranquille: ['Riz'],
    });
    expect(fridgeGroups(items, today).map((g) => g.id)).toEqual(['ecarter', 'verifier', 'finir', 'entames', 'semaine', 'tranquille']);
  });

  it('un seul bouton par ligne, jamais « Cuisiner » ni « −1 » sur un produit à risque', () => {
    const act = (i: Item, countable = false) => {
      const g = fridgeGroups([i], today)[0]!;
      return rowAction(g.id, g.list[0]!, countable);
    };
    expect(act(item('A', -1, { quantity: 4 }), true)).toBe('jeter');
    expect(act(item('A', -1, { expiryEstimated: true, quantity: 4 }), true)).toBe('dater');
    expect(act(item('A', -1, { dateType: 'DDM', category: 'epicerie_salee' }))).toBe('verifier');
    expect(act(item('Steak', 1, { quantity: 2 }), true)).toBe('cuisiner');
    expect(act(item('Yaourt', 1, { category: 'laitier', quantity: 4 }), true)).toBe('moins_un');
    expect(act(item('Yaourt', 1, { category: 'laitier' }), true)).toBe('fini');
    expect(act(item('Riz', 200, { category: 'epicerie_salee' }))).toBeNull();
  });
});
