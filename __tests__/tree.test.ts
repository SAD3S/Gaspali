import { weeklyRegularity } from '@/domain/achievements';
import { monthlyProgress, toActs } from '@/domain/progress';
import { treeOf } from '@/domain/tree';

const now = new Date(2026, 10, 25, 12); // mercredi
const eat = (day: number, facts: object) => ({ type: 'consomme', category: 'laitier', value: 1, createdAt: new Date(2026, 10, day, 10), detail: JSON.stringify({ f: 1, sure: true, ...facts }) });

describe('le pommier du mois', () => {
  it('pousse par étapes et dit ce qui manque', () => {
    expect(treeOf(0, 0)).toMatchObject({ stage: 0, progress: 0, next: { name: 'une pousse', missing: 1 } });
    expect(treeOf(4.5, 3)).toMatchObject({ stage: 1, apples: 0, next: { missing: 1 } });
    expect(treeOf(8, 3)).toMatchObject({ stage: 2, apples: 3 });
    expect(treeOf(24, 18)).toMatchObject({ stage: 4, apples: 18, next: { name: 'un pommier majestueux', missing: 12 } });
    expect(treeOf(40, 30)).toMatchObject({ stage: 5, leaves: 40, apples: 27, progress: 1, next: null });
  });

  it('un produit à risque mangé ne fait jamais pousser l’arbre, et jeter ne le rétrécit pas', () => {
    const acts = toActs([eat(20, { left: 1 }), eat(21, { left: -3, risk: true }), { ...eat(22, { left: 4 }), type: 'jete' }]);
    const m = monthlyProgress(acts, [], 1, now)[0]!;
    expect(m).toMatchObject({ eaten: 2, grown: 1, rescued: 1 });
  });
});

it('les jours de la semaine où un geste a été noté', () => {
  expect(weeklyRegularity(toActs([eat(23, { left: 3 }), eat(25, { left: 3 }), eat(18, { left: 3 })]), now).week).toEqual([true, false, true, false, false, false, false]);
});
