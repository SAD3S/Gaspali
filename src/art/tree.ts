import { leaf, pt, type Shape } from './shapes';

type P = [number, number];
/** Branche : courbe de Bézier, épaisseur à la base, puis nombre de feuilles qu'elle peut porter. */
type Branch = { b: [P, P, P, P]; w: number; leaves: number };

/** Masse de feuillage derrière les branches : centre, rayon. */
type Clump = [number, number, number];

/** Charpente de chaque étape (viewBox 120×120, sol à y = 106), le tronc d'abord. */
const FRAMES: { branches: Branch[]; leaf: number; apple: number; view: string; crown?: Clump[] }[] = [
  { branches: [], leaf: 0, apple: 0, view: '30 60 60 60' },
  { branches: [{ b: [[60, 106], [61, 96], [57, 86], [60, 74]], w: 2.6, leaves: 4 }], leaf: 18, apple: 0, view: '24 48 72 72' },
  {
    branches: [
      { b: [[60, 106], [62, 92], [56, 76], [61, 54]], w: 4.4, leaves: 5 },
      { b: [[60, 90], [54, 82], [46, 78], [38, 66]], w: 2.8, leaves: 3 },
      { b: [[59, 82], [66, 76], [76, 74], [82, 60]], w: 2.8, leaves: 3 },
    ],
    leaf: 16, apple: 4.6, view: '14 26 92 92',
  },
  {
    branches: [
      { b: [[60, 106], [63, 88], [55, 66], [61, 34]], w: 6.4, leaves: 6 },
      { b: [[60, 84], [50, 78], [38, 76], [28, 62]], w: 3.6, leaves: 5 },
      { b: [[59, 76], [68, 70], [82, 70], [92, 56]], w: 3.6, leaves: 5 },
      { b: [[58, 64], [52, 56], [44, 52], [38, 38]], w: 3, leaves: 4 },
      { b: [[59, 57], [66, 52], [74, 48], [79, 34]], w: 3, leaves: 4 },
    ],
    leaf: 14.5, apple: 4.8, view: '10 12 100 100',
    crown: [[60, 48, 21], [40, 58, 16], [79, 56, 17]],
  },
  {
    branches: [
      { b: [[60, 106], [60, 86], [56, 62], [61, 26]], w: 14, leaves: 7 },
      { b: [[59, 82], [48, 78], [34, 78], [20, 64]], w: 6.6, leaves: 7 },
      { b: [[60, 77], [72, 72], [88, 74], [101, 60]], w: 6.6, leaves: 7 },
      { b: [[58, 68], [48, 62], [34, 58], [25, 42]], w: 5.4, leaves: 6 },
      { b: [[59, 62], [70, 56], [84, 54], [94, 38]], w: 5.4, leaves: 6 },
      { b: [[58, 52], [52, 42], [46, 38], [42, 24]], w: 4, leaves: 5 },
      { b: [[59, 48], [66, 40], [74, 36], [79, 22]], w: 4, leaves: 5 },
    ],
    leaf: 12, apple: 4.3, view: '0 -2 120 120',
    crown: [[60, 34, 25], [34, 46, 21], [87, 44, 21], [26, 64, 16], [94, 62, 16], [60, 58, 22]],
  },
  {
    branches: [
      { b: [[60, 107], [60, 88], [56, 64], [61, 20]], w: 21, leaves: 7 },
      { b: [[58, 84], [46, 80], [28, 82], [11, 68]], w: 9, leaves: 7 },
      { b: [[61, 80], [74, 76], [92, 80], [109, 66]], w: 9, leaves: 7 },
      { b: [[57, 74], [46, 66], [28, 64], [13, 48]], w: 7.4, leaves: 7 },
      { b: [[60, 69], [74, 62], [92, 62], [107, 46]], w: 7.4, leaves: 7 },
      { b: [[57, 62], [48, 52], [34, 46], [25, 29]], w: 6, leaves: 7 },
      { b: [[60, 57], [70, 48], [85, 44], [94, 27]], w: 6, leaves: 7 },
      { b: [[58, 48], [53, 36], [47, 30], [43, 15]], w: 4.6, leaves: 6 },
      { b: [[60, 44], [66, 34], [73, 28], [77, 14]], w: 4.6, leaves: 6 },
    ],
    leaf: 10.6, apple: 3.8, view: '-8 -11 136 136',
    crown: [[60, 25, 26], [33, 34, 22], [88, 32, 22], [19, 54, 19], [101, 52, 19], [18, 71, 13], [102, 69, 13], [42, 60, 21], [78, 58, 21]],
  },
];

const bez = ([a, b, c, d]: Branch['b'], t: number): P => {
  const u = 1 - t;
  const f = (i: 0 | 1) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  return [f(0), f(1)];
};
const direction = (b: Branch['b'], t: number): number => {
  const [x0, y0] = bez(b, Math.max(0, t - 0.02));
  const [x1, y1] = bez(b, Math.min(1, t + 0.02));
  return Math.atan2(y1 - y0, x1 - x0);
};

/** Branche effilée ; `from`/`to` (−1 à 1) : la bande dessinée dans son épaisseur. */
function wood({ b, w }: Branch, from: number, to: number): string {
  const side = (k: number) =>
    Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const [x, y] = bez(b, t);
      const a = direction(b, t);
      const r = (w / 2) * (1 - 0.8 * t) * (1 + (w > 10 ? 0.75 : 0.25) * Math.exp(-t * 16)) * k;
      return pt(x - Math.sin(a) * r, y + Math.cos(a) * r);
    });
  return `M${side(from).join('L')}L${side(to).reverse().join('L')}Z`;
}

/** Quelques fentes dans l'écorce d'un vieux tronc. */
function bark({ b, w }: Branch, c: string): Shape[] {
  return [[0.06, -0.55], [0.14, -0.25], [0.24, -0.6]].map(([at, side]) => {
    const [x, y] = bez(b, at!);
    return { d: `M${pt(x + side! * w * 0.42, y)}q${pt(w * 0.05, -2.4)} ${pt(0, -5)}`, c, w: w * 0.055 };
  });
}

/** Touffe de feuillage : un pourtour de pointes de feuilles, pas un nuage. */
function clump([x, y, r]: Clump, k = 1, dx = 0, dy = 0): string {
  const n = Math.round(r * 0.75) + 4;
  const at = (i: number, q: number) => pt(x + dx + Math.cos((i / n) * 2 * Math.PI) * r * k * q, y + dy + Math.sin((i / n) * 2 * Math.PI) * r * k * q * 0.94);
  let d = `M${at(0, 0.88)}`;
  for (let i = 0; i < n; i++) d += `Q${at(i + 0.12, 1.06)} ${at(i + 0.62, 1.1 + 0.05 * (i % 3))}Q${at(i + 0.86, 0.98)} ${at(i + 1, 0.88)}`;
  return `${d}Z`;
}

export interface TreeTones {
  /** Feuillage du fond [ombre, lumière]. */
  crown: [string, string];
  /** Trois verts [clair, ombre] : aucun feuillage n'est d'une seule couleur. */
  leaves: [string, string][];
  wood: string;
  woodDark: string;
  ground: string;
  apple: string;
  appleDark: string;
  appleLight: string;
}

export const TREE_TONES: Record<'light' | 'dark', TreeTones> = {
  light: { crown: ['#22794D', '#2E8F5D'], leaves: [['#46AC74', '#2F8A57'], ['#83CD95', '#58AE74'], ['#54B57D', '#37925D']], wood: '#8A6246', woodDark: '#6E4B34', ground: '#A9D9B8', apple: '#DE4F42', appleDark: '#B93A33', appleLight: '#F28B78' },
  dark: { crown: ['#1F6644', '#28784F'], leaves: [['#4DB67C', '#36955F'], ['#86D7A0', '#5FBA80'], ['#62C78F', '#43A06C']], wood: '#A67B5B', woodDark: '#835D43', ground: '#285C42', apple: '#EE6656', appleDark: '#C84A40', appleLight: '#FFA593' },
};

function apple(x: number, y: number, r: number, t: TreeTones): Shape[] {
  const p = (u: number, v: number) => pt(x + u * r, y + v * r);
  return [
    { d: `M${p(0, -0.7)}L${p(0.12, -1.75)}`, c: t.woodDark, w: r * 0.24 },
    { d: `M${p(0, -0.72)}C${p(-0.5, -1.15)} ${p(-1.1, -0.8)} ${p(-1.08, -0.05)}C${p(-1.05, 0.75)} ${p(-0.5, 1.2)} ${p(0, 0.95)}C${p(0.5, 1.2)} ${p(1.05, 0.75)} ${p(1.08, -0.05)}C${p(1.1, -0.8)} ${p(0.5, -1.15)} ${p(0, -0.72)}Z`, c: t.apple },
    { d: `M${p(0.72, -0.86)}C${p(0.98, -0.7)} ${p(1.09, -0.42)} ${p(1.08, -0.05)}C${p(1.05, 0.75)} ${p(0.5, 1.2)} ${p(0, 0.95)}C${p(0.75, 0.7)} ${p(0.98, 0)} ${p(0.72, -0.86)}Z`, c: t.appleDark },
    { d: `M${p(-0.68, -0.35)}Q${p(-0.76, 0)} ${p(-0.64, 0.28)}`, c: t.appleLight, w: r * 0.26 },
  ];
}

/**
 * Le pommier : `leaves` feuilles (une par produit fini) réparties sur la charpente de l'étape, et
 * `apples` pommes. Toujours le même dessin pour les mêmes nombres.
 */
export function treeShapes(stage: number, leaves: number, apples: number, t: TreeTones, simple = false): Shape[] {
  const frame = FRAMES[stage]!;
  const ground: Shape = { d: stage < 2 ? 'M36 107C44 102.5 74 102 84 107C74 110 46 110 36 107Z' : stage > 3 ? 'M10 108.5C30 101.5 88 101 110 108.5C88 113 32 113 10 108.5Z' : 'M22 107.5C38 102 80 101.5 98 107.5C80 111 40 111 22 107.5Z', c: t.ground };
  if (stage === 0) {
    return [
      ground,
      { d: 'M60 88C66 92 67.5 99 63.5 104C61.5 106 58 106 56.3 104C52.5 99 54 92 60 88Z', c: t.wood },
      { d: 'M60 88C66 92 67.5 99 63.5 104C62.5 105 61.3 105.5 60 105.5C63 100 63 93 60 88Z', c: t.woodDark },
    ];
  }
  // Emplacements des feuilles : une sur deux de chaque côté, la dernière au bout de la branche.
  const slots = frame.branches.flatMap((br, bi) =>
    Array.from({ length: br.leaves }, (_, i) => {
      const tip = i === br.leaves - 1;
      const start = bi === 0 ? (stage === 1 ? 0.35 : 0.5) : 0.28;
      const at = tip ? 1 : start + ((1 - start) * i) / (br.leaves - 1);
      const [x, y] = bez(br.b, at);
      const angle = direction(br.b, at) + (tip ? 0 : (i % 2 ? 1 : -1) * (0.85 + 0.12 * ((i + bi) % 3)));
      return { x, y, angle, size: frame.leaf * (tip ? 1.05 : 0.9 + 0.12 * ((i * 2 + bi) % 3)), tone: t.leaves[(i + bi * 2) % 3]!, rank: (tip ? 0 : 1) + ((i * 7 + bi * 3) % 10) / 10 };
    }),
  );
  // Peu de feuilles : elles sont plus grandes, l'arbre ne paraît jamais nu.
  const grow = 1 + 0.38 * Math.max(0, 1 - leaves / slots.length);
  // Les bouts de branche d'abord, puis le reste, sans trou ni paquet.
  const shown = [...slots].sort((a, b) => a.rank - b.rank).slice(0, Math.max(1, Math.round(leaves)));
  // Accroches des pommes, du bout des branches vers le tronc : assez pour toutes celles de l'étape.
  const [trunk, ...sides] = frame.branches;
  const hooks = (stage === 2 ? [0.95, 0.68, 0.42, 0.2] : [0.93, 0.62, 0.34]).flatMap((at, i) => {
    const onSides = sides.map((br, bi) => bez(br.b, at - (bi % 2) * 0.07));
    const middle = [0.74, 0.96, 0.56][i];
    return middle === undefined || !trunk ? onSides : [...onSides, bez(trunk.b, middle)];
  });
  return [
    ground,
    ...(frame.crown ?? []).map((c) => ({ d: clump(c), c: t.crown[0] })),
    ...(frame.crown ?? []).map((c) => ({ d: clump(c, 0.74, -c[2] * 0.16, -c[2] * 0.18), c: t.crown[1] })),
    ...sides.map((b) => ({ d: wood(b, -1, 1), c: t.wood })),
    { d: wood(trunk!, -1, 1), c: t.wood },
    { d: wood(trunk!, 0.1, 1), c: t.woodDark },
    ...(stage < 4 || simple ? [] : bark(trunk!, t.woodDark)),
    ...slots.filter((s) => shown.includes(s)).flatMap((s) => leaf(s.x, s.y, s.angle, s.size * grow, s.tone[0], s.tone[1], simple ? 0.36 : 0.27).slice(0, simple ? 1 : 2)),
    ...hooks.slice(0, apples).flatMap(([x, y], i) => apple(x, y + frame.apple * (1.5 + 0.35 * (i % 3)), frame.apple, t)),
  ];
}

export const treeView = (stage: number): string => FRAMES[stage]!.view;
