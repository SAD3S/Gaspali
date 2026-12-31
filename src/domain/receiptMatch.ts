import { FRESH_PRESETS } from '@/data/freshProducts';
import { INGREDIENTS_BY_ID } from '@/data/ingredients';
import { getCategory, type CategoryId, type Location } from './categories';
import { resolveIngredient, tokens } from './ingredientMatch';
import { upperAscii, type ReceiptItem } from './receipt';

/**
 * Abréviations courantes des tickets français (libellés tronqués par les caisses).
 * Clé : jeton en majuscules sans accents ; valeur : texte développé.
 */
const ABBREVIATIONS: Record<string, string> = {
  BLC: 'blanc', BL: 'blanc', POUL: 'poulet', PLT: 'poulet', ESC: 'escalope', ESCAL: 'escalope', FIL: 'filet', FLT: 'filet',
  CUIS: 'cuisse', DIND: 'dinde', BF: 'bœuf', BOEUF: 'bœuf', HACH: 'haché', HACHE: 'haché', STK: 'steak', STEAK: 'steak', VDE: 'viande',
  JB: 'jambon', JBN: 'jambon', JAMB: 'jambon', SUP: 'supérieur', LARD: 'lardons', LARDON: 'lardons', LARDONS: 'lardons', SAUC: 'saucisses',
  SAUCIS: 'saucisses', MERG: 'merguez', CHIPO: 'chipolatas', SAUM: 'saumon', FUM: 'fumé', FUME: 'fumé', CREV: 'crevettes', CREVET: 'crevettes',
  CABILL: 'cabillaud', CAB: 'cabillaud', SURIM: 'surimi',
  YAOURT: 'yaourt', YAOURTS: 'yaourts', YAOU: 'yaourt', YAO: 'yaourt', YT: 'yaourt', YTS: 'yaourts', NAT: 'nature', LT: 'lait', LAIT: 'lait',
  ECR: 'écrémé', ECREM: 'écrémé', ECREME: 'écrémé', ENT: 'entier', CRM: 'crème', CREME: 'crème', CR: 'crème', FRAICH: 'fraîche', FRAICHE: 'fraîche',
  FRS: 'frais', EPAIS: 'épaisse', EPAISSE: 'épaisse', LIQ: 'liquide', BEUR: 'beurre', BEURRE: 'beurre', DX: 'doux', FROM: 'fromage',
  FROMAG: 'fromage', RAP: 'râpé', RAPE: 'râpé', EMMENT: 'emmental', EMMEN: 'emmental', EMMENTAL: 'emmental', MOZZA: 'mozzarella', MOZZ: 'mozzarella',
  PARMES: 'parmesan', PARM: 'parmesan', COMTE: 'comté', CAMEMB: 'camembert', CAMEM: 'camembert', CHEV: 'chèvre', CHEVRE: 'chèvre',
  OEUF: 'œufs', OEUFS: 'œufs', DESS: 'dessert', COMPOT: 'compote', COMP: 'compote',
  BAG: 'baguette', BAGUET: 'baguette', CAMP: 'campagne', CAMPAG: 'campagne', BRIOCH: 'brioche', CROISS: 'croissants', VIENN: 'viennoiseries',
  PDT: 'pommes de terre', PDTERRE: 'pommes de terre', TOM: 'tomates', TOMAT: 'tomates', TOMATE: 'tomates', TOMATES: 'tomates', CER: 'cerise',
  CAROT: 'carottes', CAROTTE: 'carottes', CAROTTES: 'carottes', COURG: 'courgettes', COURGET: 'courgettes', AUBERG: 'aubergines',
  POIVR: 'poivrons', CONC: 'concombre', CONCOMB: 'concombre', OIGN: 'oignons', OIGNON: 'oignons', ECHAL: 'échalotes', SALAD: 'salade',
  EPIN: 'épinards', EPINARD: 'épinards', EPINARDS: 'épinards', CHAMP: 'champignons', CHAMPI: 'champignons', CHAMPIG: 'champignons',
  BROC: 'brocoli', HARIC: 'haricots', HAR: 'haricots', VTS: 'verts', POIREAU: 'poireaux', POIREAUX: 'poireaux',
  BANAN: 'bananes', BANANE: 'bananes', BANANES: 'bananes', POMM: 'pommes', ORANG: 'oranges', CITR: 'citrons', CLEM: 'clémentines',
  CLEMENT: 'clémentines', FRAISES: 'fraises', FRAMB: 'framboises', ANAN: 'ananas', AVOC: 'avocat',
  PAT: 'pâtes', PATES: 'pâtes', PATE: 'pâte', SPAG: 'spaghetti', SPAGH: 'spaghetti', TAGL: 'tagliatelles', COQUIL: 'coquillettes',
  BASM: 'basmati', FARIN: 'farine', SUCR: 'sucre', HUIL: 'huile', OLIV: 'olive', TOURNES: 'tournesol', VINAIG: 'vinaigre',
  MOUT: 'moutarde', MAYO: 'mayonnaise', KETCH: 'ketchup', CHOCO: 'chocolat', CHOC: 'chocolat', BISC: 'biscuits', CEREAL: 'céréales',
  CONFIT: 'confiture', CONF: 'confiture', SURG: 'surgelé', SURGEL: 'surgelé', PIZZ: 'pizza', QUICH: 'quiche', LASAG: 'lasagnes',
  VELOUT: 'velouté', GAZ: 'gazeuse', MIN: 'minérale', BTE: 'boîte', BT: 'boîte', BTL: 'bouteille', PQT: 'paquet', BARQ: 'barquette',
  BQ: 'barquette', COMPO: 'compote', VT: 'verts', XF: 'extra-fins', EF: 'extra-fins', XFIN: 'extra-fins', FINS: 'fins', SER: 'serrano',
  SERR: 'serrano', MACAR: 'macaroni', TORS: 'torsades', FUSIL: 'fusilli', RIGAT: 'rigatoni', CORNICH: 'cornichons',
  FUMES: 'fumés', PA: 'plein air', EP: 'épaisse', VIE: 'vierge', VIER: 'vierge', VIERG: 'vierge', EXT: 'extra', FEUIL: 'feuilletée',
  FEUILL: 'feuilletée', FEUILLET: 'feuilletée', BRIS: 'brisée', SABL: 'sablée', PQ: 'papier toilette', SCE: 'sauce', CAFE: 'café', BIERE: 'bière',
  THE: 'thé', CANTON: 'cantonais', CANTONAIS: 'cantonais', AVO: 'avoine', AVOI: 'avoine', AOP: 'AOP', AOC: 'AOC', IGP: 'IGP',
  LR: 'label rouge', JUS: 'jus', BIO: 'bio', ROTI: 'rôti', TRANCH: 'tranches', TR: 'tranches', GDE: 'grande', PTE: 'petite', PTS: 'petits', PT: 'petit',
};

/** Conditionnements : utiles pour la caisse, pas pour le nom du produit. */
const PACKAGING = new Set(['barquette', 'sachet', 'boîte', 'bouteille', 'paquet', 'lot', 'pack', 'filet', 'bocal', 'brique']);

/**
 * Marques sans nom de produit (« AOSTE F&F SER ») : on ajoute le type de produit qu'elles vendent
 * le plus souvent, et la marque reste à la fin du nom.
 */
const BRANDS: Record<string, { name: string; type: string }> = {
  AOSTE: { name: 'Aoste', type: 'jambon cru' }, HERTA: { name: 'Herta', type: 'jambon' }, FLEURY: { name: 'Fleury Michon', type: 'jambon' },
  MADRANGE: { name: 'Madrange', type: 'jambon' }, CHARAL: { name: 'Charal', type: 'steak haché' }, BIGARD: { name: 'Bigard', type: 'viande' },
  PRESIDENT: { name: 'Président', type: 'fromage' }, BRIDEL: { name: 'Bridel', type: 'fromage' }, LACTEL: { name: 'Lactel', type: 'lait' },
  CANDIA: { name: 'Candia', type: 'lait' }, YOPLAIT: { name: 'Yoplait', type: 'yaourts' }, DANONE: { name: 'Danone', type: 'yaourts' },
  PANZANI: { name: 'Panzani', type: 'pâtes' }, BARILLA: { name: 'Barilla', type: 'pâtes' }, LUSTUCRU: { name: 'Lustucru', type: 'pâtes' },
  BONDUELLE: { name: 'Bonduelle', type: 'légumes' }, DAUCY: { name: "D'aucy", type: 'légumes' }, CASSEGRAIN: { name: 'Cassegrain', type: 'légumes' },
  HARRYS: { name: 'Harrys', type: 'pain de mie' }, JACQUET: { name: 'Jacquet', type: 'pain de mie' }, LESIEUR: { name: 'Lesieur', type: 'huile' },
  PUGET: { name: 'Puget', type: "huile d'olive" }, AMORA: { name: 'Amora', type: 'moutarde' }, MAILLE: { name: 'Maille', type: 'moutarde' },
  FINDUS: { name: 'Findus', type: 'surgelés' }, SAUPIQUET: { name: 'Saupiquet', type: 'thon' }, BUITONI: { name: 'Buitoni', type: 'pizza' },
  SODEBO: { name: 'Sodebo', type: 'plat préparé' }, MARIE: { name: 'Marie', type: 'plat préparé' }, TIPIAK: { name: 'Tipiak', type: 'semoule' },
};

/** Mots de produits alimentaires (pour compléter les mots tronqués par la caisse : « MACARON » → macaroni). */
const EXTRA_WORDS = [
  'macaroni', 'coquillettes', 'torsades', 'fusilli', 'penne', 'rigatoni', 'spaghetti', 'tagliatelles', 'farfalle', 'lasagnes', 'gnocchi',
  'raviolis', 'cornichons', 'champignons', 'compote', 'confiture', 'saucisson', 'chipolatas', 'merguez', 'rillettes', 'clémentines',
  'mandarines', 'nectarines', 'framboises', 'myrtilles', 'brioche', 'croissants', 'madeleines', 'biscottes', 'céréales', 'yaourts',
  'camembert', 'mozzarella', 'emmental', 'parmesan', 'roquefort', 'reblochon', 'raclette', 'gruyère', 'mascarpone', 'ricotta',
  'café', 'bière', 'blonde', 'blanche', 'vierge', 'feuilletée', 'brisée', 'sablée', 'nuggets', 'cordon',
  'serrano', 'jambon', 'lardons', 'escalope', 'courgettes', 'aubergines', 'poivrons', 'concombre', 'épinards', 'haricots', 'brocolis',
];

let vocabulary: Map<string, string> | null = null;
/** Vocabulaire (sans accents → avec accents) : ingrédients, abréviations, produits frais et mots courants. */
function vocab(): Map<string, string> {
  if (vocabulary) return vocabulary;
  const words = new Map<string, string>();
  const add = (text: string) => {
    for (const w of text.split(/[\s'’-]+/)) if (w.length >= 4) words.set(asciiLower(w), w.toLowerCase());
  };
  for (const ing of Object.values(INGREDIENTS_BY_ID)) [ing.name, ...ing.synonyms].forEach(add);
  Object.values(ABBREVIATIONS).forEach(add);
  FRESH_PRESETS.forEach((p) => add(p.name));
  EXTRA_WORDS.forEach(add);
  vocabulary = words;
  return words;
}

/** Mot tronqué par la caisse (« CHAMPIG », « MACARON ») → mot complet s'il n'y a qu'une possibilité. */
function completeWord(token: string): string | null {
  const t = token.toLowerCase();
  const v = vocab();
  if (t.length < 4) return null;
  // Mot complet : on remet seulement les accents (« CAFE » → café).
  if (v.has(t)) return v.get(t)!;
  const candidates = [...v.keys()].filter((w) => w.startsWith(t));
  if (!candidates.length) return null;
  const shortest = candidates.reduce((a, b) => (b.length < a.length ? b : a));
  // Plusieurs formes du même mot (« courgette », « courgettes ») : la plus courte ; sinon ambigu.
  if (!candidates.every((c) => c.startsWith(shortest))) return null;
  const full = v.get(shortest)!;
  // Seul un « s » ou un « x » manque : le mot n'était pas tronqué, on garde le singulier (« BLONDE » ≠ blondes).
  return shortest === `${t}s` || shortest === `${t}x` ? full.slice(0, -1) : full;
}

/** Groupes de mots à développer avant le découpage en jetons. */
const PHRASES: [RegExp, string][] = [
  [/\b1\/2\s?ECR(EME)?\b/g, 'demi-écrémé'],
  [/\b1\/2\s?SEL\b/g, 'demi-sel'],
  [/\bP\.?\s?D\.?\s?TERRE\b|\bP DE TERRE\b|\bPOM(ME)?S? DE TERRE\b/g, 'pommes de terre'],
  [/\bPL(EIN)?\.?\s?AIR\b/g, 'plein air'],
  [/\bH\.?\s?VERTS?\b/g, 'haricots verts'],
  [/\bJUS D.?ORANGE\b/g, "jus d'orange"],
  [/\bPATES?\s+FEUIL\w*/g, 'pâte feuilletée'],
  [/\bPATES?\s+BRIS\w*/g, 'pâte brisée'],
  [/\bPATES?\s+SABL\w*/g, 'pâte sablée'],
  // « SAUC » seul = saucisses, mais « SAUC TOMAT » = sauce tomate.
  [/\bS(?:AU)?CE?\s+TOMA?T?\w*\b/g, 'sauce tomate'],
];

/** Petits mots français à garder (« pain DE mie »). */
const SMALL_WORDS = new Set(['DE', 'DU', 'LA', 'LE', 'AU', 'EN', 'ET']);

/** Marques de distributeur et mentions sans intérêt pour reconnaître le produit. */
const NOISE = new Set(['CRF', 'CARREF', 'CARREFOUR', 'AUCHAN', 'LECLERC', 'MQE', 'MARQUE', 'REPERE', 'MONOPRIX', 'MONOP', 'LIDL', 'NETTO',
  'CASINO', 'FQC', 'QC', 'PP', 'NO', 'NAME', 'ECO', 'PLUS', 'U', 'INTERMARCHE', 'ITM', 'FRANPRIX', 'CLASSIC', 'PROMO', 'LOT', 'X']);

/** « BLC POULET » → « blanc poulet » ; « LAIT 1/2 ECR » → « lait demi-écrémé ». */
export function expandLabel(label: string): string {
  let s = upperAscii(label);
  const phrases: string[] = [];
  for (const [re, txt] of PHRASES) {
    s = s.replace(re, () => {
      phrases.push(txt);
      return ` PHRASE${phrases.length - 1} `;
    });
  }
  // Promotions (« +3GT ») et contenances collées (« 6X250G », « 1K », « 6T ») ne font pas partie du nom.
  s = s.replace(/\+\s?\d+\s?(?:GT|G\.T|GRAT\w*|OFF\w*)?/g, ' ');
  const kept: string[] = [];
  let brand: { name: string; type: string } | null = null;
  for (const raw of s.split(/[\s.,/'’+&()*%-]+/)) {
    if (!raw) continue;
    const ph = /^PHRASE(\d+)$/.exec(raw);
    if (ph) kept.push(phrases[Number(ph[1])]!);
    else if (BRANDS[raw]) brand = BRANDS[raw]!;
    else if (NOISE.has(raw) || /\d/.test(raw) || raw.length === 1) continue;
    // Sigles de 2 lettres inconnus (« PD », « VE », « SS ») : illisibles, on les retire ; les petits mots restent.
    else if (raw.length === 2 && !ABBREVIATIONS[raw] && !SMALL_WORDS.has(raw)) continue;
    else kept.push(ABBREVIATIONS[raw] ?? completeWord(raw) ?? raw.toLowerCase());
  }
  let words = kept.join(' ').split(' ').filter(Boolean);
  // « Filet » de courgettes = un sac ; « filet » de poulet ou de poisson reste.
  const fresh = KEYWORDS.some(([re, cat]) => (cat === 'legumes' || cat === 'fruits') && re.test(asciiLower(words.join(' '))));
  const meat = /\b(poulet|dinde|boeuf|porc|saumon|cabillaud|poisson|mignon)\b/.test(asciiLower(words.join(' ')));
  words = words.filter((w) => !PACKAGING.has(w) || (w === 'filet' && meat && !fresh));
  if (brand) {
    const known = words.length > 0 && (resolveIngredient(words.join(' ')) || KEYWORDS.some(([re]) => re.test(asciiLower(words.join(' ')))));
    words = [...(known ? [] : brand.type.split(' ')), ...words, brand.name];
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

/** Clé d'apprentissage d'un libellé : insensible à la casse, aux accents, aux marques et aux quantités. */
export function aliasKey(label: string): string {
  return upperAscii(label)
    .split(/[\s.,/'’-]+/)
    .filter((t) => t && !NOISE.has(t) && !/^\d+$/.test(t))
    .join(' ')
    .toLowerCase();
}

const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export interface KnownProduct {
  name: string;
  category: string;
}

/** Correspondance apprise : libellé de ticket → produit (par foyer). */
export interface ReceiptAlias {
  key: string;
  name: string;
  category: string;
  location: Location | null;
  unit: string | null;
}

export type MatchSource = 'alias' | 'produit' | 'ingredient' | 'mot-cle' | 'aucun';

export interface ReceiptMatch {
  name: string;
  category: CategoryId;
  ingredientId: string | null;
  source: MatchSource;
  location: Location | null;
  unit: string | null;
}

const KEYWORDS: [RegExp, CategoryId][] = [
  [/\bpommes? de terre\b/, 'legumes'],
  [/\b(surgele|glace|congele|bac)\b/, 'surgeles'],
  [/\b(jus|eau|soda|cola|biere|vin|sirop|limonade|cafe|the|tisane|boisson|nectar|pepsi|coca|fanta|orangina|sprite|schweppes|oasis|perrier|evian|cristaline|volvic|badoit|vittel|biere|barista|boisson vegetale)\b/, 'boissons'],
  [/\b(fromage|comte|emmental|camembert|brie|chevre|mozzarella|parmesan|raclette|roquefort|gruyere|coulommiers|reblochon|feta|cantal|tomme|morbier|munster|maroilles|beaufort|bleu d auvergne|saint nectaire|mimolette|gouda|cheddar|burrata|ricotta|mascarpone)\b/, 'fromage'],
  [/\b(yaourt|yaourts|lait|creme|beurre|skyr|petit suisse|dessert|fromage blanc|kefir)\b/, 'laitier'],
  [/\boeufs?\b/, 'oeufs'],
  [/\b(poulet|dinde|boeuf|porc|veau|agneau|steak|jambon|lardons|saucisses?|viande|hache|escalope|roti|merguez|chorizo|saucisson|chipolatas|rillettes|pate de campagne|cordon bleu|nuggets)\b/, 'viande'],
  [/\b(saumon|cabillaud|thon|colin|crevettes|poisson|truite|sardines|maquereau|moules|surimi|lieu)\b/, 'poisson'],
  [/\b(pizza|quiche|taboule|sandwich|wrap|traiteur|lasagnes|hachis|parmentier|plat|nems|sushi)\b/, 'traiteur'],
  [/\b(pain|baguette|brioche|croissants?|viennoiseries|campagne)\b/, 'boulangerie'],
  [/\b(tomates?|carottes?|courgettes?|salade|laitue|concombre|poivrons?|oignons?|ail|echalotes?|epinards|champignons|brocoli|chou|poireaux?|haricots|aubergines?|legumes?|radis|navets?|potiron|courge|betteraves?|avocats?|celeri|fenouil|endives?|mache|roquette)\b/, 'legumes'],
  [/\b(pommes?|poires?|bananes?|oranges?|citrons?|clementines?|fraises|framboises|raisins?|kiwis?|mangues?|ananas|peches?|abricots?|melon|cerises?|fruits?|nectarines?|myrtilles)\b/, 'fruits'],
  [/\b(chocolat|biscuits?|gateaux?|cereales|confiture|miel|sucre|bonbons?|compote|madeleines?|cookies?|tartiner|nutella|macarons|creme dessert)\b/, 'epicerie_sucree'],
  [/\b(pates|spaghetti|tagliatelles|coquillettes|macaroni|torsades|fusilli|penne|riz|lentilles|farine|semoule|quinoa|couscous|chips|crackers|soupe|veloute|pate)\b/, 'epicerie_salee'],
  [/\b(conserve|boite|cassoulet|ravioli)\b/, 'conserves'],
  [/\b(moutarde|mayonnaise|ketchup|sauce|vinaigre|huile|epices?|sel|poivre|pesto|olive)\b/, 'condiments'],
];

function asciiLower(s: string): string {
  return upperAscii(s).toLowerCase();
}

/** Catégorie devinée d'après des mots-clés (« jus de pomme » → boissons), ou null. */
export function categoryFromKeywords(name: string): CategoryId | null {
  const plain = asciiLower(name);
  return KEYWORDS.find(([re]) => re.test(plain))?.[1] ?? null;
}

/** Produits transformés : le premier mot décide (« jus d'orange » = boisson, « compote pomme » = épicerie sucrée). */
const HEAD_WINS = new Set<CategoryId>(['boissons', 'epicerie_sucree', 'epicerie_salee', 'condiments', 'laitier', 'traiteur', 'surgeles']);
export function headCategory(expanded: string): CategoryId | null {
  const plain = asciiLower(expanded);
  if (/^pommes? de terre\b/.test(plain)) return null;
  const head = plain.split(/[\s'-]+/)[0] ?? '';
  const cat = categoryFromKeywords(head);
  return cat && HEAD_WINS.has(cat) ? cat : null;
}

/** Score de ressemblance entre jetons de ticket (souvent tronqués) et jetons d'un produit connu. */
function similarity(receiptTokens: string[], productTokens: string[]): number {
  // Les jetons avec chiffres (« 18m », « 4x125 ») ne disent rien du produit.
  const receipt = receiptTokens.filter((t) => !/\d/.test(t));
  const product = productTokens.filter((t) => !/\d/.test(t));
  if (!receipt.length || !product.length) return 0;
  let matched = 0;
  const used = new Set<number>();
  for (const r of receipt) {
    const j = product.findIndex((p, k) => !used.has(k) && (p === r || (r.length >= 3 && p.startsWith(r)) || (p.length >= 3 && r.startsWith(p))));
    if (j >= 0) {
      used.add(j);
      matched++;
    }
  }
  return (2 * matched) / (receipt.length + product.length);
}

/**
 * Retrouve le produit derrière un libellé de ticket : correspondance apprise du foyer, puis
 * produits déjà connus (correspondance floue), puis table d'ingrédients, puis mots-clés.
 */
export function matchReceiptLabel(label: string, ctx: { aliases: Map<string, ReceiptAlias>; products: KnownProduct[] }): ReceiptMatch {
  const alias = ctx.aliases.get(aliasKey(label));
  if (alias) {
    const ing = resolveIngredient(alias.name);
    return { name: alias.name, category: getCategory(alias.category).id, ingredientId: ing?.id ?? null, source: 'alias', location: alias.location, unit: alias.unit };
  }

  const expanded = expandLabel(label);
  const rt = tokens(expanded);
  let best: { p: KnownProduct; score: number } | null = null;
  for (const p of ctx.products) {
    const score = similarity(rt, tokens(p.name));
    if (score >= 0.8 && (!best || score > best.score)) best = { p, score };
  }
  if (best) {
    const ing = resolveIngredient(best.p.name);
    return { name: best.p.name, category: getCategory(best.p.category).id, ingredientId: ing?.id ?? null, source: 'produit', location: null, unit: null };
  }

  const preset = FRESH_PRESETS.find((p) => {
    const pt = tokens(p.name);
    return pt.length > 0 && pt.every((t) => rt.includes(t));
  });
  const ing = resolveIngredient(expanded);
  if (ing) {
    // Nom affiché : le libellé développé, ou le terme de la table qui correspond exactement (« blanc de poulet »),
    // seulement s'il ajoute les petits mots que la caisse a retirés.
    const key = rt.slice().sort().join(' ');
    const term = [ing.name, ...ing.synonyms].find((t) => tokens(t).slice().sort().join(' ') === key);
    const words = (x: string) => x.split(/[\s-]+/).length;
    const name = term && words(term) > words(expanded) ? term : expanded;
    // Emplacement des produits frais courants (pommes de terre au placard, pas au frigo).
    const head = headCategory(expanded);
    // « Barista avoine » : une boisson, même si l'avoine seule est rangée à l'épicerie.
    const category = head && (head === 'boissons' || ['fruits', 'legumes', 'conserves'].includes(ing.category)) ? head : ing.category;
    return { name: capitalize(name), category, ingredientId: ing.id, source: 'ingredient', location: preset?.location ?? null, unit: null };
  }

  if (preset) {
    // « Compote pomme » contient « pomme » mais n'est pas un fruit frais : ni son rayon, ni son emplacement.
    const head = headCategory(expanded);
    if (head) return { name: capitalize(expanded), category: head, ingredientId: null, source: 'mot-cle', location: null, unit: null };
    return { name: capitalize(expanded), category: preset.category, ingredientId: null, source: 'mot-cle', location: preset.location, unit: preset.unit };
  }

  const plain = asciiLower(expanded);
  const kw = KEYWORDS.find(([re]) => re.test(plain));
  const head = headCategory(expanded);
  return {
    name: capitalize(expanded || label.toLowerCase()),
    category: head ?? (kw ? kw[1] : 'autre'),
    ingredientId: null,
    source: kw ? 'mot-cle' : 'aucun',
    location: null,
    unit: null,
  };
}

const POT_INGREDIENTS = new Set(['yaourt', 'creme']);
/** « BLC POULET X2 » = 2 filets, « JB SUP X4 » = 4 tranches. */
const COUNT_UNITS: Record<string, string> = { poulet: 'filet', dinde: 'filet', saumon: 'filet', cabillaud: 'filet', jambon: 'tranche', jambon_cru: 'tranche' };

/** Unité « au compte » adaptée au produit (pots de yaourt, bouteilles…). */
function countUnit(m: Pick<ReceiptMatch, 'category' | 'ingredientId' | 'name'>): string {
  if (m.ingredientId && POT_INGREDIENTS.has(m.ingredientId)) return 'pot';
  if (m.ingredientId && COUNT_UNITS[m.ingredientId]) return COUNT_UNITS[m.ingredientId]!;
  if (/\b(yaourt|compote|dessert|creme|skyr)/.test(asciiLower(m.name))) return 'pot';
  if (m.category === 'boissons' || m.ingredientId === 'lait') return 'bouteille';
  return 'pièce';
}

/** Quantité et unité proposées pour une ligne : pesée, contenance × lots, ou nombre d'exemplaires. */
export function proposeQuantity(
  item: Pick<ReceiptItem, 'count' | 'pack' | 'weightKg'>,
  m: Pick<ReceiptMatch, 'category' | 'ingredientId' | 'name' | 'unit'>,
): { quantity: number; unit: string } {
  if (item.weightKg) {
    return item.weightKg < 1 ? { quantity: Math.round(item.weightKg * 1000), unit: 'g' } : { quantity: Math.round(item.weightKg * 100) / 100, unit: 'kg' };
  }
  const n = Math.max(1, item.count);
  if (item.pack && item.pack.count > 1) return { quantity: item.pack.count * n, unit: countUnit(m) };
  if (item.pack?.size) return { quantity: Math.round(item.pack.size.quantity * n * 100) / 100, unit: item.pack.size.unit };
  if (m.unit && m.unit !== 'g' && m.unit !== 'kg' && m.unit !== 'cl' && m.unit !== 'L') return { quantity: n, unit: m.unit };
  return { quantity: n, unit: countUnit(m) };
}

/** Ingrédient d'un nom de produit validé (pour cocher la liste de courses). */
export function ingredientOfName(name: string): string | null {
  const ing = resolveIngredient(name);
  return ing && INGREDIENTS_BY_ID[ing.id] ? ing.id : null;
}
