import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, FadeOutDown, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';
import { Text } from './Text';

type Placement = 'bottom' | 'top';

interface Snack {
  id: number;
  message: string;
  undo?: () => void;
  placement: Placement;
  choices?: SnackChoice[];
  extra?: ReactNode;
}

/** Réponse facultative proposée sous le message (« Oublié », « Trop acheté »…). */
export interface SnackChoice {
  label: string;
  onPress: () => void;
}

interface SnackApi {
  /**
   * Affiche un message quelques secondes, avec « Annuler » si `undo` est fourni.
   * `top` : pour les écrans dont le bas est occupé (feuille de scan).
   */
  show: (message: string, undo?: () => void, placement?: Placement, choices?: SnackChoice[], /** Sous le message : ce que le geste vient de faire avancer. */ extra?: ReactNode) => void;
}

const SnackContext = createContext<SnackApi>({ show: () => {} });
const DURATION = 5000;
/** Le temps de lire et de choisir. */
const DURATION_CHOICES = 9000;

export function SnackbarProvider({ children, bottomOffset = 110 }: { children: ReactNode; bottomOffset?: number }) {
  const { colors, scheme } = useTheme();
  const [snack, setSnack] = useState<Snack | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const insets = useSafeAreaInsets();
  const show = useCallback((message: string, undo?: () => void, placement: Placement = 'bottom', choices?: SnackChoice[], extra?: ReactNode) => {
    if (timer.current) clearTimeout(timer.current);
    setSnack({ id: Date.now(), message, undo, placement, choices, extra });
    AccessibilityInfo.announceForAccessibility(message);
    timer.current = setTimeout(() => setSnack(null), choices ? DURATION_CHOICES : DURATION);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // Fond inversé pour se détacher du contenu.
  const bg = colors.text;
  const fg = colors.background;

  return (
    <SnackContext.Provider value={{ show }}>
      {children}
      {snack && (
        <Animated.View
          key={snack.id}
          entering={snack.placement === 'top' ? FadeInUp : FadeInDown}
          exiting={snack.placement === 'top' ? FadeOutUp : FadeOutDown}
          style={[styles.wrap, snack.placement === 'top' ? { top: insets.top + 64 } : { bottom: bottomOffset }]}
          pointerEvents="box-none"
        >
          <View style={[styles.box, { backgroundColor: bg }]} accessibilityLiveRegion="polite">
          <View style={styles.snack}>
            <Text variant="body" color={fg} style={styles.msg} numberOfLines={2}>{snack.message}</Text>
            {snack.undo && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Annuler"
                onPress={() => {
                  snack.undo?.();
                  setSnack(null);
                }}
                style={styles.undo}
              >
                <Text variant="bodyStrong" color={scheme === 'dark' ? colors.primarySoft : '#7DDBA8'}>Annuler</Text>
              </Pressable>
            )}
          </View>
          {snack.extra}
          {snack.choices && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.choices} keyboardShouldPersistTaps="handled">
              {snack.choices.map((c) => (
                <Pressable
                  key={c.label}
                  accessibilityRole="button"
                  onPress={() => {
                    c.onPress();
                    setSnack(null);
                  }}
                  style={[styles.choice, { borderColor: fg }]}
                >
                  <Text variant="label" color={fg}>{c.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          </View>
        </Animated.View>
      )}
    </SnackContext.Provider>
  );
}

export const useSnackbar = () => useContext(SnackContext);

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  box: { borderRadius: 16, overflow: 'hidden' },
  choices: { gap: 8, paddingHorizontal: 14, paddingBottom: 12 },
  choice: { borderWidth: 1, borderRadius: 999, minHeight: 40, paddingHorizontal: 14, justifyContent: 'center' },
  snack: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, minHeight: 56, gap: 8 },
  msg: { flex: 1 },
  undo: { minHeight: MIN_TOUCH, paddingHorizontal: 12, justifyContent: 'center' },
});
