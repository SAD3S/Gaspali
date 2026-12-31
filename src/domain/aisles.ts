/** Ordre habituel d'un magasin : le frais d'abord, les surgelés en dernier (ils ne dégèlent pas dans le chariot). */
export const DEFAULT_AISLES = ['Fruits et légumes', 'Boulangerie', 'Boucherie', 'Poissonnerie', 'Traiteur', 'Crèmerie', 'Épicerie', 'Boissons', 'Autre', 'Surgelés'];

/** Ordre du foyer complété des rayons qu'il ne connaît pas encore. */
export function fullOrder(order: string[]): string[] {
  const known = order.filter((a, i) => DEFAULT_AISLES.includes(a) && order.indexOf(a) === i);
  return known.length ? [...known, ...DEFAULT_AISLES.filter((a) => !known.includes(a))] : DEFAULT_AISLES;
}

export function compareAisles(order: string[]): (a: string, b: string) => number {
  const rank = new Map(fullOrder(order).map((a, i) => [a, i]));
  return (a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99) || a.localeCompare(b, 'fr');
}

/** Monte ou descend un rayon d'un cran. */
export function moveAisle(order: string[], aisle: string, by: -1 | 1): string[] {
  const list = [...fullOrder(order)];
  const i = list.indexOf(aisle);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  [list[i], list[j]] = [list[j]!, list[i]!];
  return list;
}
