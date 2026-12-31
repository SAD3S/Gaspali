/**
 * Le pommier du mois : il porte une feuille par produit fini et une pomme par produit sauvé de
 * justesse. Rien ne le fait rétrécir ; le mois suivant, on en plante un autre et l'ancien reste au
 * verger. Tout vient de l'historique : le même arbre sur les téléphones du foyer.
 */
export const TREE_STAGES = [
  { at: 0, name: 'une graine' },
  { at: 1, name: 'une pousse' },
  { at: 5, name: 'un arbuste' },
  { at: 12, name: 'un jeune pommier' },
  { at: 22, name: 'un grand pommier' },
  { at: 36, name: 'un pommier majestueux' },
] as const;

/** Au-delà, l'arbre est plein : il ne porte pas plus de feuilles. */
export const MAX_LEAVES = 60;
/** Pommes que l'arbre peut porter à chaque étape. */
export const MAX_APPLES = [0, 0, 11, 15, 21, 27] as const;

export type TreeStage = 0 | 1 | 2 | 3 | 4 | 5;

export interface Tree {
  stage: TreeStage;
  name: string;
  /** Feuilles dessinées : une par produit fini. */
  leaves: number;
  /** Pommes dessinées. */
  apples: number;
  /** Avancée vers l'étape suivante (1 : arbre adulte). */
  progress: number;
  /** Prochaine étape et produits qui manquent, ou null. */
  next: { name: string; missing: number } | null;
}

export function treeOf(grown: number, rescued: number): Tree {
  let stage = 0;
  TREE_STAGES.forEach((s, i) => {
    if (grown >= s.at) stage = i;
  });
  const here = TREE_STAGES[stage]!;
  const next = TREE_STAGES[stage + 1];
  return {
    stage: stage as TreeStage,
    name: here.name,
    leaves: Math.min(MAX_LEAVES, Math.floor(grown)),
    // Une graine ou une pousse ne porte pas de fruits : ils apparaissent avec l'arbuste.
    apples: Math.min(MAX_APPLES[stage as TreeStage], Math.floor(rescued)),
    progress: next ? Math.max(0, (grown - here.at) / (next.at - here.at)) : 1,
    next: next ? { name: next.name, missing: Math.ceil(next.at - grown) } : null,
  };
}
