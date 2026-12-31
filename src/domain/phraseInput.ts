import { FRESH_PRESETS, type FreshPreset } from '@/data/freshProducts';
import { getCategory, type CategoryId, type Location } from './categories';
import { addDays, addMonths, startOfDay } from './dates';
import { resolveIngredient, tokens } from './ingredientMatch';
import { categoryFromKeywords, headCategory } from './receiptMatch';
import { parseShoppingInput } from './shoppingInput';

/**
 * « 2 yaourts, du lait et du poulet pour demain » : une phrase écrite ou dictée devient une liste de
 * produits. Rien n'est ajouté sans être montré, et une date n'est « dite » que si elle est dans la phrase.
 */
export interface PhraseItem {
  /** Le morceau de phrase d'origine (repère stable pendant qu'on tape la suite). */
  key: string;
  name: string;
  category: CategoryId;
  /** null : pas dit. */
  quantity: number | null;
  unit: string | null;
  /** Date dite dans la phrase ; null : à estimer. */
  date: Date | null;
  /** Emplacement dit, sinon celui du rayon. */
  location: Location;
  saidLocation: boolean;
  /** Produit frais connu, avec sa durée et sa quantité habituelles. */
  preset: FreshPreset | null;
}

/** Sans accents ni majuscules, à longueur égale : les positions restent valables dans le texte d'origine. */
const fold = (s: string) => s.split('').map((c) => (c === '’' ? "'" : (c.normalize('NFD')[0] ?? c).toLowerCase()[0] ?? c)).join('');

const NUMBERS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20,
};
const NUMBER = `(?:\\d+(?:[.,]\\d+)?|${Object.keys(NUMBERS).join('|')})`;
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

const toNumber = (s: string) => NUMBERS[s] ?? parseFloat(s.replace(',', '.'));

// ─── Date et emplacement ─────────────────────────────────────────────────────

/** Ce qui peut annoncer une date : « pour », « à finir avant », « qui périme », « jusqu'au »… */
const LEAD = "(?:(?:,? ?(?:qui (?:perime(?:nt)?|expire(?:nt)?)|perime(?:nt)?|expire(?:nt)?|a (?:finir|manger|cuisiner|consommer|utiliser)|bon(?:ne)?s?|valables?) )?(?:pour|avant|d'ici|jusqu'a|jusqu'au|jusque)? ?(?:au |le |la |ce )?)";
const at = (body: string) => new RegExp(`(?:^|\\s)${LEAD}${body}(?=$|[\\s.!])`);

function nextDayOfMonth(today: Date, day: number, month?: number, year?: number): Date | null {
  if (day < 1 || day > 31) return null;
  const make = (y: number, m: number) => {
    const d = new Date(y, m, day);
    return d.getDate() === day ? d : null;
  };
  if (year !== undefined && month !== undefined) return make(year < 100 ? 2000 + year : year, month);
  if (month !== undefined) {
    const d = make(today.getFullYear(), month);
    return d && d < startOfDay(today) ? make(today.getFullYear() + 1, month) : d;
  }
  for (let i = 0; i < 3; i++) {
    const d = make(today.getFullYear(), today.getMonth() + i);
    if (d && d >= startOfDay(today)) return d;
  }
  return null;
}

const DATE_RULES: [RegExp, (m: RegExpExecArray, today: Date) => Date | null][] = [
  [at('apres[- ]demain(?: (?:matin|midi|soir))?'), (_, t) => addDays(t, 2)],
  [at('demain(?: (?:matin|midi|soir))?'), (_, t) => addDays(t, 1)],
  [at("(?:aujourd'hui|ce (?:matin|midi|soir)|(?<=ce )(?:matin|midi|soir))"), (_, t) => startOfDay(t)],
  [
    at(`(?:dans|encore) (${NUMBER}) (jours?|semaines?|mois)`),
    (m, t) => {
      const n = Math.round(toNumber(m[1]!));
      return m[2] === 'mois' ? addMonths(t, n) : addDays(t, m[2]!.startsWith('semaine') ? n * 7 : n);
    },
  ],
  [at('(\\d{1,2})[/.-](\\d{1,2})(?:[/.-](\\d{4}|\\d{2}))?'), (m, t) => nextDayOfMonth(t, +m[1]!, +m[2]! - 1, m[3] ? +m[3] : undefined)],
  [at(`(\\d{1,2}|premier|1er) (${MONTHS.join('|')})(?: (\\d{4}))?`), (m, t) => nextDayOfMonth(t, /\d/.test(m[1]!) ? parseInt(m[1]!, 10) : 1, MONTHS.indexOf(m[2]!), m[3] ? +m[3] : undefined)],
  [
    // Le jour même : la date la plus proche, donc la plus prudente. « prochain » : la semaine d'après.
    at(`(${DAYS.join('|')})( prochain)?`),
    (m, t) => {
      const ahead = (DAYS.indexOf(m[1]!) - t.getDay() + 7) % 7;
      return addDays(t, ahead === 0 && m[2] ? 7 : ahead);
    },
  ],
  // Un nombre seul n'est une date que s'il est annoncé : « jusqu'au 12 », « pour le 12 ».
  [/(?:^|\s)(?:(?:qui )?(?:perime(?:nt)?|expire(?:nt)?) )?(?:pour le|avant le|d'ici le|jusqu'au|le) (\d{1,2})(?=$|[\s.!])/, (m, t) => nextDayOfMonth(t, +m[1]!)],
];

const PLACES: [RegExp, Location][] = [
  [/(?:^|\s)(?:au|dans le|en) (?:congelateur|congelo|congel)(?=$|\s)/, 'congelo'],
  [/(?:^|\s)(?:au|dans le) (?:frigo|frigidaire|refrigerateur)(?=$|\s)/, 'frigo'],
  [/(?:^|\s)(?:au|dans le|dans les) placards?(?=$|\s)/, 'placard'],
];

const cut = (s: string, m: RegExpExecArray) => `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();

function takeDate(text: string, today: Date): { text: string; date: Date | null } {
  const f = fold(text);
  for (const [re, make] of DATE_RULES) {
    const m = re.exec(f);
    const date = m && make(m, today);
    if (m && date) return { text: cut(text, m), date };
  }
  return { text, date: null };
}

function takePlace(text: string): { text: string; place: Location | null } {
  const f = fold(text);
  for (const [re, place] of PLACES) {
    const m = re.exec(f);
    if (m) return { text: cut(text, m), place };
  }
  return { text, place: null };
}

// ─── Découpage ───────────────────────────────────────────────────────────────

const ARTICLE = "(?:du |de la |de l'|des |un |une |le |la |les |l')";

/** Le morceau désigne-t-il un produit qu'on sait ranger ? */
function known(text: string): boolean {
  const { name } = readQuantity(stripFiller(text));
  return !!name && (!!presetFor(name) || categoryOf(name) !== 'autre');
}

/**
 * Coupe la phrase en produits : virgules, « et », retours à la ligne. La dictée n'écrit pas les
 * virgules : on coupe aussi avant un nombre ou un article, si les deux côtés sont des produits connus.
 */
function split(text: string): string[] {
  const out: string[] = [];
  const f = fold(text);
  const re = /\s*(?:[;\n]|,(?!\d)|(?<!\d),|\s(?:et|puis|plus|ainsi que)\s(?!demie?\b|fines herbes))\s*/g;
  let from = 0;
  for (let m = re.exec(f); m; m = re.exec(f)) {
    out.push(text.slice(from, m.index));
    from = m.index + m[0].length;
  }
  out.push(text.slice(from));
  return out.flatMap(splitDictated).map((s) => s.trim()).filter(Boolean);
}

function splitDictated(segment: string): string[] {
  const f = fold(segment);
  const re = new RegExp(`\\s(?=(?:${ARTICLE}|${NUMBER} )[a-zœ])`, 'g');
  for (let m = re.exec(f); m; m = re.exec(f)) {
    const left = segment.slice(0, m.index);
    const right = segment.slice(m.index + 1);
    // « pour le 12 », « dans 3 jours », « pack de 6 », « bouteille de la semaine » restent entiers.
    if (/(?:^|\s)(?:pour|dans|avant|jusqu'?|encore|a|au|de|d|x|avec|et|sauce|le|la|les|un|une|demi|demie)$/.test(fold(left))) continue;
    // « pizza 4 fromages », « compote trois fruits » : c'est une recette, pas une quantité.
    if (/^(?:[2-9]|deux|trois|quatre|cinq) (?:fromages|fruits|legumes|cereales|saisons|epices|poivres)\b/.test(fold(right))) continue;
    if (known(left) && known(right)) return [left, ...splitDictated(right)];
  }
  return [segment];
}

// ─── Quantité et nom ─────────────────────────────────────────────────────────

/** Contenants : ceux qui sont une unité de l'appli, les autres comptent comme des pièces. */
const CONTAINERS: [string, string | null][] = [
  ['paquets?', 'paquet'], ['boites?', 'boîte'], ['conserves?', 'boîte'], ['bouteilles?', 'bouteille'], ['pots?', 'pot'], ['bocal|bocaux', 'pot'],
  ['sachets?', 'sachet'], ['tranches?', 'tranche'], ['filets?', 'filet'], ['portions?|parts?', 'portion'], ['bouquets?|bottes?', 'bouquet'],
  ['briques?|barquettes?|plaquettes?|packs?|lots?|tablettes?|tetes?', null],
];

const FILLER = /^(?:(?:alors|donc|ok|et|puis|aussi|encore|ajoutes?|ajouter|rajoutes?|mets|j'ai (?:achete|pris|mis)|j'ai|on a (?:achete|pris)|on a|il y a|il reste|achete|pris|avec)\s+)+/;
const stripFiller = (s: string) => {
  const t = s.trim();
  return t.slice(FILLER.exec(fold(t))?.[0].length ?? 0).replace(/[.!?]+$/, '').trim();
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function readQuantity(text: string): { name: string; quantity: number | null; unit: string | null } {
  let t = text.replace(/\s+/g, ' ').trim();
  const eat = (re: RegExp) => {
    const m = re.exec(fold(t));
    if (m) t = t.slice(m[0].length).trim();
    return m;
  };
  let times = 1;
  let counted = false;

  if (eat(/^(?:une )?demi[- ]douzaine (?:de |d')/)) return { ...naming(t), quantity: 6, unit: null };
  if (eat(/^(?:une )?douzaine (?:de |d')/)) return { ...naming(t), quantity: 12, unit: null };
  if (eat(/^(?:une )?dizaine (?:de |d')/)) return { ...naming(t), quantity: 10, unit: null };
  if (eat(/^(?:quelques|un peu (?:de |d')|plusieurs|plein (?:de |d'))\s*/)) return { ...naming(t), quantity: null, unit: null };
  if (eat(/^(?:une )?livre (?:de |d')/)) return { ...naming(t), quantity: 500, unit: 'g' };

  const half = eat(/^(?:une? )?demi(?:e)?[- ]/);
  if (half) {
    times = 0.5;
    counted = true;
  } else {
    const n = eat(new RegExp(`^(?:${Object.keys(NUMBERS).join('|')})(?= )`));
    if (n) {
      times = NUMBERS[n[0]]!;
      counted = true;
    }
  }
  // Après un nombre en lettres : « deux litres et demi de lait », « un kilo de tomates ».
  if (counted) {
    const m = eat(/^(kilos?|kg|litres?|grammes?|g|cl|l)(?: et demie?)?(?: de | d'| )/);
    if (m) {
      const unit = /^(?:k)/.test(m[1]!) ? 'kg' : /^l/.test(m[1]!) ? 'L' : m[1] === 'cl' ? 'cl' : 'g';
      return { ...naming(t), quantity: times + (/ et demi/.test(m[0]) ? 0.5 : 0), unit };
    }
  } else {
    // « 500 g de farine », « 6 œufs », « yaourts x4 ».
    const r = parseShoppingInput(t.replace(/^(\d+(?:[.,]\d+)?\s*(?:kilos?|kg|litres?|l)) et demie?/i, (_, q: string) => q.replace(/\d+/, (d) => `${d}.5`)));
    if (r.quantity != null && r.unit) return { ...naming(r.name), quantity: r.quantity, unit: r.unit };
    if (r.quantity != null) {
      times = r.quantity;
      counted = true;
      t = r.name;
    }
  }
  for (const [words, unit] of CONTAINERS) {
    const m = eat(new RegExp(`^(?:${words}) (?:de |d')`));
    if (!m) continue;
    // « un pack de 6 yaourts » : ce sont les yaourts qu'on compte.
    const inner = readQuantity(t);
    if (inner.quantity != null) return { ...inner, quantity: inner.quantity * times };
    return { ...naming(t), quantity: times, unit: unit ?? 'pièce' };
  }
  return { ...naming(t), quantity: counted ? times : null, unit: null };
}

function naming(text: string): { name: string } {
  const lead = /^(?:du |de la |de l'\s*|des |de |d'\s*|le |la |les |l'\s*|mes |mon |ma |nos |notre )/.exec(fold(text));
  return { name: cap(text.slice(lead?.[0].length ?? 0).trim()) };
}

const plain = (name: string) => tokens(name.replace(/\(.*?\)/g, '')).sort().join(' ');
const PRESET_BY_TOKENS = new Map(FRESH_PRESETS.map((p) => [plain(p.name), p]));

function presetFor(name: string): FreshPreset | null {
  return PRESET_BY_TOKENS.get(plain(name)) ?? null;
}

/** Rayon d'un nom écrit librement ; « autre » si on ne sait pas. */
export function categoryOf(name: string): CategoryId {
  const f = fold(name);
  if (/^restes?\b/.test(f)) return 'restes';
  if (/\b(?:surgele|congele)e?s?\b/.test(f)) return 'surgeles';
  const preset = presetFor(name);
  if (preset) return preset.category;
  const ing = resolveIngredient(name);
  // Nom exact d'un ingrédient (« lait de coco »), avant le premier mot (« lait »).
  const exact = ing && [ing.name, ...ing.synonyms].some((s) => plain(s) === plain(name));
  return (exact ? ing.category : null) ?? headCategory(name) ?? ing?.category ?? categoryFromKeywords(name) ?? 'autre';
}

export function parsePhrase(text: string, today: Date = new Date()): PhraseItem[] {
  const out: PhraseItem[] = [];
  const seen = new Map<string, number>();
  for (const raw of split(text)) {
    const dated = takeDate(stripFiller(raw), today);
    const placed = takePlace(dated.text);
    // Une date passée ne peut pas être celle d'un produit qu'on range.
    const date = dated.date && dated.date >= startOfDay(today) ? dated.date : null;
    const { name, quantity, unit } = readQuantity(placed.text);
    if (!name || /^[\d\s.,x]+$/.test(name)) {
      // « du poulet, pour demain » : la précision va au produit d'avant.
      const last = out[out.length - 1];
      if (last && date) last.date = date;
      if (last && placed.place) Object.assign(last, { location: placed.place, saidLocation: true });
      continue;
    }
    const preset = presetFor(name);
    const category = categoryOf(name);
    const n = (seen.get(raw) ?? 0) + 1;
    seen.set(raw, n);
    out.push({
      key: `${raw}#${n}`,
      name,
      category,
      quantity: quantity != null && quantity > 0 ? quantity : null,
      unit,
      date,
      location: placed.place ?? preset?.location ?? getCategory(category).location,
      saidLocation: !!placed.place,
      preset,
    });
  }
  return out;
}

/** Plus qu'un simple nom : plusieurs produits, ou une quantité, une date, un emplacement. */
export function isPhrase(items: PhraseItem[]): boolean {
  return items.length > 1 || items.some((i) => i.quantity != null || i.date || i.saidLocation);
}
