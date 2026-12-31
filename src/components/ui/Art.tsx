import { memo } from 'react';
import Svg, { G, Path } from 'react-native-svg';
import type { Shape } from '@/art/shapes';

/** Formes d'un dessin, à placer dans un `Svg` existant. */
export function Shapes({ shapes }: { shapes: Shape[] }) {
  return (
    <>
      {shapes.map((s, i) => (s.w ? <Path key={i} d={s.d} fill="none" stroke={s.c} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" /> : <Path key={i} d={s.d} fill={s.c} />))}
    </>
  );
}

/** Un dessin Gaspalli en papier découpé (voir `src/art`). */
export const Art = memo(function Art({ shapes, size, viewBox, transform }: { shapes: Shape[]; size: number; viewBox: string; transform?: string }) {
  return (
    <Svg width={size} height={size} viewBox={viewBox}>
      <G transform={transform}><Shapes shapes={shapes} /></G>
    </Svg>
  );
});
