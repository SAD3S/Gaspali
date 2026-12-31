import { CalendarDays, Camera, Minus, Plus, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Button, ProductAvatar, Sheet, Text } from '@/components/ui';
import { CalendarSheet } from '@/components/ui/CalendarSheet';
import { LOCATION_LABELS } from '@/domain/categories';
import { formatShortDate } from '@/domain/dates';
import { alreadyInStock, alreadyMessage } from '@/domain/duplicates';
import type { Item } from '@/domain/inventory';
import { entryReady, type MultiEntry } from '@/domain/multiScan';
import { formatQuantity } from '@/domain/quantity';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';

interface Props {
  entries: MultiEntry[];
  stock: (Item & { row?: { productId?: string | null } })[];
  onChange: (id: string, patch: Partial<MultiEntry>) => void;
  onRemove: (id: string) => void;
  /** Ouvre le détail d'un produit (contenance, rayon, prix). */
  onOpen: (e: MultiEntry) => void;
  /** Deux dates différentes pour le même produit. */
  onSplit: (id: string) => void;
  /** Lire la date sur l'emballage (null : pas de caméra). */
  onReadDate: ((e: MultiEntry) => void) | null;
  onAddAll: () => void;
  /** Code-barres abîmé ou pas de caméra : le saisir. */
  onManual: () => void;
}

/** Les produits scannés : corrigeables d'une touche, ajoutés d'un coup. */
export function MultiScanList({ entries, stock, onChange, onRemove, onOpen, onSplit, onReadDate, onAddAll, onManual }: Props) {
  const [dateFor, setDateFor] = useState<MultiEntry | null>(null);
  const ready = entries.filter(entryReady).length;
  const missingName = entries.filter((e) => e.status === 'unknown' && !e.name.trim()).length;
  const loading = entries.some((e) => e.status === 'loading');

  return (
    <Sheet style={styles.sheet}>
      <View style={styles.head}>
        <Text variant="title2">{entries.length} produit{entries.length > 1 ? 's' : ''} scanné{entries.length > 1 ? 's' : ''}</Text>
        <Pressable accessibilityRole="button" onPress={onManual} hitSlop={10}>
          <Text variant="label" tone="primary" style={styles.bold}>Saisir un code</Text>
        </Pressable>
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {entries.map((e) => (
          <Row key={e.id} entry={e} stock={stock} onChange={(patch) => onChange(e.id, patch)} onRemove={() => onRemove(e.id)} onDate={() => setDateFor(e)}
            onOpen={() => onOpen(e)}
            onSplit={() => onSplit(e.id)}
            onReadDate={onReadDate ? () => onReadDate(e) : null} />
        ))}
      </ScrollView>
      {missingName > 0 && (
        <Text variant="label" tone="urgent" style={styles.center}>
          Donne un nom {missingName > 1 ? `aux ${missingName} produits inconnus` : 'au produit inconnu'} pour l’ajouter.
        </Text>
      )}
      <Button
        size="lg"
        label={loading && ready === 0 ? 'Recherche…' : `Tout ajouter (${ready})`}
        disabled={ready === 0 || ready < entries.length}
        onPress={onAddAll}
      />
      {dateFor && (
        <CalendarSheet
          visible
          value={dateFor.expiresAt}
          title={dateFor.name || 'Date du produit'}
          onClose={() => setDateFor(null)}
          onConfirm={(d) => {
            onChange(dateFor.id, { expiresAt: d, dateTouched: true });
            setDateFor(null);
          }}
        />
      )}
    </Sheet>
  );
}

function Row({ entry: e, stock, onChange, onRemove, onDate, onOpen, onSplit, onReadDate }: {
  entry: MultiEntry;
  stock: Props['stock'];
  onChange: (patch: Partial<MultiEntry>) => void;
  onRemove: () => void;
  onDate: () => void;
  onOpen: () => void;
  onSplit: () => void;
  onReadDate: (() => void) | null;
}) {
  const { colors, freshness } = useTheme();
  const already = useMemo(
    () => (e.name.trim() ? alreadyMessage(alreadyInStock(stock, { name: e.name, productId: e.productId })) : null),
    [stock, e.name, e.productId],
  );
  const btn = [styles.small, { backgroundColor: colors.surface }];

  return (
    <View style={[styles.row, { backgroundColor: colors.surface2 }]}>
      {e.status === 'loading' ? (
        <View style={[styles.avatarSlot, { backgroundColor: colors.surface }]}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Détail de ${e.name || 'ce produit'}`} onPress={onOpen}>
          <ProductAvatar name={e.name || '?'} category={e.category} size={44} imageUri={e.imageUrl ?? undefined} />
        </Pressable>
      )}
      <View style={styles.flex}>
        {e.status === 'unknown' ? (
          <TextInput
            value={e.name}
            onChangeText={(name) => onChange({ name })}
            placeholder="Nom du produit"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={`Nom du produit ${e.code}`}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: e.name.trim() ? colors.surface : freshness.urgent.fg }]}
          />
        ) : (
          <Text variant="bodyStrong" numberOfLines={2} onPress={e.status === 'found' ? onOpen : undefined}>{e.status === 'loading' ? 'Recherche du produit…' : e.name}</Text>
        )}
        <View style={styles.meta}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Date : ${formatShortDate(e.expiresAt)}${e.dateTouched ? '' : ', estimée'}. Changer`}
            onPress={onDate}
            hitSlop={8}
            style={styles.date}
          >
            <CalendarDays size={14} color={e.dateTouched ? colors.primaryText : freshness.a_verifier.fg} />
            <Text variant="label" color={e.dateTouched ? colors.primaryText : freshness.a_verifier.fg} style={styles.bold}>
              {e.dateTouched ? '' : '≈ '}{formatShortDate(e.expiresAt)}
            </Text>
          </Pressable>
          {!e.dateTouched && onReadDate && e.status !== 'loading' && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Lire la date de ${e.name || 'ce produit'}`} onPress={onReadDate} hitSlop={10}>
              <Camera size={16} color={colors.primaryText} />
            </Pressable>
          )}
          <Text variant="label" tone="secondary" numberOfLines={1}>
            {LOCATION_LABELS[e.location]}
            {e.status === 'found' && e.packQuantity > 0 ? ` · ${formatQuantity(e.packQuantity, e.packUnit)}` : ''}
          </Text>
        </View>
        {e.count > 1 && (
          <Pressable accessibilityRole="button" onPress={onSplit} hitSlop={6}>
            <Text variant="label" tone="primary" style={[styles.bold, styles.small12]}>Dates différentes ?</Text>
          </Pressable>
        )}
        {already && <Text variant="label" tone="primary" numberOfLines={1} style={styles.small12}>Déjà au frigo : {already.replace(/^Tu as déjà : |^Tu en as déjà /, '')}</Text>}
      </View>
      <View style={styles.count}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={e.count > 1 ? `Un de moins : ${e.name}` : `Retirer ${e.name || 'ce produit'}`}
          onPress={() => (e.count > 1 ? onChange({ count: e.count - 1 }) : onRemove())}
          style={btn}
        >
          {e.count > 1 ? <Minus size={16} color={colors.text} /> : <X size={16} color={colors.text} />}
        </Pressable>
        <Text variant="bodyStrong" style={styles.countValue} accessibilityLabel={`${e.count} exemplaire${e.count > 1 ? 's' : ''}`}>{e.count}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Un de plus : ${e.name}`} onPress={() => onChange({ count: e.count + 1 })} style={btn}>
          <Plus size={16} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, gap: 10 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, padding: 10 },
  avatarSlot: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, marginTop: 2 },
  date: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  bold: { fontFamily: 'DMSans_700Bold' },
  small12: { fontSize: 12 },
  input: { fontFamily: 'DMSans_500Medium', fontSize: 15, borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 10, minHeight: 40 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  countValue: { minWidth: 22, textAlign: 'center' },
  small: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
