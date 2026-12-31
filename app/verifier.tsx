import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Calendar, Check, Zap, ZapOff } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInRight, LinearTransition } from 'react-native-reanimated';
import { EmptyState } from '@/components/brand/EmptyState';
import { BackHeader, Button, Card, ProductAvatar, Screen, SegmentedControl, Text, useSnackbar } from '@/components/ui';
import { CalendarSheet } from '@/components/ui/CalendarSheet';
import { updateItem } from '@/db/inventoryRepo';
import { LOCATION_LABELS } from '@/domain/categories';
import { daysBetween, formatLongDate, startOfDay } from '@/domain/dates';
import { needsDate, type DateType } from '@/domain/freshness';
import { useInventory } from '@/features/inventory/hooks';
import { useDateReader } from '@/features/scan/useDateReader';
import { ocrAvailable } from '@/services/textRecognition';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, MIN_TOUCH, radius } from '@/theme/tokens';

/**
 * La ronde des dates : on montre chaque emballage à la caméra, la date est lue toute seule et on
 * confirme d'une touche. Une date lue n'est jamais enregistrée sans confirmation.
 */
export default function RondeDesDates() {
  const { colors, freshness: tones } = useTheme();
  const snackbar = useSnackbar();
  const items = useInventory();
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [passed, setPassed] = useState<ReadonlySet<string>>(new Set());
  const [calendar, setCalendar] = useState(false);
  const [dateType, setDateType] = useState<DateType | null>(null);

  const todo = useMemo(() => {
    const only = ids ? new Set(ids.split(',')) : null;
    return items.filter((i) => i.status === 'en_stock' && needsDate(i) && (!only || only.has(i.id))).sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());
  }, [items, ids]);
  const list = todo.filter((i) => !passed.has(i.id));
  // Nombre de départ : « 3 sur 8 » reste stable pendant la ronde.
  const [start] = useState(() => ({ n: 0 }));
  start.n = Math.max(start.n, todo.length);
  const done = start.n - list.length;
  const item = list[0];

  const live = Platform.OS !== 'web' && ocrAvailable && !!permission?.granted;
  const reader = useDateReader(camera, live && ready && !!item && !calendar, item?.id ?? '');
  const found = reader.candidate;
  const type = dateType ?? found?.dateType ?? item?.dateType ?? 'DLC';
  const past = found ? daysBetween(new Date(), found.date) < 0 : false;

  useEffect(() => setDateType(null), [item?.id]);
  useEffect(() => {
    if (found) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, [found]);

  const save = (patch: { expiresAt?: Date; dateType?: DateType; expiryEstimated: boolean }, message: string) => {
    if (!item) return;
    const before = { expiresAt: item.expiresAt, dateType: item.dateType, expiryEstimated: item.row.expiryEstimated };
    updateItem(item.id, patch);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    snackbar.show(message, () => updateItem(item.id, before));
  };

  const skip = () => item && setPassed(new Set([...passed, item.id]));
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/inventaire'));

  return (
    <Screen>
      <BackHeader title={item ? `Dates · ${done + 1} sur ${start.n}` : 'Dates'} />
      {!item ? (
        <EmptyState
          mood={passed.size ? 'sourire' : 'joie'}
          title={passed.size ? `${passed.size} date${passed.size > 1 ? 's' : ''} pour plus tard` : 'Toutes tes dates sont connues'}
          text={passed.size ? 'Elles restent marquées « ≈ » en attendant.' : 'Tes rappels et tes idées de recettes sont fiables.'}
        >
          <Button label="Terminé" onPress={leave} />
        </EmptyState>
      ) : (
        <>
          <View style={[styles.track, { backgroundColor: colors.surface2 }]}>
            <Animated.View layout={LinearTransition} style={{ height: 6, width: `${(done / Math.max(1, start.n)) * 100}%`, backgroundColor: colors.primary }} />
          </View>

          {live && !reader.failed && (
            <View style={[styles.camera, { backgroundColor: colors.camera }]}>
              <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} animateShutter={false} onCameraReady={() => setReady(true)} accessibilityLabel="Vue caméra" />
              <View style={[styles.frame, { borderColor: found ? '#4CC38A' : '#FFFFFF' }]} pointerEvents="none">
                {!found && <ActivityIndicator color="#FFFFFF" />}
              </View>
              <Text variant="label" color="#FFFFFF" style={styles.cameraHint}>{found ? 'Date trouvée' : 'Montre la date imprimée'}</Text>
              <Pressable accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel="Lampe torche" onPress={() => setTorch(!torch)} style={styles.torch}>
                {torch ? <Zap size={20} color="#4CC38A" /> : <ZapOff size={20} color="#FFFFFF" />}
              </Pressable>
            </View>
          )}
          {!live && Platform.OS !== 'web' && ocrAvailable && permission && !permission.granted && permission.canAskAgain && (
            <Card style={{ gap: 10 }}>
              <Text variant="body">Avec la caméra, je lis la date tout seul. Aucune image n’est gardée.</Text>
              <Button label="Autoriser la caméra" variant="soft" onPress={requestPermission} />
            </Card>
          )}

          <Animated.View key={item.id} entering={FadeInRight.duration(180)}>
            <Card style={{ gap: 14 }}>
              <View style={styles.row}>
                <ProductAvatar name={item.name} category={item.category} size={56} imageUri={item.row.imageUrl ?? undefined} />
                <View style={styles.flex}>
                  <Text variant="title2" numberOfLines={2}>{item.name}</Text>
                  <Text variant="label" tone="secondary">{LOCATION_LABELS[item.location]} · estimée au {formatLongDate(item.expiresAt)}</Text>
                </View>
              </View>
              {found ? (
                <>
                  <View style={[styles.found, { backgroundColor: past ? tones.perime.bg : colors.primarySoft }]} accessibilityLiveRegion="polite">
                    <Text variant="title2" color={past ? tones.perime.fg : colors.text}>{formatLongDate(found.date)} {found.date.getFullYear()}</Text>
                    <Text variant="label" tone="secondary">{past ? 'Cette date est déjà passée. ' : ''}Lu : « {found.raw} »</Text>
                  </View>
                  <SegmentedControl<DateType>
                    accessibilityLabel="Type de date"
                    value={type}
                    onChange={setDateType}
                    options={[{ value: 'DLC', label: 'Jusqu’au', hint: 'à consommer jusqu’au' }, { value: 'DDM', label: 'De préférence', hint: 'de préférence avant' }]}
                  />
                  <Button size="lg" label="C’est ça" icon={<Check size={20} color={colors.onPrimary} />} onPress={() => save({ expiresAt: startOfDay(found.date), dateType: type, expiryEstimated: false }, `${item.name} : ${formatLongDate(found.date)}`)} />
                  <View style={styles.row}>
                    <Button label="Relire" variant="outline" onPress={reader.clear} style={styles.flex} />
                    <Button label="Corriger" variant="outline" onPress={() => setCalendar(true)} style={styles.flex} />
                  </View>
                </>
              ) : (
                <Button size={live ? 'md' : 'lg'} variant={live ? 'outline' : 'primary'} label="Choisir la date" icon={<Calendar size={18} color={live ? colors.text : colors.onPrimary} />} onPress={() => setCalendar(true)} />
              )}
            </Card>
          </Animated.View>

          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Pour un produit sans date imprimée : l’estimation est gardée"
              // Pas de date limite imprimée : ce n'est pas un produit à DLC. Non reconnu : l'estimation est acceptée telle quelle.
              onPress={() => save({ dateType: 'DDM', expiryEstimated: item.category !== 'autre' }, `${item.name} : estimation gardée`)}
              style={styles.link}
            >
              <Text variant="label" tone="secondary" style={styles.bold}>Pas de date</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={skip} style={styles.link}>
              <Text variant="label" tone="secondary" style={styles.bold}>Plus tard</Text>
            </Pressable>
          </View>

          <CalendarSheet
            key={`${item.id}-${found?.date.getTime() ?? 0}`}
            visible={calendar}
            value={found?.date ?? item.expiresAt}
            title={`Date de ${item.name}`}
            onClose={() => setCalendar(false)}
            onConfirm={(d) => {
              setCalendar(false);
              save({ expiresAt: d, dateType: type, expiryEstimated: false }, `${item.name} : ${formatLongDate(d)}`);
            }}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bodyBold },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  camera: { height: 240, borderRadius: radius.cardLarge, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 250, height: 90, borderWidth: 3, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cameraHint: { position: 'absolute', bottom: 14, textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 6 },
  torch: { position: 'absolute', top: 10, right: 10, width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  found: { borderRadius: 16, padding: 14, gap: 2 },
  link: { flex: 1, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
