import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { lastPaidPrice } from '@/db/inventoryRepo';
import { knownProductsQuery } from '@/db/productsRepo';
import type { ShoppingRow } from '@/db/schema';
import { getCategory } from '@/domain/categories';
import { ingredientsForProduct } from '@/domain/ingredientMatch';
import { normalizeText } from '@/domain/inventory';
import { basketEstimate, shoppingCount, type BasketEstimate, type ShoppingPrice } from '@/domain/prices';
import { AVERAGE_PRICE } from '@/domain/stats';
import { cachedOpenPrice } from '@/services/openPrices';
import { categoryOf } from './StoreSheet';

/**
 * Prix approximatif de chaque article à acheter et total du panier : dernier prix payé par le foyer,
 * sinon prix relevés Open Prices (produits déjà reconnus sur Open Food Facts), sinon moyenne de la catégorie.
 */
export function useShoppingPrices(rows: ShoppingRow[]): { prices: Map<string, ShoppingPrice>; basket: BasketEstimate } {
  const { data: products } = useLiveQuery(knownProductsQuery());
  const [open, setOpen] = useState<Record<string, number | null>>({});

  // Article → fiche produit connue (même nom, sinon même ingrédient) → code-barres.
  const matches = useMemo(() => {
    const list = products ?? [];
    return new Map(
      rows.map((r) => {
        const key = normalizeText(r.name);
        const product =
          list.find((p) => normalizeText(p.name) === key) ??
          (r.ingredientId ? list.find((p) => ingredientsForProduct(p.name).includes(r.ingredientId!)) : undefined);
        return [r.id, product ?? null] as const;
      }),
    );
  }, [rows, products]);

  // Relevés Open Prices des produits reconnus (en cache deux semaines).
  useEffect(() => {
    let alive = true;
    const codes = [...new Set([...matches.values()].map((p) => p?.barcode).filter((c): c is string => !!c && !(c in open)))];
    void Promise.all(codes.map(async (c) => [c, (await cachedOpenPrice(c).catch(() => null))?.amount ?? null] as const)).then((found) => {
      if (alive && found.length) setOpen((o) => ({ ...o, ...Object.fromEntries(found) }));
    });
    return () => {
      alive = false;
    };
  }, [matches]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    const prices = new Map<string, ShoppingPrice>();
    for (const r of rows) {
      const product = matches.get(r.id) ?? null;
      const category = product?.category ?? categoryOf(r);
      const fallback = AVERAGE_PRICE[getCategory(category).id] ?? AVERAGE_PRICE.autre;
      const count = shoppingCount(r.quantity, r.unit);
      const paid = lastPaidPrice(product?.id ?? null, product?.name ?? r.name);
      // Prix payé ramené à un exemplaire quand on connaît la contenance du produit.
      const packs = paid?.quantity && product?.defaultQuantity ? Math.max(1, Math.round(paid.quantity / product.defaultQuantity)) : 1;
      const paidUnit = paid ? Math.round((paid.value / packs) * 100) / 100 : null;
      const openUnit = product?.barcode ? (open[product.barcode] ?? null) : null;
      prices.set(r.id, {
        unit: paidUnit ?? openUnit,
        source: paidUnit != null ? 'paye' : openUnit != null ? 'open-prices' : null,
        fallback,
        count,
      });
    }
    return { prices, basket: basketEstimate([...prices.values()]) };
  }, [rows, matches, open]);
}
