/**
 * Prix moyen à la pièce (€) des produits qu'on achète à l'unité, ordre de grandeur en grande surface
 * en France. Sert d'estimation quand aucun prix n'est connu (« 4 pommes » ≈ 1,60 €, pas 4 sachets).
 */
export const PIECE_PRICE: Record<string, number> = {
  pomme: 0.4, poire: 0.45, banane: 0.25, orange: 0.4, citron: 0.4, kiwi: 0.35, avocat: 1.2,
  tomate: 0.4, courgette: 0.7, aubergine: 1, poivron: 0.9, carotte: 0.15, oignon: 0.2, echalote: 0.15,
  ail: 0.35, concombre: 0.8, salade: 1.2, poireau: 0.7, brocoli: 1.8, chou_fleur: 2.5, potiron: 3,
  patate_douce: 0.8, pomme_de_terre: 0.2, celeri: 1.5, champignons: 1.8, oeufs: 0.3, pain: 1.1, pain_mie: 1.8,
};

/** Moyenne à la pièce par catégorie, pour les produits frais non listés ci-dessus. */
export const PIECE_PRICE_BY_CATEGORY: Partial<Record<string, number>> = {
  fruits: 0.45,
  legumes: 0.6,
  oeufs: 0.3,
  boulangerie: 1.1,
};
