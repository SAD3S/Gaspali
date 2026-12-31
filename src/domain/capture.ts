import { normalizeBarcode } from './barcode';
import { parsePackageDates, type DateCandidate } from './dateOcr';
import { parseReceipt, rowsFromText } from './receipt';

/** Ce que montre une photo prise depuis le scan : un seul bouton, l'app devine. */
export type Capture = { kind: 'ticket' } | { kind: 'code'; code: string } | { kind: 'date'; dates: DateCandidate[] } | { kind: 'rien' };

export function guessCapture(text: string, today: Date = new Date()): Capture {
  const receipt = parseReceipt(rowsFromText(text));
  // Un ticket porte aussi une date : il passe donc en premier, dès qu'il a plusieurs lignes à prix.
  if (receipt.items.length >= 3 || (receipt.items.length > 0 && receipt.total !== null)) return { kind: 'ticket' };
  const dates = parsePackageDates(text, today).filter((d) => d.score >= 3);
  if (dates.length) return { kind: 'date', dates };
  for (const m of text.replace(/(?<=\d) (?=\d)/g, '').match(/\d{8,13}/g) ?? []) {
    const code = normalizeBarcode(m);
    if (code) return { kind: 'code', code };
  }
  return { kind: 'rien' };
}
