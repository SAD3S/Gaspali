import type { CategoryId } from '@/domain/categories';

/** Ce qu'on a presque tous chez soi : on en touche trois au premier lancement. `days` : durée prudente. */
export interface Starter {
  name: string;
  category: CategoryId;
  days: number;
  quantity: number;
  unit: string;
}

const s = (name: string, category: CategoryId, days: number, quantity = 1, unit = 'pièce'): Starter => ({ name, category, days, quantity, unit });

export const STARTERS: Starter[] = [
  s('Salade', 'legumes', 4),
  s('Tomates', 'legumes', 5, 4),
  s('Carottes', 'legumes', 10, 500, 'g'),
  s('Courgettes', 'legumes', 6, 2),
  s('Bananes', 'fruits', 4, 4),
  s('Œufs', 'oeufs', 14, 6),
  s('Yaourts', 'laitier', 10, 4, 'pot'),
  s('Crème fraîche', 'laitier', 10, 20, 'cl'),
  s('Fromage râpé', 'fromage', 14, 200, 'g'),
  s('Jambon', 'traiteur', 4, 4, 'tranche'),
  s('Poulet', 'viande', 2, 2, 'filet'),
  s('Pain', 'boulangerie', 3),
];
