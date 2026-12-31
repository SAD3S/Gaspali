import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { EmptyState } from '@/components/brand/EmptyState';
import { BackHeader, Button, Card, Field, FreshnessBadge, ProductAvatar, Screen, SegmentedControl, Stepper, Text, useSnackbar } from '@/components/ui';
import { addLeftover, consumePart, LEFTOVER_DAYS, setBox } from '@/db/inventoryRepo';
import { MAX_BOX } from '@/domain/boxes';
import { daysBetween } from '@/domain/dates';
import { assess, freshnessAdvice, isUnsafe } from '@/domain/freshness';
import { formatDuration, takeOne } from '@/domain/inventory';
import { formatQuantity } from '@/domain/quantity';
import { useBoxes } from '@/features/boxes/useBoxes';
import { itemSubtitle } from '@/features/inventory/format';
import { useFinish } from '@/features/inventory/useFinish';
import { useTheme } from '@/theme/ThemeProvider';

/** Une boîte scannée : ce qu'il y a dedans, ou ce qu'on y met. Le QR sert indéfiniment. */
export default function Boite() {
  const { n: param } = useLocalSearchParams<{ n: string }>();
  const n = Number(param);
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const finishItem = useFinish();
  const boxes = useBoxes();
  const [name, setName] = useState('');
  const [portions, setPortions] = useState(1);
  const [place, setPlace] = useState<'frigo' | 'congelo'>('frigo');

  if (!Number.isInteger(n) || n < 1 || n > MAX_BOX) {
    return (
      <Screen>
        <BackHeader title="Boîte" />
        <EmptyState mood="oups" title="Cette étiquette n’est pas une boîte Gaspalli" />
      </Screen>
    );
  }

  const item = boxes.itemIn(n);
  if (item) {
    const f = assess(item);
    const advice = freshnessAdvice(item, f);
    const ago = daysBetween(item.addedAt, new Date());
    const several = item.quantity > 1;
    return (
      <Screen>
        <BackHeader title={`Boîte ${n}`} />
        <Card style={{ gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, voir la fiche`} onPress={() => router.push({ pathname: '/produit/[id]', params: { id: item.id } })} style={styles.row}>
            <ProductAvatar name={item.name} category={item.category} imageUri={item.row.imageUrl ?? undefined} size={60} />
            <View style={styles.flex}>
              <Text variant="title2">{item.name}</Text>
              <Text variant="label" tone="secondary">
                {[itemSubtitle(item), ago <= 0 ? 'rangé aujourd’hui' : ago === 1 ? 'rangé hier' : `rangé il y a ${ago} jours`].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <ChevronRight size={20} color={colors.textSecondary} />
          </Pressable>
          <View style={styles.row}><FreshnessBadge state={f.state} label={f.label} /></View>
          {advice && <Text variant="body" tone="secondary">{advice}</Text>}
        </Card>
        {isUnsafe(f) ? (
          <>
            <Button size="lg" label="Jeté" onPress={() => finishItem(item.row, 'jete')} />
            <Button label="Déjà mangé" variant="outline" onPress={() => finishItem(item.row, 'consomme')} />
          </>
        ) : (
          <>
            <Button size="lg" label="Tout est fini" onPress={() => finishItem(item.row, 'consomme')} />
            {several && (
              <Button
                label="J’en prends une part"
                variant="soft"
                onPress={() => {
                  const r = takeOne(item);
                  const undo = consumePart(item.id, r.remaining, { open: r.opensPack });
                  snackbar.show(`Il en reste ${formatQuantity(r.remaining, item.unit)}`, undo);
                }}
              />
            )}
            <Button label="Jeté" variant="outline" onPress={() => finishItem(item.row, 'jete')} />
          </>
        )}
        <Button label="Plus dans cette boîte" variant="outline" onPress={() => snackbar.show(`Boîte ${n} libérée, ${item.name} reste au frais`, setBox(item.id, null))} />
      </Screen>
    );
  }

  const store = () => {
    const undo = addLeftover({ name: name.trim(), portions, place, box: n });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    snackbar.show(`Boîte ${n} : à finir d’ici ${formatDuration(LEFTOVER_DAYS[place])}`, undo);
    setName('');
  };

  return (
    <Screen>
      <BackHeader title={`Boîte ${n}`} />
      <Text variant="body" tone="secondary">Elle est libre. Qu’est-ce que tu y mets ?</Text>
      {boxes.loose.length > 0 && (
        <Card style={{ paddingVertical: 6 }}>
          {boxes.loose.map((i, k) => (
            <Pressable
              key={i.id}
              accessibilityRole="button"
              onPress={() => snackbar.show(`${i.name} : boîte ${n}`, setBox(i.id, n))}
              style={[styles.loose, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
            >
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={1}>{i.name}</Text>
                <Text variant="label" tone="secondary">{itemSubtitle(i)}</Text>
              </View>
              <Text variant="label" tone="primary">C’est ça</Text>
            </Pressable>
          ))}
        </Card>
      )}
      <Card style={{ gap: 14 }}>
        <Field label={boxes.loose.length ? 'Ou autre chose' : 'Le plat'} value={name} onChangeText={setName} placeholder="Lasagnes, soupe de courge…" maxLength={60} />
        <View style={styles.row}>
          <Text variant="bodyStrong" style={styles.flex}>Parts</Text>
          <Stepper label="parts" value={portions} min={1} max={12} onChange={setPortions} />
        </View>
        <SegmentedControl<'frigo' | 'congelo'>
          accessibilityLabel="Où ranger la boîte"
          value={place}
          onChange={setPlace}
          options={[{ value: 'frigo', label: 'Au frigo' }, { value: 'congelo', label: 'Au congélateur' }]}
        />
        <Text variant="label" tone="secondary">À finir d’ici {formatDuration(LEFTOVER_DAYS[place])}.</Text>
        <Button size="lg" label={`Ranger dans la boîte ${n}`} disabled={!name.trim()} onPress={store} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  loose: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
});
