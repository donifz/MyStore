'use client';
import { useEffect, useMemo, useState } from 'react';
import { useCart, type Receipt } from '../components/CartProvider';

export type BuyerOrder = Receipt & {
  createdAt?: string;
  lines?: {
    variantId: string;
    name: string;
    quantity: number;
    unitPriceMinor: number;
  }[];
};

/**
 * Orders of the signed-in buyer merged with those kept in this browser.
 * Orders placed here before signing in are attached to the account.
 */
export function useBuyerOrders() {
  const c = useCart();
  const [account, setAccount] = useState<BuyerOrder[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!c.ready) return;
    let live = true;
    async function load() {
      const me = await fetch('/api/buyer/me', { cache: 'no-store' });
      if (!me.ok) return;
      const { csrfToken } = await me.json();
      if (live) setSignedIn(true);
      const checkoutKeys = c.state.receipts
        .flatMap((r) => (r.checkoutKey ? [r.checkoutKey] : []))
        .slice(-50);
      if (checkoutKeys.length)
        await fetch('/api/buyer/orders/claim', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-csrf-token': csrfToken,
          },
          body: JSON.stringify({ checkoutKeys }),
        });
      const response = await fetch('/api/buyer/orders', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      if (live && Array.isArray(data.items)) setAccount(data.items);
    }
    load()
      .catch(() => {
        /* Orders kept in this browser stay visible. */
      })
      .finally(() => {
        if (live) setLoaded(true);
      });
    return () => {
      live = false;
    };
    // Receipts are claimed once per visit; a new order is attached on creation.
  }, [c.ready]);

  const orders = useMemo<BuyerOrder[]>(() => {
    const known = new Set(account.map((o) => o.id));
    const local = c.state.receipts.filter((r) => !known.has(r.id)).reverse();
    return [...local, ...account];
  }, [account, c.state.receipts]);

  return { orders, signedIn, ready: c.ready && (loaded || orders.length > 0) };
}
