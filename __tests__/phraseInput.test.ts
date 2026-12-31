import { formatShortDate } from '@/domain/dates';
import { isPhrase, parsePhrase } from '@/domain/phraseInput';

// Mercredi 25 novembre 2026.
const today = new Date(2026, 10, 25, 9);
const read = (text: string) =>
  parsePhrase(text, today).map((i) => [i.name, i.quantity, i.unit, i.category, i.date ? formatShortDate(i.date) : null, i.location]);
const names = (text: string) => parsePhrase(text, today).map((i) => i.name);
const date = (text: string) => read(text)[0]?.[4];

describe('ajouter en une phrase', () => {
  it('comprend la phrase de l’exemple', () => {
    expect(read('2 yaourts, du lait et du poulet pour demain')).toEqual([
      ['Yaourts', 2, null, 'laitier', null, 'frigo'],
      ['Lait', null, null, 'laitier', null, 'frigo'],
      ['Poulet', null, null, 'viande', '26 nov.', 'frigo'],
    ]);
  });

  it('comprend une dictée sans virgules', () => {
    expect(names('deux yaourts du lait trois courgettes et un poulet')).toEqual(['Yaourts', 'Lait', 'Courgettes', 'Poulet']);
    expect(names("j'ai acheté du beurre des œufs et de la crème fraîche")).toEqual(['Beurre', 'Œufs', 'Crème fraîche']);
  });

  it('ne coupe pas les noms composés', () => {
    expect(names('jambon de pays')).toEqual(['Jambon de pays']);
    expect(names('du bleu du Vercors')).toEqual(['Bleu du Vercors']);
    expect(names('pain de mie, pommes de terre')).toEqual(['Pain de mie', 'Pommes de terre']);
    expect(names('une pizza 4 fromages')).toEqual(['Pizza 4 fromages']);
    expect(names('jus de pomme')).toEqual(['Jus de pomme']);
    expect(names('yaourt à la fraise')).toEqual(['Yaourt à la fraise']);
    expect(names('un fromage ail et fines herbes')).toEqual(['Fromage ail et fines herbes']);
  });

  it('lit les quantités en lettres, en chiffres et par contenant', () => {
    const q = (t: string) => read(t)[0]!.slice(0, 3);
    expect(q('une douzaine d’œufs')).toEqual(['Œufs', 12, null]);
    expect(q('500 g de farine')).toEqual(['Farine', 500, 'g']);
    expect(q('un kilo de tomates')).toEqual(['Tomates', 1, 'kg']);
    expect(q('un kilo et demi de tomates')).toEqual(['Tomates', 1.5, 'kg']);
    expect(q('1,5 L de lait')).toEqual(['Lait', 1.5, 'L']);
    expect(q('deux paquets de pâtes')).toEqual(['Pâtes', 2, 'paquet']);
    expect(q('4 tranches de jambon')).toEqual(['Jambon', 4, 'tranche']);
    expect(q('un pack de 6 yaourts')).toEqual(['Yaourts', 6, null]);
    expect(q('une demi-baguette')).toEqual(['Baguette', 0.5, null]);
    expect(q('yaourts x4')).toEqual(['Yaourts', 4, null]);
    expect(q('quelques carottes')).toEqual(['Carottes', null, null]);
  });

  it('range au bon rayon', () => {
    const cat = (t: string) => read(t)[0]!.slice(3, 4)[0];
    expect(cat('jus d’orange')).toBe('boissons');
    expect(cat('un reste de lasagnes')).toBe('restes');
    expect(cat('épinards surgelés')).toBe('surgeles');
    expect(cat('comté')).toBe('fromage');
    expect(cat('bidule inconnu')).toBe('autre');
  });

  it('lit les dates dites, et seulement celles-là', () => {
    expect(date('du poulet ce soir')).toBe('25 nov.');
    expect(date('du poulet pour après-demain')).toBe('27 nov.');
    expect(date('du poulet à finir avant vendredi')).toBe('27 nov.');
    expect(date('du poulet pour mercredi')).toBe('25 nov.');
    expect(date('du poulet pour mercredi prochain')).toBe('2 déc.');
    expect(date('du poulet dans trois jours')).toBe('28 nov.');
    expect(date('du poulet jusqu’au 28')).toBe('28 nov.');
    expect(date('du poulet jusqu’au 12')).toBe('12 déc.');
    expect(date('du lait qui périme le 3 décembre')).toBe('3 déc.');
    expect(date('du lait 03/12')).toBe('3 déc.');
    expect(date('du poulet')).toBeNull();
    // Date déjà passée : on ne l'invente pas, elle sera estimée.
    expect(date('du lait 03/12/2025')).toBeNull();
    expect(names('du poulet à finir avant vendredi')).toEqual(['Poulet']);
    expect(names('du lait qui périme le 3 décembre')).toEqual(['Lait']);
    expect(names('du poulet jusqu’au 28')).toEqual(['Poulet']);
  });

  it('lit l’emplacement, et rattache une précision isolée au produit d’avant', () => {
    expect(read('du pain au congélo')[0]).toEqual(['Pain', null, null, 'boulangerie', null, 'congelo']);
    expect(read('du poulet, pour demain')).toEqual([['Poulet', null, null, 'viande', '26 nov.', 'frigo']]);
  });

  it('supporte une phrase vide ou inachevée', () => {
    expect(parsePhrase('', today)).toEqual([]);
    expect(parsePhrase('2', today)).toEqual([]);
    expect(names('du lait et ')).toEqual(['Lait']);
    expect(isPhrase(parsePhrase('tom', today))).toBe(false);
    expect(isPhrase(parsePhrase('2 tomates', today))).toBe(true);
  });
});
