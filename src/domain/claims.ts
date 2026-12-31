/**
 * « Je m'en occupe » : quelqu'un du foyer prend un produit en charge. Gardé dans l'historique
 * (déjà synchronisé), sans nouvelle colonne : le dernier geste compte.
 */
export interface ClaimEvent {
  itemId: string;
  detail: string | null;
  authorId: string | null;
  createdAt: Date;
}

export function claimOf(detail: string | null | undefined): boolean | null {
  if (!detail?.includes('"claim"')) return null;
  try {
    const v = (JSON.parse(detail) as { claim?: unknown }).claim;
    return typeof v === 'boolean' ? v : null;
  } catch {
    return null;
  }
}

/** Produit → membre qui s'en occupe. */
export function currentClaims(events: ClaimEvent[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of [...events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const claim = claimOf(e.detail);
    if (claim === null) continue;
    if (claim && e.authorId) out.set(e.itemId, e.authorId);
    else out.delete(e.itemId);
  }
  return out;
}
