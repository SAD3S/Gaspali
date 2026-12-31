import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import type { Tree } from '@/domain/tree';
import { useTheme } from '@/theme/ThemeProvider';

const TONES = {
  light: { leaf: '#5DB678', shade: '#3E9A5E', line: '#17603C', trunk: '#9A6A45', soil: '#CDB594', apple: '#E5484D', shine: '#FFD0C9' },
  dark: { leaf: '#3F9A66', shade: '#2C7A4E', line: '#7FE0AE', trunk: '#A87A55', soil: '#4A3D30', apple: '#FF6B66', shine: '#FFD0C9' },
};

/** Cadrage : même petite, la pousse remplit son pot. */
const FRAME = ['32 66 56 56', '26 48 68 68', '20 38 80 80', '8 12 104 104', '4 8 110 110'];

/** Place des pommes dans le feuillage (viewBox 120×120), pour l'arbuste puis l'arbre. */
const BUSH_APPLES = [[60, 66], [46, 74], [74, 74], [60, 82], [50, 62], [71, 63], [39, 79], [81, 80], [53, 74], [67, 78], [60, 57], [45, 84]];
const TREE_APPLES = [[60, 34], [40, 50], [80, 50], [54, 54], [70, 60], [32, 62], [88, 63], [46, 66], [62, 70], [50, 36], [74, 40], [78, 71]];
const YOUNG_APPLES = TREE_APPLES.map(([x, y]) => [60 + (x! - 60) * 0.82, 57 + (y! - 54) * 0.8]);

/** Le pommier du mois, dessiné au fil vert comme Pépin. */
export const AppleTree = memo(function AppleTree({ tree, size, label }: { tree: Tree; size: number; label?: string }) {
  const { scheme } = useTheme();
  const c = TONES[scheme];
  const line = { stroke: c.line, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const { stage, apples } = tree;
  const r = stage === 2 ? 4.4 : 4.8;
  return (
    <View accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
    <Svg width={size} height={size} viewBox={FRAME[stage]}>
      <Ellipse cx={60} cy={107} rx={stage < 2 ? 24 : 36} ry={6} fill={c.soil} />
      {stage === 0 && <Path d="M60 88C67 93 67 103 60 106C53 103 53 93 60 88Z" fill={c.trunk} {...line} />}
      {stage === 1 && (
        <G {...line}>
          <Path d="M60 106C60 94 59 86 60 76" fill="none" />
          <Path d="M60 88C48 88 40 80 40 71C52 70 60 78 60 88Z" fill={c.leaf} />
          <Path d="M60 78C60 66 68 58 80 58C81 70 72 78 60 78Z" fill={c.leaf} />
        </G>
      )}
      {stage === 2 && (
        <G {...line}>
          <Path d="M60 106V84M60 96L51 88" fill="none" stroke={c.trunk} strokeWidth={5} />
          <Path d="M40 90C28 90 27 74 38 71C36 58 50 52 58 56C66 48 82 54 80 68C94 70 93 89 80 90C72 95 48 95 40 90Z" fill={c.leaf} />
          <Path d="M44 84C52 88 66 88 76 84" fill="none" stroke={c.shade} />
        </G>
      )}
      {stage >= 3 && (
        <G {...line}>
          <Path d="M60 106V70M60 88L46 74M60 82L74 70" fill="none" stroke={c.trunk} strokeWidth={stage === 4 ? 8 : 6} />
          <Path
            d={stage === 4
              ? 'M34 78C18 80 13 60 26 53C21 38 36 27 47 32C53 18 73 18 78 31C92 27 103 41 95 54C108 61 102 80 87 78C80 86 68 82 60 80C52 84 40 86 34 78Z'
              : 'M38 76C25 77 22 61 32 56C29 43 41 35 50 39C56 29 72 30 75 40C86 38 94 48 88 58C98 64 93 78 81 76C74 82 46 82 38 76Z'}
            fill={c.leaf}
          />
          <Path d="M40 68C48 74 58 74 64 70M72 66C78 68 84 66 87 62" fill="none" stroke={c.shade} />
        </G>
      )}
      {(stage === 2 ? BUSH_APPLES : stage === 3 ? YOUNG_APPLES : TREE_APPLES).slice(0, apples).map(([x, y]) => (
        <G key={`${x}-${y}`}>
          <Circle cx={x} cy={y} r={r} fill={c.apple} />
          <Circle cx={x! - 1.5} cy={y! - 1.6} r={1.2} fill={c.shine} />
        </G>
      ))}
    </Svg>
    </View>
  );
});
