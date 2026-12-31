import { AISLE_ART, aisleArt } from '@/art/aisles';
import { badgeMotif, medalShapes } from '@/art/badges';
import { dishShapes } from '@/art/dish';
import { pepinShapes } from '@/art/pepin';
import { artSvg, type Shape } from '@/art/shapes';
import { TREE_TONES, treeShapes } from '@/art/tree';
import { MAX_APPLES, MAX_LEAVES, treeOf } from '@/domain/tree';

const sound = (shapes: Shape[]) => shapes.every((s) => !/NaN|undefined|Infinity/.test(s.d) && /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(s.c));

describe('dessins', () => {
  it('l’arbre porte exactement une feuille par produit fini et ses pommes', () => {
    const t = TREE_TONES.light;
    const greens = new Set(t.leaves.map(([light]) => light));
    for (let grown = 1; grown <= MAX_LEAVES; grown++) {
      const tree = treeOf(grown, grown);
      const shapes = treeShapes(tree.stage, tree.leaves, tree.apples, t);
      expect(sound(shapes)).toBe(true);
      expect([grown, shapes.filter((s) => greens.has(s.c)).length]).toEqual([grown, grown]);
      expect([grown, shapes.filter((s) => s.c === t.apple).length]).toEqual([grown, tree.apples]);
    }
    const full = treeOf(100, 100);
    expect(treeShapes(full.stage, full.leaves, full.apples, t).filter((s) => s.c === t.apple)).toHaveLength(MAX_APPLES[5]);
  });

  it('le nom précise le dessin, sans jamais changer de rayon', () => {
    expect(aisleArt('viande', 'Blanc de poulet')).not.toBe(AISLE_ART.viande);
    expect(aisleArt('legumes', 'Épinards frais')).not.toBe(AISLE_ART.legumes);
    expect(aisleArt('conserves', 'Tomates pelées')).toBe(AISLE_ART.conserves);
    expect(aisleArt('inconnu', '')).toBe(AISLE_ART.autre);
  });

  it('rayons, médailles, Pépin et plats sont bien formés', () => {
    for (const shapes of Object.values(AISLE_ART)) expect(sound(shapes)).toBe(true);
    for (const icon of ['sprout', 'leaf', 'trophy', 'flame', 'calendar', 'chef', 'book', 'piggy', 'star', 'snowflake'] as const) expect(sound(badgeMotif(icon))).toBe(true);
    expect(sound(medalShapes('or', '#FFFFFF'))).toBe(true);
    for (const mood of ['sourire', 'joie', 'clin', 'oups'] as const) expect(artSvg(pepinShapes(mood, '#12784A'), '0 0 120 120')).toContain('</svg>');
    for (const kind of ['assiette', 'soupe', 'gateau'] as const) for (const cut of ['rondelle', 'feuille', 'morceau', 'grain'] as const) expect(sound(dishShapes({ kind, tones: [{ color: '#E2574C', cut }], base: '#E2574C', seed: 12 }))).toBe(true);
  });
});
