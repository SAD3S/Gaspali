import { boxCode, boxContents, boxOf, parseBoxCode } from '@/domain/boxes';
import { toActs } from '@/domain/progress';

const e = (itemId: string, box: number | null, minute: number) => ({ itemId, detail: JSON.stringify({ box }), createdAt: new Date(2026, 11, 1, 12, minute) });

describe('boîtes à restes', () => {
  it('lit ses propres étiquettes et rien d’autre', () => {
    expect(parseBoxCode(boxCode(12))).toBe(12);
    for (const raw of ['3260000000012', 'https://exemple.fr/boite/3', 'gaspalli://boite/0', 'gaspalli://boite/100', 'gaspalli://rejoindre/12']) expect(parseBoxCode(raw)).toBeNull();
  });

  it('une boîte se vide quand le produit est fini, et resservira', () => {
    const events = [e('soupe', 1, 1), e('curry', 1, 5)];
    expect([...boxContents(events, new Set(['curry']))]).toEqual([[1, 'curry']]);
    expect(boxContents(events, new Set()).size).toBe(0);
    // Ancien contenu encore en stock : le dernier rangé l'emporte.
    expect(boxContents(events, new Set(['soupe', 'curry'])).get(1)).toBe('curry');
  });

  it('changer de boîte ou en sortir libère l’ancienne', () => {
    expect([...boxContents([e('soupe', 1, 1), e('soupe', 2, 2)], new Set(['soupe']))]).toEqual([[2, 'soupe']]);
    expect(boxContents([e('soupe', 1, 1), e('soupe', null, 2)], new Set(['soupe'])).size).toBe(0);
    // Sorti d'une boîte reprise entre-temps : on ne touche pas au nouveau contenu.
    expect([...boxContents([e('soupe', 1, 1), e('curry', 1, 2), e('soupe', null, 3)], new Set(['soupe', 'curry']))]).toEqual([[1, 'curry']]);
  });

  it('n’est pas un geste compté dans les progrès', () => {
    expect(boxOf('{"f":1}')).toBeUndefined();
    expect(toActs([{ type: 'modif', category: 'restes', value: null, createdAt: new Date(), detail: '{"box":3}' }])).toEqual([]);
  });
});
