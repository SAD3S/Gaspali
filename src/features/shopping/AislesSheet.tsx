import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { BottomSheet, Button, Text } from '@/components/ui';
import { fullOrder, moveAisle } from '@/domain/aisles';
import { updateSettings, useSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';

/** Les rayons dans l'ordre de son magasin. */
export function AislesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const { aisleOrder } = useSettings();
  const list = fullOrder(aisleOrder);
  const move = (aisle: string, by: -1 | 1) => updateSettings((s) => ({ aisleOrder: moveAisle(s.aisleOrder, aisle, by) }));
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <ScrollView style={{ maxHeight: 560, flexShrink: 1 }} contentContainerStyle={{ gap: 4 }}>
        <Text variant="title2">L’ordre de ton magasin</Text>
        <Text variant="label" tone="secondary">La liste suivra ton parcours, du premier au dernier rayon.</Text>
        {list.map((a, i) => (
          <View key={a} style={styles.row}>
            <Text variant="body" tone="secondary" style={styles.num}>{i + 1}</Text>
            <Text variant="bodyStrong" style={styles.flex}>{a}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Monter ${a}`} disabled={i === 0} onPress={() => move(a, -1)} style={[styles.btn, { opacity: i === 0 ? 0.3 : 1 }]}>
              <ChevronUp size={22} color={colors.text} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Descendre ${a}`} disabled={i === list.length - 1} onPress={() => move(a, 1)} style={[styles.btn, { opacity: i === list.length - 1 ? 0.3 : 1 }]}>
              <ChevronDown size={22} color={colors.text} />
            </Pressable>
          </View>
        ))}
        <Button label="C’est bon" onPress={onClose} style={{ marginTop: 10 }} />
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  num: { width: 28, fontVariant: ['tabular-nums'] },
  btn: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
