import * as Sharing from 'expo-sharing';
import { Share2 } from 'lucide-react-native';
import { useRef } from 'react';
import { Platform, Share, StyleSheet, View, type HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { Pepin } from '@/components/brand/Pepin';
import { Button, Text, useSnackbar } from '@/components/ui';
import { formatCount, type MonthProgress } from '@/domain/progress';
import { formatEuros } from '@/domain/stats';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

/** Couleurs fixes de la carte : la même image, quel que soit le thème du téléphone. */
const CARD = { bg: '#1F7A4D', ink: '#FFFFFF', soft: '#DDEFE3', tile: '#17603C' };

/** Bilan du mois à partager en image. N'est affiché que si le taux du mois est fiable. */
export function ShareRecap({ month }: { month: MonthProgress }) {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const card = useRef<HostInstance>(null);
  const tiles = [
    { big: `${month.rate} %`, small: 'de nos produits mangés' },
    { big: formatCount(month.eaten), small: 'produits finis' },
    { big: formatCount(month.rescued), small: 'sauvés de justesse' },
    { big: formatCount(month.wasted), small: 'perdus' },
  ];
  const share = async () => {
    try {
      if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(card, { format: 'png', quality: 1 });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Partager le bilan' });
      } else {
        await Share.share({ message: `Notre mois de ${month.long} avec Gaspalli : ${tiles.map((t) => `${t.big} ${t.small}`).join(', ')}.` });
      }
    } catch {
      snackbar.show('Partage impossible pour le moment');
    }
  };
  return (
    <View style={{ gap: 14 }}>
      <View ref={card} collapsable={false} style={[styles.card, { backgroundColor: CARD.bg }]}>
        <View style={styles.head}>
          <View style={[styles.pepin, { backgroundColor: CARD.soft }]}><Pepin size={56} mood="joie" /></View>
          <View style={styles.flex}>
            <Text variant="label" color={CARD.soft}>Notre mois anti-gaspi</Text>
            <Text style={[styles.title, { color: CARD.ink }]}>{month.long.charAt(0).toUpperCase() + month.long.slice(1)}</Text>
          </View>
        </View>
        <View style={styles.tiles}>
          {tiles.map((t) => (
            <View key={t.small} style={[styles.tile, { backgroundColor: CARD.tile }]}>
              <Text style={[styles.big, { color: CARD.ink }]} numberOfLines={1} adjustsFontSizeToFit>{t.big}</Text>
              <Text variant="label" color={CARD.soft}>{t.small}</Text>
            </View>
          ))}
        </View>
        {month.rescuedValue > 0 && (
          <Text variant="bodyStrong" color={CARD.ink}>{month.rescuedEstimated ? '≈ ' : ''}{formatEuros(month.rescuedValue)} sauvés de justesse</Text>
        )}
        <Text variant="label" color={CARD.soft} style={styles.brand}>Gaspalli · l’anti-gaspi à la maison</Text>
      </View>
      <Button size="lg" label="Partager" icon={<Share2 size={20} color={colors.onPrimary} />} onPress={share} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 28, padding: 20, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pepin: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.title, fontSize: 28, lineHeight: 34 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '47%', flexGrow: 1, borderRadius: 18, padding: 14, gap: 2 },
  big: { fontFamily: fonts.title, fontSize: 26, lineHeight: 30 },
  brand: { textAlign: 'center', marginTop: 4, opacity: 0.85 },
});
