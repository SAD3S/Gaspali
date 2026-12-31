import { parseGestures, remainingAfter, TAKE_ACTION, takeGesture, UNDO_ACTION, undoGesture, type WidgetGesture } from '@/widgets/gestures';
import { buildSnapshot, parseSnapshot, toSortCount, urgentRows } from '@/widgets/snapshot';

const day = (d: number) => new Date(2026, 10, 25 + d, 12);

describe('widgets', () => {
  const snap = buildSnapshot(
    [
      { name: 'Riz', expiresAt: day(200), dateType: 'DDM' },
      { name: 'Yaourts', expiresAt: day(1), dateType: 'DLC' },
      { name: 'Jambon', expiresAt: day(-1), dateType: 'DLC' },
      { name: 'Poulet', expiresAt: day(4), dateType: 'DLC' },
    ],
    [
      { name: 'Pain', quantity: null, unit: null, aisle: 'Boulangerie', checked: false },
      { name: 'Lait', quantity: 2, unit: 'L', aisle: 'Crèmerie', checked: false },
      { name: 'Café', quantity: 1, unit: null, aisle: 'Épicerie', checked: true },
    ],
  );

  it('garde les articles non cochés, rangés par rayon', () => {
    expect(snap.shopping).toEqual([
      { name: 'Pain', detail: null },
      { name: 'Lait', detail: '2 L' },
    ]);
    expect(snap.shoppingTotal).toBe(2);
  });

  it('recalcule les jours restants au moment de l’affichage', () => {
    const rows = urgentRows(parseSnapshot(JSON.stringify(snap)), new Date(2026, 10, 25, 9));
    // Le jambon dépassé n'est jamais « à consommer vite » : il est compté à part.
    expect(rows.map((r) => r.name)).toEqual(['Yaourts', 'Poulet']);
    expect(toSortCount(snap, new Date(2026, 10, 25, 9))).toEqual({ total: 1, unsafe: 1 });
    // Deux jours plus tard, le poulet devient urgent.
    expect(urgentRows(snap, new Date(2026, 10, 27, 9)).find((r) => r.name === 'Poulet')?.state).toBe('urgent');
  });

  it('résiste à des données absentes ou abîmées', () => {
    expect(parseSnapshot(null).items).toEqual([]);
    expect(parseSnapshot('{oups').shopping).toEqual([]);
  });
});

describe('rendu des widgets', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildWidgetTree } = require('react-native-android-widget/lib/commonjs/api/build-widget-tree');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { renderGaspalliWidget, SHOPPING_WIDGET, URGENT_WIDGET } = require('@/widgets/GaspalliWidgets');
  const snap = buildSnapshot([{ name: 'Yaourts', expiresAt: day(1), dateType: 'DLC' }], [
    { name: 'Lait', quantity: 2, unit: 'L', aisle: 'Crèmerie', checked: false },
  ]);
  const text = (tree: unknown) => JSON.stringify(tree);

  it('dessine « à consommer vite » et la liste de courses, en clair et en sombre', () => {
    const urgent = renderGaspalliWidget(URGENT_WIDGET, snap, new Date(2026, 10, 25, 9));
    expect(text(buildWidgetTree(urgent.light))).toContain('Yaourts');
    expect(text(buildWidgetTree(urgent.dark))).toContain('gaspalli://inventaire');
    const shopping = renderGaspalliWidget(SHOPPING_WIDGET, snap);
    expect(text(buildWidgetTree(shopping.light))).toContain('2 L');
    const empty = text(buildWidgetTree(renderGaspalliWidget(SHOPPING_WIDGET, buildSnapshot([], [])).light));
    expect(empty).toContain('La liste est vide.');
    // Pépin est dessiné dans l'en-tête et dans la liste vide.
    expect(empty.match(/<svg/g)?.length).toBe(2);
  });
});

describe('agir depuis le widget', () => {
  const now = new Date(2026, 10, 25, 9);
  const snap = buildSnapshot(
    [
      { id: 'y', name: 'Yaourts', expiresAt: day(1), dateType: 'DLC', quantity: 3, unit: 'pot' },
      { id: 'c', name: 'Crème', expiresAt: day(2), dateType: 'DLC', quantity: 20, unit: 'cl' },
      { id: 'j', name: 'Jambon', expiresAt: day(-1), dateType: 'DLC', quantity: 1, unit: 'pièce' },
    ],
    [],
    [],
    { month: '2026-11', grown: 14, rescued: 3 },
  );
  const [y, c] = ['y', 'c'].map((id) => snap.items.find((i) => i.id === id)!);

  it('retire un exemplaire à la fois, ou finit d’un coup ce qui ne se compte pas', () => {
    let list: WidgetGesture[] = takeGesture([], y!, true, now);
    list = takeGesture(list, c!, false, now);
    expect(urgentRows(snap, now, list).map((r) => [r.name, r.left, r.action])).toEqual([['Yaourts', 2, 'moins_un'], ['Crème', 0, 'annuler']]);
    // Une double touche ne fait rien de plus ; « Annuler » remet la ligne comme avant.
    expect(takeGesture(list, c!, false, now)).toBe(list);
    expect(urgentRows(snap, now, undoGesture(list, 'c')).map((r) => r.action)).toEqual(['moins_un', 'fini']);
  });

  it('tient compte de ce que l’autre a pris entre-temps', () => {
    const g = { id: 'y', from: 3, left: 2, at: 0 };
    expect(remainingAfter(g, 3)).toBe(2);
    expect(remainingAfter(g, 2)).toBe(1);
    expect(remainingAfter(g, 1)).toBe(0);
    expect(parseGestures('{oups')).toEqual([]);
    expect(parseGestures('[{"id":1}]')).toEqual([]);
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { buildWidgetTree } = require('react-native-android-widget/lib/commonjs/api/build-widget-tree');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { renderGaspalliWidget, TREE_WIDGET, URGENT_WIDGET } = require('@/widgets/GaspalliWidgets');
  const text = (name: string, today: Date, pending: WidgetGesture[] = []) => JSON.stringify(buildWidgetTree(renderGaspalliWidget(name, snap, today, pending).light));

  it('n’a jamais de bouton pour un produit à écarter', () => {
    const urgent = text(URGENT_WIDGET, now);
    expect(urgent.match(new RegExp(TAKE_ACTION, 'g'))).toHaveLength(2);
    expect(urgent).not.toContain('Jambon');
    expect(text(URGENT_WIDGET, now, [{ id: 'c', from: 20, left: 0, at: 0 }])).toContain(UNDO_ACTION);
  });

  it('montre l’arbre du mois, et en replante un le mois suivant', () => {
    expect(text(TREE_WIDGET, now)).toContain('14 finis · 3 sauvés');
    const next = text(TREE_WIDGET, new Date(2026, 11, 1, 9));
    expect(next).toContain('Décembre');
    expect(next).toContain('Il attend son premier produit fini');
  });
});
