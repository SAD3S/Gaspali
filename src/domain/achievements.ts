import { addDays, daysBetween, startOfDay } from './dates';
import type { Act, Overdue } from './progress';

/**
 * Régularité, défi de la semaine et badges : déduits de l'historique du foyer, donc partagés entre
 * les téléphones. Ils récompensent des gestes réels (tenir son frigo à jour, finir, congeler,
 * cuisiner) et jamais l'absence de réponse. Jeter et le dire compte comme un geste.
 */
export interface AchievementInput {
  /** Toutes les actions (y compris les ajouts, `kind: 'autre'`). */
  acts: Act[];
  /** Nombre de produits ajoutés depuis le début. */
  added: number;
  /** Produits dépassés encore à trier. */
  overdue: Overdue[];
  /** Repas du planning : date « 2026-11-24 » et fait ou non. */
  meals: { date: string; done: boolean }[];
  personalRecipes: number;
  now?: Date;
}

const amount = (list: Act[]) => list.reduce((n, a) => n + a.amount, 0);

/** Lundi 0 h de la semaine de `d`. */
export function startOfWeek(d: Date): Date {
  const s = startOfDay(d);
  return addDays(s, -((s.getDay() + 6) % 7));
}

const parseDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};

// ─── Régularité ──────────────────────────────────────────────────────────────

/** Une semaine compte dès 3 jours avec un geste. */
export const ACTIVE_DAYS = 3;
/** Une semaine manquée est pardonnée, une fois par période de 4 semaines (vacances, oubli). */
const JOKER_EVERY = 4;

export interface Regularity {
  /** Semaines à jour d'affilée. */
  current: number;
  best: number;
  /** Jours avec un geste cette semaine. */
  daysThisWeek: number;
  /** Lundi à dimanche : un geste noté ce jour-là. */
  week: boolean[];
  /** Une semaine manquée récente a été pardonnée. */
  joker: boolean;
  started: boolean;
}

export function weeklyRegularity(acts: Act[], now: Date = new Date()): Regularity {
  const weeks = new Map<number, Set<number>>();
  for (const a of acts) {
    const k = startOfWeek(a.at).getTime();
    if (!weeks.has(k)) weeks.set(k, new Set());
    weeks.get(k)!.add(startOfDay(a.at).getTime());
  }
  if (!weeks.size) return { current: 0, best: 0, daysThisWeek: 0, week: Array<boolean>(7).fill(false), joker: false, started: false };
  const thisWeek = startOfWeek(now);
  const days = (d: Date) => weeks.get(d.getTime())?.size ?? 0;
  let current = 0;
  let best = 0;
  let sinceJoker = JOKER_EVERY;
  let joker = false;
  for (let w = new Date(Math.min(...weeks.keys())); w <= thisWeek; w = addDays(w, 7)) {
    const ok = days(w) >= ACTIVE_DAYS;
    if (ok) current++;
    else if (w.getTime() !== thisWeek.getTime()) {
      // La semaine en cours n'est jamais « manquée » avant d'être finie.
      if (current > 0 && sinceJoker >= JOKER_EVERY) {
        joker = true;
        sinceJoker = 0;
      } else {
        current = 0;
        joker = false;
      }
    }
    if (ok) sinceJoker++;
    best = Math.max(best, current);
  }
  return { current, best, daysThisWeek: days(thisWeek), week: Array.from({ length: 7 }, (_, i) => !!weeks.get(thisWeek.getTime())?.has(addDays(thisWeek, i).getTime())), joker: joker && current > 0 && sinceJoker < JOKER_EVERY, started: true };
}

// ─── Défi de la semaine ──────────────────────────────────────────────────────

export type ChallengeId = 'a-jour' | 'finis-10' | 'cuisine-3' | 'justesse-3';

export interface Challenge {
  id: ChallengeId;
  title: string;
  description: string;
  current: number;
  target: number;
  done: boolean;
  daysLeft: number;
  /** « 6 / 10 produits » */
  progressLabel: string;
  /** Part de chaque membre (identifiant → nombre), pour un défi relevé à plusieurs. */
  by: Record<string, number>;
}

const ROTATION: ChallengeId[] = ['a-jour', 'finis-10', 'cuisine-3', 'justesse-3'];

/** Numéro de semaine depuis une date fixe : le défi change chaque lundi, le même sur tous les téléphones. */
function weekIndex(monday: Date): number {
  return Math.round((monday.getTime() - new Date(2024, 0, 1).getTime()) / (7 * 86400000));
}

function shares(week: Act[], count: (list: Act[]) => number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of new Set(week.map((a) => a.by))) {
    const n = id ? count(week.filter((a) => a.by === id)) : 0;
    if (id && n > 0) out[id] = n;
  }
  return out;
}

export function weeklyChallenge(input: AchievementInput): Challenge {
  const now = input.now ?? new Date();
  const monday = startOfWeek(now);
  const next = addDays(monday, 7);
  const daysLeft = daysBetween(startOfDay(now), next);
  const week = input.acts.filter((a) => a.at >= monday && a.at < next);
  const id = ROTATION[((weekIndex(monday) % ROTATION.length) + ROTATION.length) % ROTATION.length]!;
  const make = (title: string, description: string, value: number, target: number, unit: string, extra?: { blocked: string }, by: Record<string, number> = {}): Challenge => {
    const current = Math.min(Math.floor(value + 0.001), target);
    return { id, daysLeft, title, description, current, target, done: current >= target && !extra, progressLabel: extra?.blocked ?? `${current} / ${target} ${unit}`, by };
  };

  if (id === 'a-jour') {
    const days = new Set(week.map((a) => startOfDay(a.at).getTime())).size;
    const n = input.overdue.length;
    // Des gestes ne suffisent pas s'il reste des produits dépassés sans réponse.
    const blocked = days >= ACTIVE_DAYS && n ? { blocked: `Il reste ${n} produit${n > 1 ? 's' : ''} à trier` } : undefined;
    return make('Un frigo à jour', 'Note un geste 3 jours cette semaine, et ne laisse aucun produit dépassé sans réponse.', days, ACTIVE_DAYS, 'jours', blocked, shares(week, (l) => new Set(l.map((a) => startOfDay(a.at).getTime())).size));
  }
  if (id === 'finis-10') return make('Finis 10 produits', 'Termine 10 produits de ton frigo cette semaine.', amount(week.filter((a) => a.kind === 'mange')), 10, 'produits', undefined, shares(week, (l) => Math.round(amount(l.filter((a) => a.kind === 'mange')) * 10) / 10));
  if (id === 'cuisine-3') {
    const n = input.meals.filter((m) => m.done && parseDay(m.date) >= monday && parseDay(m.date) < next).length;
    return make('Cuisine 3 repas prévus', 'Planifie tes repas et cuisine-en 3 cette semaine.', n, 3, 'repas');
  }
  return make('Sauve 3 produits de justesse', 'Mange ou congèle 3 produits dans leurs deux derniers jours.', week.filter((a) => a.rescued).length, 3, 'produits', undefined, shares(week, (l) => l.filter((a) => a.rescued).length));
}

// ─── Badges ──────────────────────────────────────────────────────────────────

export type BadgeTier = 'bronze' | 'argent' | 'or';
export type BadgeIcon = 'sprout' | 'leaf' | 'trophy' | 'flame' | 'calendar' | 'chef' | 'book' | 'piggy' | 'star' | 'snowflake';

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: BadgeIcon;
  tier: BadgeTier;
  current: number;
  target: number;
  unlocked: boolean;
}

/** Semaines passées avec au moins 5 produits finis, rien de perdu et rien laissé sans réponse. */
function perfectWeeks(input: AchievementInput, now: Date): number {
  const weeks = new Map<number, { eaten: number; lost: number }>();
  const at = (d: Date) => {
    const k = startOfWeek(d).getTime();
    if (!weeks.has(k)) weeks.set(k, { eaten: 0, lost: 0 });
    return weeks.get(k)!;
  };
  for (const a of input.acts) {
    if (a.kind === 'mange') at(a.day).eaten += a.amount;
    if (a.kind === 'jete') at(a.day).lost++;
  }
  for (const o of input.overdue) at(o.day).lost++;
  const thisWeek = startOfWeek(now).getTime();
  return [...weeks].filter(([k, w]) => k < thisWeek && w.eaten >= 5 && w.lost === 0).length;
}

/** Meilleur mois terminé : part de produits mangés (10 produits au moins, les dépassés non triés comptent comme perdus). */
function bestMonthRate(input: AchievementInput, now: Date): number {
  const months = new Map<number, { eaten: number; lost: number }>();
  const at = (d: Date) => {
    const k = d.getFullYear() * 12 + d.getMonth();
    if (!months.has(k)) months.set(k, { eaten: 0, lost: 0 });
    return months.get(k)!;
  };
  for (const a of input.acts) {
    if (a.kind === 'mange') at(a.day).eaten += a.amount;
    if (a.kind === 'jete') at(a.day).lost += a.amount;
  }
  for (const o of input.overdue) at(o.day).lost++;
  const current = now.getFullYear() * 12 + now.getMonth();
  let best = 0;
  for (const [k, m] of months) if (k < current && m.eaten + m.lost >= 10) best = Math.max(best, Math.floor((m.eaten / (m.eaten + m.lost)) * 100));
  return best;
}

export function computeBadges(input: AchievementInput): Badge[] {
  const now = input.now ?? new Date();
  const eaten = Math.floor(amount(input.acts.filter((a) => a.kind === 'mange')) + 0.001);
  const rescued = input.acts.filter((a) => a.rescued);
  const rescuedValue = Math.floor(rescued.reduce((s, a) => s + a.value, 0));
  const frozen = input.acts.filter((a) => a.kind === 'congele').length;
  const explained = input.acts.filter((a) => a.kind === 'jete' && a.cause).length;
  const cooked = input.meals.filter((m) => m.done).length;
  const regularity = weeklyRegularity(input.acts, now);
  const plannedWeeks = new Map<number, number>();
  for (const m of input.meals) {
    const k = startOfWeek(parseDay(m.date)).getTime();
    plannedWeeks.set(k, (plannedWeeks.get(k) ?? 0) + 1);
  }
  const bestPlannedWeek = Math.max(0, ...plannedWeeks.values());

  const b = (id: string, title: string, description: string, icon: BadgeIcon, tier: BadgeTier, current: number, target: number): Badge => ({
    id, title, description, icon, tier, current: Math.min(current, target), target, unlocked: current >= target,
  });
  return [
    b('premier-pas', 'Premier pas', 'Ajoute ton premier produit.', 'sprout', 'bronze', input.added, 1),
    b('regulier-4', 'Un mois à jour', '4 semaines d’affilée avec 3 jours de gestes. Une semaine manquée est pardonnée.', 'flame', 'argent', regularity.best, 4),
    b('regulier-12', 'Un trimestre à jour', '12 semaines d’affilée avec 3 jours de gestes.', 'flame', 'or', regularity.best, 12),
    b('sauveur-10', 'Sauveur', 'Finis 10 produits.', 'leaf', 'bronze', eaten, 10),
    b('sauveur-50', 'Super-sauveur', 'Finis 50 produits.', 'leaf', 'argent', eaten, 50),
    b('sauveur-200', 'Héros anti-gaspi', 'Finis 200 produits.', 'trophy', 'or', eaten, 200),
    b('justesse-30', 'De justesse', 'Sauve 30 € de produits dans leurs deux derniers jours.', 'piggy', 'argent', rescuedValue, 30),
    b('givre', 'Coup de froid', 'Congèle 5 produits avant leur date.', 'snowflake', 'bronze', frozen, 5),
    b('franc', 'Franc-jeu', 'Dis pourquoi tu as jeté 5 produits : c’est comme ça qu’on progresse.', 'sprout', 'bronze', explained, 5),
    b('semaine-parfaite', 'Semaine parfaite', 'Une semaine avec 5 produits finis, rien de perdu et rien laissé sans réponse.', 'star', 'argent', perfectWeeks(input, now), 1),
    b('mois-exemplaire', 'Mois exemplaire', 'Un mois terminé avec 90 % des produits mangés (10 produits au moins).', 'trophy', 'or', bestMonthRate(input, now), 90),
    b('organise', 'Organisé', 'Planifie 5 repas dans la même semaine.', 'calendar', 'bronze', bestPlannedWeek, 5),
    b('chef', 'Chef du frigo', 'Cuisine 10 repas de ton planning.', 'chef', 'argent', cooked, 10),
    b('createur', 'Créateur', 'Ajoute ta première recette perso.', 'book', 'bronze', input.personalRecipes, 1),
  ];
}
