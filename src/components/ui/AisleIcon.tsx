import { Apple, Beef, Carrot, Croissant, CookingPot, Cookie, CupSoda, Egg, Fish, Milk, Package, Salad, Snowflake, Soup, UtensilsCrossed, Wheat, type LucideIcon } from 'lucide-react-native';
import type { CategoryId } from '@/domain/categories';

/** Une icône par rayon, au trait vert de Gaspalli : le même signe partout. */
const ICONS: Record<CategoryId, LucideIcon> = {
  viande: Beef,
  poisson: Fish,
  laitier: Milk,
  fromage: Milk,
  oeufs: Egg,
  fruits: Apple,
  legumes: Carrot,
  boulangerie: Croissant,
  traiteur: Salad,
  restes: CookingPot,
  surgeles: Snowflake,
  epicerie_salee: Wheat,
  epicerie_sucree: Cookie,
  conserves: Soup,
  boissons: CupSoda,
  condiments: UtensilsCrossed,
  autre: Package,
};

export function AisleIcon({ category, size = 24, color }: { category: string; size?: number; color: string }) {
  const Icon = ICONS[category as CategoryId] ?? Package;
  return <Icon size={size} color={color} strokeWidth={1.8} />;
}
