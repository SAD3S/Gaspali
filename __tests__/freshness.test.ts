import { addDays } from '@/domain/dates';
import { assess, freshnessAdvice, isUnsafe, needsDate, urgencyRank, type FreshnessInput } from '@/domain/freshness';

const today = new Date(2026, 10, 13, 10);
const make = (days: number, over: Partial<FreshnessInput> = {}): FreshnessInput => ({
  expiresAt: addDays(today, days), dateType: 'DLC', category: 'laitier', location: 'frigo', ...over,
});

describe('assess', () => {
  it.each([
    [0, 'urgent', 'Aujourd’hui'],
    [1, 'urgent', 'Demain'],
    [2, 'urgent', 'Dans 2 j'],
    [3, 'bientot', 'Dans 3 j'],
    [5, 'bientot', 'Dans 5 j'],
    [6, 'frais', 'Dans 6 j'],
    [12, 'frais', 'Dans 12 j'],
  ])('J+%i en DLC → %s (%s)', (d, state, label) => {
    for (const dateType of ['DLC', 'DDM'] as const) {
      expect(assess(make(d, { dateType }), today)).toMatchObject({ state, label, usableInRecipes: true, reason: null });
    }
  });

  it('DLC confirmée dépassée : périmé, jamais en recette', () => {
    expect(assess(make(-1), today)).toMatchObject({ state: 'perime', label: 'Hier', usableInRecipes: false, reason: 'dlc' });
    expect(assess(make(-2), today).label).toBe('Il y a 2 j');
  });

  it('DLC devinée dépassée : ni « périmé » (inventé) ni utilisable', () => {
    expect(assess(make(-26, { expiryEstimated: true }), today)).toMatchObject({
      state: 'a_verifier', label: 'À vérifier', usableInRecipes: false, reason: 'dlc_estimee', estimated: true,
    });
  });

  it('DDM dépassée : à vérifier, utilisable', () => {
    expect(assess(make(-10, { dateType: 'DDM', category: 'epicerie_salee' }), today)).toMatchObject({ state: 'a_verifier', usableInRecipes: true, reason: 'ddm' });
  });

  it('ouvert depuis trop longtemps : jamais « souvent encore bon », même en DDM', () => {
    const juice = make(-2, { dateType: 'DDM', category: 'boissons', openedAt: addDays(today, -6) });
    const f = assess(juice, today);
    expect(f).toMatchObject({ state: 'a_verifier', label: 'Ouvert 6 j', usableInRecipes: false, reason: 'ouvert' });
    expect(freshnessAdvice(juice, f)).not.toContain('encore bon');
    // Un paquet de pâtes ouvert n'est pas un risque.
    expect(assess(make(-2, { dateType: 'DDM', category: 'epicerie_salee', openedAt: addDays(today, -200) }), today).reason).toBe('ddm');
  });

  it('produit non reconnu : « Sans date », pas une fausse date limite', () => {
    const unknown = { category: 'autre', expiryEstimated: true };
    expect(assess(make(3, unknown), today)).toMatchObject({ state: 'a_verifier', label: 'Sans date', reason: 'inconnue' });
    expect(assess(make(-22, unknown), today)).toMatchObject({ state: 'a_verifier', usableInRecipes: false, reason: 'inconnue' });
    // Date donnée par la personne : elle fait foi.
    expect(assess(make(-1, { category: 'autre' }), today).state).toBe('perime');
  });

  it('restes et décongelé : le délai de l’app est ferme', () => {
    expect(assess(make(-1, { category: 'restes', expiryEstimated: true }), today).state).toBe('perime');
    expect(assess(make(-1, { thawedAt: addDays(today, -2), expiryEstimated: true }), today).state).toBe('perime');
  });

  it('signale une date devinée avec « ≈ »', () => {
    expect(assess(make(4, { expiryEstimated: true }), today).label).toBe('≈ Dans 4 j');
  });

  it('ignore l’heure de la journée', () => {
    const tonight = new Date(2026, 10, 13, 23, 59);
    expect(assess({ expiresAt: tonight, dateType: 'DLC' }, new Date(2026, 10, 13, 0, 1)).daysLeft).toBe(0);
  });

  it('n’est jamais « frais » ni « urgent » une fois la date passée', () => {
    for (const dateType of ['DLC', 'DDM'] as const)
      for (const expiryEstimated of [true, false])
        for (const category of ['viande', 'autre', 'legumes', 'boissons', 'restes'])
          for (const location of ['frigo', 'congelo', 'placard'] as const)
            for (const openedAt of [null, addDays(today, -30)]) {
              const i = make(-3, { dateType, expiryEstimated, category, location, openedAt });
              const f = assess(i, today);
              expect(['perime', 'a_verifier']).toContain(f.state);
              expect(freshnessAdvice(i, f)).toBeTruthy();
              if (dateType === 'DLC') expect(isUnsafe(f)).toBe(true);
            }
  });

  it('trie le plus risqué en premier, et parmi les dépassés le plus récent', () => {
    const sorted = [make(12), make(-3, { dateType: 'DDM' }), make(0), make(-20), make(4), make(-1)].map((i) => assess(i, today)).sort((a, b) => urgencyRank(a) - urgencyRank(b));
    expect(sorted.map((f) => f.daysLeft)).toEqual([-1, -20, -3, 0, 4, 12]);
  });
});

describe('needsDate', () => {
  it('demande une date seulement quand elle change la décision', () => {
    const e = { expiryEstimated: true };
    expect(needsDate(make(3, e))).toBe(true);
    expect(needsDate(make(3, { ...e, category: 'autre', dateType: 'DDM' }))).toBe(true);
    expect(needsDate(make(3))).toBe(false);
    expect(needsDate(make(3, { ...e, category: 'legumes', dateType: 'DDM' }))).toBe(false);
    expect(needsDate(make(200, { ...e, category: 'epicerie_salee', dateType: 'DDM' }))).toBe(false);
    expect(needsDate(make(60, { ...e, location: 'congelo' }))).toBe(false);
  });
});
