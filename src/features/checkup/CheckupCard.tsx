import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Pepin } from '@/components/brand/Pepin';
import { Button, Text } from '@/components/ui';
import { CHECKUP_MAX } from '@/domain/checkup';
import { dayKey } from '@/domain/planner';
import { updateSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';

/** « Le point du frigo » : proposé à l'accueil une fois par semaine au plus. */
export function CheckupCard({ count }: { count: number }) {
  const { colors } = useTheme();
  const n = Math.min(count, CHECKUP_MAX);
  return (
    <View style={[styles.card, { backgroundColor: colors.primarySoft }]}>
      <View style={styles.top}>
        <Pepin size={56} mood="clin" />
        <View style={styles.flex}>
          <Text variant="bodyStrong" tone="primary">Le point du frigo</Text>
          <Text variant="body">J’ai un doute sur {n} produits. Tu me dis s’il en reste ? 30 secondes.</Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Button label="C’est parti" style={styles.flex} onPress={() => router.push('/point')} />
        <Button label="Pas cette semaine" variant="outline" style={styles.flex} onPress={() => updateSettings({ lastCheckup: dayKey(new Date()) })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, borderRadius: 18, padding: 14 },
  top: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
