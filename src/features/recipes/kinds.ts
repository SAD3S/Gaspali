import type { RecipeKind } from '@/data/recipes';

export const KIND_LABELS: Record<RecipeKind, string> = {
  plat: 'Plat',
  entree: 'Entrée',
  soupe: 'Soupe',
  salade: 'Salade',
  dessert: 'Dessert',
  'petit-dejeuner': 'Petit-déj',
  gouter: 'Goûter',
};
