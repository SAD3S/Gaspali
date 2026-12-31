import { and, eq, gte, isNull, like, or } from 'drizzle-orm';
import { menuDetail, pickDetail, type MenuDetail } from '@/domain/dinner';
import { ownership, trackInsert } from '@/sync/outbox';
import { db } from './client';
import { newId } from './ids';
import { events, mealPlan } from './schema';

/** Propositions et réponses de « On mange quoi ? » depuis `since`. */
export function dinnerQuery(since: Date) {
  return db
    .select({ id: events.id, detail: events.detail, authorId: events.authorId, createdAt: events.createdAt })
    .from(events)
    .where(and(eq(events.type, 'modif'), or(like(events.detail, '{"menu"%'), like(events.detail, '{"pick"%')), gte(events.createdAt, since), isNull(events.deletedAt)));
}

/** L'historique demande un produit : ici, l'identifiant de la proposition en tient lieu. */
function log(id: string, menuId: string, detail: string): void {
  const now = new Date();
  const { householdId, userId } = ownership();
  const values = {
    id, householdId, createdAt: now, updatedAt: now, deletedAt: null, itemId: menuId, type: 'modif' as const,
    productName: 'On mange quoi ?', category: 'autre', quantity: null, unit: null, value: null, detail, authorId: userId,
  };
  db.insert(events).values(values).run();
  trackInsert('events', values);
}

export function proposeMenu(menu: MenuDetail): string {
  const id = newId();
  log(id, id, menuDetail(menu));
  return id;
}

export function answerMenu(menuId: string, recipeId: string, yes: boolean): void {
  log(newId(), menuId, pickDetail(menuId, recipeId, yes));
}

/** Le repas de cette proposition existe-t-il déjà, même annulé ? */
export function dinnerMeal(menuId: string): 'prevu' | 'annule' | null {
  const row = db.select({ deletedAt: mealPlan.deletedAt }).from(mealPlan).where(eq(mealPlan.id, menuId)).get();
  return row ? (row.deletedAt ? 'annule' : 'prevu') : null;
}
