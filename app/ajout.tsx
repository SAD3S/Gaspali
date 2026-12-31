import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Camera, Check, ChevronLeft, Plus, Search, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AisleIcon, Button, Chip, ProductAvatar, Text, useSnackbar } from '@/components/ui';
import { FRESH_PRESETS, type FreshPreset } from '@/data/freshProducts';
import { addItem, lastPaidPrice, suggestExpiry, undoAdd } from '@/db/inventoryRepo';
import { CATEGORY_LIST, getCategory, LOCATION_LABELS, type CategoryId, type Location } from '@/domain/categories';
import { addDays, formatShortDate } from '@/domain/dates';
import { defaultExpiry, normalizeText } from '@/domain/inventory';
import { formatQuantity } from '@/domain/quantity';
import type { PriceHint } from '@/domain/prices';
import { ItemForm, type ItemFormValue } from '@/features/inventory/ItemForm';
import { pickProductPhoto } from '@/services/photos';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';

/** Les rayons dans l'ordre de la liste : légumes et fruits d'abord. */
const AISLES = [...new Set(FRESH_PRESETS.map((p) => p.category))].map(getCategory);

interface Draft {
  name: string;
  category: CategoryId;
  form: ItemFormValue;
  /** La date vient d'une durée par défaut, pas de l'emballage. */
  estimated: boolean;
  /** Photo prise à l'ajout (fruits, légumes, restes…). */
  imageUrl?: string | null;
}

function draftFromPreset(p: FreshPreset): Draft {
  // Une date lue lors d'un achat précédent vaut mieux que la durée type.
  const learned = suggestExpiry({ name: p.name, category: p.category, location: p.location });
  return {
    name: p.name,
    category: p.category,
    estimated: true,
    form: { dateType: learned.from ? learned.dateType : getCategory(p.category).dateType, expiresAt: learned.from ? learned.expiresAt : addDays(new Date(), p.days), quantity: p.quantity, unit: p.unit, location: p.location },
  };
}

function draftFromName(name: string, category: CategoryId = 'autre'): Draft {
  const c = getCategory(category);
  return {
    name,
    category,
    estimated: true,
    form: { dateType: c.dateType, expiresAt: defaultExpiry(category, c.location), quantity: 1, unit: 'pièce', location: c.location },
  };
}

/**
 * Sans code-barres : on coche ce qu'on a (fruits, légumes, vrac) et tout part au frigo d'un coup.
 * Appui long ou nom tapé : le détail d'un seul produit.
 */
export default function Ajout() {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  const matches = useMemo(() => {
    const q = normalizeText(query);
    return q ? FRESH_PRESETS.filter((p) => normalizeText(p.name).includes(q)) : FRESH_PRESETS;
  }, [query]);

  const toggle = (name: string) => {
    Haptics.selectionAsync().catch(() => {});
    const next = new Set(picked);
    if (!next.delete(name)) next.add(name);
    setPicked(next);
  };

  const addPicked = () => {
    const ids = FRESH_PRESETS.filter((p) => picked.has(p.name)).map((p) => {
      const d = draftFromPreset(p);
      return addItem({ name: d.name, category: d.category, ...d.form, expiryEstimated: true });
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    snackbar.show(`${ids.length} produit${ids.length > 1 ? 's' : ''} ajouté${ids.length > 1 ? 's' : ''}`, () => undoAdd(ids));
    router.back();
  };

  const save = (another: boolean) => {
    if (!draft || !draft.name.trim()) return;
    addItem({ name: draft.name, category: draft.category, ...draft.form, expiryEstimated: draft.estimated, imageUrl: draft.imageUrl ?? null });
    snackbar.show(`Ajouté au ${LOCATION_LABELS[draft.form.location].toLowerCase()} : ${draft.name}`);
    if (another) {
      setDraft(null);
      setQuery('');
    } else router.back();
  };

  const setCategory = (category: CategoryId) => {
    if (!draft) return;
    const c = getCategory(category);
    setDraft({
      ...draft,
      category,
      form: { ...draft.form, dateType: c.dateType, location: c.location, expiresAt: defaultExpiry(category, c.location) },
    });
  };

  const changeLocation = (location: Location) => {
    if (!draft) return;
    // Si la date n'a pas été saisie à la main, on la recalcule pour le nouvel emplacement.
    setDraft({
      ...draft,
      form: { ...draft.form, location, ...(draft.estimated ? { expiresAt: defaultExpiry(draft.category, location) } : {}) },
    });
  };

  // Dernier prix payé pour un produit du même nom (ticket, scan ou saisie précédente).
  const lastName = draft?.name.trim() ?? '';
  const lastHint = useMemo((): PriceHint[] => {
    const last = lastName.length > 2 ? lastPaidPrice(null, lastName) : null;
    return last ? [{ amount: last.value, label: `Ton dernier prix (${formatShortDate(last.at)})` }] : [];
  }, [lastName]);

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={draft ? 'Retour à la liste' : 'Fermer'}
          onPress={() => (draft ? setDraft(null) : router.back())}
          style={[styles.round, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {draft ? <ChevronLeft size={22} color={colors.text} /> : <X size={22} color={colors.text} />}
        </Pressable>
        <Text variant="title2" accessibilityRole="header">Ajouter un produit</Text>
        <View style={{ width: MIN_TOUCH }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        {!draft ? (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Search size={20} color={colors.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Tomates, baguette, reste de lasagnes…"
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel="Nom du produit"
                returnKeyType="next"
                onSubmitEditing={() => query.trim() && setDraft(matches[0] && normalizeText(matches[0].name) === normalizeText(query) ? draftFromPreset(matches[0]) : draftFromName(query.trim()))}
                style={[styles.input, { color: colors.text }]}
              />
            </View>

            {query.trim().length > 0 && !matches.some((m) => normalizeText(m.name) === normalizeText(query)) && (
              <Pressable accessibilityRole="button" onPress={() => setDraft(draftFromName(query.trim()))} style={[styles.row, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                <View style={[styles.plus, { backgroundColor: colors.primarySoft }]}>
                  <Plus size={20} color={colors.primaryText} />
                </View>
                <Text variant="bodyStrong" style={styles.flex}>Ajouter « {query.trim()} »</Text>
              </Pressable>
            )}

            <Text variant="overline" tone="secondary">{query ? 'Suggestions' : 'Coche ce que tu as'}</Text>
            <Text variant="label" tone="secondary">Appui long : quantité, date, photo.</Text>
            {AISLES.map((c) => {
              const inAisle = matches.filter((p) => p.category === c.id);
              if (!inAisle.length) return null;
              return (
                <View key={c.id} style={styles.aisle}>
                  <View style={styles.aisleHead}>
                    <AisleIcon category={c.id} size={20} color={colors.primary} />
                    <Text variant="bodyStrong" accessibilityRole="header">{c.label}</Text>
                  </View>
                  <View style={styles.grid}>
                    {inAisle.map((p) => {
                      const on = picked.has(p.name);
                      return (
                        <Pressable
                          key={p.name}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={`${p.name}, ${formatQuantity(p.quantity, p.unit)}, environ ${p.days} jours`}
                          accessibilityHint="Appui long pour régler la quantité et la date"
                          onPress={() => toggle(p.name)}
                          onLongPress={() => setDraft(draftFromPreset(p))}
                          style={[styles.cell, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primarySoft : colors.surface }]}
                        >
                          {on && <Check size={16} color={colors.primaryText} strokeWidth={3} />}
                          <Text variant="body" color={on ? colors.primaryText : colors.text}>{p.name}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.nameRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={draft.imageUrl ? 'Changer la photo' : 'Prendre une photo du produit'}
                onPress={async () => {
                  const uri = await pickProductPhoto('camera').catch(() => null);
                  if (uri) setDraft((d) => (d ? { ...d, imageUrl: uri } : d));
                }}
              >
                <ProductAvatar name={draft.name || '?'} category={draft.category} size={56} imageUri={draft.imageUrl ?? undefined} />
                <View style={[styles.photoBadge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <Camera size={14} color={colors.text} />
                </View>
              </Pressable>
              <TextInput
                value={draft.name}
                onChangeText={(name) => setDraft({ ...draft, name })}
                accessibilityLabel="Nom du produit"
                style={[styles.nameInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
              />
            </View>

            <Text variant="overline" tone="secondary">Catégorie</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {CATEGORY_LIST.map((c) => (
                <Chip key={c.id} label={c.label} selected={draft.category === c.id} onPress={() => setCategory(c.id)} />
              ))}
            </ScrollView>

            <ItemForm
              showPrice
              priceHints={lastHint}
              value={draft.form}
              onChange={(form) => setDraft({ ...draft, form, estimated: draft.estimated && form.expiresAt === draft.form.expiresAt })}
              onLocationChange={changeLocation}
            />
            {draft.estimated && (
              <Text variant="label" tone="secondary">Date estimée selon le type de produit — ajuste-la si tu la connais.</Text>
            )}

            <View style={{ gap: 10, marginTop: 4 }}>
              <Button size="lg" label="Ajouter" onPress={() => save(false)} disabled={!draft.name.trim()} />
              <Button label="Ajouter et en saisir un autre" variant="outline" onPress={() => save(true)} disabled={!draft.name.trim()} />
            </View>
          </ScrollView>
        )}
        {!draft && picked.size > 0 && (
          <View style={[styles.bottom, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
            <Button size="lg" label={`Ajouter ${picked.size} produit${picked.size > 1 ? 's' : ''}`} onPress={addPicked} />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  photoBadge: { position: 'absolute', right: -4, bottom: -4, width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  round: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, minHeight: 50 },
  input: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 16, minHeight: MIN_TOUCH },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 18, padding: 10, minHeight: 60 },
  aisle: { gap: 10, marginTop: 6 },
  aisleHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14 },
  bottom: { padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
  plus: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nameInput: { flex: 1, fontFamily: 'BricolageGrotesque_700Bold', fontSize: 20, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, minHeight: 52 },
});
