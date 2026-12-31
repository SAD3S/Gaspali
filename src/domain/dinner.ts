import type { Suggestion } from './recipeEngine';
import type { Slot } from './planner';

/**
 * « On mange quoi ? » : trois plats, chacun répond sur son téléphone. Tout est gardé dans
 * l'historique déjà synchronisé, et chaque téléphone en tire la même conclusion.
 */
export interface DinnerEvent {
  id: string;
  detail: string | null;
  authorId: string | null;
  createdAt: Date;
}

export interface MenuDetail {
  date: string;
  slot: Slot;
  ids: string[];
  servings: number;
  /** Remplace volontairement cette proposition (« 3 autres idées », « changer d'avis »). */
  after?: string;
  /** Un seul plat, choisi d'office : « Pépin tranche ». */
  decided?: boolean;
}

/** Le repas dont on parle : celui de midi jusqu'à 15 h, ensuite celui du soir. */
export const nextSlot = (now: Date): Slot => (now.getHours() < 15 ? 'midi' : 'soir');

export interface Dinner extends MenuDetail {
  /** L'événement de la proposition ; sert aussi d'identifiant au repas prévu (jamais en double). */
  id: string;
  by: string | null;
  createdAt: Date;
  /** Recette → membres à qui elle dit. */
  yes: Map<string, Set<string>>;
  /** Membre → ses réponses, plat par plat. */
  answers: Map<string, Map<string, boolean>>;
  /** Membres qui ont fini : un oui suffit, sauf si un plat qu'ils n'ont pas noté plaît à quelqu'un d'autre. */
  answered: Set<string>;
  /** Le plat retenu ; null tant que ce n'est pas décidé. */
  chosen: string | null;
  /** Dernière réponse qui a fait l'accord : c'est ce téléphone qui prévoit le repas. */
  decidedBy: string | null;
  /** Tout le monde a répondu, sans accord. */
  stuck: boolean;
}

export const CHOICES = 3;
/** Sans membre connu (téléphone seul), les réponses n'ont pas d'auteur. */
export const SOLO = 'moi';

export const menuDetail = (menu: MenuDetail) => JSON.stringify({ menu });
export const pickDetail = (menuId: string, recipeId: string, yes: boolean) => JSON.stringify({ pick: { menu: menuId, recipe: recipeId, yes } });

/** Proposition ou réponse de « On mange quoi ? » : ce n'est pas un geste sur un produit. */
export function isDinnerEvent(detail: string | null | undefined): boolean {
  return !!detail && (detail.startsWith('{"menu"') || detail.startsWith('{"pick"'));
}

function parse(detail: string | null): { menu?: MenuDetail; pick?: { menu: string; recipe: string; yes: boolean } } {
  try {
    return isDinnerEvent(detail) ? (JSON.parse(detail!) as ReturnType<typeof parse>) : {};
  } catch {
    return {};
  }
}

/**
 * Où en est le choix pour ce repas. Accord : le plat qui dit à plus de la moitié du foyer (les deux,
 * à deux) ; à égalité, celui qui dit au plus de monde, puis le premier proposé (celui qui sauve le plus).
 */
export function currentDinner(events: DinnerEvent[], date: string, slot: Slot, memberIds: string[]): Dinner | null {
  // Même ordre sur tous les téléphones, même si deux événements ont la même heure.
  const sorted = [...events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1));
  const menus = sorted.flatMap((e) => {
    const { menu } = parse(e.detail);
    return menu && Array.isArray(menu.ids) && menu.date === date && menu.slot === slot ? [{ e, menu }] : [];
  });
  if (!menus.length) return null;
  const need = Math.floor(Math.max(1, memberIds.length) / 2) + 1;
  const everyone = memberIds.length ? memberIds : [SOLO];

  const read = ({ e, menu }: (typeof menus)[number]): Dinner => {
    const answers = new Map<string, Map<string, boolean>>();
    let chosen: string | null = menu.decided ? (menu.ids[0] ?? null) : null;
    let decidedBy: string | null = chosen ? (e.authorId ?? SOLO) : null;
    const agreed = () => {
      const count = (id: string) => [...answers.values()].filter((a) => a.get(id)).length;
      return menu.ids.filter((id) => count(id) >= need).sort((a, b) => count(b) - count(a) || menu.ids.indexOf(a) - menu.ids.indexOf(b))[0] ?? null;
    };
    for (const p of sorted) {
      const { pick } = parse(p.detail);
      if (!pick || pick.menu !== e.id || !menu.ids.includes(pick.recipe) || chosen) continue;
      const who = p.authorId ?? SOLO;
      const mine = answers.get(who) ?? new Map<string, boolean>();
      mine.set(pick.recipe, pick.yes);
      answers.set(who, mine);
      // Le premier accord est le bon : une réponse arrivée après ne change plus le repas.
      chosen = agreed();
      if (chosen) decidedBy = who;
    }
    const likedByOther = (id: string, who: string) => [...answers].some(([other, a]) => other !== who && a.get(id));
    const done = (who: string, a: Map<string, boolean>) =>
      menu.ids.every((id) => a.has(id) || ([...a.values()].includes(true) && !likedByOther(id, who)));
    const answered = new Set([...answers].filter(([who, a]) => done(who, a)).map(([who]) => who));
    return {
      ...menu,
      id: e.id,
      by: e.authorId,
      createdAt: e.createdAt,
      yes: new Map(menu.ids.map((id) => [id, new Set([...answers].filter(([, a]) => a.get(id)).map(([who]) => who))])),
      answers,
      answered,
      chosen,
      decidedBy,
      stuck: !chosen && everyone.every((id) => answered.has(id)),
    };
  };

  // Deux propositions lancées en même temps : la première compte. Une autre ne prend la suite que si
  // elle a été faite exprès pour remplacer celle-ci.
  let dinner = read(menus[0]!);
  for (const next of menus.slice(1)) if (next.menu.after === dinner.id) dinner = read(next);
  return dinner;
}

/** Sans accord, Pépin tranche : le plat qui dit au plus de monde, sinon le premier (il sauve le plus). */
export function tieBreak(d: Dinner): string {
  return [...d.ids].sort((a, b) => d.yes.get(b)!.size - d.yes.get(a)!.size || d.ids.indexOf(a) - d.ids.indexOf(b))[0]!;
}

/** Les trois plats proposés : ceux qui sauvent quelque chose d'abord, sans reproposer les refusés. */
export function dinnerChoices(suggestions: Suggestion[], skip: ReadonlySet<string> = new Set()): Suggestion[] {
  const meals = suggestions.filter((s) => MEAL_KINDS.has(s.recipe.kind) && !skip.has(s.recipe.id) && !s.dietConflicts.length && !s.dislikes.length);
  const saves = meals.filter((s) => s.urgentUsed + s.soonUsed > 0);
  const others = meals.filter((s) => s.urgentUsed + s.soonUsed === 0);
  // Trois idées différentes : pas trois fois le même genre de plat si on peut l'éviter.
  const pool = [...saves, ...others];
  const out: Suggestion[] = [];
  for (const s of pool) {
    if (out.length === CHOICES) break;
    if (!out.some((o) => o.recipe.kind === s.recipe.kind && o.checks[0]?.label === s.checks[0]?.label)) out.push(s);
  }
  for (const s of pool) if (out.length < CHOICES && !out.includes(s)) out.push(s);
  return out;
}

/** Un vrai repas : pas un dessert ni un goûter. */
export const MEAL_KINDS = new Set(['plat', 'soupe', 'salade', 'entree']);
