import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import * as Haptics from 'expo-haptics';
import { Check, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useSnackbar } from '@/components/ui';
import { addShopping, removeShopping, shoppingQuery } from '@/db/shoppingRepo';
import type { ShoppingRow } from '@/db/schema';
import { subtractShoppingList } from '@/domain/planner';
import { missingIngredients, type Suggestion } from '@/domain/recipeEngine';
import { roundForShopping } from '@/domain/units';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, MIN_TOUCH } from '@/theme/tokens';

/** « crème, thym (pas assez) », raccourci au-delà de trois. */
export function missingText(all: ReturnType<typeof missingIngredients>): string {
  const names = all.map((m) => `${m.label.toLowerCase()}${m.partial ? ' (pas assez)' : ''}`);
  return names.length > 3 ? `${names.slice(0, 2).join(', ')} et ${names.length - 2} autres` : names.join(', ');
}

/** « Il manque : crème, thym [+] » : ce qui manque est nommé, et part aux courses en une touche. */
export function MissingLine(props: { suggestion: Suggestion; servings?: number }) {
  const { data: shopping } = useLiveQuery(shoppingQuery());
  return <MissingLineView {...props} shopping={shopping ?? []} />;
}

/** Même ligne, liste de courses déjà lue (pour ne pas la relire à chaque carte d'une longue liste). */
export function MissingLineView({ suggestion, servings, shopping, compact = false }: { suggestion: Suggestion; servings?: number; shopping: ShoppingRow[]; compact?: boolean }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const all = missingIngredients(suggestion, servings ?? suggestion.recipe.servings);
  if (!all.length) {
    if (compact) return null;
    return (
      <View style={styles.row}>
        <Check size={16} color={colors.primaryText} strokeWidth={2.6} />
        <Text variant="label" tone="primary" style={styles.bold}>Tu as tout</Text>
      </View>
    );
  }
  const todo = subtractShoppingList(all, shopping);
  return (
    <View style={compact ? undefined : styles.row}>
      {!compact && <Text variant="label" tone="secondary" style={styles.flex} numberOfLines={2}>Il manque : {missingText(all)}</Text>}
      {todo.length === 0 ? (
        compact ? (
          <View style={styles.plus} accessible accessibilityLabel="Dans tes courses">
            <Check size={20} color={colors.primaryText} strokeWidth={2.4} />
          </View>
        ) : (
          <Text variant="label" tone="primary" style={styles.bold}>Dans tes courses</Text>
        )
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ajouter aux courses : ${todo.map((m) => m.label).join(', ')}`}
          hitSlop={6}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            const ids = addShopping(todo.map((m) => ({ name: m.label, ingredientId: m.ingredientId, recipeId: suggestion.recipe.id, quantity: m.quantity != null ? roundForShopping(m.quantity, m.unit) : null, unit: m.unit })));
            snackbar.show(`Ajouté aux courses : ${todo.map((m) => m.label.toLowerCase()).join(', ')}`, () => ids.forEach(removeShopping));
          }}
          style={[styles.plus, { backgroundColor: colors.primarySoft }]}
        >
          <Plus size={20} color={colors.primaryText} strokeWidth={2.4} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  bold: { fontFamily: fonts.bodyBold },
  plus: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
