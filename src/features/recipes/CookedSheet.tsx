import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { BottomSheet, Button, Chip, SegmentedControl, Stepper, Text, useSnackbar } from '@/components/ui';
import { addLeftover, consumePart, LEFTOVER_DAYS } from '@/db/inventoryRepo';
import { updateMeal } from '@/db/mealPlanRepo';
import { formatDuration } from '@/domain/inventory';
import { formatNumber, formatQuantity, stepFor } from '@/domain/quantity';
import type { CookProposal } from '@/domain/recipeEngine';
import { useBoxes } from '@/features/boxes/useBoxes';

export interface Cooked {
  title: string;
  proposals: CookProposal[];
  /** Repas du planning à marquer « cuisiné ». */
  mealId?: string;
}

/**
 * Fin de recette en une seule feuille : ce qu'il reste de chaque produit, puis les parts à garder.
 * Une seule validation, une seule annulation.
 */
export function CookedSheet({ cooked, onClose, onDone }: { cooked: Cooked | null; onClose: () => void; onDone?: () => void }) {
  if (!cooked) return null;
  return <Content cooked={cooked} onClose={onClose} onDone={onDone ?? onClose} />;
}

function Content({ cooked, onClose, onDone }: { cooked: Cooked; onClose: () => void; onDone: () => void }) {
  const snackbar = useSnackbar();
  const { height } = useWindowDimensions();
  const [edited, setEdited] = useState<Record<string, number>>({});
  const [portions, setPortions] = useState(0);
  const [place, setPlace] = useState<'frigo' | 'congelo'>('frigo');
  const [box, setBox] = useState<number | null>(null);
  const { free } = useBoxes();
  const days = LEFTOVER_DAYS[place];
  const value = (p: CookProposal) => edited[p.item.id] ?? p.remaining;

  const save = () => {
    const used = cooked.proposals.filter((p) => value(p) < p.item.quantity);
    const undos = used.map((p) => consumePart(p.item.id, value(p)));
    if (cooked.mealId) {
      const id = cooked.mealId;
      updateMeal(id, { done: true });
      undos.push(() => updateMeal(id, { done: false }));
    }
    if (portions > 0) {
      undos.push(addLeftover({ name: `Restes : ${cooked.title}`, portions, place, box }));
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const parts = [
      used.length ? `${used.length} produit${used.length > 1 ? 's' : ''} mis à jour` : null,
      portions ? `restes à finir d’ici ${formatDuration(days)}` : null,
    ].filter(Boolean);
    snackbar.show(parts.length ? `C’est noté : ${parts.join(', ')}` : 'C’est noté', () => undos.reverse().forEach((u) => u()));
    onDone();
  };

  return (
    <BottomSheet visible onClose={onClose}>
      <ScrollView style={{ maxHeight: height * 0.8 }} contentContainerStyle={{ gap: 14 }}>
        <Text variant="title2">C’est cuisiné !</Text>
        {cooked.proposals.length > 0 && <Text variant="label" tone="secondary">Ce qu’il reste dans ton frigo. Ajuste si besoin.</Text>}
        {cooked.proposals.map((p) => {
          const left = value(p);
          return (
            <View key={p.item.id} style={styles.row}>
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={1}>{p.item.name}</Text>
                <Text variant="label" tone={left === 0 ? 'primary' : 'secondary'}>
                  {left === 0 ? 'Fini' : `Il reste ${formatQuantity(left, p.item.unit)}`}{!p.exact && edited[p.item.id] === undefined ? ' · à ajuster' : ''}
                </Text>
              </View>
              <Stepper
                label={`reste de ${p.item.name}`}
                value={left}
                min={0}
                step={p.item.quantity <= 1 ? 0.25 : stepFor(p.item.unit)}
                format={(v) => (v === 0 ? '0' : formatNumber(v))}
                onChange={(v) => setEdited((e) => ({ ...e, [p.item.id]: Math.min(p.item.quantity, v) }))}
              />
            </View>
          );
        })}
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">Des restes du plat ?</Text>
            <Text variant="label" tone="secondary">{portions ? `À finir d’ici ${formatDuration(days)}` : 'Aucun, tout est mangé'}</Text>
          </View>
          <Stepper label="parts restantes" value={portions} min={0} max={12} onChange={setPortions} format={(v) => (v ? `${v} part${v > 1 ? 's' : ''}` : '0')} />
        </View>
        {portions > 0 && (
          <SegmentedControl<'frigo' | 'congelo'>
            accessibilityLabel="Où ranger les restes"
            value={place}
            onChange={setPlace}
            options={[{ value: 'frigo', label: 'Au frigo' }, { value: 'congelo', label: 'Au congélateur' }]}
          />
        )}
        {portions > 0 && free.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text variant="label" tone="secondary">Dans une boîte étiquetée ?</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {free.map((n) => <Chip key={n} label={`Boîte ${n}`} selected={box === n} onPress={() => setBox(box === n ? null : n)} />)}
            </ScrollView>
          </View>
        )}
        <Button size="lg" label="C’est noté" onPress={save} />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
