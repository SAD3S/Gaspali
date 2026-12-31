import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';
import { Text } from './Text';

/** En-tête d'un écran secondaire : retour, titre, action facultative. */
export function BackHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Retour"
        // Ouvert depuis une notification ou un widget : pas d'écran précédent.
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={[styles.round, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <ChevronLeft size={22} color={colors.text} />
      </Pressable>
      <Text variant="title1" accessibilityRole="header" style={styles.title} numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
});
