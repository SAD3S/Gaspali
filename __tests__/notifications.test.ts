import { addDays } from '@/domain/dates';
import type { Item } from '@/domain/inventory';
import { DEFAULT_NOTIFICATION_SETTINGS, formatTime, joinNames, parseProductAction, planNotifications } from '@/domain/notifications';
import { eventValue, formatEuros, periodStats, startOfMonth } from '@/domain/stats';

const morning = new Date(2026, 10, 13, 9, 0); // vendredi 13 novembre, 9 h

function item(name: string, days: number, over: Partial<Item> = {}): Item {
  return {
    id: name, name, category: 'autre', quantity: 1, unit: 'pièce', location: 'frigo', dateType: 'DLC',
    expiresAt: addDays(morning, days), addedAt: morning, openedAt: null, status: 'en_stock', ...over,
  };
}

describe('délais par catégorie', () => {
  it('prévient 3 jours avant pour la viande, le jour même pour les yaourts', () => {
    const items = [
      item('Steak haché', 3, { category: 'viande' }),
      item('Yaourts', 1, { category: 'laitier' }),
      item('Crème', 0, { category: 'laitier' }),
    ];
    const settings = { ...DEFAULT_NOTIFICATION_SETTINGS, leadDays: { viande: 3, laitier: 0 } };
    const [first] = planNotifications(items, settings, morning);
    expect(first).toMatchObject({ title: '2 produits à consommer bientôt', body: 'Aujourd’hui : Crème. Bientôt : Steak haché (3 j).' });
    // Sans réglage : la veille, comme avant.
    expect(planNotifications(items, DEFAULT_NOTIFICATION_SETTINGS, morning)[0]!.title).toBe('2 produits à consommer d’ici demain');
  });
});

describe('planNotifications', () => {
  const items = [item('Blanc de poulet', 0), item('Crème fraîche', 1), item('Épinards frais', 3), item('Comté', 12)];

  it('une seule notification par jour, à l’heure réglée', () => {
    const plan = planNotifications(items, DEFAULT_NOTIFICATION_SETTINGS, morning);
    const days = plan.map((p) => p.id);
    expect(new Set(days).size).toBe(days.length);
    expect(plan[0]!.date).toEqual(new Date(2026, 10, 13, 18, 0));
  });

  it('résume les produits à consommer d’ici demain', () => {
    const [today] = planNotifications(items, DEFAULT_NOTIFICATION_SETTINGS, morning);
    expect(today).toMatchObject({
      id: 'digest-2026-11-13',
      title: '2 produits à consommer d’ici demain',
      body: 'Aujourd’hui : Blanc de poulet. Demain : Crème fraîche.',
      itemIds: ['Blanc de poulet', 'Crème fraîche'],
    });
  });

  it('prévoit les jours suivants d’après les dates', () => {
    const plan = planNotifications(items, DEFAULT_NOTIFICATION_SETTINGS, morning);
    // 14 : crème (J), poulet dépassé ; 15 : épinards (demain) ; 16 : épinards (J) ; 17 et 19 : rappels des dépassés
    expect(plan.map((p) => p.id)).toEqual(['digest-2026-11-13', 'digest-2026-11-14', 'digest-2026-11-15', 'digest-2026-11-16', 'digest-2026-11-17', 'digest-2026-11-19']);
    expect(plan[1]!.body).toContain('Date passée : Blanc de poulet');
    expect(plan[2]!.title).toBe('1 produit à consommer d’ici demain');
  });

  it('pas de notification aujourd’hui si l’heure est passée', () => {
    const evening = new Date(2026, 10, 13, 19, 0);
    expect(planNotifications(items, DEFAULT_NOTIFICATION_SETTINGS, evening)[0]!.id).toBe('digest-2026-11-14');
  });

  it('signale un produit dépassé comme à écarter, jamais comme à consommer ; ignore le reste', () => {
    const plan = planNotifications(
      [item('Vieux yaourt', -2), item('Mangé', 0, { status: 'consomme' }), item('Pâtes', 200)],
      DEFAULT_NOTIFICATION_SETTINGS,
      morning,
    );
    // Dépassé depuis 2 jours : rappels à J+3 et J+7.
    expect(plan.map((p) => p.id)).toEqual(['digest-2026-11-14', 'digest-2026-11-18']);
    expect(plan[0]).toMatchObject({ title: '1 produit à vérifier ou à écarter', itemId: 'Vieux yaourt', actions: 'a_ecarter' });
    expect(plan.every((p) => !p.title.includes('à consommer'))).toBe(true);
  });

  it('veille de DLC seule (rappel quotidien désactivé)', () => {
    const plan = planNotifications(
      [item('Crème fraîche', 1), item('Biscuits', 1, { dateType: 'DDM' }), item('Poulet', 0)],
      { ...DEFAULT_NOTIFICATION_SETTINGS, dailyEnabled: false },
      morning,
      1,
    );
    expect(plan).toEqual([expect.objectContaining({ title: 'DLC demain', body: 'Crème fraîche : à consommer au plus tard demain.' })]);
  });

  it('rien si tout est désactivé', () => {
    expect(planNotifications(items, { ...DEFAULT_NOTIFICATION_SETTINGS, dailyEnabled: false, dlcEveEnabled: false }, morning)).toEqual([]);
  });

  it('formate les listes et l’heure', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A et B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B et C');
    expect(joinNames(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C et 2 autres');
    expect(formatTime(8, 5)).toBe('08:05');
  });
});

describe('statistiques du mois', () => {
  const now = new Date(2026, 10, 24);
  const ev = (type: string, day: number, value: number | null = null, category = 'laitier') => ({
    type, category, value, createdAt: new Date(2026, 10, day),
  });

  it('calcule la part sauvée et le montant jeté', () => {
    const s = periodStats(
      [ev('consomme', 2), ev('consomme', 5), ev('consomme', 9), ev('jete', 10, 1.4), ev('ajout', 1), ev('partiel', 3)],
      startOfMonth(now),
    );
    expect(s).toEqual({ consumed: 3, discarded: 1, savedPct: 75, wastedValue: 1.4, wastedEstimated: false });
  });

  it('estime la valeur quand le prix est inconnu', () => {
    expect(eventValue({ value: null, category: 'viande' })).toBe(5);
    expect(eventValue({ value: null, category: 'inconnue' })).toBe(2.5);
    const s = periodStats([ev('jete', 4, null, 'viande')], startOfMonth(now));
    expect(s).toMatchObject({ wastedValue: 5, wastedEstimated: true, savedPct: 0 });
  });

  it('ignore le mois précédent et les événements annulés', () => {
    const s = periodStats(
      [{ ...ev('jete', 1), createdAt: new Date(2026, 9, 30) }, { ...ev('consomme', 3), deletedAt: new Date() }],
      startOfMonth(now),
    );
    expect(s.savedPct).toBeNull();
  });

  it('formate les euros', () => {
    expect(formatEuros(4.8)).toBe('4,80 €');
  });
});

describe('idée de recette dans le rappel', () => {
  it('ajoute l’idée du jour au texte', () => {
    const [first] = planNotifications([item('Crème fraîche', 0)], DEFAULT_NOTIFICATION_SETTINGS, morning, 1, () => 'Gratin poulet-épinards');
    expect(first!.body).toBe('Aujourd’hui : Crème fraîche. Idée : Gratin poulet-épinards.');
  });
});

describe('boutons des notifications', () => {
  it('une notification d’un seul produit porte son identifiant (boutons Consommé / Jeté / +2 jours)', () => {
    const [first] = planNotifications([item('Blanc de poulet', 0), item('Comté', 12)], DEFAULT_NOTIFICATION_SETTINGS, morning);
    expect(first).toMatchObject({ itemIds: ['Blanc de poulet'], itemId: 'Blanc de poulet' });
  });
  it('pas de boutons quand plusieurs produits sont regroupés', () => {
    const [first] = planNotifications([item('Blanc de poulet', 0), item('Crème fraîche', 1)], DEFAULT_NOTIFICATION_SETTINGS, morning);
    expect(first!.itemIds).toHaveLength(2);
    expect(first!.itemId).toBeUndefined();
  });
  it('reconnaît les boutons', () => {
    expect(parseProductAction('consomme')).toBe('consomme');
    expect(parseProductAction('congeler')).toBe('congeler');
    // Repousser une date limite n'est plus possible depuis une notification.
    expect(parseProductAction('plus2')).toBeNull();
    expect(parseProductAction('expo.modules.notifications.actions.DEFAULT')).toBeNull();
  });
});
