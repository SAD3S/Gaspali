import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check, Heart, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { EmptyState } from '@/components/brand/EmptyState';
import { BackHeader, Button, Card, Screen, Text, useSnackbar } from '@/components/ui';
import { missingIngredients, savedNames, type Recipe, type Suggestion } from '@/domain/recipeEngine';
import { useDinner } from '@/features/dinner/useDinner';
import { missingText } from '@/features/recipes/MissingLine';
import { useRecipesById, useSuggestions } from '@/features/recipes/hooks';
import { RecipeVisual } from '@/features/recipes/RecipeCard';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}` : (names[0] ?? ''));

/** « On mange quoi ? » : trois plats, chacun répond ; dès qu'un plat dit à tout le monde, il est au menu. */
export default function Diner() {
  const snackbar = useSnackbar();
  const d = useDinner();
  const { dinner, shared, others, me } = d;
  const byId = useRecipesById();
  const suggestions = useSuggestions();
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const moment = d.slot === 'midi' ? 'ce midi' : 'ce soir';
  const recipes = (dinner?.ids ?? d.ideas.map((s) => s.recipe.id)).flatMap((id) => byId.get(id) ?? []);
  const bySuggestion = new Map(suggestions.map((s) => [s.recipe.id, s]));
  const answeredBy = others.filter((m) => dinner?.answered.has(m.userId)).map((m) => m.displayName);
  const waiting = others.filter((m) => !dinner?.answered.has(m.userId)).map((m) => m.displayName);
  const iAnswered = !!dinner?.answered.has(me);
  const chosen = dinner?.chosen && d.meal !== 'annule' ? byId.get(dinner.chosen) : undefined;
  const cancelled = !!dinner?.chosen && d.meal === 'annule';

  const answer = (id: string, yes: boolean) => {
    Haptics.selectionAsync().catch(() => {});
    d.answer(id, yes);
  };
  const more = () => {
    const all = new Set([...seen, ...recipes.map((r) => r.id)]);
    setSeen(all);
    if (!d.more(all)) {
      setSeen(new Set());
      snackbar.show('Je n’ai pas d’autre idée avec ton frigo. Regarde dans Recettes.');
    }
  };
  const myAnswer = (id: string): boolean | undefined => dinner?.answers.get(me)?.get(id);
  // J'ai répondu, mais l'autre aime un plat que je n'ai pas noté.
  const oneMore = !iAnswered && !!dinner?.answers.get(me)?.size && others.length > 0;

  if (chosen) {
    return (
      <Screen>
        <BackHeader title="On mange quoi ?" />
        <EmptyState mood="joie" title="C’est décidé !" text={`${chosen.title}, ${moment}.${dinner?.decided ? ' J’ai tranché pour vous.' : shared ? ' Vous êtes d’accord.' : ''}`} />
        <Card style={{ gap: 12 }}>
          <Dish recipe={chosen} suggestion={d.meal ? undefined : bySuggestion.get(chosen.id)} servings={d.servings} />
          {d.meal === null && <Button label="Mettre au menu" onPress={() => d.settle()} />}
          <Button
            label="Voir la recette"
            variant={d.meal ? 'primary' : 'soft'}
            onPress={() => router.push({ pathname: '/recettes/[id]', params: { id: chosen.id, portions: String(d.servings), ...(d.meal ? { plan: dinner!.id } : {}) } })}
          />
        </Card>
        <Button
          label="Changer d’avis"
          variant="outline"
          onPress={() => {
            d.cancelMeal();
            more();
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <BackHeader title="On mange quoi ?" />
      {recipes.length === 0 ? (
        <EmptyState title="Pas d’idée pour l’instant" text="Ajoute ce que tu as au frigo : je te proposerai trois plats avec.">
          <Button label="Voir toutes les recettes" onPress={() => router.navigate('/recettes')} />
        </EmptyState>
      ) : (dinner?.stuck || cancelled) ? (
        <EmptyState
          mood="clin"
          title={cancelled ? 'On recommence ?' : shared ? 'Pas d’accord cette fois' : 'Rien ne te dit ?'}
          text={cancelled ? 'Le plat a été retiré du menu.' : shared ? 'Trois autres idées, ou je choisis pour vous.' : 'J’ai d’autres idées, ou je choisis pour toi.'}
        >
          <View style={styles.actions}>
            <Button label="D’autres idées" onPress={more} style={styles.flex} />
            <Button label="Pépin tranche" variant="outline" onPress={d.pepinDecides} style={styles.flex} />
          </View>
        </EmptyState>
      ) : (
        <>
          <Text variant="body" tone="secondary">
            {shared
              ? iAnswered
                ? `C’est noté. On attend ${list(waiting) || 'la suite'}.`
                : oneMore && waiting.length < others.length
                  ? 'Presque ! Dis-moi aussi pour les plats que tu n’as pas notés.'
                  : `Réponds pour ${moment}. Dès qu’un plat vous va à tous, je le mets au menu.`
              : `Choisis pour ${moment} : je le mets au menu, et ce qui manque aux courses.`}
          </Text>
          {answeredBy.length > 0 && !iAnswered && (
            <Text variant="label" tone="primary" style={styles.bold}>{list(answeredBy)} {answeredBy.length > 1 ? 'ont' : 'a'} déjà répondu.</Text>
          )}
          {recipes.map((r) => (
            <Card key={r.id} style={{ gap: 12 }}>
              <Dish recipe={r} suggestion={bySuggestion.get(r.id)} servings={d.servings} />
              <View style={styles.actions}>
                <Answer label={`Pas ${moment}`} Icon={X} on={myAnswer(r.id) === false} onPress={() => answer(r.id, false)} dish={r.title} />
                <Answer label={shared ? 'Ça me dit' : 'Je prends'} Icon={shared ? Heart : Check} on={myAnswer(r.id) === true} strong onPress={() => answer(r.id, true)} dish={r.title} />
              </View>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

function Dish({ recipe, suggestion, servings }: { recipe: Recipe; suggestion?: Suggestion; servings: number }) {
  const saved = suggestion ? savedNames(suggestion).slice(0, 3) : [];
  const missing = suggestion ? missingIngredients(suggestion, servings) : [];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${recipe.title}, ${recipe.minutes} minutes`}
      accessibilityHint="Voir la recette"
      onPress={() => router.push({ pathname: '/recettes/[id]', params: { id: recipe.id, portions: String(servings) } })}
      style={styles.dish}
    >
      <RecipeVisual recipe={recipe} size={72} rounded={18} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={2}>{recipe.title}</Text>
        <Text variant="label" tone="secondary">{recipe.minutes} min · {servings} pers.</Text>
        {saved.length > 0 && <Text variant="label" tone="primary" style={styles.bold}>Sauve {saved.join(', ').toLowerCase()}</Text>}
        {suggestion && <Text variant="label" tone="secondary">{missing.length ? `À acheter : ${missingText(missing)}` : 'Tu as tout'}</Text>}
      </View>
    </Pressable>
  );
}

function Answer({ label, Icon, on, strong = false, onPress, dish }: { label: string; Icon: typeof X; on: boolean; strong?: boolean; onPress: () => void; dish: string }) {
  const { colors } = useTheme();
  const bg = on ? (strong ? colors.primary : colors.surface2) : strong ? colors.primarySoft : colors.surface;
  const fg = on && strong ? colors.onPrimary : strong ? colors.primaryText : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${label} : ${dish}`}
      onPress={onPress}
      style={[styles.answer, { backgroundColor: bg, borderColor: strong ? bg : on ? colors.text : colors.border }]}
    >
      <Icon size={18} color={fg} strokeWidth={2.4} />
      <Text variant="bodyStrong" color={fg}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bodyBold },
  dish: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  actions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  answer: { flex: 1, minHeight: 50, borderRadius: 16, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
});
