import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import { Printer } from 'lucide-react-native';
import { useRef } from 'react';
import { Platform, Pressable, StyleSheet, View, type HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { BackHeader, Button, Card, FreshnessBadge, Screen, Stepper, Text, useSnackbar } from '@/components/ui';
import { setBox } from '@/db/inventoryRepo';
import { boxCode } from '@/domain/boxes';
import { assess } from '@/domain/freshness';
import { QrCode } from '@/features/boxes/QrCode';
import { useBoxes } from '@/features/boxes/useBoxes';
import { useItem } from '@/features/inventory/hooks';
import { updateSettings, useSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

const START = 6;
const MAX_LABELS = 24;

/**
 * Boîtes à restes : ce qu'il y a dans chacune, et les étiquettes QR à imprimer.
 * `pour` : on choisit la boîte de ce produit.
 */
export default function Boites() {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const { pour } = useLocalSearchParams<{ pour?: string }>();
  const target = useItem(pour ?? '');
  const boxes = useBoxes();
  const sheet = useRef<HostInstance>(null);
  const { boxCount } = useSettings();
  const count = Math.max(boxCount || START, boxes.highest);
  const numbers = Array.from({ length: count }, (_, i) => i + 1);

  const share = async () => {
    try {
      const uri = await captureRef(sheet, { format: 'png', quality: 1 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Étiquettes des boîtes' });
      // Étiquettes faites : les boîtes sont proposées à la fin des recettes.
      updateSettings({ boxCount: count });
    } catch {
      snackbar.show('L’image n’a pas pu être partagée. Tes boîtes n’ont pas changé.');
    }
  };

  const onBox = (n: number) => {
    if (!target) return router.push({ pathname: '/boite/[n]', params: { n: String(n) } });
    const undo = setBox(target.id, n);
    updateSettings((s) => ({ boxCount: Math.max(s.boxCount, count) }));
    snackbar.show(`${target.name} : boîte ${n}`, undo);
    router.back();
  };

  return (
    <Screen>
      <BackHeader title={target ? 'Dans quelle boîte ?' : 'Boîtes à restes'} />
      {!target && (
        <Text variant="body" tone="secondary">
          Colle une étiquette sur chaque boîte, une seule fois. Ensuite, scanne-la : Gaspalli te dit ce qu’il y a dedans et jusqu’à quand.
        </Text>
      )}
      <View style={styles.grid}>
        {numbers.map((n) => {
          const item = boxes.itemIn(n);
          const f = item ? assess(item) : null;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`Boîte ${n}, ${item ? `${item.name}, ${f!.label}` : 'libre'}`}
              disabled={!!target && !!item}
              onPress={() => onBox(n)}
              style={[styles.box, { backgroundColor: colors.surface, borderColor: item ? colors.border : colors.primary, opacity: target && item ? 0.45 : 1 }, !item && styles.free]}
            >
              <Text variant="title2" color={item ? colors.text : colors.primaryText}>{n}</Text>
              {item ? <Text variant="label" numberOfLines={2} style={styles.flex}>{item.name.replace(/^Restes : /, '')}</Text> : <Text variant="label" tone="secondary">Libre</Text>}
              {f && <FreshnessBadge state={f.state} label={f.label} showDot={false} />}
            </Pressable>
          );
        })}
      </View>

      {!target && (
        <Card style={{ gap: 14 }}>
          <View style={styles.row}>
            <Text variant="bodyStrong" accessibilityRole="header" style={styles.flex}>Étiquettes</Text>
            <Stepper label="boîtes" value={count} min={Math.max(1, boxes.highest)} max={MAX_LABELS} onChange={(v) => updateSettings({ boxCount: v })} />
          </View>
          <Text variant="label" tone="secondary">
            Imprime l’image, puis couvre chaque étiquette de ruban transparent pour la protéger de l’eau.
          </Text>
          <View ref={sheet} collapsable={false} style={styles.sheet}>
            {numbers.map((n) => (
              <View key={n} style={styles.label}>
                <QrCode value={boxCode(n)} size={84} />
                <Text style={styles.labelText}>Boîte {n}</Text>
              </View>
            ))}
          </View>
          {Platform.OS !== 'web' && <Button label="Imprimer ou partager" icon={<Printer size={18} color={colors.onPrimary} />} onPress={() => void share()} />}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  box: { width: '30%', flexGrow: 1, minHeight: 116, borderWidth: 1, borderRadius: 20, padding: 12, gap: 4, alignItems: 'flex-start' },
  free: { borderStyle: 'dashed' },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 10, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  label: { width: 92, alignItems: 'center', paddingBottom: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: '#BBBBBB' },
  labelText: { fontFamily: fonts.bodyBold, fontSize: 13, color: '#000000' },
});
