import { useCallback, useEffect, useRef, useState } from 'react';
import { orderAPI } from '../services/endpoints';

export interface OrderPage {
  orders: any[];
  pagination: { total: number; page: number; pages: number; limit: number };
}

/**
 * One page of the seller's orders. Same contract as useProductPage: the
 * previous page stays on screen while the next loads (so nothing blinks), and
 * a response that arrives after a newer request was started is dropped.
 */
export function useOrderPage(params: Record<string, any>) {
  const [data, setData] = useState<OrderPage | null>(null);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const key = JSON.stringify(params);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setFetching(true);
    try {
      const res = await orderAPI.getAll(JSON.parse(key));
      if (id !== latest.current) return;
      const body = res.data;
      setData({
        orders: body.sellerOrders || [],
        pagination: body.pagination || { total: (body.sellerOrders || []).length, page: 1, pages: 1, limit: 20 },
      });
      setError(null);
    } catch (e: any) {
      if (id !== latest.current) return;
      setError(e?.response?.data?.message || 'Failed to load orders');
    } finally {
      if (id === latest.current) setFetching(false);
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, fetching, error, reload: load };
}
