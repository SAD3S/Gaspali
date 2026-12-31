import { router } from 'expo-router';
import { BellRing, Search, Settings, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Pepin } from '@/components/brand/Pepin';
import { Button, Card, ProductCard, Screen, Text, useSnackbar } from '@/components/ui';
import { addMeal, removeMeal } from '@/db/mealPlanRepo';
import type { InventoryRow } from '@/db/schema';
import { formatHeaderDate } from '@/domain/dates';
import { MEAL_KINDS, nextSlot } from '@/domain/dinner';
import { expiryForecast, type Item } from '@/domain/inventory';
import { formatTime } from '@/domain/notifications';
import { dayKey, type Slot } from '@/domain/planner';
import { savedNames, type Suggestion } from '@/domain/recipeEngine';
import { fridgeSituation, situationMessage, type Situation, type SituationLevel } from '@/domain/situation';
import { useMembers } from '@/features/account/hooks';
import { ChallengeCard } from '@/features/achievements/ChallengeCard';
import { useProgress } from '@/features/achievements/hooks';
import { WeekDots } from '@/features/achievements/WeekDots';
import { CheckupCard } from '@/features/checkup/CheckupCard';
import { useCheckup } from '@/features/checkup/useCheckup';
import { DinnerCall } from '@/features/dinner/DinnerCall';
import { useDinner } from '@/features/dinner/useDinner';
import { FreezeTip } from '@/features/inventory/FreezeTip';
import { itemSubtitle } from '@/features/inventory/format';
import { useInventory } from '@/features/inventory/hooks';
import { WeekStrip } from '@/features/inventory/WeekStrip';
import { usePlan, useRecipesById, useReservations, useSuggestions } from '@/features/recipes/hooks';
import { MissingLine } from '@/features/recipes/MissingLine';
import { RecipeVisual } from '@/features/recipes/RecipeCard';
import { updateSettings, useSettings } from '@/features/settings/settings';
import { getPermission, notificationsSupported, requestPermission, type PermissionState } from '@/services/notifications';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, type FreshnessState } from '@/theme/tokens';

/** Proposition d'activer les rappels, au bon moment (dès qu'il y a des produits), une seule fois. */
function NotificationPrompt({ hasItems }: { hasItems: boolean }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const settings = useSettings();
  const [permission, setPermission] = useState<PermissionState | null>(null);

  useEffect(() => {
    if (notificationsSupported) getPermission().then(setPermission).catch(() => {});
  }, []);

  if (!notificationsSupported || !settings.loaded || settings.notificationPromptDone || !hasItems || permission !== 'undetermined') return null;
  const { hour, minute } = settings.notifications;

  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.promptHead}>
        <View style={[styles.promptIcon, { backgroundColor: colors.primarySoft }]}>
          <BellRing size={22} color={colors.primaryText} />
        </View>
        <Text variant="bodyStrong" style={{ flex: 1 }}>Ne laisse plus rien périmer</Text>
      </View>
      <Text variant="body" tone="secondary">
        Un seul rappel par jour, à {formatTime(hour, minute)}, et seulement s’il y a des produits à finir.
      </Text>
      <View style={styles.promptActions}>
        <Button
          label="Activer les rappels"
          style={{ flex: 1 }}
          onPress={async () => {
            const p = await requestPermission();
            setPermission(p);
            updateSettings({ notificationPromptDone: true });
            if (p === 'granted') snackbar.show(`Rappels activés à ${formatTime(hour, minute)}`);
          }}
        />
        <Button label="Plus tard" variant="outline" onPress={() => updateSettings({ notificationPromptDone: true })} />
      </View>
    </Card>
  );
}

/** Bouton de la carte d'état : le geste qui fait avancer, un seul. */
const STATE_ACTION: Partial<Record<SituationLevel, { label: string; go: () => void }>> = {
  vide: { label: 'Scanner un produit', go: () => router.push('/scan') },
  danger: { label: 'Faire le tri', go: () => router.push('/tri') },
  verifier: { label: 'Faire le tri', go: () => router.push('/tri') },
  dates: { label: 'Confirmer les dates', go: () => router.push('/verifier') },
};

const STATE_TONE: Record<SituationLevel, FreshnessState> = { vide: 'frais', danger: 'perime', verifier: 'a_verifier', finir: 'urgent', dates: 'bientot', tranquille: 'frais' };

/** Première carte : l'état du frigo, dans l'ordre dépassé, inconnu, à finir, tranquille. */
function StateCard({ situation }: { situation: Situation<Item & { row: InventoryRow }> }) {
  const { colors, freshness } = useTheme();
  const reservations = useReservations();
  const { level } = situation;
  const message = situationMessage(situation);
  const action = STATE_ACTION[level];
  const finishing = situation.toFinish.slice(0, 3);
  const calm = level === 'tranquille' || level === 'vide' || level === 'dates';
  // Toute la carte prend la couleur de la situation : on sait où on en est avant de lire.
  const tone = freshness[STATE_TONE[level]];
  return (
    <View style={[styles.state, { backgroundColor: tone.bg }]}>
      <View style={styles.stateHead}>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={[styles.stateTitle, { color: tone.fg }]}>{message.title}</Text>
          <Text variant="body">{message.text}</Text>
        </View>
        <Pepin size={92} float mood={level === 'danger' ? 'oups' : level === 'verifier' ? 'clin' : level === 'tranquille' ? 'joie' : 'sourire'} />
      </View>
      {action && <Button size="lg" label={action.label} onPress={action.go} />}
      {!calm && finishing.length > 0 && level !== 'finir' && <Text variant="overline">À finir aussi</Text>}
      {finishing.length > 0 && (
        <View style={[styles.stateList, { backgroundColor: colors.surface }]}>
          {finishing.map(({ item, freshness: f }) => (
            <ProductCard
              key={item.id}
              variant="row"
              name={item.name}
              category={item.category}
              imageUri={item.row.imageUrl ?? undefined}
              subtitle={itemSubtitle(item, reservations.get(item.id))}
              state={f.state}
              badgeLabel={f.label}
              onPress={() => router.push({ pathname: '/produit/[id]', params: { id: item.id } })}
            />
          ))}
        </View>
      )}
      {situation.toFinish.length > 3 && (
        <Pressable accessibilityRole="link" onPress={() => router.navigate('/inventaire')} style={styles.more}>
          <Text variant="label" color={tone.fg} style={styles.bold}>Et {situation.toFinish.length - 3} autre{situation.toFinish.length > 4 ? 's' : ''}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Ce midi ou ce soir : le repas prévu ; sinon l'idée qui sauve le plus, à prévoir en une touche. */
function TonightCard({ idea }: { idea: Suggestion | null }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const plan = usePlan();
  const byId = useRecipesById();
  const suggestions = useSuggestions();
  const members = useMembers();
  const dinner = useDinner();
  const now = new Date();
  const today = dayKey(now);
  // Le midi reste affiché jusqu'à 15 h, ensuite on montre le soir.
  const slot: Slot = nextSlot(now);
  const meal = plan
    .filter((e) => e.date === today && !e.done && byId.has(e.recipeId) && (e.slot === 'soir' || now.getHours() < 15))
    .sort((a, b) => (a.slot === b.slot ? 0 : a.slot === 'midi' ? -1 : 1))[0];
  // Un choix à deux est en cours : il passe avant l'idée du jour.
  if (!meal && dinner.shared && dinner.dinner && !dinner.dinner.chosen) return <DinnerCall state={dinner} />;
  const recipe = meal ? byId.get(meal.recipeId)! : idea?.recipe;
  if (!recipe) return null;
  const moment = (meal?.slot ?? slot) === 'midi' ? 'Ce midi' : 'Ce soir';
  const suggestion = meal ? suggestions.find((s) => s.recipe.id === recipe.id) : idea;
  const saved = suggestion ? savedNames(suggestion).slice(0, 3) : [];
  const servings = meal?.servings ?? Math.max(2, members.length);

  return (
    <Card style={{ gap: 12 }}>
      <Text variant="overline" tone="secondary">{moment}{meal ? ' · au menu' : ''}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${moment} : ${recipe.title}, ${recipe.minutes} minutes`}
        onPress={() => router.push({ pathname: '/recettes/[id]', params: { id: recipe.id, portions: String(servings), ...(meal ? { plan: meal.id } : {}) } })}
        style={styles.tonight}
      >
        <RecipeVisual recipe={recipe} size={72} rounded={18} />
        <View style={styles.flex}>
          <Text variant="title2" numberOfLines={2}>{recipe.title}</Text>
          <Text variant="label" tone="secondary">{recipe.minutes} min · {servings} pers.</Text>
          {saved.length > 0 && <Text variant="label" tone="primary" style={styles.bold} numberOfLines={1}>Sauve {saved.join(', ').toLowerCase()}</Text>}
        </View>
      </Pressable>
      {suggestion && <MissingLine suggestion={suggestion} servings={servings} />}
      {meal ? (
        <Button label="Cuisiner" onPress={() => router.push({ pathname: '/recettes/[id]', params: { id: recipe.id, plan: meal.id, portions: String(meal.servings) } })} />
      ) : (
        <View style={styles.tonightActions}>
          <Button
            label="Je la prévois"
            variant="soft"
            style={styles.flex}
            onPress={() => {
              const id = addMeal(today, slot, recipe.id, servings);
              snackbar.show(`${recipe.title} : ${moment.toLowerCase()}`, () => removeMeal(id));
            }}
          />
          <Button label={dinner.shared ? 'Choisir à deux' : '3 idées'} variant="outline" style={styles.flex} onPress={() => router.push('/diner')} />
        </View>
      )}
    </Card>
  );
}

/** Accueil : une chose à faire d'abord, le repas du soir, la semaine, les progrès. Dans cet ordre, avec la semaine en tête. */
export default function Accueil() {
  const today = new Date();
  const items = useInventory();
  // Un frigo vide, c'est souvent qu'on a tout fini : l'arbre et la semaine restent affichés.
  const { started } = useProgress();
  const suggestions = useSuggestions();
  // L'idée du soir : la mieux classée qui sauve un produit pressé, hors recettes déjà prévues.
  const plan = usePlan();
  const planned = new Set(plan.filter((e) => !e.done && e.date >= dayKey(today)).map((e) => e.recipeId));
  const idea = suggestions.find((sg) => MEAL_KINDS.has(sg.recipe.kind) && sg.urgentUsed + sg.soonUsed > 0 && !planned.has(sg.recipe.id)) ?? null;
  const situation = fridgeSituation(items, today);
  const forecast = expiryForecast(items, today);
  const checkup = useCheckup();
  const calmEnough = situation.level !== 'danger' && situation.level !== 'verifier';

  return (
    <Screen thread={1}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="label" tone="secondary">{formatHeaderDate(today)}</Text>
          <Text variant="title1" accessibilityRole="header">Bonjour !</Text>
        </View>
        <IconButton Icon={Search} label="Rechercher un produit, une recette ou un article" onPress={() => router.push('/recherche')} />
        <IconButton Icon={Settings} label="Paramètres" onPress={() => router.push('/plus')} />
      </View>

      {started && <WeekDots />}
      <StateCard situation={situation} />
      {/* Une seule demande à la fois : pas de proposition tant qu'il y a un tri à faire. */}
      {calmEnough && (checkup.due ? <CheckupCard count={checkup.doubts.length} /> : <FreezeTip items={items} />)}
      {calmEnough && !checkup.due && <NotificationPrompt hasItems={items.length > 0} />}
      <TonightCard idea={idea} />
      {started && <ChallengeCard />}
      {items.length > 0 && (
        <Card style={{ gap: 8 }}>
          <Text variant="bodyStrong" accessibilityRole="header">Tes 7 prochains jours</Text>
          <WeekStrip days={forecast} onSelect={(jour) => router.navigate({ pathname: '/inventaire', params: { jour } })} />
        </Card>
      )}
    </Screen>
  );
}

function IconButton({ Icon, label, onPress }: { Icon: LucideIcon; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Icon size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bodyBold },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 48, height: 48, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  state: { borderRadius: 30, padding: 18, gap: 14 },
  stateTitle: { fontFamily: fonts.title, fontSize: 28, lineHeight: 32, marginBottom: 4 },
  stateList: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  stateHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  more: { minHeight: 36, justifyContent: 'center' },
  tonight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tonightActions: { flexDirection: 'row', gap: 10 },
  promptHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  promptIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  promptActions: { flexDirection: 'row', gap: 10 },
});
