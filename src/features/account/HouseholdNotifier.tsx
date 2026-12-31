import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { newsMessage } from '@/domain/householdNews';
import { useMembers } from '@/features/account/hooks';
import { useDinnerState } from '@/features/dinner/useDinner';
import { getSettings } from '@/features/settings/settings';
import { notifyNow } from '@/services/notifications';
import { onHouseholdNews } from '@/sync/engine';

/**
 * Prévient quand l'autre personne du foyer ajoute des articles aux courses, ou termine la liste.
 * Fonctionne tant que l'app tourne (au premier plan ou en arrière-plan récent) ; réglable dans Réglages.
 */
export function HouseholdNotifier() {
  const members = useMembers();

  useEffect(
    () =>
      onHouseholdNews((news) => {
        if (!getSettings().householdAlerts) return;
        for (const n of news.added) {
          const author = members.find((m) => m.userId === n.by)?.displayName ?? null;
          const { title, body } = newsMessage(n, author);
          void notifyNow(title, body, '/courses').catch(() => {});
        }
        if (news.finished) void notifyNow('Les courses sont faites', 'Toute la liste a été cochée. Pense à ranger les produits au frigo.', '/courses').catch(() => {});
      }),
    [members],
  );

  // « On mange quoi ? » lancé par l'autre : une fois par proposition, si l'app est en arrière-plan.
  const { dinner, me, shared } = useDinnerState();
  const told = useRef<string | null>(null);
  const asks = shared && dinner && !dinner.chosen && dinner.by !== me && !dinner.answered.has(me) ? dinner : null;
  useEffect(() => {
    if (!asks || told.current === asks.id || AppState.currentState === 'active' || !getSettings().householdAlerts) return;
    told.current = asks.id;
    const author = members.find((m) => m.userId === asks.by)?.displayName ?? 'Quelqu’un du foyer';
    void notifyNow('On mange quoi ?', `${author} propose trois plats. Tu dis ceux qui te vont ?`, '/diner').catch(() => {});
  }, [asks, members]);

  return null;
}
