import { aisleArt } from '@/art/aisles';
import { Art } from './Art';

/** L'aliment dessiné d'un rayon, précisé par le nom du produit quand il est connu. */
export function AisleIcon({ category, name, size = 24 }: { category: string; name?: string; size?: number }) {
  return <Art shapes={aisleArt(category, name)} size={size} viewBox="0 0 48 48" />;
}
