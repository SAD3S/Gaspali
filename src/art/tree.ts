import { leaf, pt, type Shape } from './shapes';

type P = [number, number];
/** Branche : courbe de Bézier, épaisseur à la base, puis nombre de feuilles qu'elle peut porter. */
type Branch = { b: [P, P, P, P]; w: number; leaves: number };

/** Charpente de chaque étape (viewBox 120×120, sol à y = 106), le tronc d'abord. */
const FRAMES: { branches: Branch[]; leaf: number; apple: number; view: string }[] = [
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
  },
  {
    branches: [
      { b: [[60, 106], [64, 86], [54, 60], [61, 22]], w: 8.4, leaves: 7 },
      { b: [[60, 86], [48, 82], [32, 82], [18, 66]], w: 4.4, leaves: 7 },
      { b: [[60, 80], [72, 74], [88, 76], [102, 62]], w: 4.4, leaves: 7 },
      { b: [[58, 68], [48, 62], [34, 60], [25, 43]], w: 3.8, leaves: 6 },
      { b: [[59, 62], [70, 56], [84, 56], [94, 40]], w: 3.8, leaves: 6 },
      { b: [[58, 50], [52, 42], [46, 38], [42, 24]], w: 3, leaves: 5 },
      { b: [[59, 45], [66, 40], [74, 36], [79, 22]], w: 3, leaves: 5 },
    ],
    leaf: 13.5, apple: 5, view: '4 4 112 112',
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
      const r = (w / 2) * (1 - 0.8 * t) * (i === 0 ? 1.25 : 1) * k;
      return pt(x - Math.sin(a) * r, y + Math.cos(a) * r);
    });
  return `M${side(from).join('L')}L${side(to).reverse().join('L')}Z`;
}

export interface TreeTones {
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
  light: { leaves: [['#3FA36B', '#2B8653'], ['#6DBE84', '#4DA56B'], ['#1F7F50', '#15663E']], wood: '#8A6246', woodDark: '#6E4B34', ground: '#A9D9B8', apple: '#DE4F42', appleDark: '#B93A33', appleLight: '#F28B78' },
  dark: { leaves: [['#4DB67C', '#36955F'], ['#86D7A0', '#5FBA80'], ['#2F9060', '#237349']], wood: '#A67B5B', woodDark: '#835D43', ground: '#285C42', apple: '#EE6656', appleDark: '#C84A40', appleLight: '#FFA593' },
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
  const ground: Shape = { d: stage < 2 ? 'M36 107C44 102.5 74 102 84 107C74 110 46 110 36 107Z' : 'M22 107.5C38 102 80 101.5 98 107.5C80 111 40 111 22 107.5Z', c: t.ground };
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
    ...frame.branches.slice(1).flatMap((b) => [{ d: wood(b, -1, 1), c: t.wood }]),
    { d: wood(frame.branches[0]!, -1, 1), c: t.wood },
    { d: wood(frame.branches[0]!, 0.1, 1), c: t.woodDark },
    ...slots.filter((s) => shown.includes(s)).flatMap((s) => leaf(s.x, s.y, s.angle, s.size * grow, s.tone[0], s.tone[1], simple ? 0.36 : 0.27).slice(0, simple ? 1 : 2)),
    ...hooks.slice(0, apples).flatMap(([x, y], i) => apple(x, y + frame.apple * (1.5 + 0.35 * (i % 3)), frame.apple, t)),
  ];
}

export const treeView = (stage: number): string => FRAMES[stage]!.view;
