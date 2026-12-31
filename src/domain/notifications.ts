import { addDays, startOfDay } from './dates';
import { assess, isUnsafe, urgencyRank } from './freshness';
import { freezerExtension, type Item } from './inventory';

export interface NotificationSettings {
  /** Rappel quotidien : produits à consommer d'ici demain. */
  dailyEnabled: boolean;
  hour: number;
  minute: number;
  /** Alerte la veille de la DLC (fusionnée dans le rappel du jour : une seule notification par jour). */
  dlcEveEnabled: boolean;
  /** Prévenir N jours avant la date, par catégorie (viande : 3 ; défaut : la veille). */
  leadDays: Partial<Record<string, number>>;
}

/** Délai par défaut : le rappel cite les produits à finir aujourd'hui et demain. */
export const DEFAULT_LEAD_DAYS = 1;
export const MAX_LEAD_DAYS = 7;

export function leadDaysFor(settings: Pick<NotificationSettings, 'leadDays'>, category: string): number {
  const v = settings.leadDays?.[category];
  return v === undefined ? DEFAULT_LEAD_DAYS : Math.max(0, Math.min(MAX_LEAD_DAYS, Math.round(v)));
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  dailyEnabled: true,
  hour: 18,
  minute: 0,
  dlcEveEnabled: true,
  leadDays: {},
};

export interface PlannedNotification {
  /** Identifiant stable par jour : « digest-2026-11-24 ». */
  id: string;
  date: Date;
  title: string;
  body: string;
  itemIds: string[];
  /** Un seul produit concerné : la notification porte des boutons. */
  itemId?: string;
  /** Écran ouvert au toucher (sinon la fiche du produit, ou le frigo). */
  url?: string;
  /** Boutons affichés : jamais « cuisiner » ni « congeler » pour un produit à risque. */
  actions?: ProductActionSet;
}

export type ProductAction = 'cuisiner' | 'congeler' | 'consomme' | 'jete';
/** Un jeu de boutons par situation (Android en affiche trois au plus). */
export type ProductActionSet = 'a_finir_congelable' | 'a_finir' | 'a_ecarter';
export const ACTION_SETS: Record<ProductActionSet, ProductAction[]> = {
  a_finir_congelable: ['cuisiner', 'congeler', 'consomme'],
  a_finir: ['cuisiner', 'consomme', 'jete'],
  a_ecarter: ['jete', 'consomme'],
};
export const ACTION_LABELS: Record<ProductAction, string> = {
  cuisiner: 'Cuisiner',
  congeler: 'Congeler',
  consomme: 'Déjà mangé',
  jete: 'Jeté',
};

export function parseProductAction(actionId: string): ProductAction | null {
  return Object.hasOwn(ACTION_LABELS, actionId) ? (actionId as ProductAction) : null;
}

/** Jours programmés d'avance : les rappels continuent même si l'app n'est pas ouverte. */
export const PLAN_DAYS = 10;
/** Sans ouverture de l'app depuis ce nombre de jours : un seul mot pour reprendre, puis plus rien. */
export const RETURN_DAYS = 10;

/** Rappels d'un produit dépassé : le lendemain, puis 3 et 7 jours après. Ensuite l'app s'en charge. */
export const OVERDUE_REMINDER_DAYS = [1, 3, 7];

function dayKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** « A », « A et B », « A, B et C », « A, B, C et 2 autres » */
export function joinNames(names: string[], max = 3): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= max) return `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
  const rest = names.length - max;
  return `${names.slice(0, max).join(', ')} et ${rest} autre${rest > 1 ? 's' : ''}`;
}

/**
 * Prévoit les notifications des `days` prochains jours à partir de l'inventaire actuel.
 * Au plus UNE notification par jour (rappel quotidien et veille de DLC regroupés).
 * Un produit dépassé est signalé (« à écarter »), jamais présenté comme à consommer.
 * À recalculer à chaque modification de l'inventaire.
 */
export function planNotifications(
  items: Item[],
  settings: NotificationSettings,
  now: Date = new Date(),
  days = PLAN_DAYS,
  /** Idée de recette du jour (« Gratin poulet-épinards »), calculée pour la date donnée. */
  recipeHint?: (day: Date) => string | null,
  /** Produits dont quelqu'un d'autre du foyer s'occupe : pas de rappel ici, sauf le dernier jour. */
  others: ReadonlySet<string> = new Set(),
): PlannedNotification[] {
  if (!settings.dailyEnabled && !settings.dlcEveEnabled) return [];
  const stock = items.filter((i) => i.status === 'en_stock');
  const out: PlannedNotification[] = [];

  for (let d = 0; d < days; d++) {
    const day = addDays(startOfDay(now), d);
    const fireAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), settings.hour, settings.minute);
    if (fireAt.getTime() <= now.getTime()) continue;

    const all = stock.map((item) => ({ item, f: assess(item, day) }));
    const evaluated = all.filter(({ item, f }) => f.daysLeft >= 0 && f.reason === null && !(others.has(item.id) && f.daysLeft >= 1));
    const overdue = settings.dailyEnabled ? all.filter(({ f }) => isUnsafe(f) && OVERDUE_REMINDER_DAYS.includes(-f.daysLeft)) : [];
    // Chaque catégorie a son délai : la viande peut être annoncée 3 jours avant, les yaourts la veille.
    const soon = evaluated.filter(({ item, f }) => f.daysLeft <= leadDaysFor(settings, item.category));
    const dlcEve = soon.filter(({ item, f }) => item.dateType === 'DLC' && f.daysLeft === 1);
    const chosen = settings.dailyEnabled ? soon : dlcEve;
    if (!chosen.length && !overdue.length) continue;

    chosen.sort((a, b) => urgencyRank(a.f) - urgencyRank(b.f) || a.item.name.localeCompare(b.item.name, 'fr'));
    // Une date devinée est dite « estimée » : la notification ne doit pas la faire passer pour sûre.
    const nameOf = ({ item, f }: (typeof chosen)[number]) => (f.estimated ? `${item.name} (estimé)` : item.name);
    const today = chosen.filter(({ f }) => f.daysLeft === 0).map(nameOf);
    const tomorrow = chosen.filter(({ f }) => f.daysLeft === 1).map(nameOf);
    const later = chosen.filter(({ f }) => f.daysLeft >= 2);
    const n = chosen.length;

    let title: string;
    let body: string;
    const overdueText = overdue.length ? `Date passée : ${joinNames(overdue.map(({ item }) => item.name))}, à vérifier avant d’en manger.` : '';
    if (!chosen.length) {
      title = `${overdue.length} produit${overdue.length > 1 ? 's' : ''} à vérifier ou à écarter`;
      body = overdueText;
    } else if (settings.dailyEnabled) {
      title = later.length ? `${n} produit${n > 1 ? 's' : ''} à consommer bientôt` : `${n} produit${n > 1 ? 's' : ''} à consommer d’ici demain`;
      const laterText = later.map(({ item, f }) => `${item.name} (${f.daysLeft} j)`);
      body = [
        today.length ? `Aujourd’hui : ${joinNames(today)}.` : '',
        tomorrow.length ? `Demain : ${joinNames(tomorrow)}.` : '',
        laterText.length ? `Bientôt : ${joinNames(laterText)}.` : '',
        overdueText,
      ]
        .filter(Boolean)
        .join(' ');
    } else {
      title = n > 1 ? `${n} DLC demain` : 'DLC demain';
      body = `${joinNames(tomorrow)} : à consommer au plus tard demain.`;
    }
    const hint = chosen.length ? recipeHint?.(day) : null;
    if (hint) body += ` Idée : ${hint}.`;
    const cited = [...chosen, ...overdue];
    const single = cited.length === 1 ? cited[0]! : null;
    const actions: ProductActionSet | undefined =
      !single ? undefined : isUnsafe(single.f) ? 'a_ecarter' : freezerExtension(single.item, day) ? 'a_finir_congelable' : 'a_finir';
    out.push({
      id: `digest-${dayKey(day)}`, date: fireAt, title, body, itemIds: cited.map(({ item }) => item.id),
      ...(single ? { itemId: single.item.id, actions } : !chosen.length ? { url: '/tri' } : {}),
    });
  }
  return out;
}

/**
 * « On fait le point ? » : l'app n'a pas été ouverte depuis dix jours, son stock n'est sans doute
 * plus le bon. Reprogrammé (donc repoussé) à chaque ouverture ; un seul message, sans reproche.
 */
export function planReturn(items: Item[], settings: NotificationSettings, now: Date = new Date()): PlannedNotification | null {
  const n = items.filter((i) => i.status === 'en_stock').length;
  if (!settings.dailyEnabled || !n) return null;
  const day = addDays(startOfDay(now), RETURN_DAYS);
  return {
    id: `digest-${dayKey(day)}`,
    date: new Date(day.getFullYear(), day.getMonth(), day.getDate(), settings.hour, settings.minute),
    title: 'On fait le point sur ton frigo ?',
    body: `${n} produit${n > 1 ? 's y sont encore notés' : ' y est encore noté'}. Dis-moi en une minute ce qui est mangé, je m’occupe du reste.`,
    itemIds: [],
    // Rien ne sera dépassé ce jour-là : on demande plutôt ce qu'il en reste.
    url: items.some((i) => i.status === 'en_stock' && ['perime', 'a_verifier'].includes(assess(i, day).state)) ? '/tri' : '/point',
  };
}

/** « 18:00 » */
export function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
