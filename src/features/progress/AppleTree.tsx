import { memo, useMemo } from 'react';
import { View } from 'react-native';
import { TREE_TONES, treeShapes, treeView } from '@/art/tree';
import { Art } from '@/components/ui/Art';
import type { Tree } from '@/domain/tree';
import { useTheme } from '@/theme/ThemeProvider';

/** Le pommier du mois : une feuille par produit fini, une pomme par produit sauvé de justesse. */
export const AppleTree = memo(function AppleTree({ tree, size, label }: { tree: Tree; size: number; label?: string }) {
  const { scheme } = useTheme();
  const { stage, leaves, apples } = tree;
  // En tout petit, le second ton des feuilles ne se voit pas : on ne le dessine pas.
  const shapes = useMemo(() => treeShapes(stage, leaves, apples, TREE_TONES[scheme], size < 60), [stage, leaves, apples, scheme, size]);
  return (
    <View accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
      <Art shapes={shapes} size={size} viewBox={treeView(stage)} />
    </View>
  );
});
