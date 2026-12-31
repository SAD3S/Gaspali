import { assess, needsDate, type Freshness } from './freshness';
import type { Item } from './inventory';

/**
 * L'état du frigo en une réponse, la même partout. « tranquille » n'est possible que si rien n'est
 * dépassé, rien n'est à finir et aucune date qui compte n'est devinée.
 */
export type SituationLevel = 'vide' | 'danger' | 'verifier' | 'finir' | 'dates' | 'tranquille';

export interface Assessed<T extends Item = Item> {
  item: T;
  freshness: Freshness;
}

export interface Situation<T extends Item = Item> {
  level: SituationLevel;
  /** Date limite passée : à ne pas consommer. */
  danger: Assessed<T>[];
  /** État incertain : date devinée dépassée, « de préférence » dépassée, ouvert trop longtemps, sans date. */
  toCheck: Assessed<T>[];
  /** 0 à 2 jours restants. */
  toFinish: Assessed<T>[];
  /** 3 à 5 jours. */
  soon: Assessed<T>[];
  calm: Assessed<T>[];
  /** Pas encore à date, mais la vraie date manque. */
  undated: Assessed<T>[];
  /** Produits qui demandent une action : pastille de la cloche, titre de l'accueil. */
  attention: number;
}

export function fridgeSituation<T extends Item>(items: T[], today: Date = new Date()): Situation<T> {
  const s: Situation<T> = { level: 'vide', danger: [], toCheck: [], toFinish: [], soon: [], calm: [], undated: [], attention: 0 };
  let total = 0;
  for (const item of items) {
    if (item.status !== 'en_stock') continue;
    total++;
    const a = { item, freshness: assess(item, today) };
    switch (a.freshness.state) {
      case 'perime': s.danger.push(a); break;
      case 'a_verifier': s.toCheck.push(a); break;
      case 'urgent': s.toFinish.push(a); break;
      case 'bientot': s.soon.push(a); break;
      case 'frais': s.calm.push(a); break;
    }
    if (a.freshness.state !== 'a_verifier' && needsDate(item)) s.undated.push(a);
  }
  for (const list of [s.danger, s.toCheck]) list.sort((a, b) => b.freshness.daysLeft - a.freshness.daysLeft);
  for (const list of [s.toFinish, s.soon, s.calm, s.undated]) list.sort((a, b) => a.freshness.daysLeft - b.freshness.daysLeft);
  s.attention = s.danger.length + s.toCheck.length + s.toFinish.length;
  s.level =
    total === 0 ? 'vide'
    : s.danger.length ? 'danger'
    : s.toCheck.length ? 'verifier'
    : s.toFinish.length ? 'finir'
    : s.undated.length ? 'dates'
    : 'tranquille';
  return s;
}

const n = (count: number, one: string, many: string) => `${count} ${count > 1 ? many : one}`;

/** Titre et phrase de la carte d'accueil. */
export function situationMessage(s: Situation): { title: string; text: string } {
  switch (s.level) {
    case 'vide':
      return { title: 'Ton frigo est vide ici', text: 'Scanne tes courses : je te dirai quoi finir en premier.' };
    case 'danger':
      return {
        title: `${n(s.danger.length, 'produit à écarter', 'produits à écarter')}`,
        text: s.toCheck.length
          ? `Leur date limite est passée : ne les mange pas. ${n(s.toCheck.length, 'autre est à vérifier', 'autres sont à vérifier')}.`
          : `${s.danger.length > 1 ? 'Leur' : 'Sa'} date limite est passée : ne ${s.danger.length > 1 ? 'les' : 'le'} mange pas.`,
      };
    case 'verifier':
      return {
        title: `${n(s.toCheck.length, 'produit à vérifier', 'produits à vérifier')}`,
        text: 'Date passée ou inconnue : vérifie avant d’en manger.',
      };
    case 'finir':
      return { title: `${n(s.toFinish.length, 'produit à finir', 'produits à finir')}`, text: 'Dans les deux jours qui viennent.' };
    case 'dates':
      return {
        title: 'Rien ne presse, sous réserve',
        text: `${n(s.undated.length, 'date est estimée', 'dates sont estimées')} : confirme-${s.undated.length > 1 ? 'les' : 'la'} pour en être sûr.`,
      };
    case 'tranquille':
      return { title: 'Rien ne presse', text: 'Toutes tes dates importantes sont connues, et aucune n’approche.' };
  }
}

// ─── Le Frigo, rangé par ce qu'il y a à faire ────────────────────────────────

export type GroupId = 'ecarter' | 'verifier' | 'finir' | 'entames' | 'semaine' | 'tranquille';

export interface FridgeGroup<T extends Item = Item> {
  id: GroupId;
  title: string;
  hint?: string;
  list: Assessed<T>[];
}

/** Groupes du Frigo, du plus pressé au plus calme ; un produit n'est que dans un seul. */
export function fridgeGroups<T extends Item>(items: T[], today: Date = new Date()): FridgeGroup<T>[] {
  const s = fridgeSituation(items, today);
  const started = (a: Assessed<T>) => !!a.item.openedAt || a.item.category === 'restes';
  const later = [...s.soon, ...s.calm];
  const groups: FridgeGroup<T>[] = [
    { id: 'ecarter', title: 'Ne pas consommer', hint: 'Date limite passée, ou ouvert depuis trop longtemps.', list: s.danger },
    { id: 'verifier', title: 'Date à vérifier', hint: 'Date passée ou inconnue : regarde avant d’en manger.', list: s.toCheck },
    { id: 'finir', title: 'À finir', list: s.toFinish },
    { id: 'entames', title: 'Ouverts et restes', list: later.filter(started) },
    { id: 'semaine', title: 'Dans la semaine', list: s.soon.filter((a) => !started(a)) },
    { id: 'tranquille', title: 'Tranquilles', list: s.calm.filter((a) => !started(a)) },
  ];
  return groups.filter((g) => g.list.length > 0);
}

export type RowAction = 'jeter' | 'verifier' | 'dater' | 'moins_un' | 'cuisiner' | 'fini' | null;

/** Se mange tel quel : on en prend un, on ne le cuisine pas forcément. */
const READY = new Set(['laitier', 'fromage', 'fruits', 'boulangerie', 'boissons', 'restes', 'traiteur', 'epicerie_sucree']);

/** Le seul bouton de la ligne : le geste le plus probable pour ce produit, dans ce groupe. */
export function rowAction(group: GroupId, a: Assessed, countable: boolean): RowAction {
  if (group === 'ecarter') return 'jeter';
  if (group === 'verifier') return a.freshness.reason === 'inconnue' || a.freshness.reason === 'dlc_estimee' ? 'dater' : 'verifier';
  const several = countable && a.item.quantity > 1;
  if (several && (group !== 'finir' || READY.has(a.item.category))) return 'moins_un';
  if (group === 'finir') return READY.has(a.item.category) ? 'fini' : 'cuisiner';
  if (group === 'entames') return 'fini';
  return null;
}
