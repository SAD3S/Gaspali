import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { EmptyState } from '@/components/brand/EmptyState';
import { BackHeader, Button, FreshnessBadge, ProductAvatar, Screen, Text, useSnackbar } from '@/components/ui';
import { confirmStock, consumePart, forgetItems } from '@/db/inventoryRepo';
import { CHECKUP_MAX, doubtText } from '@/domain/checkup';
import { assess } from '@/domain/freshness';
import { dayKey } from '@/domain/planner';
import { formatQuantity } from '@/domain/quantity';
import { useCheckup } from '@/features/checkup/useCheckup';
import { itemSubtitle } from '@/features/inventory/format';
import { PartialConsumeSheet } from '@/features/inventory/PartialConsumeSheet';
import { useFinish } from '@/features/inventory/useFinish';
import { updateSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, MIN_TOUCH, radius } from '@/theme/tokens';

/**
 * « Le point du frigo » : seulement les produits dont on doute, un par un. « Il en reste » ou
 * « fini », en une touche. Six au plus : au-delà, on se lasse.
 */
export default function Point() {
  const { colors } = useTheme();
  const { show } = useSnackbar();
  const finish = useFinish();
  const { doubts } = useCheckup();
  // Les questions du début : un produit remis par « Annuler » revient, un nouveau n'allonge pas la liste.
  const [asked] = useState(() => doubts.slice(0, CHECKUP_MAX).map((d) => d.item.id));
  const [partial, setPartial] = useState(false);
  const left = doubts.filter((d) => asked.includes(d.item.id));
  const current = left[0];
  const done = !current;

  useEffect(() => {
    if (done) updateSettings({ lastCheckup: dayKey(new Date()) });
  }, [done]);

  if (!current) {
    return (
      <Screen>
        <BackHeader title="Le point du frigo" />
        <EmptyState
          mood="joie"
          title={asked.length ? 'Merci, ton frigo est à jour' : 'Rien à vérifier'}
          text={asked.length ? 'Mes alertes et mes idées de recettes seront plus justes.' : 'Je n’ai de doute sur aucun produit.'}
        >
          <Button label="Voir mon frigo" onPress={() => router.replace('/inventaire')} />
        </EmptyState>
      </Screen>
    );
  }

  const { item, doubt } = current;
  const f = assess(item);
  return (
    <Screen>
      <BackHeader title="Le point du frigo" />
      <View style={[styles.track, { backgroundColor: colors.surface2 }]} accessibilityLabel={`${left.length} questions`}>
        <Animated.View layout={LinearTransition} style={[styles.fill, { width: `${Math.round((1 - left.length / Math.max(1, asked.length)) * 100)}%`, backgroundColor: colors.primary }]} />
      </View>
      <Animated.View key={item.id} entering={FadeInDown.duration(180)} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <ProductAvatar name={item.name} category={item.category} size={96} imageUri={item.row.imageUrl ?? undefined} />
        <Text variant="title2" style={styles.center} numberOfLines={2}>{item.name}</Text>
        <Text variant="label" tone="secondary">{itemSubtitle(item)}</Text>
        <FreshnessBadge state={f.state} label={f.label} />
        <Text variant="body" style={styles.center}>{doubtText(doubt)} Il en reste ?</Text>
      </Animated.View>
      <Button
        size="lg"
        label="Oui, il en reste"
        icon={<Check size={20} color={colors.onPrimary} strokeWidth={2.6} />}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          show(`${item.name} : toujours là`, confirmStock(item.id));
        }}
      />
      <View style={styles.row}>
        <Button label="Une partie" variant="outline" style={styles.flex} onPress={() => setPartial(true)} />
        <Button label="Tout mangé" variant="outline" style={styles.flex} onPress={() => finish(item.row, 'consomme', 'bottom', { late: true })} />
      </View>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={() => finish(item.row, 'jete', 'bottom', { late: true })} style={styles.link}>
          <Text variant="label" tone="secondary" style={styles.bold}>Jeté</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => show(`${item.name} : retiré, sans compter`, forgetItems([item.id]))} style={styles.link}>
          <Text variant="label" tone="secondary" style={styles.bold}>Je ne sais plus</Text>
        </Pressable>
      </View>
      <PartialConsumeSheet
        item={partial ? item : null}
        onClose={() => setPartial(false)}
        onConfirm={(remaining) => {
          setPartial(false);
          if (remaining <= 0) finish(item.row, 'consomme', 'bottom', { late: true });
          else show(`${item.name} : il reste ${formatQuantity(remaining, item.unit)}`, consumePart(item.id, remaining));
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bodyBold },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  link: { flex: 1, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  card: { borderWidth: 1, borderRadius: radius.cardLarge, padding: 22, gap: 10, alignItems: 'center' },
});
