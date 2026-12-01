import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { lastPaidPrice } from '@/db/inventoryRepo';
import { knownProductsQuery } from '@/db/productsRepo';
import type { ProductRow, ShoppingRow } from '@/db/schema';
import { getCategory } from '@/domain/categories';
import { ingredientsForProduct } from '@/domain/ingredientMatch';
import { normalizeText } from '@/domain/inventory';
import { basketEstimate, fallbackUnitPrice, pickPrice, shoppingCount, type BasketEstimate, type PriceCandidate, type ShoppingPrice } from '@/domain/prices';
import { AVERAGE_PRICE } from '@/domain/stats';
import { cachedOpenPrice } from '@/services/openPrices';
import { categoryOf } from './StoreSheet';

export interface ShoppingPriceDetail extends ShoppingPrice {
  /** Produits qui correspondent à l'article, avec leur prix (pour « d'où vient ce prix ? »). */
  candidates: PriceCandidate[];
  /** Ceux qui ont servi au calcul. */
  basis: PriceCandidate[];
}

/** Produits connus qui correspondent à un article : celui qui est lié, même nom, ou même ingrédient. */
function matchingProducts(row: ShoppingRow, products: ProductRow[]): ProductRow[] {
  const key = normalizeText(row.name);
  return products.filter(
    (p) =>
      p.id === row.productId ||
      normalizeText(p.name) === key ||
      (!!row.ingredientId && ingredientsForProduct(p.name).includes(row.ingredientId)),
  );
}

/**
 * Prix approximatif de chaque article à acheter et total du panier. Produit lié s'il y en a un ; sinon
 * prix du milieu des derniers prix payés pour les produits correspondants (plusieurs viandes hachées…),
 * à défaut des relevés Open Prices ; sinon moyenne de la catégorie (comptée dans le total seulement).
 */
export function useShoppingPrices(rows: ShoppingRow[]): { prices: Map<string, ShoppingPriceDetail>; basket: BasketEstimate } {
  const { data: products } = useLiveQuery(knownProductsQuery());
  const [open, setOpen] = useState<Record<string, number | null>>({});

  const matches = useMemo(() => new Map(rows.map((r) => [r.id, matchingProducts(r, products ?? [])] as const)), [rows, products]);

  // Relevés Open Prices des produits reconnus (en cache deux semaines).
  useEffect(() => {
    let alive = true;
    const codes = [...new Set([...matches.values()].flat().map((p) => p.barcode).filter((c): c is string => !!c && !(c in open)))];
    void Promise.all(codes.map(async (c) => [c, (await cachedOpenPrice(c).catch(() => null))?.amount ?? null] as const)).then((found) => {
      if (alive && found.length) setOpen((o) => ({ ...o, ...Object.fromEntries(found) }));
    });
    return () => {
      alive = false;
    };
  }, [matches]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    const prices = new Map<string, ShoppingPriceDetail>();
    for (const r of rows) {
      const list = matches.get(r.id) ?? [];
      const candidates: PriceCandidate[] = list.map((p) => {
        const paid = lastPaidPrice(p.id, p.name);
        // Prix payé ramené à un exemplaire quand on connaît la contenance.
        const packs = paid?.quantity && p.defaultQuantity ? Math.max(1, Math.round(paid.quantity / p.defaultQuantity)) : 1;
        const paidUnit = paid ? Math.round((paid.value / packs) * 100) / 100 : null;
        const openUnit = p.barcode ? (open[p.barcode] ?? null) : null;
        return {
          productId: p.id,
          name: p.name,
          price: paidUnit ?? openUnit,
          source: paidUnit != null ? 'paye' : openUnit != null ? 'open-prices' : null,
          at: paid?.at ?? null,
        };
      });
      // Aucun produit connu : un achat précédent du même nom (ticket, saisie) peut suffire.
      if (!list.length) {
        const paid = lastPaidPrice(null, r.name);
        if (paid) candidates.push({ productId: null, name: r.name, price: paid.value, source: 'paye', at: paid.at });
      }
      const picked = pickPrice(candidates, r.productId);
      const category = getCategory(list[0]?.category ?? categoryOf(r)).id;
      const count = shoppingCount(r.quantity, r.unit);
      prices.set(r.id, {
        unit: picked.unit,
        source: picked.source,
        // « 4 pommes » : 4 × une pomme, pas 4 × un sachet de fruits.
        fallback: fallbackUnitPrice(category, r.ingredientId, count, r.unit, AVERAGE_PRICE[category] ?? AVERAGE_PRICE.autre),
        count,
        candidates,
        basis: picked.basis,
      });
    }
    return { prices, basket: basketEstimate([...prices.values()]) };
  }, [rows, matches, open]);
}
