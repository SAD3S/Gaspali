import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card, Text } from '@/components/ui';
import { formatCount } from '@/domain/progress';
import { treeOf } from '@/domain/tree';
import { AppleTree } from '@/features/progress/AppleTree';
import { useTheme } from '@/theme/ThemeProvider';
import { useProgress } from './hooks';
import { Progress } from './Progress';

/** Carte de l'accueil vers Progrès : le pommier du mois et le défi en cours. */
export function ChallengeCard() {
  const { colors } = useTheme();
  const { challenge, months } = useProgress();
  const m = months[months.length - 1]!;
  const tree = treeOf(m.grown, m.rescued);
  const month = m.long.replace(/ \d+$/, '');
  const line = m.grown ? `${formatCount(m.grown)} produit${m.grown > 1 ? 's' : ''} fini${m.grown > 1 ? 's' : ''}${m.rescued ? `, ${formatCount(m.rescued)} sauvé${m.rescued > 1 ? 's' : ''} de justesse` : ''}` : 'Finis un produit pour le faire germer';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Ton arbre de ${month} : ${tree.name}. ${line}. Défi : ${challenge.title}, ${challenge.progressLabel}`} onPress={() => router.push('/progres')}>
      <Card style={{ gap: 14 }}>
        <View style={styles.row}>
          <View style={[styles.pot, { backgroundColor: colors.primarySoft }]}><AppleTree tree={tree} size={84} /></View>
          <View style={styles.flex}>
            <Text variant="title2">Ton arbre {/^[ao]/.test(month) ? 'd’' : 'de '}{month}</Text>
            <Text variant="body" tone="secondary">{line}</Text>
          </View>
          <ChevronRight size={20} color={colors.textSecondary} />
        </View>
        <View style={{ gap: 6 }}>
          <View style={styles.row}>
            <Text variant="label" style={styles.flex}>Défi : {challenge.title.toLowerCase()}</Text>
            <Text variant="label" tone={challenge.done ? 'primary' : 'secondary'}>{challenge.done ? 'réussi !' : challenge.progressLabel}</Text>
          </View>
          <Progress value={challenge.current / challenge.target} />
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pot: { width: 92, height: 92, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
