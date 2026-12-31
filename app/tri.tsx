import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Calendar, Check, HelpCircle, Sparkles, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeInDown, interpolate, LinearTransition, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { EmptyState } from '@/components/brand/EmptyState';
import { BackHeader, BottomSheet, Button, Card, FreshnessBadge, ProductAvatar, Screen, Text, useSnackbar } from '@/components/ui';
import { CalendarSheet } from '@/components/ui/CalendarSheet';
import { forgetItems, setStatus, updateItem, type Undo } from '@/db/inventoryRepo';
import type { InventoryRow } from '@/db/schema';
import { addDays, formatLongDate, startOfDay } from '@/domain/dates';
import { freshnessAdvice, isUnsafe } from '@/domain/freshness';
import type { Item } from '@/domain/inventory';
import { recheckDays } from '@/domain/progress';
import { fridgeSituation, type Assessed } from '@/domain/situation';
import { itemSubtitle } from '@/features/inventory/format';
import { useInventory } from '@/features/inventory/hooks';
import { useFinish } from '@/features/inventory/useFinish';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, MIN_TOUCH, radius } from '@/theme/tokens';

type Stock = Item & { row: InventoryRow };
const THRESHOLD = 110;

/**
 * « Le tri » : les produits dépassés ou sans date, un par un, en une touche ou un geste.
 * Après une absence, « Tout est parti » vide la pile d'un coup.
 */
export default function Tri() {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const finish = useFinish();
  const items = useInventory();
  // Le nombre de départ, pour la barre d'avancement.
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [dating, setDating] = useState<Stock | null>(null);
  const [bulk, setBulk] = useState(false);
  const situation = useMemo(() => fridgeSituation(items), [items]);
  const all = [...situation.danger, ...situation.toCheck];
  const list = all.filter((a) => !skipped.has(a.item.id));
  const [start] = useState(() => ({ n: 0 }));
  start.n = Math.max(start.n, all.length);
  const current = list[0];

  const goneAll = (how: 'consomme' | 'jete' | 'oubli') => {
    setBulk(false);
    const rows = list.map((a) => a.item);
    const undos: (Undo | (() => void))[] = how === 'oubli' ? [forgetItems(rows.map((r) => r.id))] : rows.map((r) => setStatus(r.id, how));
    const n = rows.length;
    snackbar.show(
      how === 'oubli' ? `${n} produits retirés, sans compter dans tes chiffres` : `${n} produits notés ${how === 'jete' ? 'jetés' : 'mangés'}`,
      () => undos.forEach((u) => u()),
    );
  };

  return (
    <Screen thread={0}>
      <BackHeader title="Le tri" />
      {!current ? (
        <EmptyState
          mood={skipped.size ? 'sourire' : 'joie'}
          title={skipped.size ? `${skipped.size} gardé${skipped.size > 1 ? 's' : ''} pour plus tard` : 'Ton frigo est à jour'}
          text={skipped.size ? 'Ils restent signalés tant que tu n’as pas répondu.' : situation.toFinish.length ? 'Il reste juste quelques produits à finir vite.' : 'Tes alertes et tes idées de recettes sont fiables.'}
        >
          <Button label={skipped.size ? 'Les revoir' : 'Voir mon frigo'} onPress={() => (skipped.size ? setSkipped(new Set()) : router.replace('/inventaire'))} />
        </EmptyState>
      ) : (
        <>
          <View style={[styles.track, { backgroundColor: colors.surface2 }]} accessibilityLabel={`${list.length} produits à trier`}>
            <Animated.View layout={LinearTransition} style={[styles.fill, { width: `${Math.round((1 - list.length / Math.max(1, start.n)) * 100)}%`, backgroundColor: colors.primary }]} />
          </View>
          <Text variant="body" tone="secondary">
            {list.length} produit{list.length > 1 ? 's' : ''} à trier. Il est encore là, ou déjà parti ?
          </Text>

          <TriCard key={current.item.id} entry={current as Assessed<Stock>} onEaten={() => finish(current.item.row, 'consomme')} onThrown={() => finish(current.item.row, 'jete')} />

          <View style={styles.row}>
            <Button label="Jeté" variant="outline" icon={<Trash2 size={18} color={colors.text} />} onPress={() => finish(current.item.row, 'jete')} style={styles.flex} />
            <Button label="Déjà mangé" variant="outline" icon={<Check size={18} color={colors.text} />} onPress={() => finish(current.item.row, 'consomme')} style={styles.flex} />
          </View>
          {current.freshness.reason === 'ddm' ? (
            <Button
              label="Toujours bon"
              icon={<Sparkles size={18} color={colors.onPrimary} />}
              onPress={() => {
                const { item } = current;
                const before = { expiresAt: item.expiresAt, expiryEstimated: item.row.expiryEstimated };
                const days = recheckDays(item);
                updateItem(item.id, { expiresAt: addDays(new Date(), days), expiryEstimated: true });
                snackbar.show(`${item.name} : on en reparle dans ${days} jours`, () => updateItem(item.id, before));
              }}
            />
          ) : current.freshness.reason !== 'dlc' ? (
            <Button label="Il est là : indiquer sa date" icon={<Calendar size={18} color={colors.onPrimary} />} onPress={() => setDating(current.item)} />
          ) : null}
          <View style={styles.row}>
            <Pressable accessibilityRole="button" onPress={() => setSkipped(new Set([...skipped, current.item.id]))} style={styles.link}>
              <Text variant="label" tone="secondary" style={styles.bold}>Plus tard</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Je ne sais plus ce qu’est devenu ${current.item.name}`}
              onPress={() => snackbar.show(`${current.item.name} : retiré, sans compter`, forgetItems([current.item.id]))}
              style={styles.link}
            >
              <Text variant="label" tone="secondary" style={styles.bold}>Je ne sais plus</Text>
            </Pressable>
          </View>

          {list.length > 2 && (
            <Card style={{ gap: 10 }}>
              <Text variant="bodyStrong">Tu reviens après une pause ?</Text>
              <Button label={`Les ${list.length} sont déjà partis`} variant="soft" onPress={() => setBulk(true)} />
            </Card>
          )}
        </>
      )}

      <BottomSheet visible={bulk} onClose={() => setBulk(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="title2">Que sont-ils devenus ?</Text>
          <Text variant="body" tone="secondary">Une réponse franche garde tes chiffres justes. Tu pourras annuler.</Text>
          <Button label="Je ne sais plus" icon={<HelpCircle size={18} color={colors.onPrimary} />} onPress={() => goneAll('oubli')} />
          <Button label="Tous mangés" variant="outline" onPress={() => goneAll('consomme')} />
          <Button label="Tous jetés" variant="outline" onPress={() => goneAll('jete')} />
        </View>
      </BottomSheet>
      <CalendarSheet
        key={dating?.id ?? 'ferme'}
        visible={!!dating}
        value={startOfDay(new Date())}
        title={dating ? `Date de ${dating.name}` : undefined}
        onClose={() => setDating(null)}
        onConfirm={(d) => {
          if (dating) {
            const before = { expiresAt: dating.expiresAt, expiryEstimated: dating.row.expiryEstimated };
            updateItem(dating.id, { expiresAt: d, expiryEstimated: false });
            snackbar.show(`${dating.name} : ${formatLongDate(d)}`, () => updateItem(dating.id, before));
          }
          setDating(null);
        }}
      />
    </Screen>
  );
}

/** Carte du tri : glisser à droite = déjà mangé, à gauche = jeté. */
function TriCard({ entry, onEaten, onThrown }: { entry: Assessed<Stock>; onEaten: () => void; onThrown: () => void }) {
  const { colors, freshness: tones } = useTheme();
  const { item, freshness: f } = entry;
  const x = useSharedValue(0);
  const tick = () => void Haptics.selectionAsync().catch(() => {});
  const crossed = useSharedValue(false);
  const pan = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-15, 15])
    .onUpdate((e) => {
      x.value = e.translationX;
      const past = Math.abs(e.translationX) > THRESHOLD;
      if (past !== crossed.value) {
        crossed.value = past;
        scheduleOnRN(tick);
      }
    })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > THRESHOLD) {
        const right = e.translationX > 0;
        x.value = withTiming(right ? 500 : -500, { duration: 160 }, () => scheduleOnRN(right ? onEaten : onThrown));
      } else x.value = withSpring(0, { damping: 18 });
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { rotate: `${interpolate(x.value, [-300, 300], [-8, 8])}deg` }] }));
  const right = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [20, THRESHOLD], [0, 1], 'clamp') }));
  const left = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-THRESHOLD, -20], [1, 0], 'clamp') }));
  const tone = tones[f.state];
  const advice = freshnessAdvice(item, f);

  return (
    <Animated.View entering={FadeInDown.duration(180)}>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
          <Animated.View style={[styles.stamp, { left: 16, backgroundColor: colors.primarySoft }, right]}><Text variant="label" tone="primary" style={styles.bold}>Déjà mangé</Text></Animated.View>
          <Animated.View style={[styles.stamp, { right: 16, backgroundColor: tones.perime.bg }, left]}><Text variant="label" color={tones.perime.fg} style={styles.bold}>Jeté</Text></Animated.View>
          <ProductAvatar name={item.name} state={f.state} size={88} imageUri={item.row.imageUrl ?? undefined} />
          <Text variant="title2" style={styles.center} numberOfLines={2}>{item.name}</Text>
          <Text variant="label" tone="secondary">{itemSubtitle(item)}</Text>
          <FreshnessBadge state={f.state} label={f.reason === 'dlc' || f.reason === 'ouvert' ? f.label : isUnsafe(f) && f.reason !== 'inconnue' ? 'Date estimée dépassée' : f.label} />
          {advice && (
            <Animated.View entering={FadeIn} style={[styles.advice, { backgroundColor: tone.bg }]}>
              <Text variant="body" color={tone.fg} style={styles.center}>{advice}</Text>
            </Animated.View>
          )}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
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
  card: { borderWidth: 1, borderRadius: radius.cardLarge, padding: 20, gap: 10, alignItems: 'center' },
  stamp: { position: 'absolute', top: 16, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  advice: { borderRadius: 16, padding: 12, alignSelf: 'stretch' },
});
