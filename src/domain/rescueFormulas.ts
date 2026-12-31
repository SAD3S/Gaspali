import type { Ingredient } from '@/data/ingredients';
import { INGREDIENTS_BY_ID } from '@/data/ingredients';
import type { RecipeIngredient, RecipeKind } from '@/data/recipes';
import { missingEquipment } from './equipment';
import { dietAccepts, evaluateRecipe, indexStock, type Diet, type EngineContext, type Recipe, type StockMatch, type Suggestion } from './recipeEngine';

/**
 * Formules de sauvetage : cinq plats de base que l'on remplit avec ce qu'il y a dans le frigo.
 * Sans réseau et sans IA. Un produit à risque n'y entre jamais (`indexStock` l'écarte), et chaque
 * formule ne propose que des ingrédients qui supportent sa cuisson.
 */
export const FORMULA_PREFIX = 'formule-';
export const isFormula = (id: string) => id.startsWith(FORMULA_PREFIX);

interface Slot {
  ids: string[];
  /** Nombre minimum et maximum d'ingrédients pris dans la liste. */
  min: number;
  max: number;
  /** Quantité pour deux, quand le produit se pèse ou se verse. */
  grams: number;
  /** Quantité pour deux, quand le produit se compte. */
  pieces: number;
}

interface Formula {
  id: string;
  name: string;
  kind: RecipeKind;
  minutes: number;
  slots: Slot[];
  always: [id: string, quantity?: number, unit?: string][];
  steps: (has: (...ids: string[]) => string[]) => (string | false)[];
}

const RAW_MEAT = ['poulet', 'dinde', 'porc', 'boeuf_hache', 'boeuf', 'saucisse', 'lardons'];
const PAN_VEG = ['courgette', 'poivron', 'champignons', 'epinards', 'poireau', 'carotte', 'brocoli', 'aubergine', 'tomate', 'petits_pois', 'chou_fleur'];
const SOUP_VEG = ['carotte', 'poireau', 'courgette', 'potiron', 'brocoli', 'chou_fleur', 'epinards', 'tomate', 'petits_pois', 'celeri', 'champignons', 'haricots_verts'];
const CHEESE = ['fromage_rape', 'emmental', 'parmesan', 'mozzarella', 'chevre', 'feta'];
/** Vont dans le plat sans lui donner son nom. */
const NOT_IN_TITLE = new Set(['oeufs', 'creme', 'lait', 'lait_coco', 'oignon', 'echalote', 'ail', 'ciboulette', 'persil', 'basilic', 'herbes']);
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : (names[0] ?? ''));

const FORMULAS: Formula[] = [
  {
    id: 'poelee', name: 'Poêlée', kind: 'plat', minutes: 25,
    slots: [
      { ids: PAN_VEG, min: 1, max: 3, grams: 200, pieces: 2 },
      { ids: ['poulet', 'dinde', 'boeuf_hache', 'boeuf', 'porc', 'saucisse', 'lardons', 'crevettes', 'jambon', 'pois_chiches'], min: 0, max: 1, grams: 250, pieces: 2 },
      { ids: ['oignon', 'echalote', 'ail'], min: 0, max: 1, grams: 50, pieces: 1 },
      { ids: ['riz', 'pates', 'semoule', 'quinoa', 'lentilles'], min: 0, max: 1, grams: 150, pieces: 1 },
    ],
    always: [['huile_olive', 1, 'c. à s.'], ['sel'], ['poivre']],
    steps: (has) => [
      has('riz', 'pates', 'semoule', 'quinoa', 'lentilles').length > 0 && `Fais cuire à part : ${list(has('riz', 'pates', 'semoule', 'quinoa', 'lentilles'))}.`,
      `Lave, épluche et coupe ce qui doit l’être : ${list([...has('oignon', 'echalote', 'ail'), ...has(...PAN_VEG)])}.`,
      has(...RAW_MEAT, 'crevettes').length > 0 && `Fais cuire à la poêle dans l’huile : ${list(has(...RAW_MEAT, 'crevettes'))}, jusqu’à ce que ce soit cuit à cœur. Réserve.`,
      'Dans la même poêle, fais revenir les légumes 10 à 15 min, les plus fermes d’abord.',
      'Remets tout ensemble 2 min, sale, poivre et goûte.',
    ],
  },
  {
    id: 'soupe', name: 'Soupe', kind: 'soupe', minutes: 35,
    slots: [
      { ids: SOUP_VEG, min: 1, max: 4, grams: 250, pieces: 2 },
      { ids: ['pomme_de_terre', 'patate_douce', 'lentilles'], min: 0, max: 1, grams: 200, pieces: 2 },
      { ids: ['oignon', 'echalote', 'ail'], min: 0, max: 1, grams: 50, pieces: 1 },
      { ids: ['creme', 'lait_coco', 'lait'], min: 0, max: 1, grams: 10, pieces: 1 },
    ],
    always: [['bouillon', 1, 'cube'], ['eau', 60, 'cl'], ['sel'], ['poivre']],
    steps: (has) => [
      'Épluche si besoin et coupe tous les légumes en morceaux.',
      'Mets-les dans une casserole avec l’eau et le bouillon.',
      'Laisse cuire 25 min à couvert, jusqu’à ce que tout soit bien tendre.',
      'Écrase ou mixe, sale et poivre.',
      has('creme', 'lait_coco', 'lait').length > 0 && `Hors du feu, ajoute : ${list(has('creme', 'lait_coco', 'lait'))}.`,
    ],
  },
  {
    id: 'omelette', name: 'Omelette', kind: 'plat', minutes: 15,
    slots: [
      { ids: ['oeufs'], min: 1, max: 1, grams: 250, pieces: 4 },
      { ids: ['champignons', 'courgette', 'epinards', 'poivron', 'tomate', 'poireau', 'oignon'], min: 0, max: 2, grams: 100, pieces: 1 },
      { ids: ['jambon', 'jambon_cru', 'saumon_fume', 'lardons', 'chorizo'], min: 0, max: 1, grams: 80, pieces: 2 },
      { ids: CHEESE, min: 0, max: 1, grams: 50, pieces: 1 },
      { ids: ['ciboulette', 'persil', 'basilic', 'herbes'], min: 0, max: 1, grams: 10, pieces: 1 },
    ],
    always: [['huile_olive', 1, 'c. à s.'], ['sel'], ['poivre']],
    steps: (has) => [
      has('champignons', 'courgette', 'epinards', 'poivron', 'tomate', 'poireau', 'oignon', 'lardons').length > 0 &&
        `Coupe et fais revenir 6 à 8 min à la poêle : ${list(has('lardons', 'champignons', 'courgette', 'epinards', 'poivron', 'tomate', 'poireau', 'oignon'))}.`,
      'Bats les œufs avec un peu de sel et du poivre, verse dans la poêle chaude et huilée.',
      has('jambon', 'jambon_cru', 'saumon_fume', 'chorizo', ...CHEESE).length > 0 && `Répartis dessus : ${list(has('jambon', 'jambon_cru', 'saumon_fume', 'chorizo', ...CHEESE))}.`,
      'Laisse prendre à feu moyen, puis plie l’omelette.',
    ],
  },
  {
    id: 'gratin', name: 'Gratin', kind: 'plat', minutes: 45,
    slots: [
      { ids: ['courgette', 'pomme_de_terre', 'chou_fleur', 'brocoli', 'poireau', 'epinards', 'potiron', 'patate_douce', 'pates'], min: 1, max: 2, grams: 350, pieces: 3 },
      { ids: ['creme', 'lait', 'lait_coco'], min: 1, max: 1, grams: 20, pieces: 1 },
      { ids: CHEESE, min: 1, max: 1, grams: 80, pieces: 1 },
      { ids: ['jambon', 'lardons', 'thon'], min: 0, max: 1, grams: 100, pieces: 2 },
    ],
    always: [['sel'], ['poivre']],
    steps: (has) => [
      'Préchauffe le four à 200 °C.',
      `Fais cuire dans l’eau bouillante jusqu’à ce que ce soit tendre, puis égoutte bien : ${list(has('courgette', 'pomme_de_terre', 'chou_fleur', 'brocoli', 'poireau', 'epinards', 'potiron', 'patate_douce', 'pates'))}.`,
      has('lardons').length > 0 && 'Fais dorer les lardons à la poêle.',
      `Mets tout dans un plat, verse ${list(has('creme', 'lait', 'lait_coco'))}, sale peu et poivre.`,
      `Couvre de ${list(has(...CHEESE))} et enfourne 20 min.`,
    ],
  },
  {
    id: 'salade', name: 'Salade', kind: 'salade', minutes: 10,
    slots: [
      { ids: ['salade', 'concombre', 'tomate', 'carotte', 'avocat'], min: 1, max: 3, grams: 150, pieces: 1 },
      { ids: ['thon', 'sardines', 'jambon', 'jambon_cru', 'saumon_fume', 'pois_chiches', 'haricots_rouges'], min: 0, max: 1, grams: 120, pieces: 1 },
      { ids: ['feta', 'mozzarella', 'chevre', 'emmental', 'parmesan'], min: 0, max: 1, grams: 80, pieces: 1 },
      { ids: ['mais', 'noix', 'olives', 'pomme'], min: 0, max: 1, grams: 60, pieces: 1 },
    ],
    always: [['huile_olive', 2, 'c. à s.'], ['vinaigre', 1, 'c. à s.'], ['sel'], ['poivre']],
    steps: (has) => [
      'Lave les légumes et coupe-les.',
      has('pois_chiches', 'haricots_rouges', 'mais').length > 0 && `Rince et égoutte : ${list(has('pois_chiches', 'haricots_rouges', 'mais'))}.`,
      'Mélange l’huile, le vinaigre, le sel et le poivre au fond du saladier.',
      'Ajoute tout le reste, mélange et sers aussitôt.',
    ],
  },
];

/** Plats déjà faits et boissons : ce ne sont pas des ingrédients. */
const NOT_INGREDIENTS = new Set(['restes', 'traiteur', 'boissons']);

const WEIGHED: Record<string, (g: number) => number> = { g: (g) => g, kg: (g) => g / 1000 };
const POURED: Record<string, (cl: number) => number> = { cl: (v) => v, ml: (v) => v * 10, L: (v) => v / 100 };

/** Quantité pour deux, dans l'unité du produit, sans dépasser ce qu'on a. */
function portion(m: StockMatch, slot: Slot): { quantity: number; unit: string } {
  const { unit, quantity } = m.item;
  const want = WEIGHED[unit]?.(slot.grams) ?? POURED[unit]?.(slot.grams) ?? slot.pieces;
  return { quantity: Math.round(Math.min(quantity, want) * 1000) / 1000, unit };
}

export function rescueFormulas(ctx: EngineContext): Suggestion[] {
  const items = ctx.items.filter((i) => !NOT_INGREDIENTS.has(i.category));
  const index = indexStock(items, ctx.today);
  const allergens = new Set(ctx.members.flatMap((m) => m.allergens));
  const dislikes = new Set(ctx.members.flatMap((m) => m.dislikes));
  const DIET: Record<Ingredient['diet'], Diet> = { viande: 'omnivore', poisson: 'pescetarien', animal: 'vegetarien', vegetal: 'vegan' };
  const allowed = (id: string) => {
    const ing = INGREDIENTS_BY_ID[id];
    return !!ing && !dislikes.has(id) && !ing.allergens.some((a) => allergens.has(a)) && ctx.members.every((m) => dietAccepts(m.diet, DIET[ing.diet]));
  };

  const out: Suggestion[] = [];
  for (const f of FORMULAS) {
    const taken = new Set<string>();
    const picked: { ing: Ingredient; m: StockMatch; slot: Slot }[] = [];
    let ok = true;
    for (const slot of f.slots) {
      const options = slot.ids
        .filter(allowed)
        .flatMap((id) => {
          const m = (index.get(id) ?? []).find((x) => !taken.has(x.item.id));
          return m ? [{ ing: INGREDIENTS_BY_ID[id]!, m, slot }] : [];
        })
        .sort((a, b) => a.m.freshness.daysLeft - b.m.freshness.daysLeft);
      let n = 0;
      for (const o of options) {
        if (n >= slot.max) break;
        if (taken.has(o.m.item.id)) continue;
        taken.add(o.m.item.id);
        picked.push(o);
        n++;
      }
      if (n < slot.min) {
        ok = false;
        break;
      }
    }
    // Un seul ingrédient ne fait pas un plat.
    if (!ok || picked.length < 2) continue;
    const ids = new Set(picked.map((p) => p.ing.id));
    const has = (...wanted: string[]) => wanted.filter((id) => ids.has(id)).map((id) => INGREDIENTS_BY_ID[id]!.name);
    const main = picked.filter((p) => !NOT_IN_TITLE.has(p.ing.id)).sort((a, b) => a.m.freshness.daysLeft - b.m.freshness.daysLeft).slice(0, 2);
    const ingredients: RecipeIngredient[] = [
      ...picked.map((p) => ({ ingredientId: p.ing.id, ...portion(p.m, p.slot) })),
      // Assaisonnement et eau : jamais bloquants.
      ...f.always.filter(([id]) => allowed(id)).map(([ingredientId, quantity, unit]) => ({ ingredientId, quantity: quantity ?? null, unit: unit ?? null, optional: true })),
    ];
    const recipe: Recipe = {
      id: `${FORMULA_PREFIX}${f.id}`,
      title: `${f.name}${main.length ? ' ' : ''}${main.map((p) => p.ing.name).join(' et ')}`,
      minutes: f.minutes,
      servings: 2,
      kind: f.kind,
      tags: ['avec ton frigo'],
      ingredients,
      steps: f.steps(has).filter((s): s is string => !!s),
      source: 'base',
    };
    if (ctx.equipment && missingEquipment(recipe, ctx.equipment).length) continue;
    const s = evaluateRecipe(recipe, { ...ctx, items }, index);
    if (s) out.push(s);
  }
  return out.sort((a, b) => b.urgentUsed - a.urgentUsed || b.soonUsed - a.soonUsed);
}
