/**
 * Boîtes à restes : une étiquette QR numérotée, collée une fois pour toutes. Ce qu'il y a dedans est
 * gardé dans l'historique (déjà synchronisé) : le dernier geste compte, et finir le produit libère la boîte.
 */
export const MAX_BOX = 99;

export const boxCode = (n: number) => `gaspalli://boite/${n}`;

/** Numéro de boîte d'un QR scanné, ou null (autre code). */
export function parseBoxCode(raw: string): number | null {
  const m = /^gaspalli:\/\/\/?boite\/(\d{1,2})\/?$/i.exec(raw.trim());
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= MAX_BOX ? n : null;
}

export interface BoxEvent {
  itemId: string;
  detail: string | null;
  createdAt: Date;
}

/** Numéro noté dans un événement ; `null` : sorti de sa boîte ; `undefined` : autre chose. */
export function boxOf(detail: string | null | undefined): number | null | undefined {
  if (!detail?.includes('"box"')) return undefined;
  try {
    const v = (JSON.parse(detail) as { box?: unknown }).box;
    return v === null || typeof v === 'number' ? v : undefined;
  } catch {
    return undefined;
  }
}

/** Boîte → produit en stock qui s'y trouve (le dernier rangé). */
export function boxContents(events: BoxEvent[], inStock: ReadonlySet<string>): Map<number, string> {
  const boxByItem = new Map<string, number>();
  const out = new Map<number, string>();
  for (const e of [...events].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const box = boxOf(e.detail);
    if (box === undefined || !inStock.has(e.itemId)) continue;
    const before = boxByItem.get(e.itemId);
    if (before !== undefined && out.get(before) === e.itemId) out.delete(before);
    boxByItem.delete(e.itemId);
    if (box === null) continue;
    boxByItem.set(e.itemId, box);
    out.set(box, e.itemId);
  }
  return out;
}
