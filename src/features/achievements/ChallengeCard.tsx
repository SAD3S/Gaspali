import { router } from 'expo-router';
import { ChevronRight, Flame } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card, Text } from '@/components/ui';
import { rateMissingReason } from '@/domain/progress';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { useProgress } from './hooks';
import { Progress } from './Progress';

/** Carte de l'accueil vers Progrès : le mois en une phrase, la régularité et le défi en cours. */
export function ChallengeCard() {
  const { colors } = useTheme();
  const { regularity, challenge, months } = useProgress();
  const month = months[months.length - 1]!;
  const headline = month.rate !== null ? `${month.rate} % de tes produits mangés ce mois-ci` : rateMissingReason(month)!;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Progrès : ${headline} Défi : ${challenge.title}, ${challenge.progressLabel}`} onPress={() => router.push('/progres')}>
      <Card style={{ gap: 10 }}>
        <View style={styles.head}>
          <Text variant="bodyStrong" style={styles.flex}>Progrès</Text>
          {regularity.current > 0 && (
            <View style={[styles.streak, { backgroundColor: colors.primarySoft }]}>
              <Flame size={16} color={colors.primaryText} />
              <Text variant="label" tone="primary" style={styles.bold}>{regularity.current} sem. à jour</Text>
            </View>
          )}
          <ChevronRight size={20} color={colors.textSecondary} />
        </View>
        <Text variant="body" tone="secondary">{headline}</Text>
        <Progress value={challenge.current / challenge.target} />
        <Text variant="label" tone={challenge.done ? 'primary' : 'secondary'}>
          {challenge.title} · {challenge.done ? 'réussi !' : challenge.progressLabel}
        </Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  bold: { fontFamily: fonts.bodyBold },
});
