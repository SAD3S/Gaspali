import { router, useLocalSearchParams } from 'expo-router';
import { FolderPlus, Plus, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react-native';
import { useLiveQuery } from '@/db/useLiveQuery';
import { useEffect, useMemo, useState } from 'react';
import { SectionList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomSheet, Button, Chip, Field, SegmentedControl, showDialog, Text, useSnackbar } from '@/components/ui';
import { createFolder, deleteFolder, renameFolder } from '@/db/recipesRepo';
import { shoppingQuery } from '@/db/shoppingRepo';
import { useInventory } from '@/features/inventory/hooks';
import { isNoCook, missingEquipment } from '@/domain/equipment';
import { normalizeText } from '@/domain/inventory';
import { recipeTags, savedNames, usesItem, type Suggestion } from '@/domain/recipeEngine';
import { AI_RECIPES } from '@/config';
import { AddRecipeSheet } from '@/features/recipes/AddRecipeSheet';
import { WeekPlanner } from '@/features/planning/WeekPlanner';
import { RecipeCard, RecipeVisual } from '@/features/recipes/RecipeCard';
import { useAllRecipes, useRecipeOrganization, useRescueFormulas, useSuggestions } from '@/features/recipes/hooks';
import { useSettings } from '@/features/settings/settings';
import { EmptyState } from '@/components/brand/EmptyState';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH, radius } from '@/theme/tokens';

type Vue = 'idees' | 'semaine';
type Quick = 'pour-toi' | 'favoris' | 'mes-recettes' | 'rapide' | 'sans-cuisson' | 'vegetarien' | 'sans-gluten';
const QUICK: { key: Quick; label: string }[] = [
  { key: 'pour-toi', label: 'Pour toi' },
  { key: 'favoris', label: 'Favoris' },
  { key: 'mes-recettes', label: 'Mes recettes' },
  { key: 'rapide', label: '≤ 30 min' },
  { key: 'sans-cuisson', label: 'Sans cuisson' },
  { key: 'vegetarien', label: 'Végétarien' },
  { key: 'sans-gluten', label: 'Sans gluten' },
];

/** Onglet Recettes : suggestions anti-gaspi, filtres, tags, dossiers, ajout et import. */
export default function Recettes() {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const params = useLocalSearchParams<{ filtre?: Quick; vue?: Vue; produit?: string }>();
  const [view, setView] = useState<Vue>(params.vue === 'semaine' ? 'semaine' : 'idees');
  const all = useAllRecipes();
  const suggestions = useSuggestions();
  const org = useRecipeOrganization();
  const [quick, setQuick] = useState<Quick>(params.filtre ?? 'pour-toi');
  const [folder, setFolder] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [filters, setFilters] = useState(false);
  const { data: shoppingRows } = useLiveQuery(shoppingQuery());
  const shopping = shoppingRows ?? [];
  const items = useInventory();
  const formulas = useRescueFormulas();
  // Arrivée depuis le frigo : seulement les recettes qui utilisent ces produits.
  const [wanted, setWanted] = useState<string[]>([]);
  useEffect(() => {
    if (!params.produit) return;
    setWanted(params.produit.split(','));
    setView('idees');
    setQuick('pour-toi');
    setFolder(null);
    setTag(null);
    setQuery('');
    router.setParams({ produit: undefined });
  }, [params.produit]);
  const wantedItems = items.filter((i) => wanted.includes(i.id));
  const openRecipe = (id: string) => router.push({ pathname: '/recettes/[id]', params: { id } });
  const [adding, setAdding] = useState(false);

  const { equipment } = useSettings();
  const hiddenByEquipment = useMemo(() => {
    const owned = new Set(equipment);
    return all.filter((r) => r.source !== 'perso' && missingEquipment(r, owned).length > 0).length;
  }, [all, equipment]);

  const currentFolder = org.folders.find((f) => f.id === folder) ?? null;
  const bySuggestion = useMemo(() => new Map(suggestions.map((s) => [s.recipe.id, s])), [suggestions]);

  // Tags proposés : ceux des recettes perso puis les plus courants.
  const tags = useMemo(() => {
    const count = new Map<string, number>();
    for (const r of all) for (const t of recipeTags(r)) count.set(t, (count.get(t) ?? 0) + (r.source === 'base' ? 1 : 100));
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t).filter((t) => t !== 'végétarien' && t !== 'sans gluten').slice(0, 14);
  }, [all]);

  const list = useMemo(() => {
    const q = normalizeText(query);
    // Ordre « Pour toi » : celui du moteur ; les recettes exclues (allergènes) n'y figurent pas.
    let rows: { recipe: (typeof all)[number]; s?: Suggestion }[] = suggestions.map((s) => ({ recipe: s.recipe, s }));
    if (quick === 'favoris') rows = rows.filter((r) => org.favorites.has(r.recipe.id));
    if (quick === 'mes-recettes') rows = rows.filter((r) => r.recipe.source !== 'base');
    if (quick === 'rapide') rows = rows.filter((r) => r.recipe.minutes <= 30);
    if (quick === 'sans-cuisson') rows = rows.filter((r) => isNoCook(r.recipe));
    if (quick === 'vegetarien') rows = rows.filter((r) => recipeTags(r.recipe).includes('végétarien'));
    if (quick === 'sans-gluten') rows = rows.filter((r) => recipeTags(r.recipe).includes('sans gluten'));
    if (wantedItems.length) {
      // Celles qui en utilisent le plus d'abord ; l'ordre du moteur départage.
      const uses = (r: (typeof rows)[number]) => (r.s ? wantedItems.filter((i) => usesItem(r.s!, i.id)).length : 0);
      rows = rows.map((r) => ({ r, n: uses(r) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.r);
    }
    if (folder) rows = rows.filter((r) => org.byFolder.get(folder)?.has(r.recipe.id));
    if (tag) rows = rows.filter((r) => recipeTags(r.recipe).includes(tag));
    if (q) rows = rows.filter((r) => normalizeText(r.recipe.title).includes(q) || r.recipe.ingredients.some((i) => normalizeText(i.name ?? i.ingredientId ?? '').includes(q)));
    return rows;
  }, [suggestions, quick, folder, tag, query, org, all, wanted, items]);

  const quickLabel = quick === 'pour-toi' ? null : QUICK.find((f) => f.key === quick)!.label;
  const active = [
    ...wantedItems.map((i) => ({ key: i.id, label: i.name, clear: () => setWanted((w) => w.filter((x) => x !== i.id)) })),
    ...(quickLabel ? [{ key: 'quick', label: quickLabel, clear: () => setQuick('pour-toi') }] : []),
    ...(currentFolder ? [{ key: 'folder', label: currentFolder.name, clear: () => setFolder(null) }] : []),
    ...(tag ? [{ key: 'tag', label: `#${tag}`, clear: () => setTag(null) }] : []),
  ];
  const filtered = active.length > 0 || query.trim().length > 0;
  const shownFormulas = wantedItems.length ? formulas.filter((s) => wantedItems.some((i) => usesItem(s, i.id))) : filtered ? [] : formulas;

  // Sans filtre : la meilleure idée en grand, puis ce qu'on peut faire tout de suite, puis le rapide.
  const sections = useMemo(() => {
    type Section = { title: string; data: typeof list; big?: boolean };
    if (filtered) return list.length ? [{ title: `${list.length} recette${list.length > 1 ? 's' : ''}`, data: list } as Section] : [];
    const [first, ...rest] = list;
    if (!first) return [];
    const ready = rest.filter((r) => r.s?.allAvailable);
    const express = rest.filter((r) => !r.s?.allAvailable && r.recipe.minutes <= 20);
    const others = rest.filter((r) => !r.s?.allAvailable && r.recipe.minutes > 20);
    return ([
      { title: '', data: [first], big: true },
      { title: `Tout est là · ${ready.length}`, data: ready },
      { title: `Express, 20 min ou moins · ${express.length}`, data: express },
      { title: `Autres idées · ${others.length}`, data: others },
    ] as Section[]).filter((x) => x.data.length);
  }, [list, filtered]);

  const header = (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <View style={styles.searchRow}>
        <View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Search size={20} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Recette ou ingrédient"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="Rechercher une recette"
            style={[styles.input, { color: colors.text }]}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={active.length ? `Filtres, ${active.length} actif${active.length > 1 ? 's' : ''}` : 'Filtres'}
          onPress={() => setFilters(true)}
          style={[styles.filter, { backgroundColor: active.length ? colors.primarySoft : colors.surface, borderColor: active.length ? colors.primary : colors.border }]}
        >
          <SlidersHorizontal size={20} color={active.length ? colors.primaryText : colors.text} />
        </Pressable>
      </View>

      {active.length > 0 && (
        <View style={styles.wrapRow}>
          {active.map((f) => (
            <Pressable key={f.key} accessibilityRole="button" accessibilityLabel={`Retirer le filtre ${f.label}`} onPress={f.clear} style={[styles.active, { backgroundColor: colors.primarySoft }]}>
              <Text variant="label" tone="primary" style={styles.bold} numberOfLines={1}>{f.label}</Text>
              <X size={16} color={colors.primaryText} />
            </Pressable>
          ))}
        </View>
      )}

      {currentFolder && (
        <View style={[styles.folderBar, { backgroundColor: colors.surface2 }]}>
          <Text variant="label" style={[styles.bold, { flex: 1 }]} numberOfLines={1}>Dossier « {currentFolder.name} »</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Renommer le dossier ${currentFolder.name}`} onPress={() => setRenaming(currentFolder.name)} hitSlop={6} style={styles.folderAction}>
            <Text variant="label" tone="primary" style={styles.bold}>Renommer</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Supprimer le dossier ${currentFolder.name}`}
            onPress={() =>
              showDialog(`Supprimer « ${currentFolder.name} » ?`, 'Les recettes ne sont pas supprimées, seulement retirées du dossier.', [
                { text: 'Annuler', style: 'cancel' },
                {
                  text: 'Supprimer',
                  style: 'destructive',
                  onPress: () => {
                    deleteFolder(currentFolder.id);
                    setFolder(null);
                  },
                },
              ])
            }
            hitSlop={6}
            style={styles.folderAction}
          >
            <Text variant="label" tone="urgent" style={styles.bold}>Supprimer</Text>
          </Pressable>
        </View>
      )}

      {shownFormulas.length > 0 && (
        <View style={{ gap: 10 }}>
          <View>
            <Text variant="title2" accessibilityRole="header">Formules de sauvetage</Text>
            <Text variant="label" tone="secondary">Rien à acheter : des bases remplies avec ton frigo.</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.formulas}>
            {shownFormulas.map((f) => {
              const saved = savedNames(f).slice(0, 2);
              return (
                <Pressable
                  key={f.recipe.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${f.recipe.title}, ${f.recipe.minutes} minutes`}
                  onPress={() => openRecipe(f.recipe.id)}
                  style={({ pressed }) => [styles.formula, { backgroundColor: colors.surface, borderColor: colors.surface, opacity: pressed ? 0.85 : 1 }]}
                >
                  <RecipeVisual recipe={f.recipe} size="100%" height={96} rounded={14} />
                  <Text variant="bodyStrong" numberOfLines={2} style={styles.formulaTitle}>{f.recipe.title}</Text>
                  <Text variant="label" tone={saved.length ? 'primary' : 'secondary'} numberOfLines={2}>
                    {saved.length ? `Sauve ${saved.join(', ').toLowerCase()}` : `${f.recipe.minutes} min`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );

  const footer = filtered ? undefined : (
    <View style={{ gap: 12, marginTop: 20 }}>
      {AI_RECIPES && (
        <Pressable accessibilityRole="button" accessibilityLabel="Invente-moi une recette avec l’IA" onPress={() => router.push('/recettes/ia')} style={[styles.ai, { backgroundColor: colors.primarySoft }]}>
          <Sparkles size={22} color={colors.primaryText} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong" tone="primary">Invente-moi une recette</Text>
            <Text variant="label" tone="primary">Une idée sur mesure avec ce qui périme bientôt</Text>
          </View>
        </Pressable>
      )}
      {hiddenByEquipment > 0 && (
        <Pressable accessibilityRole="link" onPress={() => router.push('/preferences')} style={styles.hidden}>
          <Text variant="label" tone="primary">
            {hiddenByEquipment} recette{hiddenByEquipment > 1 ? 's' : ''} masquée{hiddenByEquipment > 1 ? 's' : ''} faute de matériel · Modifier
          </Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={styles.fixed}>
        <View style={styles.head}>
          <Text variant="title1" accessibilityRole="header" style={{ flex: 1 }}>Cuisine</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une recette" onPress={() => setAdding(true)} style={[styles.round, { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }]}>
            <Plus size={22} color={colors.primaryText} />
          </Pressable>
        </View>
        <SegmentedControl<Vue>
          accessibilityLabel="Recettes ou planning de la semaine"
          value={view}
          onChange={(v) => setView(v)}
          options={[
            { value: 'idees', label: 'Idées' },
            { value: 'semaine', label: 'Ma semaine' },
          ]}
        />
      </View>
      {view === 'semaine' ? (
        <WeekPlanner />
      ) : (
      <SectionList
        sections={sections}
        keyExtractor={(r) => r.recipe.id}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (section.title ? <Text variant="overline" tone="secondary" accessibilityRole="header" style={styles.section}>{section.title}</Text> : null)}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item, section }) => (
          <RecipeCard
            recipe={item.recipe}
            suggestion={item.s ?? bySuggestion.get(item.recipe.id)}
            favorite={org.favorites.has(item.recipe.id)}
            shopping={shopping}
            big={section.big}
            onPress={() => openRecipe(item.recipe.id)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            {currentFolder ? (
              <EmptyState mood="clin" title="Ce dossier est vide" text="Ouvre une recette et touche l’icône dossier pour l’y ranger." />
            ) : quick === 'favoris' ? (
              <EmptyState mood="clin" title="Pas encore de favoris" text="Touche le cœur sur une recette pour la retrouver ici." />
            ) : quick === 'mes-recettes' ? (
              <EmptyState title="Pas encore de recette perso" text="Écris-la, importe-la d’un site ou prends-la en photo.">
                <Button label="Ajouter une recette" variant="soft" onPress={() => setAdding(true)} />
              </EmptyState>
            ) : wantedItems.length ? (
              <EmptyState mood="clin" size={90} title="Pas de recette toute faite" text={shownFormulas.length ? 'Mais une formule ci-dessus les utilise.' : 'Essaie avec un seul produit, ou cherche un autre ingrédient.'} />
            ) : (
              <EmptyState mood="oups" size={90} title="Aucune recette ne correspond" text="Essaie un autre mot ou retire un filtre." />
            )}
          </View>
        }
      />
      )}

      <BottomSheet visible={newFolder !== null} onClose={() => setNewFolder(null)}>
        <View style={{ gap: 14 }}>
          <Text variant="title2">Nouveau dossier</Text>
          <Field label="Nom" value={newFolder ?? ''} onChangeText={setNewFolder} placeholder="Desserts du dimanche" maxLength={40} autoFocus />
          <Button
            label="Créer"
            disabled={!newFolder?.trim()}
            onPress={() => {
              const id = createFolder(newFolder!);
              setFolder(id);
              setNewFolder(null);
              snackbar.show('Dossier créé : ouvre une recette et touche l’icône dossier pour l’y ranger');
            }}
          />
        </View>
      </BottomSheet>
      <BottomSheet visible={filters} onClose={() => setFilters(false)}>
        <ScrollView style={{ maxHeight: 560, flexShrink: 1 }} contentContainerStyle={{ gap: 14 }}>
          <Text variant="title2">Filtres</Text>
          <View style={styles.wrapRow}>
            {QUICK.map((f) => <Chip key={f.key} label={f.label} selected={quick === f.key} onPress={() => setQuick(f.key)} />)}
          </View>
          <Text variant="bodyStrong">Dossiers</Text>
          <View style={styles.wrapRow}>
            {org.folders.map((f) => (
              <Chip key={f.id} label={`${f.name} · ${org.byFolder.get(f.id)?.size ?? 0}`} selected={folder === f.id} onPress={() => setFolder(folder === f.id ? null : f.id)} />
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Créer un dossier"
              onPress={() => {
                setFilters(false);
                setNewFolder('');
              }}
              style={[styles.addFolder, { borderColor: colors.border }]}
            >
              <FolderPlus size={18} color={colors.primaryText} />
              <Text variant="label" tone="primary" style={styles.bold}>Dossier</Text>
            </Pressable>
          </View>
          <Text variant="bodyStrong">Envie de…</Text>
          <View style={styles.wrapRow}>
            {tags.map((t) => <Chip key={t} label={t} selected={tag === t} onPress={() => setTag(tag === t ? null : t)} />)}
          </View>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              setFilters(false);
              router.push('/preferences');
            }}
            style={styles.hidden}
          >
            <Text variant="label" tone="primary">Mon matériel et mes régimes</Text>
          </Pressable>
          <Button size="lg" label={`Voir ${list.length} recette${list.length > 1 ? 's' : ''}`} onPress={() => setFilters(false)} />
          {active.length > 0 && (
            <Button
              label="Tout effacer"
              variant="outline"
              onPress={() => {
                setQuick('pour-toi');
                setFolder(null);
                setTag(null);
                setWanted([]);
              }}
            />
          )}
        </ScrollView>
      </BottomSheet>
      <BottomSheet visible={renaming !== null} onClose={() => setRenaming(null)}>
        <View style={{ gap: 14 }}>
          <Text variant="title2">Renommer le dossier</Text>
          <Field label="Nom" value={renaming ?? ''} onChangeText={setRenaming} maxLength={40} autoFocus />
          <Button
            label="Enregistrer"
            disabled={!renaming?.trim()}
            onPress={() => {
              if (currentFolder && renaming) renameFolder(currentFolder.id, renaming);
              setRenaming(null);
            }}
          />
        </View>
      </BottomSheet>
      <AddRecipeSheet visible={adding} onClose={() => setAdding(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fixed: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, gap: 12 },
  content: { padding: 20, paddingTop: 4, paddingBottom: 60 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  searchRow: { flexDirection: 'row', gap: 10 },
  filter: { width: 50, minHeight: 50, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  active: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, minHeight: MIN_TOUCH, maxWidth: '100%' },
  bleed: { marginHorizontal: -20 },
  formulas: { gap: 10, paddingHorizontal: 20 },
  formula: { width: 164, borderWidth: 1, borderRadius: radius.card, padding: 10, gap: 6 },
  formulaTitle: { minHeight: 44 },
  section: { marginTop: 18, marginBottom: 10 },
  hidden: { minHeight: MIN_TOUCH, justifyContent: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, minHeight: 50 },
  input: { flex: 1, fontFamily: 'DMSans_400Regular', fontSize: 16, minHeight: MIN_TOUCH },
  addFolder: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: MIN_TOUCH, borderRadius: radius.chip, borderWidth: 1, borderStyle: 'dashed' },
  empty: { alignItems: 'center', gap: 12, marginTop: 40 },
  ai: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, minHeight: 64 },
  bold: { fontFamily: 'DMSans_700Bold' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  folderBar: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 14, paddingLeft: 14, paddingRight: 4 },
  folderAction: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 10 },
});
