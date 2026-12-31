import { Heart } from 'lucide-react-native';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { ShoppingRow } from '@/db/schema';
import { missingIngredients, savedNames, type Recipe, type Suggestion } from '@/domain/recipeEngine';
import { useTheme } from '@/theme/ThemeProvider';
import { DishArt } from './DishArt';
import { MissingLineView, missingText } from './MissingLine';
import { fonts, radius } from '@/theme/tokens';

/** Photo de la recette, sinon l'assiette dessinée avec ses ingrédients. */
export function RecipeVisual({ recipe, size = 64, rounded = 18, height }: { recipe: Recipe; size?: number | '100%'; rounded?: number; height?: number }) {
  const h = height ?? (size === '100%' ? 180 : size);
  if (recipe.photoUri) return <Image source={{ uri: recipe.photoUri }} style={{ width: size, height: h, borderRadius: rounded }} accessibilityIgnoresInvertColors />;
  return <DishArt recipe={recipe} width={size} height={h} rounded={rounded} />;
}

interface Props {
  suggestion?: Suggestion;
  recipe: Recipe;
  favorite: boolean;
  onPress: () => void;
  /** Liste de courses : affiche « Il manque : … [+] » (absent : la carte reste courte). */
  shopping?: ShoppingRow[];
  /** Grande carte, avec le visuel en tête. */
  big?: boolean;
}

export function RecipeCard({ suggestion, recipe, favorite, onPress, shopping, big = false }: Props) {
  const { colors } = useTheme();
  const saved = suggestion ? savedNames(suggestion).slice(0, 3) : [];
  const saves = saved.length ? `Sauve ${saved.join(', ').toLowerCase()}` : null;
  const missing = suggestion && shopping && !big ? missingIngredients(suggestion, recipe.servings) : [];
  return (
    <View style={[styles.card, !big && styles.row, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${recipe.title}, ${recipe.minutes} minutes${saves ? `, ${saves}` : ''}${favorite ? ', favori' : ''}`}
        onPress={onPress}
        style={({ pressed }) => [big ? styles.big : [styles.row, styles.flex], { opacity: pressed ? 0.85 : 1 }]}
      >
        <RecipeVisual recipe={recipe} size={big ? '100%' : 72} height={big ? 150 : undefined} rounded={big ? 18 : 16} />
        <View style={big ? styles.bigTexts : styles.texts}>
          <Text variant={big ? 'title2' : 'bodyStrong'} numberOfLines={2}>{recipe.title}</Text>
          <Text variant="label" tone="secondary">
            {recipe.minutes} min · {recipe.servings} pers.{recipe.source !== 'base' ? ' · Ma recette' : ''}
          </Text>
          {saves && <Text variant="label" tone="primary" numberOfLines={big ? 2 : 1} style={styles.bold}>{saves}</Text>}
          {missing.length > 0 && <Text variant="label" tone="secondary" numberOfLines={2}>Il manque : {missingText(missing)}</Text>}
        </View>
        {favorite && !big && <Heart size={18} color={colors.primary} fill={colors.primary} />}
      </Pressable>
      {suggestion && shopping && (big || suggestion.missing > 0) && <MissingLineView suggestion={suggestion} shopping={shopping} compact={!big} />}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8, borderWidth: 1, borderRadius: radius.card, padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  big: { gap: 12 },
  texts: { flex: 1, gap: 2 },
  bigTexts: { gap: 2, paddingHorizontal: 4 },
  bold: { fontFamily: fonts.bodyBold },
});
