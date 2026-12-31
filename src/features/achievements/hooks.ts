import { useLiveQuery } from '@/db/useLiveQuery';
import { useMemo } from 'react';
import { progressEventsQuery } from '@/db/inventoryRepo';
import { computeBadges, weeklyChallenge, weeklyRegularity, type Badge, type Challenge, type Regularity } from '@/domain/achievements';
import { monthlyProgress, overdueStock, toActs, type MonthProgress, type Overdue } from '@/domain/progress';
import { useInventory } from '@/features/inventory/hooks';
import { useAllRecipes, usePlan } from '@/features/recipes/hooks';

export interface ProgressData {
  regularity: Regularity;
  challenge: Challenge;
  badges: Badge[];
  unlocked: number;
  /** Les 6 derniers mois, le mois en cours en dernier. */
  months: MonthProgress[];
  overdue: Overdue[];
  /** Au moins un geste a été noté un jour, même si le frigo est vide aujourd'hui. */
  started: boolean;
  /** L'historique est chargé (avant : tout vaut zéro). */
  ready: boolean;
}

/** Tous les chiffres du foyer, à jour en direct : une seule source pour Progrès, l'accueil et les fêtes. */
export function useProgress(): ProgressData {
  const { data, updatedAt } = useLiveQuery(progressEventsQuery());
  const items = useInventory();
  const plan = usePlan();
  const recipes = useAllRecipes();
  const personal = recipes.filter((r) => r.source !== 'base').length;
  // Change de jour : recalcul au moins une fois par heure via la clé.
  const hour = Math.floor(Date.now() / 3600000);
  const acts = useMemo(() => toActs(data ?? []), [data]);
  const added = useMemo(() => (data ?? []).filter((e) => e.type === 'ajout').length, [data]);
  return useMemo(() => {
    const now = new Date();
    const overdue = overdueStock(items, now);
    const input = { acts, added, overdue, meals: plan, personalRecipes: personal, now };
    const badges = computeBadges(input);
    return {
      regularity: weeklyRegularity(acts, now),
      challenge: weeklyChallenge(input),
      badges,
      unlocked: badges.filter((b) => b.unlocked).length,
      months: monthlyProgress(acts, overdue, 6, now),
      overdue,
      started: acts.length > 0 || added > 0,
      ready: updatedAt !== undefined,
    };
  }, [acts, added, items, plan, personal, hour, updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
}
