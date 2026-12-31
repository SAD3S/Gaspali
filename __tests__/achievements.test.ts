import { computeBadges, startOfWeek, weeklyChallenge, weeklyRegularity, type AchievementInput } from '@/domain/achievements';
import { addDays } from '@/domain/dates';
import type { Act } from '@/domain/progress';

const now = new Date(2026, 10, 25, 12); // mercredi
const monday = startOfWeek(now);
const act = (at: Date, kind: Act['kind'] = 'mange', extra: Partial<Act> = {}): Act => ({ kind, at, day: at, amount: 1, value: 2, estimated: false, rescued: false, cause: null, by: null, risk: false, category: 'laitier', ...extra });
const week = (ago: number, days = 3, kind: Act['kind'] = 'mange') => Array.from({ length: days }, (_, i) => act(addDays(monday, -7 * ago + i), kind));
const input = (extra: Partial<AchievementInput> = {}): AchievementInput => ({ acts: [], added: 0, overdue: [], meals: [], personalRecipes: 0, now, ...extra });
const badge = (i: AchievementInput, id: string) => computeBadges(i).find((b) => b.id === id)!;

describe('régularité', () => {
  it('ne démarre pas sans geste : le silence ne rapporte rien', () => {
    expect(weeklyRegularity([], now)).toMatchObject({ current: 0, started: false });
  });
  it('compte les semaines avec 3 jours de gestes, même quand on jette', () => {
    expect(weeklyRegularity([...week(2), ...week(1, 3, 'jete')], now)).toMatchObject({ current: 2, daysThisWeek: 0 });
    expect(weeklyRegularity([...week(1), ...week(0)], now)).toMatchObject({ current: 2, daysThisWeek: 3 });
  });
  it('pardonne une semaine manquée, pas deux de suite', () => {
    expect(weeklyRegularity([...week(3), ...week(1)], now)).toMatchObject({ current: 2, joker: true });
    expect(weeklyRegularity([...week(4), ...week(1)], now)).toMatchObject({ current: 1 });
  });
});

describe('défi de la semaine', () => {
  const at = (id: string, i: (d: Date) => Partial<AchievementInput>) => {
    for (let k = 0; k < 4; k++) {
      const d = addDays(now, 7 * k);
      const c = weeklyChallenge(input({ ...i(startOfWeek(d)), now: d }));
      if (c.id === id) return c;
    }
    throw new Error(id);
  };
  it('change chaque semaine et boucle sur 4 défis', () => {
    expect(new Set([0, 1, 2, 3].map((k) => weeklyChallenge(input({ now: addDays(now, 7 * k) })).id)).size).toBe(4);
  });
  it('« Un frigo à jour » n’est pas réussi avec des produits dépassés sans réponse', () => {
    const acts = (m: Date) => [0, 1, 2].map((i) => act(addDays(m, i)));
    expect(at('a-jour', (m) => ({ acts: acts(m) })).done).toBe(true);
    const blocked = at('a-jour', (m) => ({ acts: acts(m), overdue: [{ day: m, category: 'laitier', late: 1 }] }));
    expect(blocked).toMatchObject({ done: false, progressLabel: 'Il reste 1 produit à trier' });
  });
  it('compte les produits finis en parts', () => {
    expect(at('finis-10', (m) => ({ acts: Array.from({ length: 4 }, () => act(m, 'mange', { amount: 0.25 })) })).current).toBe(1);
  });
});

describe('badges', () => {
  it('« Semaine parfaite » demande de vrais produits finis et aucun oubli', () => {
    const acts = Array.from({ length: 5 }, () => act(addDays(monday, -5)));
    expect(badge(input(), 'semaine-parfaite').unlocked).toBe(false);
    expect(badge(input({ acts }), 'semaine-parfaite').unlocked).toBe(true);
    expect(badge(input({ acts, overdue: [{ day: addDays(monday, -4), category: 'laitier', late: 6 }] }), 'semaine-parfaite').unlocked).toBe(false);
  });
  it('« De justesse » ne compte que les produits vraiment sauvés', () => {
    const acts = [act(now, 'mange', { value: 40 }), act(now, 'mange', { value: 12, rescued: true })];
    expect(badge(input({ acts }), 'justesse-30').current).toBe(12);
  });
  it('« Mois exemplaire » attend un mois terminé et compte les dépassés', () => {
    const oct = Array.from({ length: 10 }, (_, i) => act(new Date(2026, 9, i + 2)));
    expect(badge(input({ acts: oct }), 'mois-exemplaire').unlocked).toBe(true);
    const overdue = Array.from({ length: 3 }, () => ({ day: new Date(2026, 9, 9), category: 'laitier', late: 40 }));
    expect(badge(input({ acts: oct, overdue }), 'mois-exemplaire').unlocked).toBe(false);
  });
  it('récompense l’honnêteté : dire pourquoi on jette', () => {
    expect(badge(input({ acts: Array.from({ length: 5 }, () => act(now, 'jete', { cause: 'oublie' })) }), 'franc').unlocked).toBe(true);
  });
});
