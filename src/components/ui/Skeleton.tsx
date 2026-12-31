import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View, type DimensionValue } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Forme grise à la place d'un contenu qui arrive du réseau. Immobile si les animations sont réduites. */
export function Skeleton({ width = '100%', height = 16, radius = 8 }: { width?: DimensionValue; height?: number; radius?: number }) {
  const { colors } = useTheme();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const native = { duration: 700, useNativeDriver: Platform.OS !== 'web' };
    const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 0.45, ...native }), Animated.timing(pulse, { toValue: 1, ...native })]));
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => alive && !still && loop.start(), () => {});
    return () => {
      alive = false;
      loop.stop();
    };
  }, [pulse]);
  return <Animated.View style={{ width, height, borderRadius: radius, backgroundColor: colors.surface2, opacity: pulse }} />;
}

/** Silhouette d'une recette en préparation. */
export function RecipeSkeleton() {
  return (
    <View style={styles.recipe} importantForAccessibility="no-hide-descendants">
      <Skeleton height={150} radius={22} />
      <Skeleton height={26} width="70%" />
      <Skeleton width="45%" />
      <Skeleton />
      <Skeleton width="85%" />
      <Skeleton width="60%" />
    </View>
  );
}

const styles = StyleSheet.create({ recipe: { gap: 12, alignSelf: 'stretch' } });
