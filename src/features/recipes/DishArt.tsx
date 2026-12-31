import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { dishShapes, type Cut } from '@/art/dish';
import { Art } from '@/components/ui/Art';
import { INGREDIENTS_BY_ID } from '@/data/ingredients';
import type { CategoryId } from '@/domain/categories';
import { ingredientOf, type Recipe } from '@/domain/recipeEngine';
import { useTheme } from '@/theme/ThemeProvider';

/** Couleur d'un ingrédient dans l'assiette. */
const COLORS: Record<string, string> = {
  tomate: '#E2574C', tomates_concassees: '#D9493F', concentre_tomate: '#C93F36', poivron: '#E8703A', fruits_rouges: '#C93B5B', chorizo: '#C2452F', haricots_rouges: '#9C3B34',
  carotte: '#F08A3C', potiron: '#EE8A2E', patate_douce: '#E07F3F', orange: '#F59A32', crevettes: '#F29A86', saumon: '#F28C72', saumon_fume: '#EE7F66', curry: '#E0A52E', gingembre: '#DDB56A',
  courgette: '#6DAF4E', epinards: '#3F8F4F', salade: '#7CC35A', concombre: '#8CCB74', brocoli: '#4B9A52', poireau: '#A3CC7A', haricots_verts: '#5BA152', petits_pois: '#79BF4F', avocat: '#A5C75B', kiwi: '#8ABF43',
  persil: '#4C9E53', basilic: '#3F9A50', coriandre: '#57A85A', ciboulette: '#5BAA58', menthe: '#54B38A', herbes: '#4C9E53', pesto: '#6B9E3C', olives: '#6E7B3A',
  aubergine: '#6B4A7D', champignons: '#C9AE8C', lentilles: '#8C6B45', noix: '#A9794B', chocolat: '#6B4230', cannelle: '#A5673A', boeuf: '#96503F', boeuf_hache: '#8E5140', saucisse: '#B56549',
  poulet: '#E3B778', dinde: '#E3BD86', porc: '#E0A285', lardons: '#D9776B', jambon: '#F2A6A6', jambon_cru: '#C9594F', cabillaud: '#F1E8DA', thon: '#C99A86', sardines: '#A9B4BC', moules: '#E59A4B',
  oeufs: '#F7C948', mais: '#F6CF4A', banane: '#F3DC7E', citron: '#F5E05C', pomme: '#C6D65B', poire: '#CFD877', pates: '#EFCF82', riz: '#F2EBDD', semoule: '#EBCF8C', quinoa: '#E3D2A6', pois_chiches: '#E3C07A',
  pomme_de_terre: '#EBCB79', chou_fleur: '#F1EAD6', oignon: '#E9D2C2', echalote: '#C98BA0', ail: '#F0E6D8', celeri: '#B9D48B',
  pain: '#C98F4E', pain_mie: '#DDAE6E', tortillas: '#E8C78B', pate_brisee: '#DDB071', pate_feuilletee: '#DBA95E', pate_pizza: '#DDB071', flocons_avoine: '#DEC79C', chapelure: '#CC9A58',
  fromage_rape: '#F6CE6B', emmental: '#F5D67E', parmesan: '#F2DC9B', mozzarella: '#FAF5EA', chevre: '#F6F0E2', feta: '#F8F4EA', mascarpone: '#F8F0DC', creme: '#F8F1E2', yaourt: '#F8F5EC', lait: '#F7F4EC', lait_coco: '#F7F3EA',
};
const BY_CATEGORY: Partial<Record<CategoryId, string>> = { viande: '#B56549', poisson: '#F2B49B', legumes: '#6DAF4E', fruits: '#F08A3C', fromage: '#F5D67E', laitier: '#F8F1E2', boulangerie: '#DDAE6E' };
/** Invisibles dans l'assiette. */
const HIDDEN = new Set(['sel', 'poivre', 'huile', 'huile_olive', 'eau', 'vinaigre', 'farine', 'sucre', 'beurre', 'levure', 'bouillon', 'sucre_vanille', 'herbes_provence', 'sauce_soja', 'moutarde', 'vin_blanc', 'cumin', 'miel']);
/** Façon de couper : c'est elle qui rend un plat reconnaissable. */
const LEAFY = new Set(['epinards', 'salade', 'persil', 'basilic', 'coriandre', 'menthe', 'herbes', 'haricots_verts', 'poireau']);
const ROUND = new Set(['tomate', 'carotte', 'courgette', 'concombre', 'oeufs', 'chorizo', 'saucisse', 'oignon', 'echalote', 'orange', 'citron', 'kiwi', 'banane', 'aubergine', 'olives', 'pomme_de_terre', 'chevre']);
const GRAINS = new Set(['riz', 'semoule', 'quinoa', 'lentilles', 'pois_chiches', 'petits_pois', 'mais', 'haricots_rouges', 'flocons_avoine']);
const LIQUID = new Set(['creme', 'lait', 'lait_coco', 'yaourt', 'mascarpone']);

function hash(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Moyenne de couleurs : la couleur d'une soupe ou d'un gâteau vient de ce qu'il y a dedans. */
function blend(colors: string[]): string {
  const c = [0, 2, 4].map((o) => Math.round(colors.reduce((s, x) => s + parseInt(x.slice(1 + o, 3 + o), 16), 0) / colors.length));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Une assiette dessinée avec les couleurs des ingrédients de la recette : toujours fidèle, jamais une fausse photo. */
export const DishArt = memo(function DishArt({ recipe, width, height, rounded }: { recipe: Recipe; width: number | '100%'; height: number; rounded: number }) {
  const { colors } = useTheme();
  const tones = useMemo<{ color: string; cut: Cut }[]>(() => {
    const found = recipe.ingredients.map((ri) => ingredientOf(ri)).filter((x): x is NonNullable<typeof x> => !!x && !HIDDEN.has(x.id) && !LIQUID.has(x.id));
    const solids = [...new Set(found.map((x) => x.id))].slice(0, 5);
    if (!solids.length) return [{ color: '#E3C07A', cut: 'morceau' }, { color: '#6DAF4E', cut: 'feuille' }];
    return solids.map((id) => ({
      color: COLORS[id] ?? BY_CATEGORY[INGREDIENTS_BY_ID[id]!.category] ?? '#CDBB9A',
      cut: LEAFY.has(id) ? 'feuille' : ROUND.has(id) ? 'rondelle' : GRAINS.has(id) ? 'grain' : 'morceau',
    }));
  }, [recipe]);
  const shapes = useMemo(() => {
    const kind = recipe.kind === 'soupe' ? 'soupe' : recipe.kind === 'dessert' || recipe.kind === 'gouter' ? 'gateau' : 'assiette';
    return dishShapes({ kind, tones, base: blend(tones.map((t) => t.color)), seed: hash(recipe.id) });
  }, [recipe, tones]);

  return (
    <View style={[styles.box, { width, height, borderRadius: rounded, backgroundColor: colors.primarySoft }]} importantForAccessibility="no-hide-descendants">
      <Art shapes={shapes} size={height} viewBox="3 3 94 94" />
    </View>
  );
});

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } });
