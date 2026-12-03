import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BottomSheet, Button, Stepper, Text } from '@/components/ui';
import { remainingOptions } from '@/domain/inventory';
import { formatQuantity, roundForUnit, stepFor } from '@/domain/quantity';

interface Props {
  /** Produit concerné ; null = feuille fermée. */
  item: { name: string; quantity: number; unit: string } | null;
  onClose: () => void;
  /** Quantité restante choisie (0 = tout est consommé). */
  onConfirm: (remaining: number) => void;
}

/** « Il en reste combien ? » : fiche produit et appui long sur une carte de l'inventaire. */
export function PartialConsumeSheet({ item: current, onClose, onConfirm }: Props) {
  // Le dernier produit reste affiché pendant que la feuille se referme.
  const last = useRef(current);
  if (current) last.current = current;
  const item = last.current;
  const open = !!current;
  const [remaining, setRemaining] = useState(0);
  // À chaque ouverture (pas à chaque mise à jour du produit) : la moitié par défaut.
  useEffect(() => {
    if (item) setRemaining(roundForUnit(item.quantity / 2, item.unit) || 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <BottomSheet visible={open} onClose={onClose}>
      {item && (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 2 }}>
            <Text variant="title2">Il en reste combien ?</Text>
            <Text variant="label" tone="secondary">{item.name} : {formatQuantity(item.quantity, item.unit)} en stock</Text>
          </View>
          <View style={styles.wrap}>
            {remainingOptions(item.quantity).map((o) => (
              <Button
                key={o.label}
                label={o.label}
                variant={remaining === roundForUnit(o.value, item.unit) ? 'primary' : 'outline'}
                onPress={() => setRemaining(roundForUnit(o.value, item.unit))}
              />
            ))}
          </View>
          <View style={styles.between}>
            <Text variant="bodyStrong">Reste</Text>
            <Stepper
              label="quantité restante"
              value={remaining}
              min={0}
              step={item.unit === 'kg' || item.unit === 'L' ? (item.quantity <= 1 ? 0.05 : 0.1) : item.quantity <= 1 ? 0.25 : stepFor(item.unit)}
              format={(q) => formatQuantity(q, item.unit)}
              onChange={(q) => setRemaining(Math.min(item.quantity, q))}
            />
          </View>
          <Button size="lg" label={remaining === 0 ? 'Tout est consommé' : 'Valider'} onPress={() => onConfirm(remaining)} />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
