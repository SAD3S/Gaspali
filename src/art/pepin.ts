import { leaf, oval, type Shape } from './shapes';

export type PepinMood = 'sourire' | 'joie' | 'clin' | 'oups';

/** Mêmes couleurs sur les deux thèmes : Pépin est un personnage, pas une icône. */
const C = { body: '#8ADBAE', shade: '#62C08D', light: '#C4F1D7', dip: '#3E9D6B', stalk: '#7B5438', leaf: '#2F9A62', leafDark: '#1D7A4A', ink: '#12382A', tongue: '#E9705F' };

const line = (d: string, c: string, w: number): Shape => ({ d, c, w });

const FACES: Record<PepinMood, Shape[]> = {
  sourire: [{ d: oval(48.5, 66, 3.3, 4.3), c: C.ink }, { d: oval(70.5, 66, 3.3, 4.3), c: C.ink }, line('M54 75.5Q59.5 80.5 65 75.5', C.ink, 2.6)],
  joie: [line('M44.5 67Q48.5 61.5 52.5 67', C.ink, 2.8), line('M66.5 67Q70.5 61.5 74.5 67', C.ink, 2.8), { d: 'M51.5 74C56 75.5 63 75.5 67.5 74C67 82 63.5 85.5 59.5 85.5C55.5 85.5 52 82 51.5 74Z', c: C.ink }, { d: 'M54.5 82.5C57 79.8 62 79.8 64.5 82.5C63 84.6 61.3 85.5 59.5 85.5C57.7 85.5 56 84.6 54.5 82.5Z', c: C.tongue }],
  clin: [{ d: oval(48.5, 66, 3.3, 4.3), c: C.ink }, line('M66.5 67.5Q70.5 63 74.5 67.5', C.ink, 2.8), line('M54 75.5Q60.5 81.5 66 74.5', C.ink, 2.6)],
  oups: [{ d: oval(48.5, 67, 3.3, 4.3), c: C.ink }, { d: oval(70.5, 67, 3.3, 4.3), c: C.ink }, line('M44 59.5Q47 56.5 51 57', C.ink, 2.2), line('M75 59.5Q72 56.5 68 57', C.ink, 2.2), { d: oval(59.5, 79, 3, 3.6), c: C.ink }],
};

/** Cadrage serré : Pépin remplit sa place. */
export const PEPIN_VIEW = '8 8 104 112';

/** Pépin : une pomme en papier découpé, avec sa ficelle qui boucle (viewBox 120×120). */
export function pepinShapes(mood: PepinMood, thread: string): Shape[] {
  return [
    line('M59 96C57 107 49 114 41 110C35 106 41 98 47 104C51 108 45 116 32 116', thread, 2.4),
    { d: 'M60 41C50 33 34 33 27 48C20 63 27 86 41 96C48 101 55 98 60 96C66 98 73 101 80 95C93 85 100 63 93 48C86 34 70 34 60 41Z', c: C.body },
    { d: 'M84.7 39C88 41 91 44 93 48C100 63 93 85 80 95C73 101 66 98 60 96C81 90 92 66 84.7 39Z', c: C.shade },
    line('M36 50C33 54.5 32 59 32.5 64', C.light, 4.2),
    { d: 'M47 38.5C52 37.5 56.5 38.5 60 41C63.5 38.5 68 37.2 73 37.8C70 43 65 45.5 60 45.5C54.5 45.5 50 43 47 38.5Z', c: C.dip },
    { d: 'M57.8 43C57.5 35 59.5 26 64.5 18.5L69 20.5C64.5 28 62.5 35 62.6 43C61 44 59.3 44 57.8 43Z', c: C.stalk },
    ...leaf(63, 31, -0.42, 34, C.leaf, C.leafDark, 0.3),
    ...FACES[mood],
  ];
}
