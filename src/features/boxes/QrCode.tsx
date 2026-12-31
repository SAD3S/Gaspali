import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { toQR } from 'toqr';

/** QR code noir sur blanc, avec sa marge. */
export function QrCode({ value, size }: { value: string; size: number }) {
  const { n, d } = useMemo(() => {
    const cells = toQR(value);
    const side = Math.sqrt(cells.length);
    let path = '';
    cells.forEach((on, i) => {
      if (on) path += `M${i % side} ${Math.floor(i / side)}h1v1h-1z`;
    });
    return { n: side, d: path };
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`-3 -3 ${n + 6} ${n + 6}`}>
      <Rect x={-3} y={-3} width={n + 6} height={n + 6} fill="#FFFFFF" />
      <Path d={d} fill="#000000" />
    </Svg>
  );
}
