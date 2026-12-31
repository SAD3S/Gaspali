import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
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
  const found = recipe.ingredients
    .map((ri) => ingredientOf(ri))
    .filter((x): x is NonNullable<typeof x> => !!x && !HIDDEN.has(x.id));
  const solids = [...new Set(found.filter((x) => !LIQUID.has(x.id)).map((x) => x.id))].slice(0, 5);
  const of = (id: string) => COLORS[id] ?? BY_CATEGORY[INGREDIENTS_BY_ID[id]!.category] ?? '#CDBB9A';
  const tones = solids.length ? solids.map(of) : ['#E3C07A', '#6DAF4E'];
  const seed = hash(recipe.id);
  const bowl = recipe.kind === 'soupe';
  const cake = recipe.kind === 'dessert' || recipe.kind === 'gouter';
  const base = blend(tones);
  const count = bowl ? 6 : 15;

  return (
    <View style={[styles.box, { width, height, borderRadius: rounded, backgroundColor: colors.primarySoft }]} importantForAccessibility="no-hide-descendants">
      <Svg width={height} height={height} viewBox="0 0 100 100">
        <Circle cx={50} cy={52} r={41} fill="#000000" opacity={0.18} />
        <Circle cx={50} cy={50} r={41} fill="#F4EFE6" />
        <Circle cx={50} cy={50} r={bowl ? 36 : 33} fill={bowl || cake ? base : '#E9E1D3'} />
        {cake ? (
          <>
            <Circle cx={50} cy={50} r={25} fill={blend([base, '#FFFFFF'])} opacity={0.5} />
            <Path d="M50 50 L50 17 A33 33 0 0 1 79 34 Z" fill="#E9E1D3" />
          </>
        ) : null}
        {Array.from({ length: count }, (_, i) => {
          // Spirale régulière : des morceaux répartis, sans hasard d'un affichage à l'autre.
          const angle = i * 2.4 + (seed % 7);
          const r = (bowl ? 24 : cake ? 26 : 27) * Math.sqrt((i + 0.6) / count);
          const x = 50 + r * Math.cos(angle);
          const y = 50 + r * Math.sin(angle);
          const tone = tones[i % tones.length]!;
          if (cake && x > 50 && y < 40) return null;
          const turn = `rotate(${(angle * 57) % 180} ${x} ${y})`;
          const shape = (seed + (i % tones.length)) % 3;
          if (cake) return <Circle key={i} cx={x} cy={y} r={2.6} fill={tone} />;
          if (shape === 0) return <Circle key={i} cx={x} cy={y} r={7} fill={tone} stroke="#00000018" strokeWidth={0.8} />;
          if (shape === 1) return <Rect key={i} x={x - 6} y={y - 5} width={12} height={10} rx={3} fill={tone} stroke="#00000018" strokeWidth={0.8} transform={turn} />;
          return <Ellipse key={i} cx={x} cy={y} rx={9} ry={4.6} fill={tone} stroke="#00000018" strokeWidth={0.8} transform={turn} />;
        })}
        {bowl && <Path d="M34 44 q8 -8 16 0 t16 0" stroke="#FFFFFF" strokeWidth={2.4} fill="none" opacity={0.75} strokeLinecap="round" />}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' } });
