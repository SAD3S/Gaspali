import AsyncStorage from '@react-native-async-storage/async-storage';
import { summarizeOpenPrices, type PriceHint } from '@/domain/prices';

const BASE = 'https://prices.openfoodfacts.org/api/v1/prices';
/** Même identification que pour Open Food Facts (sans donnée personnelle). */
const USER_AGENT = 'Gaspalli/0.1 (application mobile anti-gaspillage)';

/**
 * Prix relevés par la communauté Open Prices (projet Open Food Facts) pour un code-barres.
 * Ne lève jamais : pas de réseau, produit absent ou réponse inattendue → null.
 */
export async function fetchOpenPrice(barcode: string, timeoutMs = 5000): Promise<PriceHint | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}?product_code=${encodeURIComponent(barcode)}&order_by=-date&size=20`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return summarizeOpenPrices(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const CACHE_KEY = 'gaspalli.openprices';
/** Un relevé reste valable deux semaines : les prix bougent peu, et on évite le réseau à chaque visite. */
const CACHE_MS = 14 * 86400000;
let cache: Record<string, { hint: PriceHint | null; at: number }> | null = null;

async function loadCache() {
  if (cache) return cache;
  try {
    cache = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}') as Record<string, { hint: PriceHint | null; at: number }>;
  } catch {
    cache = {};
  }
  return cache;
}

/** Comme fetchOpenPrice, avec un cache de deux semaines (y compris « pas de relevé »). */
export async function cachedOpenPrice(barcode: string): Promise<PriceHint | null> {
  const c = await loadCache();
  const hit = c[barcode];
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.hint;
  const hint = await fetchOpenPrice(barcode);
  c[barcode] = { hint, at: Date.now() };
  AsyncStorage.setItem(CACHE_KEY, JSON.stringify(c)).catch(() => {});
  return hint;
}
