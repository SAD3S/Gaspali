import { addDays } from '@/domain/dates';
import type { Item } from '@/domain/inventory';
import { cookProposals, type EngineContext } from '@/domain/recipeEngine';
import { rescueFormulas } from '@/domain/rescueFormulas';

const today = new Date(2026, 10, 24);
let n = 0;
const item = (name: string, category: string, days: number, over: Partial<Item> = {}): Item => ({
  id: `i${++n}`, name, category, quantity: 400, unit: 'g', location: 'frigo', dateType: 'DLC', expiresAt: addDays(today, days), expiryEstimated: false,
  addedAt: today, openedAt: null, status: 'en_stock', ...over,
} as Item);
const ctx = (items: Item[], over: Partial<EngineContext> = {}): EngineContext => ({ items, basics: new Set(['sel', 'poivre', 'huile_olive', 'eau', 'vinaigre']), members: [], today, ...over });
const names = (items: Item[], over: Partial<EngineContext> = {}) => rescueFormulas(ctx(items, over)).map((s) => s.recipe.id.replace('formule-', ''));

describe('formules de sauvetage', () => {
  it('remplit la poêlée avec ce qui presse, sans rien acheter', () => {
    const [s] = rescueFormulas(ctx([item('Courgettes', 'legumes', 1), item('Blanc de poulet', 'viande', 1)]));
    expect(s!.recipe.title).toBe('Poêlée courgettes et poulet');
    expect(s!.missing).toBe(0);
    expect(s!.recipe.steps.join(' ')).toContain('cuit à cœur');
  });

  it('n’utilise jamais un produit dont la date limite est passée', () => {
    expect(names([item('Courgettes', 'legumes', 5), item('Blanc de poulet', 'viande', -1)])).toEqual([]);
  });

  it('ne met pas de viande crue dans une salade ni une omelette', () => {
    const items = [item('Tomates', 'legumes', 2), item('Œufs', 'oeufs', 10, { quantity: 6, unit: 'pièce', dateType: 'DDM' }), item('Blanc de poulet', 'viande', 1), item('Feta', 'fromage', 9)];
    for (const s of rescueFormulas(ctx(items)).filter((x) => /salade|omelette/.test(x.recipe.id))) {
      expect(s.recipe.ingredients.some((i) => i.ingredientId === 'poulet')).toBe(false);
    }
    expect(names(items)).toEqual(expect.arrayContaining(['salade', 'omelette', 'poelee']));
  });

  it('respecte allergies, régimes et matériel', () => {
    const items = [item('Courgettes', 'legumes', 1), item('Crème', 'laitier', 1, { unit: 'cl', quantity: 20 }), item('Emmental râpé', 'fromage', 5)];
    expect(names(items)).toContain('gratin');
    expect(names(items, { members: [{ name: 'Toi', diet: 'omnivore', allergens: ['lait'], dislikes: [] }] })).not.toContain('gratin');
    expect(names(items, { members: [{ name: 'Toi', diet: 'vegan', allergens: [], dislikes: [] }] })).not.toContain('gratin');
    expect(names(items, { equipment: new Set(['plaques']) })).not.toContain('gratin');
  });

  it('ne démonte pas un plat déjà fait et ne dépasse pas le stock', () => {
    expect(names([item('Gratin de courgettes', 'traiteur', 1), item('Reste de poulet', 'restes', 1)])).toEqual([]);
    const [s] = rescueFormulas(ctx([item('Courgettes', 'legumes', 1, { quantity: 120 }), item('Tomates', 'legumes', 1)]));
    const left = cookProposals(s!, 2, new Set());
    expect(left.find((p) => p.item.name === 'Courgettes')!.remaining).toBe(0);
    expect(left.find((p) => p.item.name === 'Tomates')!.remaining).toBe(200);
  });
});
