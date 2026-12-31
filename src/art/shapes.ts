/**
 * Le style Gaspalli : du papier découpé. Pas de contour ; chaque forme a deux tons, et la lumière
 * vient toujours d'en haut à gauche. Tout est décrit en formes simples, lues par `Art` (écrans) et
 * `artSvg` (widgets, images).
 */
export interface Shape {
  d: string;
  /** Couleur de remplissage, ou du trait si `w` est donné. */
  c: string;
  /** Épaisseur : la forme est alors un trait. */
  w?: number;
}

const n = (v: number) => Math.round(v * 100) / 100;
export const pt = (x: number, y: number) => `${n(x)} ${n(y)}`;

export const oval = (x: number, y: number, rx: number, ry = rx): string =>
  `M${pt(x - rx, y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0Z`;

/** Une feuille de `length`, partant de (x, y) dans la direction `angle` (radians) : moitié claire, moitié à l'ombre. */
export function leaf(x: number, y: number, angle: number, length: number, light: string, dark: string, width = 0.3): Shape[] {
  const at = (u: number, v: number) => pt(x + (Math.cos(angle) * u - Math.sin(angle) * v) * length, y + (Math.sin(angle) * u + Math.cos(angle) * v) * length);
  const half = (s: number) => `M${at(0, 0)}C${at(0.18, s * width * 1.15)} ${at(0.62, s * width * 1.25)} ${at(1, 0)}C${at(0.66, s * 0.05)} ${at(0.33, s * 0.05)} ${at(0, 0)}Z`;
  // La nervure est légèrement courbe : les deux moitiés se recouvrent pour ne laisser aucun jour.
  const whole = `M${at(0, 0)}C${at(0.18, -width * 1.15)} ${at(0.62, -width * 1.25)} ${at(1, 0)}C${at(0.62, width * 1.25)} ${at(0.18, width * 1.15)} ${at(0, 0)}Z`;
  // Côté à l'ombre : celui qui tourne le dos à la lumière (en haut à gauche).
  const lit = -Math.sin(angle) * -0.6 + Math.cos(angle) * -0.8;
  return [{ d: whole, c: light }, { d: half(lit < 0 ? 1 : -1), c: dark }];
}

/** Dessin en texte SVG. */
export function artSvg(shapes: Shape[], viewBox: string): string {
  const one = (s: Shape) => (s.w ? `<path d="${s.d}" fill="none" stroke="${s.c}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${s.d}" fill="${s.c}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${shapes.map(one).join('')}</svg>`;
}
