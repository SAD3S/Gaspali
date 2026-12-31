import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check, ChevronLeft } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pepin } from '@/components/brand/Pepin';
import { ThreadBackground } from '@/components/brand/ThreadBackground';
import { AisleIcon, Button, Card, FreshnessBadge, ProductAvatar, Text } from '@/components/ui';
import { CalendarSheet } from '@/components/ui/CalendarSheet';
import { STARTERS } from '@/data/starters';
import { addItem, undoAdd, updateItem } from '@/db/inventoryRepo';
import { getCategory } from '@/domain/categories';
import { addDays, startOfDay } from '@/domain/dates';
import { assess } from '@/domain/freshness';
import { formatTime } from '@/domain/notifications';
import { savedNames, type Suggestion } from '@/domain/recipeEngine';
import { useAuth } from '@/features/account/AuthProvider';
import { useInventory } from '@/features/inventory/hooks';
import { useRescueFormulas, useSuggestions } from '@/features/recipes/hooks';
import { RecipeVisual } from '@/features/recipes/RecipeCard';
import { updateSettings, useSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';

const WANTED = 3;
const STEPS = 4;

/**
 * Premier lancement : trois produits qu'on a vraiment, et l'app montre tout de suite ce qu'elle en fait.
 * Rien à lire avant, le compte vient à la fin.
 */
export default function Bienvenue() {
  const { colors } = useTheme();
  const auth = useAuth();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  /** Produits enregistrés ici : revenir en arrière et changer d'avis ne les double pas. */
  const added = useRef<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const [ids, setIds] = useState<string[]>([]);

  const finish = (next: '/' | '/compte' | '/compte/connexion') => {
    updateSettings({ onboardingDone: true });
    router.replace(next);
  };
  const back = () => setStep((s) => (s === 3 && !ids.length ? 1 : s - 1));

  useEffect(() => {
    if (step === 0) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  });

  const toggle = (name: string) => {
    Haptics.selectionAsync().catch(() => {});
    setPicked((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));
  };

  const saveProducts = () => {
    const key = [...picked].sort().join('|');
    if (key !== added.current.key) {
      undoAdd(added.current.ids);
      const now = new Date();
      const next = STARTERS.filter((x) => picked.includes(x.name)).map(({ days, ...x }) => {
        const c = getCategory(x.category);
        return addItem({ ...x, location: c.location, dateType: c.dateType, expiresAt: addDays(startOfDay(now), days), expiryEstimated: true });
      });
      added.current = { key, ids: next };
      setIds(next);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setStep(2);
  };

  const skipProducts = () => {
    undoAdd(added.current.ids);
    added.current = { key: '', ids: [] };
    setIds([]);
    setPicked([]);
    setStep(3);
  };

  const missing = WANTED - picked.length;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
      <ThreadBackground variant={5} />
      <View style={styles.top}>
        {step > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={back} style={styles.back}>
            <ChevronLeft size={24} color={colors.text} />
          </Pressable>
        ) : (
          <Text variant="title2" tone="primary">Gaspalli</Text>
        )}
        <View style={styles.dots} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS, now: step + 1 }}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i === step ? colors.primary : colors.border, width: i === step ? 22 : 8 }]} />
          ))}
        </View>
      </View>

      <Animated.View key={step} entering={FadeIn.duration(220)} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.page}>
          {step === 0 && (
            <View style={styles.hero}>
              <Pepin size={180} mood="joie" float />
              <Text variant="title1" style={styles.center}>Salut, moi c’est Pépin</Text>
              <Text variant="body" tone="secondary" style={[styles.center, styles.text]}>
                Je t’aide à finir ce qu’il y a dans ton frigo avant qu’il ne soit trop tard. On essaie avec trois produits ?
              </Text>
            </View>
          )}
          {step === 1 && (
            <>
              <Text variant="title1" accessibilityRole="header">Ouvre ton frigo</Text>
              <Text variant="body" tone="secondary">Touche trois produits que tu as vraiment.</Text>
              <View style={styles.grid}>
                {STARTERS.map((x) => {
                  const on = picked.includes(x.name);
                  return (
                    <Pressable
                      key={x.name}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={x.name}
                      onPress={() => toggle(x.name)}
                      style={[styles.tile, { backgroundColor: on ? colors.primarySoft : colors.surface, borderColor: on ? colors.primary : colors.border }]}
                    >
                      <AisleIcon category={x.category} size={28} color={on ? colors.primaryText : colors.textSecondary} />
                      <Text variant="label" color={on ? colors.primaryText : colors.text} style={styles.center} numberOfLines={2}>{x.name}</Text>
                      {on && <View style={[styles.tick, { backgroundColor: colors.primary }]}><Check size={12} color={colors.onPrimary} strokeWidth={3} /></View>}
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
          {step === 2 && <Preview ids={ids} />}
          {step === 3 && (
            <View style={styles.hero}>
              <Pepin size={150} mood="clin" float />
              <Text variant="title1" style={styles.center}>{auth.cloud ? 'Tu vis à plusieurs ?' : 'C’est prêt'}</Text>
              <Text variant="body" tone="secondary" style={[styles.center, styles.text]}>
                {auth.cloud
                  ? 'Avec un compte, ton foyer partage le même frigo, les mêmes courses et les mêmes repas. Sans compte, tout reste sur ce téléphone.'
                  : 'Tes données restent sur ce téléphone. Pas de publicité, rien n’est revendu.'}
              </Text>
            </View>
          )}
        </ScrollView>
      </Animated.View>

      <View style={styles.bottom}>
        {step === 0 && (
          <>
            <Button size="lg" label="On essaie" onPress={() => setStep(1)} />
            {auth.cloud && <Button label="J’ai déjà un foyer" variant="outline" onPress={() => finish(auth.session ? '/compte' : '/compte/connexion')} />}
          </>
        )}
        {step === 1 && (
          <>
            <Button size="lg" label={missing > 0 ? `Encore ${missing}` : `Continuer avec ${picked.length} produits`} disabled={missing > 0} onPress={saveProducts} />
            <Button label="Mon frigo est vide" variant="outline" onPress={skipProducts} />
          </>
        )}
        {step === 2 && <Button size="lg" label="Continuer" onPress={() => setStep(3)} />}
        {step === 3 &&
          (auth.cloud ? (
            <>
              <Button size="lg" label="Créer un foyer ou le rejoindre" onPress={() => finish(auth.session ? '/compte' : '/compte/connexion')} />
              <Button label="Continuer sans compte" variant="outline" onPress={() => finish('/')} />
            </>
          ) : (
            <Button size="lg" label="C’est parti" onPress={() => finish('/')} />
          ))}
        <Pressable accessibilityRole="link" onPress={() => router.push('/confidentialite')} style={styles.privacy}>
          <Text variant="label" tone="secondary" style={styles.center}>Confidentialité et données</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Ce que l'app fait déjà des trois produits : l'ordre, une idée de repas, le rappel. */
function Preview({ ids }: { ids: string[] }) {
  const { colors } = useTheme();
  const { notifications: n } = useSettings();
  const items = useInventory()
    .filter((i) => ids.includes(i.id))
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
  const formulas = useRescueFormulas();
  const suggestions = useSuggestions();
  const [dating, setDating] = useState<string | null>(null);
  const target = items.find((i) => i.id === dating);
  // Une recette où tout est là, sinon une formule qui se contente du frigo, sinon la meilleure idée.
  const names = new Set(items.map((i) => i.name));
  const uses = (s: Suggestion) => savedNames(s).some((n) => names.has(n));
  const idea = suggestions.find((s) => s.allAvailable && uses(s)) ?? formulas.find(uses) ?? suggestions.find(uses);
  const saved = idea ? savedNames(idea).slice(0, 3) : [];
  return (
    <>
      <Text variant="title1" accessibilityRole="header">Je m’occupe de la suite</Text>
      <Text variant="overline" tone="secondary">À finir dans cet ordre</Text>
      <Card style={{ paddingVertical: 6 }}>
        {items.map((i, k) => {
          const f = assess(i);
          return (
            <Animated.View key={i.id} entering={FadeInDown.delay(120 * k)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${i.name}, ${f.label}. Changer la date`}
                onPress={() => setDating(i.id)}
                style={[styles.row, k > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
              >
                <ProductAvatar name={i.name} category={i.category} size={40} />
                <Text variant="bodyStrong" style={styles.flex}>{i.name}</Text>
                <FreshnessBadge state={f.state} label={f.label} />
              </Pressable>
            </Animated.View>
          );
        })}
      </Card>
      <Text variant="label" tone="secondary">« ≈ » : une date que j’estime. Touche un produit pour mettre celle de l’emballage.</Text>
      {idea && (
        <Animated.View entering={FadeInDown.delay(480)}>
          <Text variant="overline" tone="secondary" style={{ marginBottom: 10 }}>Une idée pour ce soir</Text>
          <Card style={styles.idea}>
            <RecipeVisual recipe={idea.recipe} size={72} rounded={18} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">{idea.recipe.title}</Text>
              <Text variant="label" tone="secondary">{idea.recipe.minutes} min</Text>
              {saved.length > 0 && <Text variant="label" tone="primary" numberOfLines={2}>Avec {saved.join(', ').toLowerCase()}</Text>}
            </View>
          </Card>
        </Animated.View>
      )}
      <Text variant="body" tone="secondary">Et un seul rappel par jour, à {formatTime(n.hour, n.minute)}, quand il y a quelque chose à finir.</Text>
      <CalendarSheet
        key={dating ?? 'ferme'}
        visible={!!target}
        value={target?.expiresAt ?? new Date()}
        title={target ? `Date de ${target.name}` : undefined}
        onClose={() => setDating(null)}
        onConfirm={(d) => {
          if (target) updateItem(target.id, { expiresAt: d, expiryEstimated: false });
          setDating(null);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  text: { maxWidth: 340 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, minHeight: MIN_TOUCH + 8 },
  back: { width: MIN_TOUCH, height: MIN_TOUCH, justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  page: { flexGrow: 1, padding: 20, gap: 14 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  tile: { width: '30%', flexGrow: 1, minHeight: 92, borderWidth: 1.5, borderRadius: 20, padding: 10, gap: 8, alignItems: 'center', justifyContent: 'center' },
  tick: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  bottom: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  privacy: { minHeight: MIN_TOUCH, justifyContent: 'center', alignSelf: 'center' },
});
