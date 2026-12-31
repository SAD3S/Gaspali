import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Barre de progression : elle avance sous les yeux quand la valeur change (`from` : d'où elle part). */
export function Progress({ value, from, color, track }: { value: number; from?: number; color?: string; track?: string }) {
  const { colors } = useTheme();
  const target = Math.max(0, Math.min(1, value));
  const at = useRef(new Animated.Value(Math.max(0, Math.min(1, from ?? target)))).current;
  useEffect(() => {
    let alive = true;
    const move = Animated.timing(at, { toValue: target, duration: 650, delay: from === undefined ? 0 : 250, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!alive) return;
      if (still) at.setValue(target);
      else move.start();
    }, () => at.setValue(target));
    return () => {
      alive = false;
      move.stop();
    };
  }, [at, target, from]);
  return (
    <View style={[styles.track, { backgroundColor: track ?? colors.surface2 }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}>
      <Animated.View style={{ width: at.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), height: '100%', borderRadius: 5, backgroundColor: color ?? colors.primary }} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
});
