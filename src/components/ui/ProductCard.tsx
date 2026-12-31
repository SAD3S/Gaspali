import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
// Pressable de gesture-handler : un glissement (Swipeable) annule le toucher.
import { Pressable } from 'react-native-gesture-handler';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, type FreshnessState } from '@/theme/tokens';
import { FreshnessBadge } from './FreshnessBadge';
import { ProductAvatar } from './ProductAvatar';
import { Text } from './Text';

interface Props {
  name: string;
  subtitle: string;
  state: FreshnessState;
  badgeLabel: string;
  category: string;
  imageUri?: string;
  /** `card` : carte bordée (inventaire). `row` : ligne nue (liste « À consommer vite »). */
  variant?: 'card' | 'row';
  showDot?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Place laissée à droite pour le bouton d'action posé par-dessus la carte. */
  rightInset?: number;
  /** Le badge passe sous le nom (carte avec bouton d'action). */
  stacked?: boolean;
  /** Sélection multiple : coché ou non (undefined : pas en sélection). */
  selected?: boolean;
}

export function ProductCard({ name, subtitle, state, badgeLabel, category, imageUri, variant = 'card', showDot, onPress, onLongPress, rightInset = 0, stacked, selected }: Props) {
  const { colors } = useTheme();
  const isCard = variant === 'card';
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'checkbox'}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      accessibilityLabel={`${name}, ${subtitle}, ${badgeLabel.replace(/^≈ /, 'date estimée, ')}`}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={450}
      style={({ pressed }) => [
        styles.row,
        isCard && { backgroundColor: colors.surface, borderColor: 'transparent', borderWidth: 1, borderRadius: radius.tile, padding: 12 },
        !isCard && { paddingVertical: 6 },
        rightInset > 0 && { paddingRight: 12 + rightInset },
        selected && { borderColor: colors.primary, backgroundColor: colors.primarySoft },
        pressed && { opacity: 0.85 },
      ]}
    >
      <ProductAvatar name={name} category={category} imageUri={imageUri} />
      <View style={styles.texts}>
        <Text variant="bodyStrong" numberOfLines={isCard ? 1 : 2}>{name}</Text>
        {stacked ? (
          <View style={styles.meta}>
            <FreshnessBadge state={state} label={badgeLabel} showDot={showDot ?? isCard} />
            <Text variant="label" tone="secondary" numberOfLines={1} style={styles.shrink}>{subtitle}</Text>
          </View>
        ) : (
          <Text variant="label" tone="secondary" numberOfLines={1}>{subtitle}</Text>
        )}
      </View>
      {!stacked && <FreshnessBadge state={state} label={badgeLabel} showDot={showDot ?? isCard} />}
      {selected !== undefined && (
        <View style={[styles.check, { borderColor: selected ? colors.primary : colors.textSecondary, backgroundColor: selected ? colors.primary : 'transparent' }]}>
          {selected && <Check size={16} color={colors.onPrimary} strokeWidth={3} />}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  texts: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shrink: { flexShrink: 1 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
