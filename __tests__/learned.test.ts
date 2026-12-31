import { guessCapture } from '@/domain/capture';
import { addDays } from '@/domain/dates';
import { learnedShelf, type ShelfSample } from '@/domain/learnedShelf';
import { parseReceipt, rowsFromText } from '@/domain/receipt';
import { buildReview } from '@/domain/receiptReview';

const now = new Date(2026, 10, 24);
const sample = (days: number, ago: number, over: Partial<ShelfSample> = {}): ShelfSample => ({
  name: 'Crème fraîche', productId: 'p1', location: 'frigo', dateType: 'DLC', addedAt: addDays(now, -ago), expiresAt: addDays(now, days - ago), ...over,
});

describe('le frigo qui apprend', () => {
  const target = { name: 'creme fraiche', location: 'frigo' as const };

  it('ne propose rien sans achat connu', () => {
    expect(learnedShelf([], target)).toBeNull();
    expect(learnedShelf([sample(20, 5, { name: 'Lait', productId: 'p2' })], target)).toBeNull();
  });

  it('garde la plus courte des durées récentes', () => {
    expect(learnedShelf([sample(20, 5), sample(16, 12), sample(24, 20)], target)).toEqual({ days: 16, dateType: 'DLC', from: 3 });
  });

  it('un achat isolé très court ne fait pas la règle', () => {
    expect(learnedShelf([sample(20, 5), sample(2, 9), sample(18, 12), sample(24, 20)], target)?.days).toBe(18);
  });

  it('distingue l’emplacement et n’apprend rien du congélateur', () => {
    expect(learnedShelf([sample(20, 5, { location: 'placard' })], target)).toBeNull();
    expect(learnedShelf([sample(200, 5, { location: 'congelo' })], { ...target, location: 'congelo' })).toBeNull();
  });
});

describe('un seul bouton photo', () => {
  it('reconnaît un ticket avant sa date', () => {
    expect(guessCapture('CARREFOUR\n24/11/2026\nYAOURT NAT X4     1,85\nBLC POULET X2     6,90\nLAIT 1L     1,10\nTOTAL     9,85', now).kind).toBe('ticket');
  });
  it('reconnaît une date d’emballage', () => {
    const r = guessCapture('A consommer jusqu au\n02/12/2026 L4521', now);
    expect(r.kind === 'date' && r.dates[0]!.date).toEqual(new Date(2026, 11, 2));
  });
  it('reconnaît un code-barres lu en chiffres, et sinon le dit', () => {
    expect(guessCapture('3 033490 004743', now)).toEqual({ kind: 'code', code: '3033490004743' });
    expect(guessCapture('Yaourt nature', now)).toEqual({ kind: 'rien' });
  });
});

describe('ticket : noms incertains', () => {
  it('sont signalés, et rien n’est validé d’office', () => {
    const lines = buildReview(parseReceipt(rowsFromText('XZQ BRTL     2,10\nYAOURT NAT X4     1,85')), { aliases: new Map(), products: [] }, 0, now);
    expect(lines.map((l) => l.doubtful)).toEqual([true, false]);
    expect(lines.every((l) => !l.validated)).toBe(true);
  });
});
