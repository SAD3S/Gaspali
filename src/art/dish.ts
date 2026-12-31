import { leaf, oval, pt, type Shape } from './shapes';

/** Forme d'un ingrédient coupé. */
export type Cut = 'rondelle' | 'feuille' | 'morceau' | 'grain';

const mix = (hex: string, other: string, k: number): string =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(other.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
const shade = (c: string) => mix(c, '#3A1E10', 0.24);
const tint = (c: string) => mix(c, '#FFFFFF', 0.38);

function piece(cut: Cut, x: number, y: number, a: number, c: string, k = 1): Shape[] {
  if (cut === 'feuille') return leaf(x - Math.cos(a) * 9 * k, y - Math.sin(a) * 9 * k, a, 18 * k, c, shade(c), 0.32);
  if (cut === 'grain') return [{ d: oval(x, y, 2.6 * k), c }, { d: oval(x + 0.8 * k, y + 0.8 * k, 1.5 * k), c: shade(c) }];
  if (cut === 'rondelle') return [{ d: oval(x + 0.7, y + 0.9, 7.4 * k), c: shade(c) }, { d: oval(x, y, 7 * k), c }, { d: oval(x - 0.4, y - 0.4, 4.6 * k), c: tint(c) }, { d: oval(x - 0.4, y - 0.4, 1.7 * k), c }];
  const p = (u: number, v: number) => pt(x + (Math.cos(a) * u - Math.sin(a) * v) * k, y + (Math.sin(a) * u + Math.cos(a) * v) * k);
  const top = `M${p(-7, -3.5)}Q${p(-6, -6)} ${p(-1, -5.6)}L${p(4.5, -5)}Q${p(7.5, -4)} ${p(7, 0)}L${p(6, 3.8)}Q${p(5, 6)} ${p(0, 5.4)}L${p(-5, 5)}Q${p(-8, 3.5)} ${p(-7, -3.5)}Z`;
  const moved = piece2(x + 0.9, y + 1.8, a, k);
  return [{ d: moved, c: shade(c) }, { d: top, c }, { d: `M${p(-4.4, -2.4)}L${p(1.6, -2)}`, c: tint(c), w: 1.5 * k }];
}
function piece2(x: number, y: number, a: number, k: number): string {
  const p = (u: number, v: number) => pt(x + (Math.cos(a) * u - Math.sin(a) * v) * k, y + (Math.sin(a) * u + Math.cos(a) * v) * k);
  return `M${p(-7, -3.5)}Q${p(-6, -6)} ${p(-1, -5.6)}L${p(4.5, -5)}Q${p(7.5, -4)} ${p(7, 0)}L${p(6, 3.8)}Q${p(5, 6)} ${p(0, 5.4)}L${p(-5, 5)}Q${p(-8, 3.5)} ${p(-7, -3.5)}Z`;
}

export interface Dish {
  kind: 'assiette' | 'soupe' | 'gateau';
  tones: { color: string; cut: Cut }[];
  /** Couleur moyenne : la soupe, la pâte du gâteau. */
  base: string;
  seed: number;
}

/** Assiette vue du dessus (viewBox 100×100). */
export function dishShapes({ kind, tones, base, seed }: Dish): Shape[] {
  const out: Shape[] = [
    { d: oval(51.5, 53, 42), c: '#00000022' },
    { d: oval(50, 50, 42), c: '#E4DACA' },
    { d: oval(49.2, 49.2, 41), c: '#FBF6EC' },
    { d: oval(50, 50, 33), c: '#E8DECE' },
    { d: oval(50.7, 50.7, 32), c: '#F4EDE0' },
  ];
  const turn = (seed % 63) / 10;
  if (kind === 'soupe') {
    out.push({ d: oval(50, 50, 32), c: shade(base) }, { d: oval(50.8, 51, 30.6), c: base });
    out.push({ d: 'M30 50C34 38 48 34 58 40C66 45 62 56 53 56C46 56 45 49 50 48', c: '#FFF8EA', w: 2.8 });
    [0, 1, 2].forEach((i) => out.push(...leaf(63 + i * 2, 63 - i * 1.5, turn + i * 2.1, 11, '#5EA83E', '#43872B', 0.34)));
    tones.slice(0, 3).forEach((t, i) => out.push(...piece(t.cut === 'feuille' ? 'grain' : t.cut, 36 + i * 9, 67 + (i % 2) * 4, turn + i, t.color, 0.62)));
    return out;
  }
  if (kind === 'gateau') {
    const crust = mix(base, '#C98A4B', 0.55);
    out.push({ d: oval(51, 52.5, 28), c: shade(crust) }, { d: oval(50, 50, 28), c: crust }, { d: oval(50, 50, 24.5), c: tint(base) });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + turn;
      const t = tones[i % tones.length]!;
      out.push(...piece(t.cut === 'feuille' ? 'rondelle' : t.cut, 50 + 18 * Math.cos(a), 50 + 18 * Math.sin(a), a, t.color, 0.62));
    }
    out.push(...piece(tones[0]!.cut, 50, 50, turn, tones[0]!.color, 0.8), ...leaf(52, 47, -0.7, 9, '#5EA83E', '#43872B', 0.34));
    return out;
  }
  const grains = tones.filter((t) => t.cut === 'grain');
  const solids = tones.filter((t) => t.cut !== 'grain');
  // Riz, lentilles, semoule : un lit sous le reste.
  if (grains.length) {
    out.push({ d: 'M27 50C24 36 36 26 50 26C65 25 76 36 75 50C75 65 64 74 50 74C36 75 29 64 27 50Z', c: shade(grains[0]!.color) }, { d: 'M27 49C24 35 36 25 49.5 25C64 24 75 35 74 49C74 64 63 73 49.5 73C35.5 74 29 63 27 49Z', c: grains[0]!.color });
    for (let i = 0; i < 26; i++) {
      const r = 22 * Math.sqrt((i + 0.5) / 26);
      const c = grains[i % grains.length]!.color;
      out.push({ d: oval(50 + r * Math.cos(i * 2.4 + turn), 49 + r * Math.sin(i * 2.4 + turn), 1.5), c: i % 2 ? tint(c) : shade(c) });
    }
  }
  const count = solids.length ? (grains.length ? 8 : 14) : 0;
  const placed = Array.from({ length: count }, (_, i) => {
    // Spirale régulière, resserrée : un plat dressé au centre, sans hasard d'un affichage à l'autre.
    const a = i * 2.4 + turn;
    const r = (grains.length ? 17 : 23) * Math.sqrt((i + 0.4) / count);
    return { t: solids[i % solids.length]!, x: 50 + r * Math.cos(a), y: 49 + r * Math.sin(a), a };
  }).reverse();
  // Les feuilles dessous et autour, les morceaux ensuite.
  for (const layer of ['feuille', 'autre'] as const) {
    for (const { t, x, y, a } of placed) if ((t.cut === 'feuille') === (layer === 'feuille')) out.push(...piece(t.cut, x, y, a, t.color, 1.05));
  }
  return out;
}
