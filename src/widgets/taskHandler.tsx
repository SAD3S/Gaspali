import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { isCountUnit } from '@/domain/quantity';
import { renderGaspalliWidget } from './GaspalliWidgets';
import { TAKE_ACTION, takeGesture, UNDO_ACTION, undoGesture, type WidgetGesture } from './gestures';
import { changeGestures, readGestures } from './gestureStore';
import { parseSnapshot, urgentRows, WIDGET_SNAPSHOT_KEY } from './snapshot';

/** Appelé par Android (même app fermée) quand un widget est posé, redimensionné, rafraîchi ou touché. */
export async function widgetTaskHandler({ widgetInfo, widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  const now = new Date();
  const snapshot = parseSnapshot(await AsyncStorage.getItem(WIDGET_SNAPSHOT_KEY).catch(() => null));
  let pending: WidgetGesture[] = [];
  try {
    const id = widgetAction === 'WIDGET_CLICK' && typeof clickActionData?.id === 'string' ? clickActionData.id : null;
    const item = id ? snapshot.items.find((i) => i.id === id) : undefined;
    if (id && clickAction === UNDO_ACTION) pending = await changeGestures((list) => undoGesture(list, id));
    // La date a pu passer depuis l'affichage : un produit à risque ne se valide pas d'une touche.
    else if (item && clickAction === TAKE_ACTION && urgentRows(snapshot, now).some((r) => r.id === id)) {
      pending = await changeGestures((list) => takeGesture(list, item, isCountUnit(item.unit), now));
    } else pending = await readGestures();
  } catch {
    // stockage indisponible : le widget s'affiche quand même
  }
  renderWidget(renderGaspalliWidget(widgetInfo.widgetName, snapshot, now, pending));
}
