/** Recherche d'une photo de produit par son nom (produits ajoutés par ticket, sans code-barres). */

/** Photo venant d'Open Food Facts (et non prise par l'utilisateur). */
export function isOffImage(uri: string | null | undefined): boolean {
  return !!uri && /^https?:\/\/([a-z0-9-]+\.)*openfoodfacts\.(org|net)\//i.test(uri);
}

/**
 * Photo à afficher, dans l'ordre : la photo prise soi-même (toujours), puis, si l'option est active,
 * celle d'Open Food Facts du code-barres, puis celle trouvée d'après le nom. Les adresses qui n'ont
 * pas pu s'afficher (photo prise sur l'autre téléphone du foyer…) sont sautées.
 */
export function chooseImage(stored: string | null | undefined, found: string | null, offPhotos: boolean, failed: ReadonlySet<string>): string | null {
  const own = stored && !isOffImage(stored) ? stored : null;
  const candidates = [own, offPhotos && stored && isOffImage(stored) ? stored : null, offPhotos ? found : null];
  return candidates.find((u): u is string => !!u && !failed.has(u)) ?? null;
}

const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Clé de cache : nom sans accents, sans chiffres ni petits mots. */
export function imageKey(name: string): string {
  return ascii(name).split(/[^a-z]+/).filter((w) => w.length >= 2).join(' ');
}

/** Mots qui comptent pour reconnaître le produit (« Ketchup heinz » → ketchup, heinz). */
function significant(name: string): string[] {
  return ascii(name).split(/[^a-z]+/).filter((w) => w.length >= 3);
}

/** Résultat du moteur de recherche d'Open Food Facts (search.openfoodfacts.org). */
export interface OffSearchHit {
  code?: string;
  product_name?: string;
  product_name_fr?: string;
  /** Nombre de personnes l'ayant scanné : les produits courants ont de meilleures photos. */
  unique_scans_n?: number;
  images?: { selected?: { front?: Record<string, { rev?: number }> } };
}

/** Dossier des images d'un code-barres : 3017620422003 → 301/762/042/2003. */
export function imageFolder(code: string): string {
  if (code.length <= 8) return code;
  const c = code.padStart(13, '0');
  return `${c.slice(0, 3)}/${c.slice(3, 6)}/${c.slice(6, 9)}/${c.slice(9)}`;
}

/** Photo de face (petite taille), en français si possible. */
export function frontImageUrl(hit: OffSearchHit): string | null {
  const front = hit.images?.selected?.front;
  if (!hit.code || !/^\d+$/.test(hit.code) || !front) return null;
  const lang = front.fr ? 'fr' : Object.keys(front)[0];
  const rev = lang ? front[lang]?.rev : undefined;
  if (!lang || !rev) return null;
  return `https://images.openfoodfacts.org/images/products/${imageFolder(hit.code)}/front_${lang}.${rev}.200.jpg`;
}

/**
 * Photo du premier résultat dont le nom commence par le mot principal du produit (le premier en
 * français : « compote », « camembert ») et contient ses autres mots. Sinon, pas de photo : mieux
 * vaut les initiales qu'une photo d'un autre produit (« Banania » pour des bananes).
 */
export function pickImage(name: string, hits: OffSearchHit[]): string | null {
  const words = significant(name);
  if (!words.length) return null;
  // Début de mot sur 5 lettres : singulier/pluriel et petites variantes (« crème »/« crémeux ») passent.
  const re = (w: string) => new RegExp(`\\b${w.slice(0, 5)}`);
  const [head, ...rest] = words;
  // Premier mot exact, au singulier ou au pluriel : « bananes » ≠ « Banania ».
  const first = new RegExp(`^${head!.replace(/[sx]$/, '')}[sx]?\\b`);
  let best: { url: string; scans: number } | null = null;
  for (const h of hits) {
    const url = frontImageUrl(h);
    const title = ascii(h.product_name_fr || h.product_name || '').trim();
    if (!url || !first.test(title) || !rest.every((w) => re(w).test(title))) continue;
    // Parmi les produits qui correspondent : le plus scanné (photo de meilleure qualité).
    const scans = h.unique_scans_n ?? 0;
    if (!best || scans > best.scans) best = { url, scans };
  }
  return best?.url ?? null;
}
