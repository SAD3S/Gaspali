import { Check } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BottomSheet, Button, Text, useSnackbar } from '@/components/ui';
import type { ShoppingRow } from '@/db/schema';
import { setShoppingProduct } from '@/db/shoppingRepo';
import { formatShortDate } from '@/domain/dates';
import { formatEuros } from '@/domain/stats';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';
import type { ShoppingPriceDetail } from './useShoppingPrices';

/** « D'où vient ce prix ? » : explication, produits correspondants, et choix d'un produit précis. */
export function PriceSheet({ row, detail, onClose }: { row: ShoppingRow | null; detail: ShoppingPriceDetail | undefined; onClose: () => void }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  if (!row || !detail) return null;

  const prices = detail.basis.map((c) => c.price!).filter((p) => p != null);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const linked = detail.candidates.find((c) => c.productId && c.productId === row.productId);
  const explanation =
    detail.source === 'lie'
      ? `Prix de « ${linked?.name ?? 'produit choisi'} », le produit que tu as choisi pour cet article.`
      : detail.source === 'paye'
        ? detail.basis.length > 1
          ? `Prix du milieu de tes ${detail.basis.length} derniers achats correspondants, de ${formatEuros(min)} à ${formatEuros(max)}.`
          : `Ton dernier prix payé${detail.basis[0]?.at ? ` (${formatShortDate(detail.basis[0].at)})` : ''}.`
        : detail.source === 'open-prices'
          ? `Prix relevés par la communauté Open Prices pour ${detail.basis.length > 1 ? `${detail.basis.length} produits correspondants (prix du milieu)` : 'ce produit'}.`
          : `Pas encore de prix connu : il compte au prix moyen de sa catégorie (≈ ${formatEuros(detail.fallback)}) dans le total.`;

  return (
    <BottomSheet visible onClose={onClose}>
      <ScrollView style={{ maxHeight: 560, flexShrink: 1 }} contentContainerStyle={{ gap: 12 }}>
        <Text variant="title2">{row.name}</Text>
        {detail.unit != null && (
          <Text variant="bodyStrong" tone="primary">
            ≈ {formatEuros(detail.unit)}{detail.count > 1 ? ` l’unité · ${formatEuros(detail.unit * detail.count)} pour ${detail.count}` : ''}
          </Text>
        )}
        <Text variant="body" tone="secondary">{explanation}</Text>

        {detail.candidates.some((c) => c.productId) && (
          <>
            <Text variant="overline" tone="secondary">Produits qui correspondent</Text>
            {detail.candidates
              .filter((c) => c.productId)
              .map((c) => {
                const on = c.productId === row.productId;
                return (
                  <Pressable
                    key={c.productId}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${c.name}, ${c.price != null ? formatEuros(c.price) : 'prix inconnu'}${on ? ', choisi' : ''}`}
                    onPress={() => {
                      setShoppingProduct(row.id, on ? null : c.productId);
                      snackbar.show(on ? 'Plus de produit précis : prix du milieu' : `Prix de « ${c.name} » utilisé`);
                    }}
                    style={[styles.candidate, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface }]}
                  >
                    <View style={[styles.radio, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : 'transparent' }]}>
                      {on && <Check size={14} color={colors.onPrimary} />}
                    </View>
                    <View style={styles.flex}>
                      <Text variant="bodyStrong" numberOfLines={2}>{c.name}</Text>
                      <Text variant="label" tone="secondary">
                        {c.price == null
                          ? 'Prix inconnu'
                          : `${formatEuros(c.price)} · ${c.source === 'paye' ? `payé${c.at ? ` le ${formatShortDate(c.at)}` : ''}` : 'relevé Open Prices'}`}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            <Text variant="label" tone="secondary">Touche un produit pour utiliser son prix pour cet article ; touche-le à nouveau pour revenir au prix du milieu.</Text>
          </>
        )}
        <Button label="Fermer" variant="outline" onPress={onClose} />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  candidate: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 16, padding: 12, minHeight: MIN_TOUCH + 8 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
