import { Lock } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G } from 'react-native-svg';
import { badgeMotif, grey, medalShapes } from '@/art/badges';
import { Shapes } from '@/components/ui/Art';
import type { BadgeIcon, BadgeTier } from '@/domain/achievements';
import { useTheme } from '@/theme/ThemeProvider';

export const TIER_LABELS: Record<BadgeTier, string> = { bronze: 'Bronze', argent: 'Argent', or: 'Or' };

/** Sceau festonné au métal du niveau, avec son motif ; en gris et avec un cadenas tant qu'il est verrouillé. */
export const BadgeMedal = memo(function BadgeMedal({ icon, tier, unlocked, size = 64 }: { icon: BadgeIcon; tier: BadgeTier; unlocked: boolean; size?: number }) {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  const tint = (shapes: ReturnType<typeof badgeMotif>) => (unlocked ? shapes : shapes.map((s) => ({ ...s, c: grey(s.c, dark) })));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Shapes shapes={tint(medalShapes(tier, dark ? '#24382E' : '#F3F8EF'))} />
        <G transform="translate(18 18) scale(1.33)"><Shapes shapes={tint(badgeMotif(icon))} /></G>
      </Svg>
      {!unlocked && (
        <View style={[styles.lock, { backgroundColor: colors.surface, width: size * 0.36, height: size * 0.36, borderRadius: size * 0.18 }]}>
          <Lock size={size * 0.18} color={colors.textSecondary} />
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({ lock: { position: 'absolute', right: -2, bottom: -2, alignItems: 'center', justifyContent: 'center' } });
