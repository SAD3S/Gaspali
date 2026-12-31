import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronDown, ChevronRight, CookingPot, Plus, Search, Snowflake, Trash2, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, SectionList, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Chip, Text, useSnackbar } from '@/components/ui';
import { CalendarSheet } from '@/components/ui/CalendarSheet';
import { EmptyState } from '@/components/brand/EmptyState';
import { consumePart, freezeItem, setStatus, updateItem } from '@/db/inventoryRepo';
import type { InventoryRow } from '@/db/schema';
import { formatLongDate, startOfDay } from '@/domain/dates';
import { isUnsafe } from '@/domain/freshness';
import { expiryForecast, freezerExtension, normalizeText, takeOne, type Item, type LocationFilter } from '@/domain/inventory';
import { formatQuantity, isCountUnit } from '@/domain/quantity';
import { fridgeGroups, rowAction, type Assessed, type GroupId } from '@/domain/situation';
import { itemSubtitle } from '@/features/inventory/format';
import { useInventory } from '@/features/inventory/hooks';
import { PartialConsumeSheet } from '@/features/inventory/PartialConsumeSheet';
import { SwipeableItem } from '@/features/inventory/SwipeableItem';
import { useClaims } from '@/features/inventory/useClaims';
import { useFinish } from '@/features/inventory/useFinish';
import { useReservations } from '@/features/recipes/hooks';
import { updateSettings, useSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, MIN_TOUCH } from '@/theme/tokens';

type Stock = Item & { row: InventoryRow };

const FILTERS: { key: LocationFilter; label: string }[] = [
  { key: 'tout', label: 'Tout' },
  { key: 'frigo', label: 'Frigo' },
  { key: 'congelo', label: 'Congélo' },
  { key: 'placard', label: 'Placard' },
];

/**
 * Frigo : les produits rangés par ce qu'il y a à faire, avec un seul bouton par ligne.
 * Glisser = fini ou jeté ; appui long = en choisir plusieurs.
 */
export default function Frigo() {
  const { colors, freshness: tones } = useTheme();
  const snackbar = useSnackbar();
  const finishItem = useFinish();
  const items = useInventory();
  const reservations = useReservations();
  const claims = useClaims();
  const { swipeHintSeen } = useSettings();
  const params = useLocalSearchParams<{ lieu?: string; jour?: string }>();
  const [filter, setFilter] = useState<LocationFilter>('tout');
  const [day, setDay] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [calmOpen, setCalmOpen] = useState(false);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [partial, setPartial] = useState<Stock | null>(null);
  const [dating, setDating] = useState<Stock | null>(null);

  useEffect(() => {
    if (FILTERS.some((f) => f.key === params.lieu)) setFilter(params.lieu as LocationFilter);
  }, [params.lieu]);
  // Jour touché dans la semaine de l'accueil.
  useEffect(() => {
    if (params.jour) setDay(params.jour);
  }, [params.jour]);

  const selecting = selection.size > 0;
  useEffect(() => {
    if (!selecting) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelection(new Set());
      return true;
    });
    return () => back.remove();
  }, [selecting]);

  const dayInfo = useMemo(() => (day ? expiryForecast(items).find((d) => d.key === day) : undefined), [items, day]);
  const groups = useMemo(() => {
    const q = normalizeText(query);
    const inDay = dayInfo ? new Set(dayInfo.items.map((i) => i.id)) : null;
    return fridgeGroups(items.filter((i) => (filter === 'tout' || i.location === filter) && (!q || normalizeText(i.name).includes(q)) && (!inDay || inDay.has(i.id))));
  }, [items, filter, query, dayInfo]);
  const total = groups.reduce((n, g) => n + g.list.length, 0);
  // Rien d'autre à montrer, ou recherche en cours : les produits tranquilles s'affichent d'emblée.
  const showCalm = calmOpen || !!query || !!dayInfo || groups.length === 1 || selecting;
  const sections = groups.map((g) => ({ ...g, count: g.list.length, data: g.id === 'tranquille' && !showCalm ? [] : g.list }));

  const chosen = items.filter((i) => selection.has(i.id));
  const toggle = (id: string) => {
    Haptics.selectionAsync().catch(() => {});
    const next = new Set(selection);
    if (!next.delete(id)) next.add(id);
    setSelection(next);
  };

  /** « −1 » : un de moins ; au dernier, le produit est fini. */
  const onTakeOne = (item: Stock) => {
    const r = takeOne(item);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (r.finished) {
      finishItem(item.row, 'consomme');
      return;
    }
    const undo = consumePart(item.id, r.remaining, { open: r.opensPack });
    snackbar.show(`${item.name} : il en reste ${formatQuantity(r.remaining, item.unit)}`, undo);
  };

  const actionOf = (group: GroupId, a: Assessed<Stock>) => {
    const { item } = a;
    switch (rowAction(group, a, isCountUnit(item.unit))) {
      case 'jeter': return { label: 'Jeter', accessibilityLabel: `Jeter ${item.name}`, danger: true, onPress: () => finishItem(item.row, 'jete') };
      case 'dater': return { label: 'Date', accessibilityLabel: `Indiquer la date de ${item.name}`, onPress: () => setDating(item) };
      case 'verifier': return { label: 'Vérifier', accessibilityLabel: `Vérifier ${item.name}`, onPress: () => router.push('/tri') };
      case 'moins_un': return { label: '−1', accessibilityLabel: `J’en ai pris un : ${item.name}, ${formatQuantity(item.quantity, item.unit)} en stock`, onPress: () => onTakeOne(item) };
      case 'cuisiner': return { label: 'Cuisiner', accessibilityLabel: `Recettes avec ${item.name}`, onPress: () => router.navigate({ pathname: '/recettes', params: { produit: item.id } }) };
      case 'fini': return { label: 'Fini', accessibilityLabel: `${item.name} : fini`, onPress: () => finishItem(item.row, 'consomme') };
      default: return undefined;
    }
  };

  /** Même geste sur toute la sélection, annulable d'un coup. */
  const onAll = (how: 'consomme' | 'jete' | 'congelo') => {
    const rows = how === 'congelo' ? chosen.filter((i) => freezerExtension(i)) : chosen;
    const undos = rows.map((i) => (how === 'congelo' ? freezeItem(i.id) : setStatus(i.id, how)));
    const n = rows.length;
    const s = n > 1 ? 's' : '';
    setSelection(new Set());
    snackbar.show(
      how === 'congelo' ? `${n} produit${s} au congélateur` : `${n} produit${s} ${how === 'jete' ? `jeté${s}` : `fini${s}`}`,
      () => undos.forEach((u) => u()),
    );
  };
  const freezable = chosen.filter((i) => freezerExtension(i)).length;
  const undated = useMemo(() => fridgeGroups(items).flatMap((g) => g.list).filter((a) => a.freshness.estimated && a.freshness.reason === null && a.item.dateType === 'DLC').length, [items]);

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.searchRow}>
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Search size={20} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Rechercher un produit"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="Rechercher un produit"
            returnKeyType="search"
            style={[styles.input, { color: colors.text }]}
          />
          {query !== '' && (
            <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" onPress={() => setQuery('')} hitSlop={10}>
              <X size={18} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>
      <View style={styles.filters}>
        {dayInfo ? (
          <Chip label={`${formatLongDate(dayInfo.date)}  ✕`} accessibilityLabel={`Seulement le ${formatLongDate(dayInfo.date)}. Toucher pour tout voir`} selected onPress={() => { setDay(null); router.setParams({ jour: undefined }); }} />
        ) : (
          FILTERS.map((f) => <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />)
        )}
      </View>
      {undated > 0 && !query && !dayInfo && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/verifier')} style={styles.undated}>
          <Text variant="label" tone="primary" style={styles.bold}>{undated} date{undated > 1 ? 's' : ''} estimée{undated > 1 ? 's' : ''} à confirmer</Text>
          <ChevronRight size={18} color={colors.primaryText} />
        </Pressable>
      )}
      {!swipeHintSeen && total > 0 && (
        <Pressable accessibilityRole="button" accessibilityHint="Masque cette astuce" onPress={() => updateSettings({ swipeHintSeen: true })} style={[styles.hint, { backgroundColor: colors.primarySoft }]}>
          <Text variant="label" style={styles.flex}>Glisse à droite : fini. À gauche : jeté. Appui long : en choisir plusieurs.</Text>
          <X size={18} color={colors.primaryText} />
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={styles.head}>
        {selecting ? (
          <>
            <Text variant="title1" accessibilityRole="header" style={styles.flex} numberOfLines={1} adjustsFontSizeToFit>{selection.size} choisi{selection.size > 1 ? 's' : ''}</Text>
            <Button label="Annuler" variant="soft" onPress={() => setSelection(new Set())} />
          </>
        ) : (
          <>
            <Text variant="title1" accessibilityRole="header" style={styles.flex}>Frigo</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Ajouter un produit sans code-barres" onPress={() => router.push('/ajout')} style={[styles.add, { backgroundColor: colors.primarySoft }]}>
              <Plus size={22} color={colors.primaryText} />
            </Pressable>
          </>
        )}
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(a) => a.item.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderSectionHeader={({ section }) => {
          const red = section.id === 'ecarter';
          const title = `${section.title} · ${section.count}`;
          if (section.id === 'tranquille' && groups.length > 1 && !query && !dayInfo && !selecting) {
            return (
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: calmOpen }} onPress={() => setCalmOpen(!calmOpen)} style={[styles.section, styles.fold]}>
                <Text variant="overline" tone="secondary" style={styles.flex}>{title}</Text>
                {calmOpen ? <ChevronDown size={20} color={colors.textSecondary} /> : <ChevronRight size={20} color={colors.textSecondary} />}
              </Pressable>
            );
          }
          return (
            <View style={styles.section}>
              <Text variant="overline" accessibilityRole="header" color={red ? tones.perime.fg : colors.textSecondary} style={red && styles.bold}>{title}</Text>
              {section.hint && <Text variant="label" tone="secondary">{section.hint}</Text>}
            </View>
          );
        }}
        renderItem={({ item: a, section }) => {
          const { item, freshness } = a;
          return (
            <SwipeableItem
              name={item.name}
              category={item.category}
              imageUri={item.row.imageUrl ?? undefined}
              subtitle={[claims.label(item.id), itemSubtitle(item, reservations.get(item.id))].filter(Boolean).join(' · ')}
              state={freshness.state}
              badgeLabel={freshness.label}
              selected={selecting ? selection.has(item.id) : undefined}
              onPress={() => (selecting ? toggle(item.id) : router.push({ pathname: '/produit/[id]', params: { id: item.id } }))}
              onLongPress={() => toggle(item.id)}
              consumedLabel={isUnsafe(freshness) ? 'Déjà mangé' : undefined}
              onConsumed={() => finishItem(item.row, 'consomme')}
              onDiscarded={() => finishItem(item.row, 'jete')}
              action={actionOf(section.id, a)}
            />
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            {items.length === 0 ? (
              <EmptyState title="Ton frigo est vide ici" text="Scanne tes courses ou ajoute un produit frais : je te dirai quoi finir en premier.">
                <Button label="Ajouter un produit" onPress={() => router.push('/ajout')} />
              </EmptyState>
            ) : (
              <EmptyState size={90} title={dayInfo ? 'Rien ce jour-là' : query ? `Pas de « ${query} » en stock` : 'Rien ici'} />
            )}
          </View>
        }
      />

      {selecting && (
        <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(120)} style={[styles.bar, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
          <BarAction Icon={Check} label={chosen.some((i) => isUnsafe(assessOf(groups, i.id))) ? 'Déjà mangé' : 'Fini'} onPress={() => onAll('consomme')} />
          {chosen.length === 1 && !isUnsafe(assessOf(groups, chosen[0]!.id)) && (
            <BarAction Icon={ChevronDown} label="Une partie" onPress={() => { setPartial(chosen[0]!); setSelection(new Set()); }} />
          )}
          {!chosen.some((i) => isUnsafe(assessOf(groups, i.id))) && <BarAction Icon={CookingPot} label="Cuisiner" onPress={() => { const ids = [...selection].join(','); setSelection(new Set()); router.navigate({ pathname: '/recettes', params: { produit: ids } }); }} />}
          {freezable > 0 && <BarAction Icon={Snowflake} label={freezable < chosen.length ? `Congeler ${freezable}` : 'Congeler'} onPress={() => onAll('congelo')} />}
          <BarAction Icon={Trash2} label="Jeté" onPress={() => onAll('jete')} />
        </Animated.View>
      )}

      <PartialConsumeSheet
        item={partial}
        onClose={() => setPartial(null)}
        onConfirm={(remaining) => {
          if (!partial) return;
          const undo = consumePart(partial.id, remaining);
          snackbar.show(remaining === 0 ? `${partial.name} : fini` : `${partial.name} : il en reste ${formatQuantity(remaining, partial.unit)}`, undo);
          setPartial(null);
        }}
      />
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
    </SafeAreaView>
  );
}

const CALM = { state: 'frais', daysLeft: 0, label: '', usableInRecipes: true, estimated: false, reason: null } as const;
function assessOf(groups: ReturnType<typeof fridgeGroups>, id: string) {
  for (const g of groups) for (const a of g.list) if (a.item.id === id) return a.freshness;
  return CALM;
}

function BarAction({ Icon, label, onPress }: { Icon: LucideIcon; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.barAction, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon size={22} color={colors.text} />
      <Text variant="label" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.barLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bodyBold },
  content: { paddingHorizontal: 20, paddingBottom: 140 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12, minHeight: 76 },
  add: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  headerBlock: { gap: 12 },
  searchRow: { flexDirection: 'row', gap: 10 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, minHeight: 50 },
  input: { flex: 1, fontFamily: fonts.body, fontSize: 16, minHeight: MIN_TOUCH },
  filters: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  undated: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  section: { gap: 2, marginTop: 20, marginBottom: 10 },
  fold: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH, marginBottom: 4 },
  empty: { alignItems: 'center', gap: 10, marginTop: 40 },
  bar: { position: 'absolute', left: 12, right: 12, bottom: 28, flexDirection: 'row', borderRadius: 22, borderWidth: 1, paddingVertical: 6, paddingHorizontal: 4 },
  barAction: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 54 },
  barLabel: { fontSize: 12 },
});
