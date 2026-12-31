import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { formatCount, type MonthProgress } from '@/domain/progress';
import { niceTicks } from '@/domain/stats';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

const HEIGHT = 140;

/** Six mois en colonnes empilées : mangés en bas, perdus au-dessus. Toucher un mois affiche son détail. */
export function MonthChart({ months, selected, onSelect }: { months: MonthProgress[]; selected: number; onSelect: (i: number) => void }) {
  const { colors } = useTheme();
  const ticks = niceTicks(Math.max(...months.map((m) => m.eaten + m.wasted), 1), 3);
  const top = ticks[ticks.length - 1]!;
  const h = (v: number) => (v / top) * HEIGHT;
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.legend}>
        <Legend color={colors.chartSaved} label="Mangés" />
        <Legend color={colors.chartWasted} label="Perdus" />
      </View>
      <View style={styles.chart}>
        <View style={[styles.axis, { height: HEIGHT }]}>
          {ticks.map((t) => (
            <Text key={t} variant="label" tone="secondary" style={[styles.tick, { bottom: h(t) - 9 }]}>{t}</Text>
          ))}
        </View>
        <View style={styles.flex}>
          <View style={{ height: HEIGHT }}>
            {ticks.map((t) => <View key={t} style={[styles.grid, { bottom: h(t), backgroundColor: colors.border }]} />)}
            <View style={styles.columns}>
              {months.map((m, i) => (
                <Pressable
                  key={m.start.getTime()}
                  accessibilityRole="button"
                  accessibilityState={{ selected: i === selected }}
                  accessibilityLabel={`${m.long} : ${formatCount(m.eaten)} mangés, ${formatCount(m.wasted)} perdus${m.pending ? `, ${m.pending} à trier` : ''}`}
                  onPress={() => onSelect(i)}
                  style={[styles.column, i === selected && { backgroundColor: colors.surface2 }]}
                >
                  {m.wasted > 0 && <View style={[styles.bar, styles.barTop, { height: h(m.wasted), backgroundColor: colors.chartWasted, marginBottom: m.eaten > 0 ? 2 : 0 }]} />}
                  {m.eaten > 0 && <View style={[styles.bar, m.wasted === 0 && styles.barTop, { height: h(m.eaten), backgroundColor: colors.chartSaved }]} />}
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.labels}>
            {months.map((m, i) => (
              <Text key={m.start.getTime()} variant="label" tone={i === selected ? 'default' : 'secondary'} style={[styles.monthLabel, i === selected && styles.bold]}>{m.short}</Text>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text variant="label" tone="secondary">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bodyBold },
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  chart: { flexDirection: 'row', gap: 6 },
  axis: { width: 24 },
  tick: { position: 'absolute', right: 0, fontVariant: ['tabular-nums'] },
  grid: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  columns: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  bar: { width: 22 },
  barTop: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  labels: { flexDirection: 'row', marginTop: 6 },
  monthLabel: { flex: 1, textAlign: 'center' },
});
