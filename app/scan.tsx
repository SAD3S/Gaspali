import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Image as ImageIcon, Keyboard, Leaf, Type, X, Zap, ZapOff } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, showDialog, Text, useSnackbar } from '@/components/ui';
import { addItem, inStockForBarcode, lastPaidPrice, suggestExpiry, undoAdd } from '@/db/inventoryRepo';
import { lookupBarcode, saveManualProduct, updateProductDetails } from '@/db/productsRepo';
import { normalizeBarcode } from '@/domain/barcode';
import { guessCapture } from '@/domain/capture';
import { getCategory, type CategoryId, type Location } from '@/domain/categories';
import { parsePackageDates, type DateCandidate } from '@/domain/dateOcr';
import { formatShortDate } from '@/domain/dates';
import { needsDate } from '@/domain/freshness';
import { defaultExpiry } from '@/domain/inventory';
import type { ScannedProduct } from '@/domain/offProduct';
import type { PriceHint } from '@/domain/prices';
import type { ItemFormValue } from '@/features/inventory/ItemForm';
import { ConfirmSheet, type ProductDetails, type SheetProduct } from '@/features/scan/ConfirmSheet';
import { DateResultSheet } from '@/features/scan/DateResultSheet';
import { parseBoxCode } from '@/domain/boxes';
import { alreadyInStock, alreadyMessage } from '@/domain/duplicates';
import { useInventory } from '@/features/inventory/hooks';
import { FinishSheet, type FinishTarget } from '@/features/scan/FinishSheet';
import { useFinish } from '@/features/inventory/useFinish';
import { ManualCodeSheet } from '@/features/scan/ManualCodeSheet';
import { MultiScanList } from '@/features/scan/MultiScanList';
import { addScan, entryToItem, mergeEntries, resolveScan, splitEntry, unitPriceFromLast, type MultiEntry } from '@/domain/multiScan';
import { fetchOpenPrice } from '@/services/openPrices';
import { pickReceiptPhotos } from '@/services/photos';
import { ocrAvailable, recognizeText } from '@/services/textRecognition';
import { useTheme } from '@/theme/ThemeProvider';
import { MIN_TOUCH } from '@/theme/tokens';

type Mode = 'scanning' | 'loading' | 'confirm' | 'date' | 'reading' | 'finish';
/** `ticket` : même écran que l'ajout, avec le grand cadre, quand on vient des courses. */
type Tab = 'code' | 'ticket' | 'finir';

const SCAN_GREEN = '#4CC38A';
const ON_DARK = '#FFFFFF';
const GLASS = 'rgba(255,255,255,0.14)';
/** Délai avant d'accepter à nouveau le même code (le produit est souvent encore devant la caméra). */
const SAME_CODE_COOLDOWN = 3000;

function initialForm(category: CategoryId): ItemFormValue {
  const c = getCategory(category);
  return { dateType: c.dateType, expiresAt: defaultExpiry(category, c.location), quantity: 1, unit: 'pièce', location: c.location };
}

/**
 * Scan : on vise, les produits s'ajoutent à une liste, tout part au frigo d'un coup. Le bouton photo
 * devine ce qu'il voit (ticket, date, code-barres).
 */
export default function Scan() {
  const { colors } = useTheme();
  const snackbar = useSnackbar();
  const finishItem = useFinish();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const { onglet } = useLocalSearchParams<{ onglet?: string }>();
  const [tab, setTab] = useState<Tab>(onglet === 'ticket' ? 'ticket' : onglet === 'finir' ? 'finir' : 'code');
  // Lu par handleCode (mémorisé) : l'onglet en cours sans recréer le callback.
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const [finish, setFinish] = useState<FinishTarget | null>(null);

  const [mode, setMode] = useState<Mode>('scanning');
  /** Ligne ouverte en détail, ou dont on lit la date. */
  const [editing, setEditing] = useState<string | null>(null);
  // Date lue depuis la liste : on y revient, sans ouvrir le détail.
  const [quickDate, setQuickDate] = useState(false);
  const [entries, setEntries] = useState<MultiEntry[]>([]);
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const [torch, setTorch] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);

  const [target, setTarget] = useState<SheetProduct | null>(null);
  const [form, setForm] = useState<ItemFormValue>(() => initialForm('autre'));
  const [dateTouched, setDateTouched] = useState(false);
  const [learnedFrom, setLearnedFrom] = useState(0);
  // Nom, catégorie et contenance affichés dans la feuille, modifiables.
  const [details, setDetails] = useState<ProductDetails>({ name: '', category: 'autre', packQuantity: 1, packUnit: 'pièce' });
  const [sheetKey, setSheetKey] = useState(0);
  const [candidates, setCandidates] = useState<DateCandidate[] | null>(null);

  // Prix suggérés pour UN exemplaire : dernier prix payé, puis prix relevés par la communauté.
  const [unitHints, setUnitHints] = useState<PriceHint[]>([]);
  const hintFor = useRef('');
  const loadPriceHints = useCallback((productId: string, product: ScannedProduct) => {
    hintFor.current = product.barcode;
    const hints: PriceHint[] = [];
    const last = lastPaidPrice(productId, product.name);
    if (last) {
      const packs = last.quantity && product.packQuantity > 0 ? last.quantity / product.packQuantity : 1;
      hints.push({ amount: Math.round((last.value / Math.max(1, Math.round(packs))) * 100) / 100, label: `Ton dernier prix (${formatShortDate(last.at)})` });
    }
    setUnitHints(hints);
    void fetchOpenPrice(product.barcode).then((open) => {
      if (open && hintFor.current === product.barcode) setUnitHints((h) => [...h.filter((x) => !x.label.startsWith('Prix relevé')), open]);
    });
  }, []);
  const priceHints = unitHints.map((h) => (form.quantity > 1 ? { amount: Math.round(h.amount * form.quantity * 100) / 100, label: `${h.label} × ${form.quantity}` } : h));

  // Une boîte s'ouvre par-dessus le scan : la caméra ne relit rien en dessous.
  const focused = useIsFocused();
  const lastCode = useRef<{ code: string; at: number } | null>(null);
  const busy = useRef(false);

  const currentCategory: CategoryId = details.category;
  // « Déjà au frigo ! » pour le produit scanné (même fiche, même ingrédient ou même nom).
  const stock = useInventory();
  const already = useMemo(() => {
    if (!target || !details.name.trim()) return null;
    return alreadyMessage(alreadyInStock(stock, { name: details.name, productId: target.kind === 'found' ? target.productId : null }));
  }, [target, details.name, stock]);

  const setList = useCallback((change: (l: MultiEntry[]) => MultiEntry[]) => {
    entriesRef.current = change(entriesRef.current);
    setEntries(entriesRef.current);
  }, []);

  /** Un produit rejoint la liste ; sa fiche est cherchée pendant qu'on continue de scanner. */
  const addCode = useCallback((code: string) => {
    const { list, isNew } = addScan(entriesRef.current, code);
    setList(() => list);
    if (isNew) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!isNew) return;
    void lookupBarcode(code)
      .then((r) => {
        if (r.status !== 'found') return null;
        const { product, productId } = r;
        const location = getCategory(product.category).location;
        return {
          product,
          productId,
          unitPrice: unitPriceFromLast(lastPaidPrice(productId, product.name), product.packQuantity),
          date: suggestExpiry({ name: product.name, productId, category: product.category, location }),
        };
      })
      .catch(() => null)
      .then((found) => setList((l) => resolveScan(l, code, found)));
  }, [setList]);

  const handleCode = useCallback(async (raw: string) => {
    // Étiquette d'une boîte à restes : son contenu, ou ce qu'on y range.
    const box = parseBoxCode(raw);
    const code = box ? raw : /^[\d\s]+$/.test(raw) ? normalizeBarcode(raw) : null;
    if (!code || busy.current) return;
    const last = lastCode.current;
    if (last && last.code === code && Date.now() - last.at < SAME_CODE_COOLDOWN) return;
    lastCode.current = { code, at: Date.now() };
    if (box) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      router.push({ pathname: '/boite/[n]', params: { n: String(box) } });
      return;
    }
    if (tabRef.current !== 'finir') {
      setTab('code');
      addCode(code);
      return;
    }
    busy.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setMode('loading');
    try {
      let found = inStockForBarcode(code);
      // Jamais scanné sur ce téléphone : on cherche le nom du produit (Open Food Facts) pour le retrouver.
      if (!found.name) {
        const r = await lookupBarcode(code);
        if (r.status === 'found') found = inStockForBarcode(code);
      }
      setFinish({ code, ...found });
      setMode('finish');
    } finally {
      busy.current = false;
    }
  }, [addCode]);

  const addAll = () => {
    const before = entriesRef.current;
    const added = mergeEntries(before).map((e) => {
      let productId = e.productId;
      const pack = { quantity: e.packQuantity, unit: e.packUnit };
      // Code inconnu nommé ici, ou fiche corrigée : retenu pour les prochains scans.
      if (e.status === 'unknown') productId = saveManualProduct(e.code, e.name, e.category, pack).id;
      else if (productId && e.product && (e.name !== e.product.name || e.category !== e.product.category || e.packQuantity !== e.product.packQuantity || e.packUnit !== e.product.packUnit)) {
        updateProductDetails(productId, { name: e.name, category: e.category, packQuantity: e.packQuantity, packUnit: e.packUnit });
      }
      const item = { ...entryToItem(e), productId };
      return { id: addItem(item), undated: needsDate(item) };
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setList(() => []);
    const n = added.length;
    const s = n > 1 ? 's' : '';
    const undated = added.filter((a) => a.undated).map((a) => a.id);
    snackbar.show(`${n} produit${s} ajouté${s} au frigo`, () => {
      undoAdd(added.map((a) => a.id));
      setList(() => before);
    }, 'top');
    // Tant que les produits sont sous la main : la vraie date en deux secondes chacun.
    if (undated.length) {
      showDialog('Lire les dates maintenant ?', `${undated.length} produit${undated.length > 1 ? 's ont' : ' a'} une date estimée. Avec l’emballage sous la main, ça prend quelques secondes.`, [
        { text: 'Plus tard', style: 'cancel' },
        { text: 'On y va', onPress: () => router.replace({ pathname: '/verifier', params: { ids: undated.join(',') } }) },
      ]);
    }
  };

  const onBarcodeScanned = useCallback((e: BarcodeScanningResult) => void handleCode(e.data), [handleCode]);

  const reset = () => {
    setTarget(null);
    setFinish(null);
    setMode('scanning');
    // Le même produit reste souvent dans le champ : on repart du cooldown.
    if (lastCode.current) lastCode.current.at = Date.now();
  };

  /** Ouvre le détail d'une ligne de la liste. */
  const openEntry = (e: MultiEntry) => {
    setEditing(e.id);
    setTarget(e.product && e.productId ? { kind: 'found', product: e.product, source: 'off', productId: e.productId } : { kind: 'unknown', barcode: e.code, offline: false });
    setDetails({ name: e.name, category: e.category, packQuantity: e.packQuantity, packUnit: e.packUnit });
    setForm({ dateType: e.dateType, expiresAt: e.expiresAt, quantity: e.count, unit: 'pièce', location: e.location, price: e.unitPrice != null ? Math.round(e.unitPrice * e.count * 100) / 100 : null });
    setDateTouched(e.dateTouched);
    setLearnedFrom(e.learnedFrom);
    if (e.product && e.productId) loadPriceHints(e.productId, e.product);
    else setUnitHints([]);
    setSheetKey((k) => k + 1);
    setMode('confirm');
  };

  const saveEntry = () => {
    setList((l) =>
      l.map((e) =>
        e.id === editing
          ? { ...e, ...details, name: details.name.trim(), count: form.quantity, location: form.location, dateType: form.dateType, expiresAt: form.expiresAt, dateTouched, unitPrice: form.price != null ? form.price / form.quantity : null }
          : e,
      ),
    );
    setEditing(null);
    reset();
  };

  const onFormChange = (v: ItemFormValue) => {
    if (v.expiresAt.getTime() !== form.expiresAt.getTime() || v.dateType !== form.dateType) setDateTouched(true);
    setForm(v);
  };

  const onLocationChange = (location: Location) =>
    setForm((f) => ({ ...f, location, ...(dateTouched ? {} : { expiresAt: defaultExpiry(currentCategory, location) }) }));


  const onCategory = (c: CategoryId) => {
    setDetails((d) => ({ ...d, category: c }));
    // Date et emplacement par défaut de la nouvelle catégorie, en gardant le nombre et le prix.
    if (!dateTouched) setForm((f) => ({ ...initialForm(c), quantity: f.quantity, price: f.price }));
  };

  const startReadDate = (quick?: MultiEntry) => {
    if (quick) setEditing(quick.id);
    setQuickDate(!!quick);
    if (!ocrAvailable) {
      snackbar.show('La lecture de la date fonctionne dans l’app installée (pas dans Expo Go).', undefined, 'top');
      return;
    }
    setMode('date');
  };

  const captureDate = async () => {
    if (!camera.current) return;
    setMode('reading');
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.7, skipProcessing: false });
      const text = photo?.uri ? await recognizeText(photo.uri) : '';
      setCandidates(parsePackageDates(text));
    } catch {
      setCandidates([]);
    }
  };

  const confirmDate = (c: DateCandidate) => {
    setCandidates(null);
    if (quickDate) {
      setList((l) => l.map((e) => (e.id === editing ? { ...e, expiresAt: c.date, dateType: c.dateType ?? e.dateType, dateTouched: true } : e)));
      leaveDate();
      return;
    }
    setForm((f) => ({ ...f, expiresAt: c.date, dateType: c.dateType ?? f.dateType }));
    setDateTouched(true);
    setMode('confirm');
  };

  /** Retour d'où l'on venait : la liste, ou le détail du produit. */
  const leaveDate = () => {
    if (!quickDate) return setMode('confirm');
    setQuickDate(false);
    setEditing(null);
    setMode('scanning');
  };

  /** Photo du ticket → écran de revue (la lecture se fait là-bas). */
  const openTicket = (photos: string[]) => {
    if (photos.length) router.replace({ pathname: '/ticket', params: { photos: JSON.stringify(photos) } });
  };

  /** Le bouton photo : l'app devine ce qu'elle voit, et demande toujours confirmation pour une date. */
  const capture = async () => {
    if (!camera.current) return;
    setMode('reading');
    let next: Mode = 'scanning';
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.85 });
      if (!photo?.uri) return;
      // Venu pour un ticket, ou lecture impossible ici : l'écran du ticket prend le relais.
      if (ticket || !ocrAvailable) return openTicket([photo.uri]);
      const seen = guessCapture(await recognizeText(photo.uri));
      const last = entriesRef.current[0];
      if (seen.kind === 'ticket') openTicket([photo.uri]);
      else if (seen.kind === 'code') {
        lastCode.current = null;
        void handleCode(seen.code);
      } else if (seen.kind === 'date' && last) {
        // La date est celle du dernier produit scanné.
        setEditing(last.id);
        setQuickDate(true);
        setCandidates(seen.dates);
        next = 'reading';
      } else if (seen.kind === 'date') snackbar.show('J’ai vu une date. Scanne d’abord le produit, puis reprends-la en photo.', undefined, 'top');
      else snackbar.show('Rien reconnu. Rapproche-toi, avec plus de lumière.', undefined, 'top');
    } catch {
      snackbar.show('La photo n’a pas pu être prise. Réessaie.', undefined, 'top');
    } finally {
      setMode(next);
    }
  };

  /** Fermer sans perdre les produits scannés. */
  const close = () => {
    const n = entriesRef.current.length;
    if (!n) return router.back();
    showDialog('Quitter le scan ?', `${n} produit${n > 1 ? 's' : ''} scanné${n > 1 ? 's' : ''} pas encore ajouté${n > 1 ? 's' : ''}.`, [
      { text: 'Rester', style: 'cancel' },
      { text: 'Quitter sans ajouter', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  const cameraReady = permission?.granted && Platform.OS !== 'web';
  const confirmOpen = mode === 'confirm' && !!target;
  // Une feuille occupe le bas de l'écran (ajout ou « Finir ») : le cadre de visée se réduit.
  const multiOpen = tab !== 'finir' && mode === 'scanning' && entries.length > 0;
  const showSheet = confirmOpen || (mode === 'finish' && !!finish) || multiOpen;
  const ticket = tab === 'ticket';
  const frame = ticket ? styles.frameTicket : mode === 'date' || mode === 'reading' ? styles.frameDate : styles.frame;

  return (
    <View style={[styles.flex, { backgroundColor: colors.camera }]}>
      {cameraReady && (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'qr'] }}
          onBarcodeScanned={mode === 'scanning' && focused ? onBarcodeScanned : undefined}
          accessibilityLabel="Vue caméra"
        />
      )}

      <SafeAreaView edges={['top']} style={[styles.top, showSheet ? null : styles.flex]} pointerEvents="box-none">
        <View style={styles.topBar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={close} style={[styles.round, { backgroundColor: GLASS }]}>
            <X size={22} color={ON_DARK} />
          </Pressable>
          {mode === 'scanning' ? (
            <View style={styles.tabs} accessibilityRole="tablist">
              {(['code', 'finir'] as const).map((t) => {
                const selected = t === 'finir' ? tab === 'finir' : tab !== 'finir';
                return (
                  <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => setTab(t)} style={[styles.tab, { backgroundColor: selected ? ON_DARK : GLASS }]}>
                    <Text variant="label" color={selected ? '#0B1F15' : ON_DARK} style={styles.bold}>{t === 'code' ? 'Ajouter' : 'Finir'}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={styles.flex} />
          )}
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: torch }}
            accessibilityLabel="Lampe torche"
            onPress={() => setTorch((t) => !t)}
            style={[styles.round, { backgroundColor: torch ? SCAN_GREEN : GLASS }]}
          >
            {torch ? <Zap size={22} color="#0B1F15" /> : <ZapOff size={22} color={ON_DARK} />}
          </Pressable>
        </View>

        <View style={[styles.frameWrap, !showSheet && styles.flex]} pointerEvents="none">
          <View style={[frame, { borderColor: SCAN_GREEN }]}>
            {mode === 'loading' || mode === 'reading' ? (
              <ActivityIndicator color={SCAN_GREEN} size="large" />
            ) : mode !== 'date' && !ticket ? (
              <View style={[styles.laser, { backgroundColor: SCAN_GREEN }]} />
            ) : null}
          </View>
          {!showSheet && (
            <Text variant="bodyStrong" color={ON_DARK} style={styles.hint} accessibilityLiveRegion="polite">
              {ticket
                ? mode === 'reading'
                  ? 'Lecture…'
                  : 'Pose le ticket à plat, bien éclairé, en entier dans le cadre'
                : mode === 'loading'
                  ? 'Recherche du produit…'
                  : mode === 'date'
                    ? 'Cadre la date imprimée sur l’emballage'
                    : mode === 'reading'
                      ? 'Lecture…'
                      : tab === 'finir'
                        ? 'Scanne le produit que tu as fini'
                        : cameraReady
                          ? 'Vise un code-barres.\nTicket ou date : prends une photo.'
                          : 'Vise le code-barres'}
            </Text>
          )}
        </View>

        {ticket && !showSheet && mode === 'scanning' && (
          <View style={styles.bottomPanel}>
            {cameraReady ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Prendre le ticket en photo" onPress={capture} style={styles.shutter}>
                <View style={styles.shutterInner} />
              </Pressable>
            ) : (
              <View style={styles.permission}>
                <Text variant="body" color={ON_DARK} style={styles.center}>
                  {Platform.OS === 'web'
                    ? 'La photo du ticket se prend sur téléphone. Tu peux choisir une image ou saisir le texte.'
                    : 'Gaspalli a besoin de la caméra pour scanner tes produits et tickets.'}
                </Text>
                {Platform.OS !== 'web' && permission?.canAskAgain !== false && (
                  <Button label="Autoriser la caméra" onPress={requestPermission} />
                )}
              </View>
            )}
            <View style={styles.altRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Jusqu’à 5 tickets ou captures d’une commande drive"
                onPress={() => pickReceiptPhotos().then(openTicket).catch(() => {})}
                style={[styles.alt, { backgroundColor: GLASS }]}
              >
                <ImageIcon size={18} color={ON_DARK} />
                <Text variant="label" color={ON_DARK} style={styles.bold}>Photos / captures</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.replace({ pathname: '/ticket', params: { mode: 'texte' } })} style={[styles.alt, { backgroundColor: GLASS }]}>
                  <Type size={18} color={ON_DARK} />
                  <Text variant="label" color={ON_DARK} style={styles.bold}>{cameraReady ? 'Coller une commande' : 'Saisir le texte'}</Text>
                </Pressable>
            </View>
          </View>
        )}

        {!ticket && !showSheet && mode === 'scanning' && (
          <View style={styles.bottomPanel}>
            {!cameraReady && (
              <View style={styles.permission}>
                <Text variant="body" color={ON_DARK} style={styles.center}>
                  {Platform.OS === 'web'
                    ? 'Le scan par caméra est disponible sur téléphone.'
                    : 'Gaspalli a besoin de la caméra pour scanner tes produits et tickets.'}
                </Text>
                {Platform.OS !== 'web' && permission?.canAskAgain !== false && (
                  <Button label="Autoriser la caméra" onPress={requestPermission} />
                )}
              </View>
            )}
            {cameraReady && tab === 'code' && (
              <Pressable accessibilityRole="button" accessibilityLabel="Prendre une photo : ticket, date ou code-barres" onPress={capture} style={styles.shutter}>
                <View style={styles.shutterInner} />
              </Pressable>
            )}
            <View style={styles.altRow}>
              <Pressable accessibilityRole="button" onPress={() => setManualOpen(true)} style={[styles.alt, { backgroundColor: GLASS }]}>
                <Keyboard size={18} color={ON_DARK} />
                <Text variant="label" color={ON_DARK} style={styles.bold}>Saisir le code</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.replace('/ajout')} style={[styles.alt, { backgroundColor: GLASS }]}>
                <Leaf size={18} color={ON_DARK} />
                <Text variant="label" color={ON_DARK} style={styles.bold}>Sans code-barres</Text>
              </Pressable>
              {!cameraReady && tab === 'code' && (
                <Pressable accessibilityRole="button" onPress={() => setTab('ticket')} style={[styles.alt, { backgroundColor: GLASS }]}>
                  <ImageIcon size={18} color={ON_DARK} />
                  <Text variant="label" color={ON_DARK} style={styles.bold}>Ticket</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {mode === 'date' && (
          <View style={styles.bottomPanel}>
            <Pressable accessibilityRole="button" accessibilityLabel="Prendre la photo de la date" onPress={captureDate} style={styles.shutter}>
              <View style={styles.shutterInner} />
            </Pressable>
            <Pressable accessibilityRole="button" onPress={leaveDate} style={[styles.alt, { backgroundColor: GLASS }]}>
              <Text variant="label" color={ON_DARK} style={styles.bold}>Annuler</Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>

      {confirmOpen && target && (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap}>
          <ConfirmSheet
            target={target}
            form={form}
            onFormChange={onFormChange}
            onLocationChange={onLocationChange}
            onReadDate={() => startReadDate()}
            key={sheetKey}
            details={details}
            onDetails={(patch) => setDetails((d) => ({ ...d, ...patch }))}
            onCategory={onCategory}
            learnedFrom={learnedFrom}
            priceHints={priceHints}
            dateEstimated={!dateTouched}
            already={already}
            onAdd={saveEntry}
            onCancel={() => {
              setList((l) => l.filter((e) => e.id !== editing));
              setEditing(null);
              reset();
            }}
          />
        </KeyboardAvoidingView>
      )}

      {multiOpen && (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap}>
          <MultiScanList
            entries={entries}
            stock={stock}
            onChange={(id, patch) => setList((l) => l.map((e) => (e.id === id ? { ...e, ...patch } : e)))}
            onRemove={(id) => setList((l) => l.filter((e) => e.id !== id))}
            onOpen={openEntry}
            onSplit={(id) => setList((l) => splitEntry(l, id))}
            onReadDate={cameraReady && ocrAvailable ? startReadDate : null}
            onAddAll={addAll}
            onManual={() => setManualOpen(true)}
          />
        </KeyboardAvoidingView>
      )}

      {mode === 'finish' && finish && (
        <View style={styles.finishWrap}>
          <FinishSheet
            target={finish}
            onFinish={(item, status) => {
              finishItem(item.row, status, 'top');
              reset();
            }}
            onOpen={(id) => {
              reset();
              router.push({ pathname: '/produit/[id]', params: { id } });
            }}
            onAddInstead={() => {
              const code = finish.code;
              setTab('code');
              tabRef.current = 'code';
              lastCode.current = null;
              setMode('scanning');
              void handleCode(code);
            }}
            onCancel={reset}
          />
        </View>
      )}

      <ManualCodeSheet
        visible={manualOpen}
        onClose={() => setManualOpen(false)}
        onSubmit={(code) => {
          setManualOpen(false);
          lastCode.current = null;
          void handleCode(code);
        }}
      />
      <DateResultSheet
        key={candidates?.map((c) => c.date.getTime()).join('-') ?? 'none'}
        visible={candidates !== null}
        candidates={candidates ?? []}
        onConfirm={confirmDate}
        onRetry={() => {
          setCandidates(null);
          setMode('date');
        }}
        onClose={() => {
          setCandidates(null);
          leaveDate();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { paddingHorizontal: 16, paddingBottom: 24 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  round: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  frameWrap: { alignItems: 'center', justifyContent: 'center', gap: 18, paddingTop: 24 },
  frame: { width: 240, height: 130, borderWidth: 3, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  frameTicket: { width: 250, height: 340, borderWidth: 3, borderRadius: 18, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { minHeight: MIN_TOUCH, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center' },
  frameDate: { width: 300, height: 110, borderWidth: 3, borderRadius: 16, borderStyle: 'dashed', justifyContent: 'center', alignItems: 'center' },
  laser: { width: 180, height: 2 },
  hint: { textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  bottomPanel: { gap: 14, alignItems: 'center', paddingBottom: 16 },
  permission: { gap: 12, alignItems: 'stretch', alignSelf: 'stretch' },
  center: { textAlign: 'center' },
  altRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  alt: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: MIN_TOUCH + 4, borderRadius: 999 },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: ON_DARK, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: ON_DARK },
  finishWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  sheetWrap: { flex: 1 },
  bold: { fontFamily: 'DMSans_700Bold' },
});
