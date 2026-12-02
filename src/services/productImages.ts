import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { imageKey, pickImage, type OffSearchHit } from '@/domain/productImage';

/**
 * Photos trouvées sur Open Food Facts d'après le nom du produit. La recherche d'Open Food Facts est
 * limitée (10 requêtes/minute) : une requête à la fois, espacées, et tout est gardé en cache.
 */
const CACHE_KEY = 'gaspalli:product-images';
const SEARCH = 'https://world.openfoodfacts.org/cgi/search.pl';
const USER_AGENT = 'Gaspalli/0.1 (application mobile anti-gaspillage)';
const GAP_MS = 6500;
/** Produit sans photo trouvée : on réessaie au bout de 30 jours (la base grandit). */
const MISS_TTL = 30 * 24 * 3600 * 1000;

type Entry = { url: string | null; at: number };
let cache: Record<string, Entry> | null = null;
const listeners = new Map<string, Set<(url: string | null) => void>>();
const queue: string[] = [];
let running = false;

async function load(): Promise<Record<string, Entry>> {
  if (cache) return cache;
  try {
    cache = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? '{}') as Record<string, Entry>;
  } catch {
    cache = {};
  }
  return cache;
}

function save() {
  if (cache) AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)).catch(() => {});
}

function fresh(e: Entry | undefined): e is Entry {
  return !!e && (e.url !== null || Date.now() - e.at < MISS_TTL);
}

async function search(key: string): Promise<string | null | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const params = new URLSearchParams({
      search_terms: key, search_simple: '1', action: 'process', json: '1', page_size: '8', sort_by: 'unique_scans_n',
      fields: 'product_name,product_name_fr,image_front_small_url', lc: 'fr', cc: 'fr',
    });
    const res = await fetch(`${SEARCH}?${params}`, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' }, signal: controller.signal });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { products?: OffSearchHit[] };
    return pickImage(key, body.products ?? []);
  } catch {
    return undefined; // Hors ligne : on réessaiera plus tard, rien en cache.
  } finally {
    clearTimeout(timer);
  }
}

async function run() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const key = queue.shift()!;
      const c = await load();
      if (fresh(c[key])) continue;
      const url = await search(key);
      if (url !== undefined) {
        c[key] = { url, at: Date.now() };
        save();
        listeners.get(key)?.forEach((f) => f(url));
      }
      await new Promise((r) => setTimeout(r, GAP_MS));
    }
  } finally {
    running = false;
  }
}

/** Photo trouvée pour ce nom de produit (null en attendant ou si rien ne correspond). */
export function useProductImage(name: string | null): string | null {
  const key = name ? imageKey(name) : '';
  const [url, setUrl] = useState<string | null>(() => (key && cache?.[key]?.url) || null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const set = (u: string | null) => alive && setUrl(u);
    const subs = listeners.get(key) ?? new Set();
    subs.add(set);
    listeners.set(key, subs);
    load().then((c) => {
      const e = c[key];
      if (fresh(e)) set(e.url);
      else if (!queue.includes(key)) {
        queue.push(key);
        run();
      }
    });
    return () => {
      alive = false;
      subs.delete(set);
    };
  }, [key]);
  return key ? url : null;
}
