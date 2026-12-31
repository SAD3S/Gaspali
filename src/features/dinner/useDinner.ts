import { useEffect, useMemo } from 'react';
import { useSnackbar } from '@/components/ui';
import { answerMenu, dinnerMeal, dinnerQuery, proposeMenu } from '@/db/dinnerRepo';
import { addMeal, removeMeal } from '@/db/mealPlanRepo';
import { addShopping, removeShopping, shoppingQuery } from '@/db/shoppingRepo';
import { useLiveQuery } from '@/db/useLiveQuery';
import { startOfDay } from '@/domain/dates';
import { currentDinner, dinnerChoices, nextSlot, SOLO, tieBreak, type Dinner } from '@/domain/dinner';
import { dayKey, subtractShoppingList } from '@/domain/planner';
import { missingIngredients, type Suggestion } from '@/domain/recipeEngine';
import { roundForShopping } from '@/domain/units';
import { useMembers } from '@/features/account/hooks';
import { usePlan, useSuggestions } from '@/features/recipes/hooks';
import { ownership } from '@/sync/outbox';

/** Où en est le choix du prochain repas, sans calculer d'idées (léger, pour l'accueil et les avis). */
export function useDinnerState() {
  const members = useMembers();
  const now = new Date();
  const date = dayKey(now);
  const slot = nextSlot(now);
  const { data } = useLiveQuery(dinnerQuery(startOfDay(now)), [date]);
  const me = ownership().userId ?? SOLO;
  const dinner = useMemo(() => currentDinner(data ?? [], date, slot, members.map((m) => m.userId)), [data, date, slot, members]);
  return { dinner, date, slot, me, members, shared: members.length > 1, others: members.filter((m) => m.userId !== me) };
}

/** « On mange quoi ? » pour le prochain repas : les trois plats, les réponses de chacun, l'accord. */
export function useDinner() {
  const { dinner, date, slot, me, members, shared, others } = useDinnerState();
  const suggestions = useSuggestions();
  const { show } = useSnackbar();
  // Suivi en direct : prévoir ou annuler un repas change l'état affiché.
  const plan = usePlan();
  // Tant que personne n'a répondu, les plats suivent le stock ; ensuite, ce sont ceux de la proposition.
  const ideas = useMemo(() => dinnerChoices(suggestions), [suggestions]);
  const servings = dinner?.servings ?? Math.max(2, members.length);
  const meal = useMemo(() => (dinner ? dinnerMeal(dinner.id) : null), [dinner, plan]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Le plat retenu va au menu, et ce qui manque aux courses. */
  const settle = (d: Dinner) => {
    if (!d.chosen || dinnerMeal(d.id)) return;
    const s = suggestions.find((x) => x.recipe.id === d.chosen);
    addMeal(d.date, d.slot, d.chosen, d.servings, d.id);
    const todo = s ? subtractShoppingList(missingIngredients(s, d.servings), shoppingQuery().all()) : [];
    const ids = addShopping(
      todo.map((m) => ({ name: m.label, ingredientId: m.ingredientId, recipeId: d.chosen, quantity: m.quantity != null ? roundForShopping(m.quantity, m.unit) : null, unit: m.unit })),
    );
    show(`${s?.recipe.title ?? 'Le repas'} est au menu${ids.length ? `, ${ids.length} article${ids.length > 1 ? 's' : ''} aux courses` : ''}`, () => {
      removeMeal(d.id);
      ids.forEach(removeShopping);
    });
  };

  // Le téléphone qui a fait l'accord prévoit le repas, une seule fois ; l'autre le reçoit par la synchro.
  useEffect(() => {
    if (dinner?.chosen && dinner.decidedBy === me) settle(dinner);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dinner?.id, dinner?.chosen]);

  const propose = (ids: string[], extra: { after?: string; decided?: boolean } = {}) => proposeMenu({ date, slot, ids, servings, ...extra });

  return {
    dinner,
    meal,
    ideas,
    slot,
    servings,
    me,
    shared,
    others,
    answer: (recipeId: string, yes: boolean) => answerMenu(dinner?.id ?? propose(ideas.map((s) => s.recipe.id)), recipeId, yes),
    settle: () => dinner && settle(dinner),
    /** Trois autres plats, sans ceux déjà vus. */
    more: (seen: ReadonlySet<string>): boolean => {
      const next: Suggestion[] = dinnerChoices(suggestions, seen);
      if (!next.length) return false;
      propose(next.map((s) => s.recipe.id), { after: dinner?.id });
      return true;
    },
    pepinDecides: () => {
      if (dinner) propose([tieBreak(dinner)], { after: dinner.id, decided: true });
    },
    cancelMeal: () => {
      if (!dinner || dinnerMeal(dinner.id) !== 'prevu') return;
      removeMeal(dinner.id);
      // Ce que ce plat avait ajouté aux courses n'a plus de raison d'y être (sauf si c'est déjà acheté).
      shoppingQuery().all().filter((s) => !s.checked && s.recipeId === dinner.chosen && s.createdAt >= dinner.createdAt).forEach((s) => removeShopping(s.id));
    },
  };
}
