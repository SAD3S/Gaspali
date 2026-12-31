import { useEffect, useMemo } from 'react';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { PEPIN_VIEW, pepinShapes, type PepinMood } from '@/art/pepin';
import { Art } from '@/components/ui/Art';
import { useTheme } from '@/theme/ThemeProvider';

export type { PepinMood };

/**
 * Pépin, la mascotte de Gaspalli : une pomme en papier découpé, dont la ficelle boucle dessous.
 * `float` : il flotte doucement (désactivé si le téléphone demande moins d'animations).
 */
export function Pepin({ size = 160, mood = 'sourire', float = false }: { size?: number; mood?: PepinMood; float?: boolean }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (!float || reduceMotion) return;
    y.value = withRepeat(
      withSequence(withTiming(-6, { duration: 1400, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) })),
      -1,
    );
  }, [float, reduceMotion, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  const shapes = useMemo(() => pepinShapes(mood, colors.primary), [mood, colors.primary]);

  return (
    <Animated.View style={[{ width: size, height: size }, style]} accessible accessibilityRole="image" accessibilityLabel="Pépin, la pomme mascotte de Gaspalli">
      <Art shapes={shapes} size={size} viewBox={PEPIN_VIEW} />
    </Animated.View>
  );
}
