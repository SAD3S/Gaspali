/** Design tokens repris de `/design/Gaspalli – Proposition visuelle.html`. */

export type ColorScheme = 'light' | 'dark';

export interface Palette {
  background: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  textSecondary: string;
  primary: string;
  onPrimary: string;
  primaryText: string;
  primarySoft: string;
  urgent: string;
  /** Actions irréversibles (suppression de compte) : contraste AA avec `onDanger`. */
  danger: string;
  onDanger: string;
  navBar: string;
  /** Graphiques : produits sauvés / jetés (paire vérifiée pour le daltonisme, cf. statistiques). */
  chartSaved: string;
  chartWasted: string;
  /** Vue caméra (identique dans les deux thèmes). */
  camera: string;
}

export const palettes: Record<ColorScheme, Palette> = {
  light: {
    background: '#EAF0E6',
    surface: '#FFFFFF',
    surface2: '#DAE5D7',
    border: '#CFDCCD',
    text: '#14211B',
    textSecondary: '#4F6056',
    primary: '#12784A',
    onPrimary: '#FFFFFF',
    primaryText: '#0F5F3A',
    primarySoft: '#CDEFD8',
    urgent: '#B4540A',
    danger: '#B3261E',
    onDanger: '#FFFFFF',
    navBar: '#FFFFFF',
    chartSaved: '#1F7A4D',
    chartWasted: '#E97E50',
    camera: '#1A231F',
  },
  // « Graphite » : gris neutre (pas teinté), cartes nettement plus claires que le fond,
  // texte blanc cassé, vert et orange adoucis. Contrastes vérifiés (≥ 4,5 : 1 pour le texte).
  dark: {
    background: '#121212',
    surface: '#222224',
    surface2: '#303033',
    border: '#3C3C40',
    text: '#EDEDED',
    textSecondary: '#A8A8AD',
    primary: '#56DD9B',
    onPrimary: '#0A1F14',
    primaryText: '#8FE3B8',
    primarySoft: '#173A2A',
    urgent: '#FFA766',
    danger: '#FFB4AB',
    onDanger: '#690005',
    navBar: '#1C1C1E',
    chartSaved: '#4CC38A',
    chartWasted: '#E8784A',
    camera: '#1A231F',
  },
};

export type FreshnessState = 'frais' | 'bientot' | 'urgent' | 'perime' | 'a_verifier';

export interface FreshnessStyle {
  bg: string;
  fg: string;
  /** Rayon de la pastille : la forme complète la couleur (accessibilité). */
  dotRadius: number;
}

const DOT = 8;

/** Le rouge est réservé à « Ne pas consommer » : à finir vite est orange, jamais rouge. */
export const freshnessPalettes: Record<ColorScheme, Record<FreshnessState, FreshnessStyle>> = {
  light: {
    frais: { bg: '#CDEFD8', fg: '#0F5F3A', dotRadius: DOT / 2 },
    bientot: { bg: '#FFECB0', fg: '#6E5100', dotRadius: DOT / 2 },
    urgent: { bg: '#FFDFC2', fg: '#8A4300', dotRadius: 2 },
    perime: { bg: '#FFD6D4', fg: '#951B22', dotRadius: 0 },
    a_verifier: { bg: '#E2DEFA', fg: '#4E4390', dotRadius: 2 },
  },
  dark: {
    frais: { bg: '#173A2A', fg: '#8FE3B8', dotRadius: DOT / 2 },
    bientot: { bg: '#40350F', fg: '#F2CF6E', dotRadius: DOT / 2 },
    urgent: { bg: '#4A2A14', fg: '#FFB077', dotRadius: 2 },
    perime: { bg: '#4A1F22', fg: '#FF9D99', dotRadius: 0 },
    a_verifier: { bg: '#2C2943', fg: '#C2B9F2', dotRadius: 2 },
  },
};

/**
 * Couleur du rayon, pour retrouver un produit d'un coup d'œil. Aucune n'est orange vif ni rouge :
 * ces teintes disent l'urgence, toujours avec un libellé.
 */
export type AisleTone = 'vert' | 'framboise' | 'prune' | 'bleu' | 'ciel' | 'ble' | 'menthe' | 'gris';

export const aislePalettes: Record<ColorScheme, Record<AisleTone, { bg: string; fg: string }>> = {
  light: {
    vert: { bg: '#DDF1C9', fg: '#3F7413' },
    framboise: { bg: '#FBDCEB', fg: '#A92968' },
    prune: { bg: '#F1DDE6', fg: '#83405C' },
    bleu: { bg: '#D3E5FB', fg: '#1F5C9E' },
    ciel: { bg: '#D6EFF5', fg: '#186A7E' },
    ble: { bg: '#F3E6CB', fg: '#7A5716' },
    menthe: { bg: '#CDEFE3', fg: '#0F6B50' },
    gris: { bg: '#E4E8E4', fg: '#4F6056' },
  },
  dark: {
    vert: { bg: '#2A3B1A', fg: '#A9DB74' },
    framboise: { bg: '#45203A', fg: '#F597C8' },
    prune: { bg: '#412A35', fg: '#E3A6BE' },
    bleu: { bg: '#1D314A', fg: '#8FC1F7' },
    ciel: { bg: '#173842', fg: '#84D3E6' },
    ble: { bg: '#3D321E', fg: '#E3C583' },
    menthe: { bg: '#143A31', fg: '#7FDDBF' },
    gris: { bg: '#303033', fg: '#B5B5BA' },
  },
};

const AISLE_TONES: Record<string, AisleTone> = {
  legumes: 'vert', fruits: 'framboise', viande: 'prune', poisson: 'bleu', surgeles: 'bleu', laitier: 'ciel', boissons: 'ciel',
  fromage: 'ble', oeufs: 'ble', boulangerie: 'ble', epicerie_salee: 'ble', epicerie_sucree: 'prune', conserves: 'prune', condiments: 'ble',
  traiteur: 'menthe', restes: 'menthe',
};

export const aisleTone = (category: string): AisleTone => AISLE_TONES[category] ?? 'gris';

export const freshnessLabels: Record<FreshnessState, string> = {
  frais: 'Frais',
  bientot: 'Bientôt',
  urgent: 'Urgent',
  perime: 'Périmé',
  a_verifier: 'À vérifier',
};

export const DOT_SIZE = DOT;

export const radius = {
  card: 22,
  cardLarge: 24,
  tile: 20,
  button: 18,
  chip: 999,
  scanButton: 22,
  sheet: 28,
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 };

export const fonts = {
  title: 'BricolageGrotesque_800ExtraBold',
  titleBold: 'BricolageGrotesque_700Bold',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  bodyBold: 'DMSans_700Bold',
};

export const typography = {
  title1: { fontFamily: fonts.title, fontSize: 34, lineHeight: 40 },
  title2: { fontFamily: fonts.titleBold, fontSize: 22, lineHeight: 28 },
  bodyStrong: { fontFamily: fonts.bodyBold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 20 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  /** Titre de section : lisible d'un coup d'œil, sans capitales. */
  overline: { fontFamily: fonts.bodyBold, fontSize: 15, lineHeight: 20 },
};

export type TypographyVariant = keyof typeof typography;

/** Cible tactile minimale (WCAG / HIG). */
export const MIN_TOUCH = 44;
