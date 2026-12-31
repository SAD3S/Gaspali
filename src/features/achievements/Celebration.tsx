import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pepin } from '@/components/brand/Pepin';
import { Text } from '@/components/ui';
import { startOfWeek } from '@/domain/achievements';
import { updateSettings, useSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { BadgeMedal } from './BadgeMedal';
import { useProgress } from './hooks';

const TIER_RANK = { bronze: 0, argent: 1, or: 2 };
const DURATION = 6000;

interface Party {
  title: string;
  text: string;
  medal?: Pick<Parameters<typeof BadgeMedal>[0], 'icon' | 'tier'>;
}

/**
 * Pépin fête un badge ou un défi réussi dans un bandeau qui ne bloque rien, une seule fois par
 * téléphone. Il attend si des produits dépassés sont encore à trier : la sécurité passe d'abord.
 */
export function Celebration() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { badges, challenge, overdue, ready } = useProgress();
  const { loaded, onboardingDone, seenBadges, celebratedChallenge } = useSettings();
  const [party, setParty] = useState<Party | null>(null);
  // Pas pendant un scan, un tri ou une recette en cours.
  const busy = /^\/(scan|tri|cuisine|ticket|bienvenue)/.test(path);

  useEffect(() => {
    if (!ready || !loaded || !onboardingDone || party || busy || overdue.length) return;
    // Laisse le planning et les recettes se charger avant de comparer.
    const t = setTimeout(() => {
      const unlocked = badges.filter((b) => b.unlocked);
      if (seenBadges === null) {
        // Premier lancement : les badges déjà gagnés sont notés sans fête.
        updateSettings({ seenBadges: unlocked.map((b) => b.id) });
        return;
      }
      const fresh = unlocked.filter((b) => !seenBadges.includes(b.id)).sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier]);
      const top = fresh[0];
      if (top) {
        const others = fresh.length - 1;
        updateSettings({ seenBadges: [...seenBadges, ...fresh.map((x) => x.id)] });
        setParty({ title: `Badge « ${top.title} »`, text: others ? `Et ${others} autre${others > 1 ? 's' : ''} à découvrir.` : top.description, medal: { icon: top.icon, tier: top.tier } });
        return;
      }
      const key = `${startOfWeek(new Date()).getTime()}-${challenge.id}`;
      if (challenge.done && celebratedChallenge !== key) {
        updateSettings({ celebratedChallenge: key });
        setParty({ title: 'Défi réussi !', text: challenge.title });
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [ready, loaded, onboardingDone, badges, challenge, overdue, seenBadges, celebratedChallenge, party, busy]);

  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setParty(null), DURATION);
    return () => clearTimeout(t);
  }, [party]);

  if (!party) return null;
  return (
    <Animated.View entering={FadeInUp.springify().damping(16)} exiting={FadeOutUp} style={[styles.wrap, { top: insets.top + 8 }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${party.title}. ${party.text}. Voir mes progrès`}
        accessibilityLiveRegion="polite"
        onPress={() => {
          setParty(null);
          router.push('/progres');
        }}
        style={[styles.card, { backgroundColor: colors.surface2, borderColor: colors.primary }]}
      >
        <Pepin size={52} mood="joie" />
        <View style={styles.flex}>
          <Text variant="bodyStrong">{party.title}</Text>
          <Text variant="label" tone="secondary" numberOfLines={2}>{party.text}</Text>
        </View>
        {party.medal && <BadgeMedal icon={party.medal.icon} tier={party.medal.tier} unlocked size={44} />}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { position: 'absolute', left: 16, right: 16 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, borderWidth: 1, padding: 12, maxWidth: 480, width: '100%', alignSelf: 'center' },
});
