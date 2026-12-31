import { useLiveQuery } from '@/db/useLiveQuery';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { Archive, ArrowUpDown, Check, ListChecks, Plus, ReceiptText, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { Button, Card, Screen, showDialog, Text, useSnackbar } from '@/components/ui';
import { addItem, suggestExpiry, undoAdd } from '@/db/inventoryRepo';
import type { ShoppingRow } from '@/db/schema';
import { addShopping, clearChecked, removeShopping, repairNumberedItems, restoreShopping, setChecked, shoppingQuery } from '@/db/shoppingRepo';
import { compareAisles } from '@/domain/aisles';
import { needsDate } from '@/domain/freshness';
import { AislesSheet } from '@/features/shopping/AislesSheet';
import { useSettings } from '@/features/settings/settings';
import { LOCATION_LABELS } from '@/domain/categories';
import { SavedListsSheet } from '@/features/shopping/SavedListsSheet';
import { categoryOf, defaultForm, StoreSheet } from '@/features/shopping/StoreSheet';
import { resolveIngredient } from '@/domain/ingredientMatch';
import { alreadyInStock, alreadyMessage } from '@/domain/duplicates';
import { categoryFromKeywords } from '@/domain/receiptMatch';
import { useInventory } from '@/features/inventory/hooks';
import { parseShoppingInput } from '@/domain/shoppingInput';
import { formatQuantity } from '@/domain/quantity';
import { formatEuros } from '@/domain/stats';
import { PriceSheet } from '@/features/shopping/PriceSheet';
import { useShoppingPrices } from '@/features/shopping/useShoppingPrices';
import { EmptyState } from '@/components/brand/EmptyState';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';

/** Liste de courses partagée : les rayons dans l'ordre du magasin, puis ce qui est acheté, à ranger. */
export default function Courses() {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const { data } = useLiveQuery(shoppingQuery());
  const [text, setText] = useState('');
  const [storing, setStoring] = useState<ShoppingRow | null>(null);
  const [listsOpen, setListsOpen] = useState(false);

  const { aisleOrder } = useSettings();
  const [aislesOpen, setAislesOpen] = useState(false);
  const groups = useMemo(() => {
    const byAisle = new Map<string, ShoppingRow[]>();
    for (const r of (data ?? []).filter((x) => !x.checked).sort((a, b) => a.name.localeCompare(b.name, 'fr'))) {
      byAisle.set(r.aisle, [...(byAisle.get(r.aisle) ?? []), r]);
    }
    const compare = compareAisles(aisleOrder);
    return [...byAisle.entries()].sort((a, b) => compare(a[0], b[0]));
  }, [data, aisleOrder]);
  const bought = useMemo(() => (data ?? []).filter((r) => r.checked).sort((a, b) => a.name.localeCompare(b.name, 'fr')), [data]);
  const checkedCount = bought.length;
  const total = (data ?? []).length;
  const open = useMemo(() => (data ?? []).filter((r) => !r.checked), [data]);
  const { prices, basket } = useShoppingPrices(open);
  const [priceFor, setPriceFor] = useState<ShoppingRow | null>(null);

  const input = useRef<TextInputInstance>(null);
  const stock = useInventory();
  // « Déjà à la maison » : pour ne pas racheter ce qu'on a, relu à chaque changement du frigo.
  const atHome = useMemo(
    () => new Map(open.map((r) => [r.id, alreadyMessage(alreadyInStock(stock, { name: r.name, ingredientId: r.ingredientId, productId: r.productId }))])),
    [open, stock],
  );

  /** Tout au frigo avec des dates estimées, puis la ronde des dates pour le frais. */
  const storeAll = () => {
    const done = bought.map((r) => {
      const category = categoryOf(r);
      const form = defaultForm(category, r.quantity, r.unit);
      const s = suggestExpiry({ name: r.name, productId: r.productId, category, location: form.location });
      const item = { name: r.name, category, ...form, expiresAt: s.expiresAt, dateType: s.dateType, expiryEstimated: true, productId: r.productId };
      const id = addItem(item);
      removeShopping(r.id);
      return { id, row: r.id, undated: needsDate(item) };
    });
    const n = done.length;
    snackbar.show(`${n} produit${n > 1 ? 's' : ''} rangé${n > 1 ? 's' : ''}`, () => {
      undoAdd(done.map((d) => d.id));
      done.forEach((d) => restoreShopping(d.row));
    });
    const undated = done.filter((d) => d.undated).map((d) => d.id);
    if (!undated.length) return;
    showDialog('Lire les dates maintenant ?', `${undated.length} produit${undated.length > 1 ? 's frais ont' : ' frais a'} une date estimée. Avec l’emballage sous la main, ça prend quelques secondes.`, [
      { text: 'Plus tard', style: 'cancel' },
      { text: 'On y va', onPress: () => router.push({ pathname: '/verifier', params: { ids: undated.join(',') } }) },
    ]);
  };

  // Articles saisis avant que l'app lise les quantités (« 5 jus de pomme ») : remis en ordre une fois.
  useEffect(() => {
    repairNumberedItems();
  }, []);
  // « + » : ajoute l'article tapé et garde le clavier ouvert pour le suivant ; champ vide → on y place le curseur.
  const add = () => {
    const name = text.trim();
    if (!name) {
      input.current?.focus();
      return;
    }
    // « 5 jus de pomme » → 5 × « Jus de pomme », rangé en Boissons (ingrédient connu, sinon mots-clés).
    const parsed = parseShoppingInput(name);
    const ingredient = resolveIngredient(parsed.name);
    const ids = addShopping([
      {
        name: parsed.name,
        quantity: parsed.quantity,
        unit: parsed.unit,
        ingredientId: ingredient?.id ?? null,
        category: ingredient ? undefined : (categoryFromKeywords(parsed.name) ?? undefined),
      },
    ]);
    // « Déjà au frigo ! » : on prévient, avec « Annuler » pour retirer l'article.
    const already = alreadyMessage(alreadyInStock(stock, { name: parsed.name, ingredientId: ingredient?.id ?? null }));
    if (already && ids.length) snackbar.show(already, () => ids.forEach(removeShopping));
    setText('');
    input.current?.focus();
  };

  return (
    <Screen>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="title1" accessibilityRole="header">Courses</Text>
          {total > 0 && (
            <Text variant="label" tone="secondary">
              {open.length ? `${open.length} à acheter` : 'Tout est dans le panier'}
              {open.length > 0 ? ` · panier ≈ ${formatEuros(basket.total)}` : ''}
            </Text>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mes listes enregistrées"
          accessibilityHint="Enregistre la liste sous un nom ou réutilise une liste"
          onPress={() => setListsOpen(true)}
          style={[styles.lists, { backgroundColor: colors.primarySoft }]}
        >
          <ListChecks size={18} color={colors.primaryText} />
          <Text variant="label" tone="primary" style={styles.bold}>Mes listes</Text>
        </Pressable>
      </View>

      <View style={styles.addRow}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          placeholder="Ajouter un article"
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel="Ajouter un article à la liste"
          returnKeyType="done"
          blurOnSubmit={false}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Ajouter" accessibilityHint="Ajoute l’article tapé à la liste" onPress={add} style={[styles.addBtn, { backgroundColor: colors.primary }]}>
          <Plus size={22} color={colors.onPrimary} />
        </Pressable>
      </View>

      {total === 0 && (
        <View style={styles.empty}>
          <EmptyState title="Ta liste est vide" text="Ajoute des articles ici, les ingrédients manquants depuis une recette, ou reprends une liste enregistrée.">
            <Button label="Reprendre une liste enregistrée" variant="soft" onPress={() => setListsOpen(true)} />
          </EmptyState>
        </View>
      )}

      {groups.map(([aisle, rows]) => (
        <View key={aisle} style={{ gap: 8 }}>
          <Text variant="overline" tone="secondary" accessibilityRole="header">{aisle}</Text>
          <Card style={{ paddingVertical: 4 }}>
            {rows.map((r, i) => (
              <View key={r.id} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: false }}
                  accessibilityLabel={r.name}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setChecked(r.id, true);
                  }}
                  style={styles.check}
                >
                  <View style={[styles.box, { borderColor: colors.textSecondary }]} />
                  <View style={styles.flex}>
                    <Text variant="body">
                      {r.name}
                      {r.quantity != null ? <Text variant="label" tone="secondary">{r.unit ? `  ${formatQuantity(r.quantity, r.unit)}` : `  × ${formatQuantity(r.quantity, '')}`}</Text> : null}
                    </Text>
                    {atHome.get(r.id) && <Text variant="label" tone="primary" numberOfLines={2}>Déjà à la maison : {atHome.get(r.id)!.replace(/^Tu as déjà : |^Tu en as déjà /, '')}</Text>}
                  </View>
                </Pressable>
                {(prices.get(r.id)?.unit != null || (prices.get(r.id)?.candidates.length ?? 0) > 0) && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={prices.get(r.id)?.unit != null ? `environ ${formatEuros(prices.get(r.id)!.unit! * prices.get(r.id)!.count)}, d’où vient ce prix ?` : 'Prix inconnu, choisir un produit'}
                    onPress={() => setPriceFor(r)}
                    hitSlop={6}
                    style={styles.priceBtn}
                  >
                    <Text variant="label" tone={prices.get(r.id)?.unit != null ? 'secondary' : 'primary'} style={styles.price}>
                      {prices.get(r.id)?.unit != null ? `≈ ${formatEuros(prices.get(r.id)!.unit! * prices.get(r.id)!.count)}` : 'prix ?'}
                    </Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" accessibilityLabel={`Retirer ${r.name}`} onPress={() => {
                    removeShopping(r.id);
                    snackbar.show(`${r.name} retiré`, () => restoreShopping(r.id));
                  }} style={styles.remove}>
                  <X size={18} color={colors.textSecondary} />
                </Pressable>
              </View>
            ))}
          </Card>
        </View>
      ))}

      {groups.length > 1 && (
        <Pressable accessibilityRole="button" onPress={() => setAislesOpen(true)} style={styles.order}>
          <ArrowUpDown size={16} color={colors.primaryText} />
          <Text variant="label" tone="primary" style={styles.bold}>Ordre de mon magasin</Text>
        </Pressable>
      )}

      {checkedCount > 0 && (
        <View style={{ gap: 10 }}>
          <Text variant="title2" accessibilityRole="header">À ranger · {checkedCount}</Text>
          <Card style={{ paddingVertical: 4 }}>
            {bought.map((r, i) => (
              <Animated.View key={r.id} entering={FadeIn.duration(180)} layout={LinearTransition.duration(180)} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: true }} accessibilityLabel={r.name} onPress={() => setChecked(r.id, false)} style={styles.check}>
                  <View style={[styles.box, { borderColor: colors.primary, backgroundColor: colors.primary }]}>
                    <Check size={16} color={colors.onPrimary} />
                  </View>
                  <Text variant="body" style={styles.flex}>{r.name}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Ranger ${r.name}, choisir sa date et sa place`} onPress={() => setStoring(r)} style={styles.remove}>
                  <Archive size={18} color={colors.primaryText} />
                </Pressable>
              </Animated.View>
            ))}
          </Card>
          <Button size="lg" label="Tout ranger" onPress={storeAll} />
          <Button
            label="Retirer sans ranger"
            variant="outline"
            onPress={() => {
              const ids = clearChecked();
              snackbar.show(`${ids.length} article${ids.length > 1 ? 's' : ''} retiré${ids.length > 1 ? 's' : ''}`, () => ids.forEach(restoreShopping));
            }}
          />
        </View>
      )}

      {open.length > 0 && (
        <Text variant="label" tone="secondary" style={styles.center}>
          Panier ≈ {formatEuros(basket.total)} :{' '}
          {basket.known ? `${basket.known} prix connu${basket.known > 1 ? 's' : ''} (ton dernier prix payé ou relevés Open Prices)` : 'aucun prix connu pour l’instant'}
          {basket.averaged ? `, ${basket.averaged} article${basket.averaged > 1 ? 's' : ''} au prix moyen de sa catégorie` : ''}.
        </Text>
      )}

      {total > 0 && (
        <Button
          label="Scanner le ticket de caisse"
          variant="soft"
          icon={<ReceiptText size={18} color={colors.primaryText} />}
          accessibilityHint="Ajoute tes achats au frigo avec leurs prix, et les retire de la liste"
          onPress={() => router.push({ pathname: '/scan', params: { onglet: 'ticket' } })}
        />
      )}

      <PriceSheet row={priceFor ? (data ?? []).find((x) => x.id === priceFor.id) ?? null : null} detail={priceFor ? prices.get(priceFor.id) : undefined} onClose={() => setPriceFor(null)} />
      <AislesSheet visible={aislesOpen} onClose={() => setAislesOpen(false)} />
      <SavedListsSheet visible={listsOpen} onClose={() => setListsOpen(false)} current={data ?? []} />
      <StoreSheet
        key={storing?.id ?? 'aucun'}
        row={storing}
        onClose={() => setStoring(null)}
        onStore={(row, category, form, touched) => {
          addItem({ name: row.name, category, ...form, expiryEstimated: !touched });
          removeShopping(row.id);
          setStoring(null);
          snackbar.show(`Rangé au ${LOCATION_LABELS[form.location].toLowerCase()} : ${row.name}`);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lists: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: MIN_TOUCH, borderRadius: 999 },
  bold: { fontFamily: 'DMSans_700Bold' },
  addRow: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, minHeight: 50, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontFamily: 'DMSans_400Regular', fontSize: 16 },
  addBtn: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  order: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: MIN_TOUCH },
  empty: { alignItems: 'center', gap: 8, marginTop: 60 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  check: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: MIN_TOUCH },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  price: { fontVariant: ['tabular-nums'] },
  priceBtn: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 6 },
  remove: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
