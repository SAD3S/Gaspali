import type { BadgeIcon, BadgeTier } from '@/domain/achievements';
import { leaf, oval, pt, type Shape } from './shapes';

const f = (d: string, c: string): Shape => ({ d, c });
const l = (d: string, c: string, w: number): Shape => ({ d, c, w });
const G = ['#3FA36B', '#2B8653'] as const;

/** Motif de chaque médaille (viewBox 48×48). */
const MOTIFS: Record<BadgeIcon, Shape[]> = {
  sprout: [l('M24 38C24 31 24 27 24 20', '#7B5438', 2.4), ...leaf(24, 27, -2.6, 16, ...G, 0.34), ...leaf(24, 22, -0.75, 17, '#6DBE84', '#4DA56B', 0.34)],
  leaf: [...leaf(13, 36, -0.8, 33, ...G, 0.36), l('M10 39L15 34', '#1D7A4A', 2.4)],
  trophy: [
    l('M16 14H11C11 21 13 24 18 25M32 14H37C37 21 35 24 30 25', '#C98F2C', 2.6), f('M15 10H33V19C33 26 29.5 30 24 30C18.5 30 15 26 15 19Z', '#F2C14E'), f('M28 10H33V19C33 26 29.5 30 24 30C27.5 28 28 24 28 19Z', '#D49C2E'),
    f('M22 29H26V34H22Z', '#C98F2C'), f('M16.5 34H31.5V38.5H16.5Z', '#7B5438'),
  ],
  flame: [f('M25 8C27 15 36 19 36 28.5C36 35.5 31 40 24 40C17 40 12 35.5 12 28.5C12 23 15.5 20.5 17 16C19 17.5 20 19.5 20.3 21.5C23 18.5 25 14 25 8Z', '#EE7B3C'), f('M29 16.5C32.5 19.7 36 23 36 28.5C36 35.5 31 40 24 40C31 37 33 27 29 16.5Z', '#CF5B25'), f('M24.5 24C25.5 28 30 29.5 30 34C30 37.5 27.5 39.5 24 39.5C20.5 39.5 18 37.5 18 34C18 30 23 28.5 24.5 24Z', '#FBD36B')],
  calendar: [f('M11 13H37V36C37 37.5 36 38.5 34.5 38.5H13.5C12 38.5 11 37.5 11 36Z', '#FFFDF6'), f('M31 13H37V36C37 37.5 36 38.5 34.5 38.5H29C30.5 38.5 31 37.5 31 36Z', '#E6DFCB'), f('M11 12.5C11 11 12 10 13.5 10H34.5C36 10 37 11 37 12.5V19H11Z', '#DE4F42'), l('M17.5 7.5V12.5M30.5 7.5V12.5', '#7B5438', 2.4), l('M18 28.5L22.5 33L30 24.5', '#2B8653', 3)],
  chef: [f('M10 21H38V33C38 36.5 36 38.5 32.5 38.5H15.5C12 38.5 10 36.5 10 33Z', '#4B8FD0'), f('M31 21H38V33C38 36.5 36 38.5 32.5 38.5H26C29.5 38.5 31 36.5 31 33Z', '#2F6CA8'), l('M10 25H7M38 25H41', '#2F6CA8', 3), f('M9 18.5C9 14 16 12 24 12C32 12 39 14 39 18.5V21H9Z', '#8FC1EE'), f(oval(24, 10.5, 2.6), '#2F6CA8')],
  book: [f('M24 14C19 10.5 13 10.5 8.5 12V35C13 33.5 19 33.5 24 37Z', '#FFFDF6'), f('M24 14C29 10.5 35 10.5 39.5 12V35C35 33.5 29 33.5 24 37Z', '#E6DFCB'), l('M8.5 36.5C13 35 19 35 24 38.5C29 35 35 35 39.5 36.5', '#DE4F42', 2.6), l('M12.5 18Q16.5 17 20 18.7M12.5 23Q16.5 22 20 23.7', '#C7BCA0', 1.7), ...leaf(28, 27, -0.7, 11, ...G, 0.34)],
  piggy: [f('M31 14C33 11 35.5 11 37 11.5L35.5 17Z', '#D86F8C'), f('M7.5 25C7.5 18 14.5 14 22.5 14C31 14 38 18 38.5 24H41.5V30H37.5C36.5 32 35 33.5 33 34.5V39H28V36H19V39H14V34C10 32 7.5 29 7.5 25Z', '#F29BB2'), f('M7.7 27C15 33 29 33 41.5 26V30H37.5C36.5 32 35 33.5 33 34.5V39H28V36H19V39H14V34C10.5 32.3 8.2 29.9 7.7 27Z', '#DD7C97'), f(oval(33, 22.5, 1.6), '#4A2130'), l('M18.5 17.7H26', '#A9234F', 2.2), f(oval(22, 9.5, 4), '#F2C14E')],
  star: [f('M24 8L28.7 18.2L39.8 19.5L31.6 27.1L33.8 38.1L24 32.6L14.2 38.1L16.4 27.1L8.2 19.5L19.3 18.2Z', '#F7CC5B'), f('M24 8L28.7 18.2L39.8 19.5L31.6 27.1L33.8 38.1L24 32.6Z', '#DBA233')],
  snowflake: [l('M24 9V39M11 16.5L37 31.5M37 16.5L11 31.5', '#3A7BBB', 2.6), l('M20 11.5L24 15.5L28 11.5M20 36.5L24 32.5L28 36.5M11.5 22L17 20.5L15.5 15M36.5 26L31 27.5L32.5 33M36.5 22L31 20.5L32.5 15M11.5 26L17 27.5L15.5 33', '#6CA9DE', 2.2)],
};

export const TIER_TONES: Record<BadgeTier, [string, string]> = { bronze: ['#D09A66', '#A97242'], argent: ['#C3CCD2', '#95A1A9'], or: ['#F2C14E', '#CC962B'] };

/** Contour festonné, comme un sceau. `from`/`to` : première et dernière bosse. */
function seal(lobes: number, r: number, from = 0, to = lobes): string {
  const at = (i: number, k: number) => pt(50 + Math.cos((i / lobes) * 2 * Math.PI - Math.PI / 2) * k, 50 + Math.sin((i / lobes) * 2 * Math.PI - Math.PI / 2) * k);
  let d = `M${at(from, r)}`;
  for (let i = from; i < to; i++) d += `Q${at(i + 0.5, r * 1.17)} ${at(i + 1, r)}`;
  return `${d}Z`;
}

/** Luminance seule : une médaille verrouillée garde sa forme, pas ses couleurs. */
export function grey(hex: string, dark: boolean): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  const v = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  const k = Math.round(dark ? 62 + v * 70 : 150 + v * 75).toString(16).padStart(2, '0');
  return `#${k}${k}${k}`;
}

/** Médaille (viewBox 100×100) ; `motif` est à dessiner dans un carré de 54 centré. */
export function medalShapes(tier: BadgeTier, inner: string): Shape[] {
  const [light, dark] = TIER_TONES[tier];
  return [f(seal(14, 45), light), f(seal(14, 45, 0, 7), dark), f(oval(50, 50, 36), inner)];
}
export const badgeMotif = (icon: BadgeIcon): Shape[] => MOTIFS[icon];
