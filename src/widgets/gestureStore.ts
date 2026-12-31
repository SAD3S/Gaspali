import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseGestures, WIDGET_GESTURES_KEY, type WidgetGesture } from './gestures';

// Une lecture-écriture à la fois : deux touches rapides ne s'effacent pas l'une l'autre.
let queue: Promise<unknown> = Promise.resolve();

function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

export const readGestures = (): Promise<WidgetGesture[]> => inTurn(async () => parseGestures(await AsyncStorage.getItem(WIDGET_GESTURES_KEY)));

export const changeGestures = (change: (list: WidgetGesture[]) => WidgetGesture[]): Promise<WidgetGesture[]> =>
  inTurn(async () => {
    const next = change(parseGestures(await AsyncStorage.getItem(WIDGET_GESTURES_KEY)));
    await AsyncStorage.setItem(WIDGET_GESTURES_KEY, JSON.stringify(next));
    return next;
  });

/** Prend tous les gestes en attente, une seule fois. */
export const takeAllGestures = (): Promise<WidgetGesture[]> =>
  inTurn(async () => {
    const list = parseGestures(await AsyncStorage.getItem(WIDGET_GESTURES_KEY));
    if (list.length) await AsyncStorage.removeItem(WIDGET_GESTURES_KEY);
    return list;
  });
