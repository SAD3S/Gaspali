import { factsFor, monthlyProgress, overdueStock, parseFacts, periodProgress, rateMissingReason, toActs, type ProgressEvent } from '@/domain/progress';

const now = new Date(2026, 10, 24, 12);
const from = new Date(2026, 10, 1);
const ev = (type: string, day: number, facts: object | null = { f: 1, left: 5, sure: true }, value: number | null = null, category = 'laitier'): ProgressEvent => ({
  type, category, value, createdAt: new Date(2026, 10, day, 12), detail: facts ? JSON.stringify(facts) : null,
});
const stock = (expires: Date, extra = {}) => ({ status: 'en_stock', category: 'laitier', expiresAt: expires, dateType: 'DLC' as const, expiryEstimated: false, location: 'frigo' as const, openedAt: null, thawedAt: null, ...extra });
const eaten = (n: number, day = 3) => Array.from({ length: n }, () => ev('consomme', day));

describe('taux de produits mangés', () => {
  it('attend 5 produits finis', () => {
    const p = periodProgress(toActs(eaten(3)), [], from);
    expect(p.rate).toBeNull();
    expect(rateMissingReason(p)).toContain('Encore 2 produits');
  });

  it('compte les parts : un yaourt sur quatre vaut un quart', () => {
    const acts = toActs([ev('partiel', 2, { f: 0.25 }), ev('partiel', 3, { f: 0.25 }), ev('jete', 4, { f: 0.5 })]);
    expect(periodProgress(acts, [], from)).toMatchObject({ eaten: 0.5, wasted: 0.5 });
  });

  it('compte comme perdu un produit dépassé laissé plus de 3 jours sans réponse', () => {
    const overdue = overdueStock([stock(new Date(2026, 10, 10)), stock(new Date(2026, 10, 23))] as never, now);
    expect(overdue.map((o) => o.late)).toEqual([14, 1]);
    // 9 mangés, 1 oublié depuis 14 jours ; celui d'hier a encore un délai.
    expect(periodProgress(toActs(eaten(9)), overdue, from).rate).toBe(90);
  });

  it('se tait quand trop de produits restent à trier', () => {
    const overdue = overdueStock(Array.from({ length: 5 }, () => stock(new Date(2026, 10, 10))) as never, now);
    const p = periodProgress(toActs(eaten(6)), overdue, from);
    expect(p.rate).toBeNull();
    expect(rateMissingReason(p)).toContain('trie-les');
  });

  it('dire « jeté » ne coûte jamais plus que se taire', () => {
    const silent = periodProgress(toActs(eaten(9)), overdueStock([stock(new Date(2026, 10, 10))] as never, now), from).rate!;
    const honest = periodProgress(toActs([...eaten(9), ev('jete', 24, { f: 1, left: -14, sure: true, risk: true })]), [], from).rate!;
    expect(honest).toBeGreaterThanOrEqual(silent);
  });
});

describe('sauvés de justesse', () => {
  it('demande une date connue, proche et non dépassée', () => {
    const acts = toActs([
      ev('consomme', 5, { f: 1, left: 1, sure: true }, 3),
      ev('consomme', 5, { f: 1, left: 1, sure: false }, 3),
      ev('consomme', 5, { f: 1, left: 6, sure: true }, 3),
      ev('consomme', 5, { f: 1, left: -1, sure: true, risk: true }, 3),
      ev('modif', 5, { f: 1, left: 0, sure: true, frozen: true }, 4),
      ev('consomme', 5, null, 3),
    ]);
    expect(periodProgress(acts, [], from)).toMatchObject({ rescued: 2, rescuedValue: 7, rescuedEstimated: false, eaten: 5 });
  });
});

describe('pertes', () => {
  it('sont comptées au mois de la date dépassée, avec leurs causes', () => {
    const acts = toActs([ev('jete', 5, { f: 1, left: -10, sure: true, cause: 'oublie' }, 2, 'viande'), ev('jete', 6, { f: 1, left: 3 })]);
    const [oct, nov] = monthlyProgress(acts, [], 2, now);
    expect(oct).toMatchObject({ wasted: 1, wastedValue: 2, causes: [{ cause: 'oublie', count: 1 }] });
    expect(nov).toMatchObject({ wasted: 1, unexplained: 1, wastedEstimated: true });
  });
});

describe('historique', () => {
  it('ignore les événements annulés, garde les anciens et lit un détail illisible', () => {
    expect(toActs([{ ...ev('jete', 2), deletedAt: now }])).toEqual([]);
    expect(toActs([ev('consomme', 2, null)])[0]).toMatchObject({ amount: 1, rescued: false });
    expect(toActs([ev('partiel', 2, null)])[0]).toMatchObject({ amount: 0 });
    expect(parseFacts('{cassé')).toEqual({});
  });

  it('note l’état du produit au moment de l’action', () => {
    expect(factsFor(stock(new Date(2026, 10, 25)) as never, 0.3333333, now)).toEqual({ f: 0.333, left: 1, sure: true, risk: false });
    expect(factsFor(stock(new Date(2026, 10, 20)) as never, 1, now)).toMatchObject({ left: -4, risk: true });
  });
});
