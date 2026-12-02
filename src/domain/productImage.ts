/** Recherche d'une photo de produit par son nom (produits ajoutés par ticket, sans code-barres). */

const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Clé de cache : nom sans accents, sans chiffres ni petits mots. */
export function imageKey(name: string): string {
  return ascii(name).split(/[^a-z]+/).filter((w) => w.length >= 2).join(' ');
}

/** Mots qui comptent pour reconnaître le produit (« Ketchup heinz » → ketchup, heinz). */
function significant(name: string): string[] {
  return ascii(name).split(/[^a-z]+/).filter((w) => w.length >= 3);
}

export interface OffSearchHit {
  product_name?: string;
  product_name_fr?: string;
  image_front_small_url?: string;
}

/**
 * Photo du premier résultat dont le nom contient le premier mot du produit (le plus parlant en
 * français : « compote », « camembert »). Sans ça, pas de photo : mieux vaut les initiales qu'une
 * photo d'un autre produit.
 */
export function pickImage(name: string, hits: OffSearchHit[]): string | null {
  const words = significant(name);
  const head = words[0];
  if (!head) return null;
  for (const h of hits) {
    const url = h.image_front_small_url;
    const title = ascii(`${h.product_name_fr ?? ''} ${h.product_name ?? ''}`);
    if (!url || !/^https:\/\//.test(url)) continue;
    // Le mot principal doit y être (au singulier ou au pluriel).
    const stem = head.replace(/[sx]$/, '');
    if (new RegExp(`\\b${stem}[sx]?\\b`).test(title)) return url;
  }
  return null;
}
