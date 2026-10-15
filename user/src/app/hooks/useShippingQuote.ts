import { useEffect, useState } from 'react';
import { cartAPI } from '../services/api';

export interface ShippingQuote { cost: number; freeAbove: number; amountToFree: number; sellerFree: boolean }

/** Delivery cost for the signed-in user's cart, decided by the server (sellers can offer their own free delivery). */
export function useShippingQuote(total: number, itemCount: number): ShippingQuote {
  // Until the server answers, show the platform rule so there is no flash of a wrong number
  const [quote, setQuote] = useState<ShippingQuote>({ cost: total > 499 ? 0 : 50, freeAbove: 499, amountToFree: Math.max(0, 500 - total), sellerFree: false });
  useEffect(() => {
    if (itemCount === 0) return;
    let live = true;
    cartAPI.shipping().then((r: any) => live && setQuote(r.data.data)).catch(() => {});
    return () => { live = false; };
  }, [total, itemCount]);
  return quote;
}
