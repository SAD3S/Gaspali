import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { useSnackbar } from '@/components/ui';
import { freezeItem, getItem, rowToItem, setStatus } from '@/db/inventoryRepo';
import { freezerExtension } from '@/domain/inventory';
import { parseProductAction, PLAN_DAYS, planNotifications, planReturn, type ProductAction } from '@/domain/notifications';
import { finishMessage } from '@/domain/prices';
import { suggestRecipes } from '@/domain/recipeEngine';
import { useAllRecipes, useHouseholdPrefs } from '@/features/recipes/hooks';
import { useClaims } from '@/features/inventory/useClaims';
import { useInventory } from '@/features/inventory/hooks';
import { useSettings } from '@/features/settings/settings';
import { getPermission, notificationsSupported, reschedule } from '@/services/notifications';

/**
 * Tient les notifications programmées à jour : à chaque changement de l'inventaire
 * (y compris venant d'un autre membre du foyer) ou des réglages, le plan des 10 prochains jours
 * est recalculé. Au toucher d'une notification, ouvre l'écran des alertes (ou la fiche du produit).
 * Boutons d'une notification d'un seul produit : Cuisiner / Congeler / Déjà mangé / Jeté, faits à l'ouverture de l'appli
 * (le changement d'inventaire relance ensuite la programmation).
 */
export function NotificationManager() {
  // Pas de module natif sur le web : rien à gérer.
  return notificationsSupported ? <NativeNotificationManager /> : null;
}

/** Réponses aux boutons déjà traitées (la dernière réponse reste lisible tant que l'appli tourne). */
const handled = new Set<string>();

function NativeNotificationManager() {
  const items = useInventory();
  const { notifications, loaded, basics, equipment } = useSettings();
  const recipes = useAllRecipes();
  const { members } = useHouseholdPrefs();
  const { others } = useClaims();
  const lastResponse = Notifications.useLastNotificationResponse();
  const { show } = useSnackbar();

  useEffect(() => {
    if (!loaded) return;
    const t = setTimeout(async () => {
      try {
        if ((await getPermission()) !== 'granted') return;
        const basicsSet = new Set(basics);
        // Recette du jour : la mieux classée pour ce jour-là, si elle sauve un produit urgent.
        const hint = (day: Date) => {
          const top = suggestRecipes(recipes, { items, basics: basicsSet, members, today: day, equipment: new Set(equipment) })[0];
          return top && top.urgentUsed > 0 ? top.recipe.title : null;
        };
        const now = new Date();
        const back = planReturn(items, notifications, now);
        const plan = planNotifications(items, notifications, now, PLAN_DAYS, hint, others);
        await reschedule(back ? [...plan, back] : plan);
      } catch {
        // une erreur de programmation ne doit jamais bloquer l'app
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [items, notifications, loaded, basics, recipes, members, equipment, others]);

  useEffect(() => {
    if (!lastResponse) return;
    const { actionIdentifier, notification } = lastResponse;
    const data = notification.request.content.data ?? {};
    const action = parseProductAction(actionIdentifier);
    if (action && typeof data.itemId === 'string') {
      // Une seule fois par réponse, même si l'écran se recharge.
      const key = `${notification.request.identifier}:${actionIdentifier}:${notification.date}`;
      if (handled.has(key)) return;
      handled.add(key);
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      void Notifications.dismissNotificationAsync(notification.request.identifier).catch(() => {});
      if (action === 'cuisiner') {
        router.push({ pathname: '/recettes', params: { produit: data.itemId } });
        return;
      }
      const message = runProductAction(data.itemId, action);
      if (message) show(message.text, message.undo);
      return;
    }
    const url = data.url;
    if (typeof url === 'string' && actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER) {
      router.push(url as Href);
    }
  }, [lastResponse, show]);

  return null;
}

/** Applique le bouton touché dans la notification. Renvoie le message (avec annulation), ou null. */
function runProductAction(itemId: string, action: Exclude<ProductAction, 'cuisiner'>): { text: string; undo?: () => void } | null {
  const row = getItem(itemId);
  // Déjà consommé, jeté ou supprimé (par exemple depuis l'autre téléphone du foyer).
  if (!row || row.deletedAt || row.status !== 'en_stock') return { text: `${row?.name ?? 'Ce produit'} n’est plus en stock` };
  if (action === 'congeler') {
    // La date a pu passer depuis l'envoi : congeler ne rend pas un produit à nouveau bon.
    if (!freezerExtension(rowToItem(row))) return { text: `${row.name} : trop tard pour le congeler` };
    return { text: `${row.name} au congélateur`, undo: freezeItem(itemId) };
  }
  const undo = setStatus(itemId, action);
  return { text: finishMessage(row.name, action, row), undo };
}
