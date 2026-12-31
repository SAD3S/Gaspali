import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { chooseImage, isOffImage } from '@/domain/productImage';
import { useSettings } from '@/features/settings/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { AisleIcon } from './AisleIcon';
import { Text } from './Text';

/** « Camille » → « Ca » : 2 premières lettres du nom. */
export function initialsOf(name: string): string {
  const clean = name.trim();
  return (clean.charAt(0).toUpperCase() + clean.charAt(1).toLowerCase()) || '?';
}

interface Props {
  name: string;
  /** Rayon du produit ; absent (membre du foyer) : initiales. */
  category?: string;
  imageUri?: string;
  size?: number;
}

/** Photo certaine du produit, sinon l'icône de son rayon. Toujours neutre : l'état est dit par le badge. */
export function ProductAvatar({ name, category, imageUri, size = 46 }: Props) {
  const { colors } = useTheme();
  const box = { width: size, height: size, borderRadius: size * 0.3 };
  const { offPhotos } = useSettings();
  // Photos qui n'ont pas pu s'afficher (prise sur l'autre téléphone du foyer, supprimée…).
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const uri = chooseImage(imageUri, offPhotos, failed);
  if (uri) {
    // Photo d'emballage (Open Food Facts) : entière sur fond blanc ; photo prise au téléphone : plein cadre.
    const pack = isOffImage(uri);
    return (
      <Image source={{ uri }} style={[box, pack && styles.photo]} resizeMode={pack ? 'contain' : 'cover'}
        accessibilityIgnoresInvertColors onError={() => setFailed((f) => new Set(f).add(uri))} />
    );
  }
  return (
    <View style={[styles.box, box, { backgroundColor: category ? colors.surface2 : colors.primarySoft }]} importantForAccessibility="no-hide-descendants">
      {category ? (
        <AisleIcon category={category} size={size * 0.54} color={colors.primary} />
      ) : (
        <Text variant="bodyStrong" color={colors.primaryText} style={{ fontFamily: 'BricolageGrotesque_700Bold', fontSize: size * 0.4 }}>{initialsOf(name)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' }, photo: { backgroundColor: '#fff' } });
