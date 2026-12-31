import { useLiveQuery } from '@/db/useLiveQuery';
import { isOffImage } from '@/domain/productImage';
import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, CalendarDays, Camera, Check, ShoppingCart, ChevronLeft, ChevronRight, Hand, Package, PackageOpen, Pencil, Snowflake, Trash2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomSheet, Button, Card, Chip, Field, FreshnessBadge, ProductAvatar, showDialog, Text, useSnackbar } from '@/components/ui';
import { EmptyState } from '@/components/brand/EmptyState';
import { consumePart, markOpened, moveTo, setClaim, unmarkOpened, updateItem } from '@/db/inventoryRepo';
import { updateProductDetails } from '@/db/productsRepo';
import { addShopping, removeShopping, shoppingQuery } from '@/db/shoppingRepo';
import { resolveIngredient } from '@/domain/ingredientMatch';
import type { EventRow } from '@/db/schema';
import { CATEGORY_LIST, getCategory, type CategoryId, type Location } from '@/domain/categories';
import { formatLongDate, relativeDayLabel, daysBetween } from '@/domain/dates';
import { assess, freshnessAdvice, isUnsafe } from '@/domain/freshness';
import { boxOf } from '@/domain/boxes';
import { claimOf } from '@/domain/claims';
import { defaultExpiry, formatDuration, freezerExtension, normalizeText, thawPlan } from '@/domain/inventory';
import { formatQuantity } from '@/domain/quantity';
import { roundForDisplay } from '@/domain/units';
import { FreezeTip } from '@/features/inventory/FreezeTip';
import { PartialConsumeSheet } from '@/features/inventory/PartialConsumeSheet';
import { ItemForm } from '@/features/inventory/ItemForm';
import { useBoxes } from '@/features/boxes/useBoxes';
import { useClaims } from '@/features/inventory/useClaims';
import { useFinish } from '@/features/inventory/useFinish';
import { itemWorth } from '@/domain/prices';
import { formatEuros } from '@/domain/stats';
import { useItem, useItemHistory } from '@/features/inventory/hooks';
import { pickProductPhoto } from '@/services/photos';
import { useAuthorName } from '@/features/account/hooks';
import { useReservations } from '@/features/recipes/hooks';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const EVENT_LABELS: Record<EventRow['type'], string> = {
  ajout: 'Ajouté',
  consomme: 'Consommé',
  jete: 'Jeté',
  entame: 'Entamé',
  partiel: 'En partie consommé',
  modif: 'Modifié',
};

export default function Produit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, freshness } = useTheme();
  const snackbar = useSnackbar();
  const finishItem = useFinish();
  const item = useItem(id);
  const history = useItemHistory(id);
  const authorName = useAuthorName();
  const claims = useClaims();
  const box = useBoxes().boxOfItem.get(id);
  const reservation = useReservations().get(id);
  const { data: shopping } = useLiveQuery(shoppingQuery());
  const [partialOpen, setPartialOpen] = useState(false);
  const [freezeAsk, setFreezeAsk] = useState<null | { days: number }>(null);
  const [renaming, setRenaming] = useState<{ name: string; category: CategoryId } | null>(null);

  if (!item) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.background, padding: 20 }]}>
        <EmptyState title="Ce produit n’est plus dans ton frigo" text="Il a été retiré, peut-être depuis un autre téléphone du foyer.">
          <Button label="Retour" variant="outline" onPress={() => (router.canGoBack() ? router.back() : router.replace('/inventaire'))} />
        </EmptyState>
      </SafeAreaView>
    );
  }

  const f = assess(item);
  const category = getCategory(item.category);
  const inStock = item.status === 'en_stock';
  const unsafe = inStock && isUnsafe(f);
  const advice = inStock ? freshnessAdvice(item, f) : null;

  const changeLocation = (loc: Location) => {
    if (loc === item.location) return;
    // Sortie du congélateur : date courte et pas de recongélation, avec confirmation.
    const thaw = thawPlan(item);
    if (thaw) {
      showDialog(
        'Le sortir du congélateur ?',
        `Une fois décongelé, ce produit se garde au frigo et se mange sous ${thaw.days === 1 ? '24 h' : '2 jours'}. Il ne faudra pas le recongeler cru.`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Décongeler',
            onPress: () => {
              const undo = moveTo(item.id, loc, false);
              snackbar.show(`Décongelé : à manger ${thaw.days === 1 ? 'd’ici demain' : 'sous 2 jours'}`, undo);
            },
          },
        ],
      );
      return;
    }
    if (loc === 'congelo' && item.thawedAt) {
      showDialog(
        'Déjà décongelé',
        'Un produit cru décongelé ne se recongèle pas : mieux vaut le cuisiner aujourd’hui. Une fois cuisiné, tu pourras congeler le plat (en restes).',
        [
          { text: 'D’accord', style: 'cancel' },
          { text: 'Quand même', style: 'destructive', onPress: () => moveTo(item.id, loc, false) },
        ],
      );
      return;
    }
    const ext = loc === 'congelo' ? freezerExtension(item) : null;
    if (ext) setFreezeAsk({ days: ext.days });
    else moveTo(item.id, loc, false);
  };

  const worth = itemWorth(item.row);
  const inShopping = (shopping ?? []).some((r) => !r.checked && (r.productId ? r.productId === item.row.productId : normalizeText(r.name) === normalizeText(item.name)));

  // Photo prise soi-même (et non celle d'Open Food Facts venue du code-barres).
  const ownPhoto = !!item.row.imageUrl && !isOffImage(item.row.imageUrl);

  const setPhoto = async (source: 'galerie' | 'camera') => {
    const uri = await pickProductPhoto(source).catch(() => null);
    if (uri) {
      updateItem(item.id, { imageUrl: uri });
      snackbar.show('Photo ajoutée');
    }
  };

  const finish = (status: 'consomme' | 'jete') => {
    finishItem(item.row, status);
    router.back();
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.background }]}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={() => router.back()} style={[styles.round, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ChevronLeft size={22} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ownPhoto ? 'Changer ta photo du produit' : 'Ajouter ta photo du produit'}
            onPress={() =>
              showDialog(ownPhoto ? 'Ta photo du produit' : 'Ajouter ta photo', 'Ta photo est gardée et passe toujours avant celles d’Open Food Facts.', [
                { text: 'Annuler', style: 'cancel' },
                ...(ownPhoto ? [{ text: 'Retirer ma photo', style: 'destructive' as const, onPress: () => updateItem(item.id, { imageUrl: null }) }] : []),
                { text: 'Choisir dans la galerie', onPress: () => void setPhoto('galerie') },
                { text: 'Prendre une photo', onPress: () => void setPhoto('camera') },
              ])
            }
          >
            <ProductAvatar name={item.name} category={item.category} size={64} imageUri={item.row.imageUrl ?? undefined} />
            <View style={[styles.photoBadge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Camera size={14} color={colors.text} />
            </View>
          </Pressable>
          <View style={styles.flex}>
            <Text variant="title2" accessibilityRole="header">{item.name}</Text>
            <Text variant="body" tone="secondary">
              {[item.row.brand, category.label].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Modifier le nom et la catégorie"
            onPress={() => setRenaming({ name: item.name, category: item.category as CategoryId })}
            style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Pencil size={18} color={colors.text} />
          </Pressable>
        </View>
        {renaming && (
          <Card style={{ gap: 10 }}>
            <Field label="Nom" value={renaming.name} onChangeText={(name) => setRenaming({ ...renaming, name })} maxLength={80} autoFocus />
            <Text variant="label" tone="secondary">Catégorie</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
              {[getCategory(renaming.category), ...CATEGORY_LIST.filter((c) => c.id !== renaming.category)].map((c) => (
                <Chip key={c.id} label={c.label} selected={renaming.category === c.id} onPress={() => setRenaming({ ...renaming, category: c.id })} />
              ))}
            </ScrollView>
            <View style={styles.actions}>
              <Button label="Annuler" variant="outline" onPress={() => setRenaming(null)} style={styles.flex} />
              <Button
                label="Enregistrer"
                disabled={!renaming.name.trim()}
                onPress={() => {
                  const before = { name: item.name, category: item.category, expiresAt: item.expiresAt, dateType: item.dateType };
                  const changedCategory = renaming.category !== item.category;
                  // Date estimée : elle suit la nouvelle catégorie (un yaourt n'a pas la date d'une boisson).
                  const redate =
                    changedCategory && item.row.expiryEstimated
                      ? { expiresAt: defaultExpiry(renaming.category, item.location), dateType: getCategory(renaming.category).dateType }
                      : {};
                  updateItem(item.id, { name: renaming.name.trim(), category: renaming.category, ...redate });
                  // Retenu pour ce code-barres (prochains scans).
                  if (changedCategory && item.row.productId) updateProductDetails(item.row.productId, { category: renaming.category });
                  setRenaming(null);
                  snackbar.show(redate.expiresAt ? 'Produit modifié, date estimée recalculée' : 'Produit modifié', () => updateItem(item.id, before));
                }}
                style={styles.flex}
              />
            </View>
          </Card>
        )}
        <View style={styles.badges}>
          {inStock ? (
            <FreshnessBadge state={f.state} label={f.label} />
          ) : (
            <FreshnessBadge state={item.status === 'consomme' ? 'frais' : 'perime'} label={item.status === 'consomme' ? 'Consommé' : 'Jeté'} />
          )}
          {item.openedAt && <FreshnessBadge state="bientot" label="Entamé" showDot={false} />}
          {item.thawedAt && item.location !== 'congelo' && <FreshnessBadge state="urgent" label="Décongelé" showDot={false} />}
          {inStock && f.estimated && f.reason !== 'inconnue' && <FreshnessBadge state="a_verifier" label="Date estimée" showDot={false} />}
        </View>
        {inStock && (
          <Text variant="label" tone={f.state === 'urgent' ? 'urgent' : 'secondary'}>
            {worth.estimated
              ? `Vaut environ ${formatEuros(worth.value)} (estimation : indique le prix payé plus bas)`
              : `Vaut ${formatEuros(worth.value)}${f.state === 'urgent' ? ' : à ne pas laisser perdre !' : ''}`}
          </Text>
        )}
        {inStock && <FreezeTip items={[item]} />}
        {advice && (
          <Card style={[styles.advice, { backgroundColor: freshness[f.state].bg, borderColor: freshness[f.state].bg }]}>
            <AlertTriangle size={20} color={freshness[f.state].fg} />
            <Text variant="body" color={freshness[f.state].fg} style={styles.flex}>{advice}</Text>
          </Card>
        )}
        {inStock && f.estimated && f.daysLeft >= 0 && f.reason === null && (
          <View style={styles.estimatedRow}>
            <Text variant="label" tone="secondary" style={styles.flex}>
              Date estimée selon le type de produit. Vérifie-la sur l’emballage.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                updateItem(item.id, { expiryEstimated: false });
                snackbar.show('Date confirmée');
              }}
              style={[styles.confirmDate, { borderColor: colors.border, backgroundColor: colors.surface }]}
            >
              <Check size={16} color={colors.primaryText} />
              <Text variant="label" tone="primary" style={{ fontFamily: 'DMSans_700Bold' }}>C’est la bonne date</Text>
            </Pressable>
          </View>
        )}

        {inStock && reservation && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/planning')}>
            <Card style={styles.reserved}>
              <CalendarDays size={20} color={colors.primaryText} />
              <Text variant="body" style={styles.flex}>
                {reservation.quantity < item.quantity - 0.0001 ? `${formatQuantity(roundForDisplay(reservation.quantity, item.unit), item.unit)} réservé${reservation.quantity > 1 ? 's' : ''}` : 'Réservé'} pour {reservation.meals.join(', ')}
              </Text>
              <ChevronRight size={18} color={colors.textSecondary} />
            </Card>
          </Pressable>
        )}

        {inStock && (
          <>
            <View style={styles.actions}>
              {unsafe ? (
                <>
                  <Button label="Jeté" icon={<Trash2 size={18} color={colors.onPrimary} />} onPress={() => finish('jete')} style={styles.flex} />
                  <Button label="Déjà mangé" variant="outline" onPress={() => finish('consomme')} style={styles.flex} />
                </>
              ) : (
                <>
                  <Button label="Consommé" icon={<Check size={18} color={colors.onPrimary} />} onPress={() => finish('consomme')} style={styles.flex} />
                  <Button label="Jeté" variant="outline" icon={<Trash2 size={18} color={colors.text} />} onPress={() => finish('jete')} style={styles.flex} />
                </>
              )}
            </View>
            {!unsafe && <View style={styles.actions}>
              <Button
                label="J’en ai utilisé une partie"
                variant="soft"
                onPress={() => setPartialOpen(true)}
                style={styles.flex}
              />
              {item.openedAt ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pas entamé : annuler la marque « entamé »"
                  onPress={() => {
                    const restored = unmarkOpened(item.id);
                    snackbar.show(restored ? 'Plus marqué comme entamé : date d’origine remise' : 'Plus marqué comme entamé');
                  }}
                  style={[styles.openedBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Undo2 size={18} color={colors.text} />
                  <Text variant="label" style={styles.bold}>Pas entamé</Text>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Marquer comme entamé"
                  onPress={() => {
                    const undo = markOpened(item.id);
                    snackbar.show(category.openedDays ? `Entamé : à finir d’ici ${formatDuration(category.openedDays)}` : 'Marqué comme entamé', undo);
                  }}
                  style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <PackageOpen size={20} color={colors.text} />
                </Pressable>
              )}
            </View>}

            <Card style={{ gap: 4 }}>
              <ItemForm
                showPrice
                value={{ dateType: item.dateType, expiresAt: item.expiresAt, quantity: item.quantity, unit: item.unit, location: item.location, price: item.row.price }}
                onChange={(v, dateChosen) => updateItem(item.id, { ...v, expiryEstimated: item.row.expiryEstimated && !dateChosen })}
                onLocationChange={changeLocation}
              />
            </Card>
          </>
        )}

        {inStock && claims.shared && (
          <Card style={styles.reserved}>
            <Hand size={20} color={colors.primaryText} />
            <Text variant="body" style={styles.flex}>
              {claims.mine(item.id) ? 'Tu t’en occupes' : claims.others.has(item.id) ? capitalize(claims.label(item.id)!) : 'Qui s’en occupe ?'}
            </Text>
            <Button
              label={claims.mine(item.id) ? 'Finalement non' : claims.others.has(item.id) ? 'Je le prends' : 'Je m’en occupe'}
              variant="soft"
              onPress={() => {
                const on = !claims.mine(item.id);
                const undo = setClaim(item.id, on);
                snackbar.show(on ? `${item.name} : ton foyer voit que tu t’en occupes` : `${item.name} est à nouveau à prendre`, undo);
              }}
            />
          </Card>
        )}

        {inStock && (item.category === 'restes' || box !== undefined) && (
          <Pressable accessibilityRole="button" onPress={() => (box ? router.push({ pathname: '/boite/[n]', params: { n: String(box) } }) : router.push({ pathname: '/boites', params: { pour: item.id } }))}>
            <Card style={styles.reserved}>
              <Package size={20} color={colors.primaryText} />
              <Text variant="body" style={styles.flex}>{box ? `Dans la boîte ${box}` : 'Mettre dans une boîte'}</Text>
              <ChevronRight size={18} color={colors.textSecondary} />
            </Card>
          </Pressable>
        )}

        <Button
          label={inShopping ? 'Déjà dans la liste de courses' : 'Ajouter aux courses'}
          variant="soft"
          disabled={inShopping}
          icon={<ShoppingCart size={18} color={colors.primaryText} />}
          onPress={() => {
            // Lié à ce produit précis : son prix sert d'estimation dans la liste.
            const ids = addShopping([
              { name: item.name, ingredientId: resolveIngredient(item.name)?.id ?? null, productId: item.row.productId ?? null, category: item.category },
            ]);
            snackbar.show(ids.length ? `${item.name} ajouté aux courses` : 'Déjà dans la liste de courses', ids.length ? () => ids.forEach(removeShopping) : undefined);
          }}
        />

        <Text variant="overline" tone="secondary" style={{ marginTop: 8 }}>Historique</Text>
        <Card style={{ paddingVertical: 6 }}>
          {history.filter((e) => claimOf(e.detail) !== false && boxOf(e.detail) !== null).map((e, i) => {
            const days = daysBetween(new Date(), e.createdAt);
            return (
              <View key={e.id} style={[styles.histRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <Text variant="body" style={styles.flex}>
                  {claimOf(e.detail) ? 'Pris en charge' : boxOf(e.detail) ? `Boîte ${boxOf(e.detail)}` : e.detail === '{"seen":true}' ? 'Vérifié : il en reste' : EVENT_LABELS[e.type]}
                  {e.quantity != null && e.type !== 'ajout' ? ` · ${formatQuantity(e.quantity, e.unit ?? '')}` : ''}
                  {authorName(e.authorId) ? ` par ${authorName(e.authorId)}` : ''}
                </Text>
                <Text variant="label" tone="secondary">{days === 0 ? 'Aujourd’hui' : relativeDayLabel(days)}</Text>
              </View>
            );
          })}
        </Card>
        <Text variant="label" tone="secondary">Ajouté le {formatLongDate(item.addedAt)}</Text>
      </ScrollView>

      <PartialConsumeSheet
        item={partialOpen ? item : null}
        onClose={() => setPartialOpen(false)}
        onConfirm={(remaining) => {
          const undo = consumePart(item.id, remaining);
          setPartialOpen(false);
          snackbar.show(remaining === 0 ? `${item.name} : consommé` : `Il reste ${formatQuantity(remaining, item.unit)}`, undo);
          if (remaining === 0) router.back();
        }}
      />

      <BottomSheet visible={!!freezeAsk} onClose={() => setFreezeAsk(null)}>
        <View style={{ gap: 14 }}>
          <Snowflake size={28} color={colors.primaryText} />
          <Text variant="title2">Prolonger la date ?</Text>
          <Text variant="body" tone="secondary">
            Au congélateur, ce produit ({category.label.toLowerCase()}) se garde environ {formatDuration(freezeAsk?.days ?? 0)}.
          </Text>
          <Button label={`Oui, ${formatDuration(freezeAsk?.days ?? 0)}`} onPress={() => { moveTo(item.id, 'congelo', true); setFreezeAsk(null); }} />
          <Button label="Non, garder la date" variant="outline" onPress={() => { moveTo(item.id, 'congelo', false); setFreezeAsk(null); }} />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  advice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  estimatedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  confirmDate: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, minHeight: 40 },
  reserved: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  flex: { flex: 1 },
  top: { paddingHorizontal: 16, paddingVertical: 8 },
  round: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, paddingTop: 4, gap: 14, paddingBottom: 60 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: 10 },
  photoBadge: { position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  openedBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 52, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  bold: { fontFamily: 'DMSans_700Bold' },
  iconBtn: { width: 52, height: 52, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  histRow: { flexDirection: 'row', alignItems: 'center', minHeight: 46, gap: 8 },
});
