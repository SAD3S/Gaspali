import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo } from 'react';
import { AppState, Platform } from 'react-native';
import { useSnackbar } from '@/components/ui';
import { progressEventsQuery } from '@/db/inventoryRepo';
import { shoppingQuery } from '@/db/shoppingRepo';
import { useLiveQuery } from '@/db/useLiveQuery';
import { monthlyProgress, toActs } from '@/domain/progress';
import { useAuth } from '@/features/account/AuthProvider';
import { useInventory } from '@/features/inventory/hooks';
import { useSettings } from '@/features/settings/settings';
import { applyGestures } from './applyGestures';
import { readGestures, takeAllGestures } from './gestureStore';
import { buildSnapshot, monthKey, WIDGET_SNAPSHOT_KEY } from './snapshot';

/** Tient les widgets de l'écran d'accueil à jour (inventaire, courses et arbre, y compris venant du foyer). */
export function WidgetSync() {
  return Platform.OS === 'android' ? <AndroidWidgetSync /> : null;
}

function AndroidWidgetSync() {
  const { show } = useSnackbar();
  const { ready } = useAuth();
  const items = useInventory();
  const { aisleOrder } = useSettings();
  const { data: shopping } = useLiveQuery(shoppingQuery());
  const { data: history } = useLiveQuery(progressEventsQuery());
  const tree = useMemo(() => {
    const now = new Date();
    const m = monthlyProgress(toActs(history ?? []), [], 1, now)[0]!;
    return { month: monthKey(now), grown: m.grown, rescued: m.rescued };
  }, [history]);

  // Gestes faits sur le widget : appliqués quand l'app est à l'écran, avec « Annuler ».
  useEffect(() => {
    if (!ready) return;
    const apply = async () => {
      const { names, undo } = applyGestures(await takeAllGestures());
      if (!names.length) return;
      show(names.length > 1 ? `Depuis le widget : ${names.length} produits notés` : `Depuis le widget : ${names[0]}, c’est noté`, undo);
    };
    const run = () => void apply().catch(() => {});
    // Après AuthProvider : le geste est signé et part au foyer.
    const t = setTimeout(run, 600);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [ready, show]);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const snapshot = buildSnapshot(items, shopping ?? [], aisleOrder, tree);
        const json = JSON.stringify(snapshot);
        if (json === (await AsyncStorage.getItem(WIDGET_SNAPSHOT_KEY))) return;
        await AsyncStorage.setItem(WIDGET_SNAPSHOT_KEY, json);
        const pending = await readGestures();
        const { requestWidgetUpdate } = await import('react-native-android-widget');
        const { ALL_WIDGETS, renderGaspalliWidget } = await import('./GaspalliWidgets');
        for (const widgetName of ALL_WIDGETS) {
          await requestWidgetUpdate({ widgetName, renderWidget: () => renderGaspalliWidget(widgetName, snapshot, new Date(), pending) });
        }
      } catch {
        // un widget absent ou en erreur ne doit jamais gêner l'app
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [items, shopping, aisleOrder, tree]);

  return null;
}
