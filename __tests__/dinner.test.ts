import { currentDinner, isDinnerEvent, menuDetail, nextSlot, pickDetail, tieBreak, type DinnerEvent, type MenuDetail } from '@/domain/dinner';
import { toActs } from '@/domain/progress';

const menu: MenuDetail = { date: '2026-11-25', slot: 'soir', ids: ['a', 'b', 'c'], servings: 2 };
const at = (min: number) => new Date(2026, 10, 25, 17, min);
const proposed = (id: string, min: number, over: Partial<MenuDetail> = {}, by = 'q'): DinnerEvent => ({ id, detail: menuDetail({ ...menu, ...over }), authorId: by, createdAt: at(min) });
let n = 0;
const pick = (who: string | null, min: number, recipe: string, yes: boolean, on = 'm1'): DinnerEvent => ({ id: `p${n++}`, detail: pickDetail(on, recipe, yes), authorId: who, createdAt: at(min) });
const read = (events: DinnerEvent[], members = ['q', 'l']) => currentDinner(events, '2026-11-25', 'soir', members);

describe('on mange quoi ?', () => {
  it('décide dès qu’un plat dit aux deux, et retient qui a fait l’accord', () => {
    const events = [proposed('m1', 0), pick('q', 1, 'a', true), pick('q', 2, 'b', true)];
    expect(read(events)).toMatchObject({ chosen: null, stuck: false });
    expect(read([...events, pick('l', 3, 'a', false), pick('l', 4, 'b', true)])).toMatchObject({ chosen: 'b', decidedBy: 'l' });
  });

  it('donne le même résultat quel que soit l’ordre de réception', () => {
    const events = [proposed('m1', 0), proposed('m2', 0, { ids: ['x', 'y', 'z'] }, 'l'), pick('q', 1, 'c', true), pick('l', 2, 'c', true), pick('q', 3, 'a', true), pick('l', 4, 'a', true)];
    const one = read(events);
    expect(read([...events].reverse())).toEqual(one);
    // Deux propositions en même temps : la première seulement ; un accord ne change plus.
    expect(one).toMatchObject({ id: 'm1', chosen: 'c', decidedBy: 'l' });
  });

  it('permet de changer d’avis avant l’accord', () => {
    const events = [proposed('m1', 0), pick('q', 1, 'a', true), pick('q', 2, 'a', false), pick('l', 3, 'a', true)];
    expect(read(events)?.chosen).toBeNull();
  });

  it('un oui suffit pour avoir répondu, sauf si l’autre aime un plat pas encore noté', () => {
    const events = [proposed('m1', 0), pick('q', 1, 'c', true)];
    expect([...read(events)!.answered]).toEqual(['q']);
    const both = [...events, pick('l', 2, 'a', true)];
    expect(read(both)).toMatchObject({ stuck: false, answered: new Set() });
    expect(read([...both, pick('l', 3, 'c', false), pick('q', 4, 'a', false)])?.stuck).toBe(true);
    expect(read([...both, pick('l', 3, 'c', true)])?.chosen).toBe('c');
  });

  it('sans accord : nouvelles idées, ou Pépin tranche', () => {
    const events = [
      proposed('m1', 0),
      pick('q', 1, 'a', false), pick('q', 1, 'b', false), pick('q', 1, 'c', true),
      pick('l', 2, 'a', false), pick('l', 2, 'b', false), pick('l', 2, 'c', false),
    ];
    const d = read(events)!;
    expect(d.stuck).toBe(true);
    expect(tieBreak(d)).toBe('c');
    expect(read([...events, proposed('m2', 3, { ids: ['x'], after: 'm1' })])).toMatchObject({ id: 'm2', chosen: null });
    expect(read([...events, proposed('m2', 3, { ids: ['c'], after: 'm1', decided: true }, 'l')])).toMatchObject({ chosen: 'c', decidedBy: 'l' });
  });

  it('marche seul, avec ou sans compte', () => {
    expect(read([proposed('m1', 0), pick(null, 1, 'b', true)], [])).toMatchObject({ chosen: 'b', decidedBy: 'moi' });
    expect(read([proposed('m1', 0), pick('q', 1, 'b', true)], ['q'])).toMatchObject({ chosen: 'b', decidedBy: 'q' });
  });

  it('demande plus de la moitié d’un foyer plus grand', () => {
    const two = [proposed('m1', 0), pick('q', 1, 'a', true), pick('l', 2, 'a', true)];
    expect(read(two, ['q', 'l', 'z'])?.chosen).toBe('a');
    expect(read(two, ['q', 'l', 'z', 'w'])?.chosen).toBeNull();
  });

  it('ignore un autre repas et des données abîmées, et ne compte pas comme un geste', () => {
    expect(read([proposed('m1', 0, { slot: 'midi' }), { ...proposed('m2', 0), detail: '{"menu"oups' }])).toBeNull();
    expect(isDinnerEvent('{"claim":true}')).toBe(false);
    expect(toActs([{ type: 'modif', category: 'autre', value: null, createdAt: at(0), detail: menuDetail(menu) }])).toEqual([]);
    expect(nextSlot(new Date(2026, 10, 25, 14))).toBe('midi');
    expect(nextSlot(new Date(2026, 10, 25, 15))).toBe('soir');
  });
});
