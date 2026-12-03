import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { chooseImage, isOffImage } from '@/domain/productImage';
import { useSettings } from '@/features/settings/settings';
import { useProductImage } from '@/services/productImages';
import { useTheme } from '@/theme/ThemeProvider';
import type { FreshnessState } from '@/theme/tokens';
import { Text } from './Text';

/** « Blanc de poulet » → « Po » si `initials` n'est pas fourni : 2 premières lettres du nom. */
export function initialsOf(name: string): string {
  const clean = name.trim();
  return (clean.charAt(0).toUpperCase() + clean.charAt(1).toLowerCase()) || '?';
}

interface Props {
  name: string;
  initials?: string;
  imageUri?: string;
  state: FreshnessState;
  size?: number;
}

export function ProductAvatar({ name, initials, imageUri, state, size = 46 }: Props) {
  const { freshness } = useTheme();
  const s = freshness[state];
  const box = { width: size, height: size, borderRadius: size * 0.3 };
  const { offPhotos } = useSettings();
  // Photos qui n'ont pas pu s'afficher (prise sur l'autre téléphone du foyer, supprimée…).
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  // Photo trouvée d'après le nom : seulement sans photo à soi ni code-barres, et si l'option est active.
  const hasOwn = !!imageUri && !isOffImage(imageUri) && !failed.has(imageUri);
  const found = useProductImage(offPhotos && !hasOwn && !isOffImage(imageUri) ? name : null);
  const uri = chooseImage(imageUri, found, offPhotos, failed);
  if (uri) {
    // Photo d'emballage (Open Food Facts) : entière sur fond blanc ; photo prise au téléphone : plein cadre.
    const pack = isOffImage(uri);
    return (
      <Image source={{ uri }} style={[box, pack && styles.photo]} resizeMode={pack ? 'contain' : 'cover'}
        accessibilityIgnoresInvertColors onError={() => setFailed((f) => new Set(f).add(uri))} />
    );
  }
  return (
    <View style={[styles.box, box, { backgroundColor: s.bg }]} importantForAccessibility="no-hide-descendants">
      <Text variant="bodyStrong" color={s.fg} style={{ fontFamily: 'BricolageGrotesque_700Bold', fontSize: size * 0.4 }}>
        {initials ?? initialsOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' }, photo: { backgroundColor: '#fff' } });
