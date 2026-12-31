import { weeklyChallenge, type AchievementInput } from '@/domain/achievements';
import { compareAisles, fullOrder, moveAisle } from '@/domain/aisles';
import { currentClaims } from '@/domain/claims';
import { toActs } from '@/domain/progress';

const at = (d: number, h = 10) => new Date(2026, 10, d, h);

describe('je m’en occupe', () => {
  const e = (itemId: string, claim: boolean, authorId: string, d: number) => ({ itemId, detail: JSON.stringify({ claim }), authorId, createdAt: at(d) });

  it('le dernier geste compte', () => {
    const claims = currentClaims([e('poulet', false, 'moi', 3), e('poulet', true, 'moi', 2), e('creme', true, 'moi', 1), e('creme', true, 'lea', 2)]);
    expect([...claims]).toEqual([['creme', 'lea']]);
  });

  it('ne compte pas comme un geste dans les progrès', () => {
    expect(toActs([{ type: 'modif', category: 'viande', value: null, createdAt: at(2), detail: '{"claim":true}' }])).toEqual([]);
  });
});

describe('ordre du magasin', () => {
  it('frais d’abord, surgelés en dernier, puis l’ordre choisi', () => {
    expect(['Surgelés', 'Épicerie', 'Fruits et légumes'].sort(compareAisles([]))).toEqual(['Fruits et légumes', 'Épicerie', 'Surgelés']);
    const mine = moveAisle([], 'Boulangerie', -1);
    expect(mine.slice(0, 2)).toEqual(['Boulangerie', 'Fruits et légumes']);
    expect(['Fruits et légumes', 'Boulangerie'].sort(compareAisles(mine))[0]).toBe('Boulangerie');
    expect(moveAisle(mine, 'Boulangerie', -1)).toEqual(mine);
  });
  it('complète un ordre ancien sans perdre de rayon', () => {
    expect(new Set(fullOrder(['Boissons', 'Boissons', 'inconnu']))).toEqual(new Set(fullOrder([])));
  });
});

describe('défi du foyer', () => {
  it('additionne les gestes de chacun et dit qui a fait quoi', () => {
    // Semaine dont le défi est « Finis 10 produits ».
    const input = (monday: Date): AchievementInput => ({
      acts: toActs(['moi', 'moi', 'lea'].map((authorId) => ({ type: 'consomme', category: 'laitier', value: 1, createdAt: monday, authorId, detail: '{"f":1,"left":3,"sure":true}' }))),
      added: 3, overdue: [], meals: [], personalRecipes: 0, now: monday,
    });
    const week = [2, 9, 16, 23].map((d) => weeklyChallenge(input(at(d)))).find((c) => c.id === 'finis-10')!;
    expect(week).toMatchObject({ current: 3, by: { moi: 2, lea: 1 } });
  });
});
