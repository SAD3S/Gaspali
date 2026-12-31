/**
 * Photo d'un produit : la sienne, ou celle de son code-barres. Jamais une photo devinée d'après le
 * nom (elle montrait souvent une autre marque) ; sinon, l'icône du rayon.
 */

/** Photo venant d'Open Food Facts (et non prise par l'utilisateur). */
export function isOffImage(uri: string | null | undefined): boolean {
  return !!uri && /^https?:\/\/([a-z0-9-]+\.)*openfoodfacts\.(org|net)\//i.test(uri);
}

/** Photo à afficher ; les adresses qui n'ont pas pu s'afficher (photo de l'autre téléphone…) sont sautées. */
export function chooseImage(stored: string | null | undefined, offPhotos: boolean, failed: ReadonlySet<string>): string | null {
  if (!stored || failed.has(stored)) return null;
  return !isOffImage(stored) || offPhotos ? stored : null;
}
