import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { treeOf } from '@/domain/tree';
import { Progress } from '@/features/achievements/Progress';
import { useProgress } from '@/features/achievements/hooks';
import { useTheme } from '@/theme/ThemeProvider';
import { AppleTree } from './AppleTree';

/** Sous « Fini » : l'arbre du mois avance tout de suite. `amount` : ce que ce geste vient d'ajouter. */
export function GrowthLine({ amount }: { amount: number }) {
  const { scheme } = useTheme();
  const { months } = useProgress();
  const m = months[months.length - 1]!;
  const tree = treeOf(m.grown, m.rescued);
  const before = treeOf(Math.max(0, m.grown - amount), m.rescued);
  const up = tree.stage > before.stage;
  // Le bandeau est en couleurs inversées : clair sur thème sombre, foncé sur thème clair.
  const dark = scheme === 'light';
  const ink = dark ? '#FFFFFF' : '#14211B';
  return (
    <View style={styles.row}>
      <View style={[styles.pot, { backgroundColor: scheme === 'light' ? '#DDF3E4' : '#1D3A2B' }]}><AppleTree tree={tree} size={40} /></View>
      <View style={styles.flex}>
        <Text variant="label" color={ink}>
          {up ? `Ton arbre est maintenant ${tree.name} !` : tree.next ? `Ton arbre pousse : encore ${tree.next.missing} pour ${tree.next.name}` : 'Ton grand pommier est magnifique'}
        </Text>
        <Progress value={up ? 1 : tree.progress} from={before.progress} color={dark ? '#5FD39A' : '#1F7A4D'} track={dark ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.12)'} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 14 },
  pot: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
