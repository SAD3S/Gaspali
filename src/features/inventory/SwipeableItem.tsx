import * as Haptics from 'expo-haptics';
import { Check, Trash2 } from 'lucide-react-native';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
// Pressable de gesture-handler : un glissement de la carte annule le toucher du bouton.
import { Pressable } from 'react-native-gesture-handler';
import Swipeable, { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { interpolate, useAnimatedReaction, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ProductCard, Text } from '@/components/ui';
import type { FreshnessState } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH, radius } from '@/theme/tokens';

interface Props {
  name: string;
  category: string;
  imageUri?: string;
  subtitle: string;
  state: FreshnessState;
  badgeLabel: string;
  onPress: () => void;
  onConsumed: () => void;
  onDiscarded: () => void;
  /** Appui long : sélection de plusieurs produits. */
  onLongPress: () => void;
  /** En sélection : coché ou non. */
  selected?: boolean;
  /** Le bouton de la ligne : un seul, le geste le plus probable. */
  action?: { label: string; accessibilityLabel: string; onPress: () => void; danger?: boolean };
  /** « Déjà mangé » pour un produit à risque : on note un fait, on n'y invite pas. */
  consumedLabel?: string;
}

/** Distance (après friction) à partir de laquelle lâcher la carte valide l'action. */
const THRESHOLD = 110;
const ACTION_WIDTH = 76;

/** Vibration courte : nette quand on passe le seuil, plus légère quand on revient en dessous. */
function thresholdFeedback(crossed: boolean) {
  if (crossed) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  else Haptics.selectionAsync().catch(() => {});
}

/** Carte d'inventaire : glisser à droite = Fini (vert), à gauche = Jeté (rouge). */
export function SwipeableItem({ name, category, imageUri, subtitle, state, badgeLabel, onPress, onConsumed, onDiscarded, onLongPress, selected, action, consumedLabel = 'Fini' }: Props) {
  const { colors, freshness } = useTheme();
  const ref = useRef<SwipeableMethods>(null);
  const selecting = selected !== undefined;

  return (
    <Swipeable
      ref={ref}
      enabled={!selecting}
      // Le glissement ne démarre qu'après 32 px bien horizontaux : un défilement un peu en biais
      // laisse la liste défiler au lieu de tirer la carte (avant : 10 px, trop sensible).
      dragOffsetFromLeft={32}
      dragOffsetFromRight={-32}
      friction={1.8}
      leftThreshold={THRESHOLD}
      rightThreshold={THRESHOLD}
      overshootLeft={false}
      overshootRight={false}
      containerStyle={styles.container}
      renderLeftActions={(_, translation) => (
        <ActionPanel translation={translation} side="left" label={consumedLabel} Icon={Check} bg={colors.primary} fg={colors.onPrimary} />
      )}
      renderRightActions={(_, translation) => (
        <ActionPanel translation={translation} side="right" label="Jeté" Icon={Trash2} bg={freshness.perime.fg} fg={colors.surface} />
      )}
      onSwipeableOpen={(dir) => {
        if (dir === SwipeDirection.RIGHT) onConsumed();
        else onDiscarded();
        ref.current?.reset();
      }}
    >
      <View
        accessibilityActions={[
          { name: 'consumed', label: consumedLabel },
          { name: 'discarded', label: 'Marquer jeté' },
          { name: 'select', label: 'Sélectionner' },
        ]}
        onAccessibilityAction={(e) => {
          const a = e.nativeEvent.actionName;
          if (a === 'consumed') onConsumed();
          else if (a === 'discarded') onDiscarded();
          else if (a === 'select') onLongPress();
        }}
      >
        <ProductCard
          name={name}
          category={category}
          stacked
          selected={selected}
          subtitle={subtitle}
          state={state}
          badgeLabel={badgeLabel}
          imageUri={imageUri}
          onPress={onPress}
          onLongPress={onLongPress}
          rightInset={action && !selecting ? ACTION_WIDTH + 4 : 0}
        />
        {/* À côté de la carte (et non dedans) : pas de bouton dans un bouton. */}
        {action && !selecting && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel}
            onPress={action.onPress}
            hitSlop={4}
            style={({ pressed }) => [styles.action1, { backgroundColor: action.danger ? freshness.perime.bg : colors.primarySoft, opacity: pressed ? 0.6 : 1 }]}
          >
            <Text variant="label" color={action.danger ? freshness.perime.fg : colors.primaryText} style={styles.actionText} numberOfLines={1} maxFontSizeMultiplier={1.2}>{action.label}</Text>
          </Pressable>
        )}
      </View>
    </Swipeable>
  );
}

/** Panneau d'action visible uniquement du côté tiré (les deux panneaux se superposent). */
function ActionPanel({ translation, side, label, Icon, bg, fg }: {
  translation: SharedValue<number>;
  side: 'left' | 'right';
  label: string;
  Icon: typeof Check;
  bg: string;
  fg: string;
}) {
  const { colors } = useTheme();
  const sign = side === 'left' ? 1 : -1;
  // Seuil franchi (dans un sens ou dans l'autre) : petite vibration, une seule fois par passage.
  useAnimatedReaction(
    () => sign * translation.value >= THRESHOLD,
    (crossed, previous) => {
      if (previous !== null && crossed !== previous) scheduleOnRN(thresholdFeedback, crossed);
    },
  );
  const style = useAnimatedStyle(() => ({
    opacity: sign * translation.value > 0 ? 1 : 0,
  }));
  // Avant le seuil : panneau un peu pâle, icône normale ; une fois passé : couleur franche, icône plus grosse.
  const tint = useAnimatedStyle(() => ({
    opacity: sign * translation.value >= THRESHOLD ? 0 : 0.35,
  }));
  const inner = useAnimatedStyle(() => {
    const past = sign * translation.value >= THRESHOLD;
    return { transform: [{ scale: past ? 1.18 : interpolate(sign * translation.value, [0, THRESHOLD], [0.85, 1], 'clamp') }] };
  });
  return (
    <Animated.View style={[styles.action, { backgroundColor: bg, alignItems: side === 'left' ? 'flex-start' : 'flex-end' }, style]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, tint]} />
      <Animated.View style={[styles.actionInner, inner]}>
        <Icon size={20} color={fg} />
        <Text variant="bodyStrong" color={fg} style={{ fontSize: 15 }}>{label}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: radius.tile, overflow: 'hidden' },
  action: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, minWidth: 140 },
  actionInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  action1: { position: 'absolute', right: 10, top: '50%', marginTop: -MIN_TOUCH / 2, width: ACTION_WIDTH, height: MIN_TOUCH, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: 'DMSans_700Bold' },
});
