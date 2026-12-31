import type { FreshnessState } from '@/theme/tokens';
import { getCategory, type Location } from './categories';
import { daysBetween, relativeDayLabel, startOfDay } from './dates';

export type DateType = 'DLC' | 'DDM';

/** Seuils de l'échelle de fraîcheur (en jours restants). */
export const FRESHNESS_THRESHOLDS = { urgentMax: 2, soonMax: 5 } as const;

/** Au-delà, l'ouverture change le goût, pas la sécurité (pâtes, confiture…) : pas d'alerte « ouvert ». */
export const OPENED_RISK_MAX_DAYS = 10;

/** Catégories sans date imprimée sur l'emballage : on ne demande jamais de la vérifier. */
const UNDATED = new Set(['fruits', 'legumes', 'boulangerie', 'restes']);

/**
 * Pourquoi un produit est signalé.
 * - dlc : date limite imprimée, dépassée → ne se mange pas
 * - dlc_estimee : date limite devinée par l'app, dépassée → à vérifier avant de manger
 * - ddm : « de préférence avant », dépassée → souvent encore bon
 * - ouvert : ouvert depuis plus longtemps que conseillé
 * - inconnue : produit non reconnu, sa date n'a jamais été renseignée
 */
export type FreshnessReason = 'dlc' | 'dlc_estimee' | 'ddm' | 'ouvert' | 'inconnue';

export interface Freshness {
  state: FreshnessState;
  daysLeft: number;
  /** Libellé du badge : « Aujourd'hui », « ≈ Dans 3 j », « À vérifier »… */
  label: string;
  /** Peut être proposé dans une recette (jamais un produit à risque). */
  usableInRecipes: boolean;
  /** Date devinée par l'app, jamais confirmée. */
  estimated: boolean;
  reason: FreshnessReason | null;
}

/** Ce qu'il faut savoir d'un produit pour juger de son état. */
export interface FreshnessInput {
  expiresAt: Date;
  dateType: DateType;
  expiryEstimated?: boolean;
  category?: string;
  location?: Location;
  openedAt?: Date | null;
  thawedAt?: Date | null;
}

/** Date fixée par une règle de l'app (restes : 3 jours, décongelé : 24 h) : rien à lire sur un emballage. */
function isFirm(i: FreshnessInput): boolean {
  return !i.expiryEstimated || i.category === 'restes' || !!i.thawedAt;
}

/**
 * Seule source de vérité de l'état d'un produit : accueil, inventaire, notifications, widget,
 * recettes et statistiques passent tous par ici. En cas de doute, jamais « frais ».
 */
export function assess(i: FreshnessInput, today: Date = new Date()): Freshness {
  const daysLeft = daysBetween(today, i.expiresAt);
  const firm = isFirm(i);
  const estimated = !firm;
  const base = { daysLeft, estimated };

  // Produit non reconnu : la date vient de nulle part, on ne la présente pas comme une information.
  if (estimated && (i.category ?? '') === 'autre') {
    return { ...base, state: 'a_verifier', label: 'Sans date', usableInRecipes: daysLeft >= 0, reason: 'inconnue' };
  }

  if (daysLeft < 0) {
    const openedFor = i.openedAt ? -daysBetween(today, startOfDay(i.openedAt)) : 0;
    const openedMax = getCategory(i.category).openedDays;
    const openedTooLong = !!i.openedAt && openedMax != null && openedMax <= OPENED_RISK_MAX_DAYS && openedFor > openedMax;

    if (openedTooLong && i.location !== 'congelo') {
      const strict = i.dateType === 'DLC' && firm;
      return { ...base, state: strict ? 'perime' : 'a_verifier', label: `Ouvert ${openedFor} j`, usableInRecipes: false, reason: 'ouvert' };
    }
    if (i.dateType === 'DLC') {
      return firm
        ? { ...base, state: 'perime', label: relativeDayLabel(daysLeft), usableInRecipes: false, reason: 'dlc' }
        : { ...base, state: 'a_verifier', label: 'À vérifier', usableInRecipes: false, reason: 'dlc_estimee' };
    }
    return { ...base, state: 'a_verifier', label: 'À vérifier', usableInRecipes: true, reason: 'ddm' };
  }

  const state: FreshnessState =
    daysLeft <= FRESHNESS_THRESHOLDS.urgentMax ? 'urgent'
    : daysLeft <= FRESHNESS_THRESHOLDS.soonMax ? 'bientot'
    : 'frais';
  return { ...base, state, label: `${estimated ? '≈ ' : ''}${relativeDayLabel(daysLeft)}`, usableInRecipes: true, reason: null };
}

/** Une vraie date changerait la décision : DLC devinée d'un produit frais, ou produit non reconnu. */
export function needsDate(i: FreshnessInput): boolean {
  if (isFirm(i) || i.location === 'congelo' || UNDATED.has(i.category ?? '')) return false;
  return i.dateType === 'DLC' || i.category === 'autre';
}

/** À ne pas manger en l'état (date limite passée, ouvert trop longtemps, date devinée dépassée). */
export function isUnsafe(f: Freshness): boolean {
  return !f.usableInRecipes;
}

/** Conseil affiché sur la fiche et dans le tri. null : rien à signaler. */
export function freshnessAdvice(i: FreshnessInput, f: Freshness): string | null {
  switch (f.reason) {
    case 'dlc':
      return i.thawedAt || i.category === 'restes'
        ? 'Le délai de conservation est dépassé : mieux vaut ne pas le manger.'
        : 'Sa date limite («\u00a0à consommer jusqu’au\u00a0») est passée : ne le mange pas, même s’il a l’air bon.';
    case 'dlc_estimee':
      return 'Cette date est une estimation, et elle est passée. Lis la date sur l’emballage avant d’en manger.';
    case 'ouvert':
      return `Ouvert depuis plus longtemps que conseillé (environ ${getCategory(i.category).openedDays} j) : ne le mange pas sans vérifier la durée après ouverture sur l’emballage.`;
    case 'ddm':
      return 'C’est une date « de préférence » : souvent encore bon. Regarde, sens, goûte un peu.';
    case 'inconnue':
      return 'Je ne connais pas ce produit, donc pas sa date. Indique celle de l’emballage.';
    case null:
      return null;
  }
}

/** Ordre de tri « par date limite » : le plus risqué d'abord, puis le plus récent (il se rattrape encore). */
export function urgencyRank(f: Freshness): number {
  if (f.state === 'perime') return -200000 - f.daysLeft;
  if (f.state === 'a_verifier') return -100000 - f.daysLeft;
  return f.daysLeft;
}
