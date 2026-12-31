import { router } from 'expo-router';
import { Check, Flame } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { ACTIVE_DAYS } from '@/domain/achievements';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';
import { useProgress } from './hooks';

const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Ta semaine en sept points : trois suffisent, et un jour vide ne se voit pas comme une faute. */
export function WeekDots() {
  const { colors, scheme } = useTheme();
  const { regularity: r } = useProgress();
  const today = (new Date().getDay() + 6) % 7;
  const kept = r.daysThisWeek >= ACTIVE_DAYS;
  const flame = scheme === 'light' ? '#B4540A' : '#FFA766';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Cette semaine : ${r.daysThisWeek} jour${r.daysThisWeek > 1 ? 's' : ''} avec un geste, ${ACTIVE_DAYS} suffisent. ${r.current} semaine${r.current > 1 ? 's' : ''} d’affilée. Voir mes progrès`}
      onPress={() => router.push('/progres')}
      style={styles.row}
    >
      <View style={styles.days}>
        {DAYS.map((d, i) => {
          const on = r.week[i];
          return (
            <View key={i} style={styles.day}>
              <View style={[styles.dot, { backgroundColor: on ? colors.primary : colors.surface, borderColor: i === today || on ? colors.primary : colors.surface }]}>
                {on && <Check size={14} color={colors.onPrimary} strokeWidth={3.2} />}
              </View>
              <Text variant="label" maxFontSizeMultiplier={1.2} tone={i === today ? 'default' : 'secondary'} style={[styles.letter, i === today && styles.bold]}>{d}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.streak}>
        {/* Pas de « 0 » : tant qu'aucune semaine n'est validée, on montre celle qui avance. */}
        <View style={styles.count}>
          {r.current > 0 && <Flame size={20} color={flame} fill={flame} />}
          <Text variant="title2" maxFontSizeMultiplier={1.2} style={styles.num}>{r.current > 0 ? r.current : `${Math.min(r.daysThisWeek, ACTIVE_DAYS)}/${ACTIVE_DAYS}`}</Text>
        </View>
        <Text variant="label" tone="secondary" maxFontSizeMultiplier={1.2} style={styles.letter}>{r.current > 0 ? (kept ? 'sem. validée' : `${r.daysThisWeek}/${ACTIVE_DAYS} jours`) : 'jours'}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  days: { flex: 1, flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: 3 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 12 },
  num: { fontVariant: ['tabular-nums'] },
  bold: { fontFamily: fonts.bodyBold },
  streak: { alignItems: 'center', minWidth: 64 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
