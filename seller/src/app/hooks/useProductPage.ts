import { useCallback, useEffect, useRef, useState } from 'react';
import { productAPI } from '../services/endpoints';

export interface ProductPage {
  products: any[];
  pagination: { total: number; page: number; pages: number; limit: number };
}

export interface ModerationCounts {
  pending: number;
  approved: number;
  rejected: number;
  blocked: number;
  total: number;
}

/** Debounces a fast-changing value (search box) so we fetch once typing pauses. */
export function useDebounced<T>(value: T, ms = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * Fetches one page of products WITHOUT ever blanking the list: the previous
 * page stays on screen (`data` is never reset) while `fetching` is true, and
 * a response that arrives after a newer request was started is dropped, so a
 * slow earlier query can't overwrite a faster later one (a classic source of
 * lists that "flash" back to old results).
 */
export function useProductPage(params: Record<string, any>) {
  const [data, setData] = useState<ProductPage | null>(null);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const key = JSON.stringify(params);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setFetching(true);
    try {
      const res = await productAPI.getAll(JSON.parse(key));
      if (id !== latest.current) return;
      const body = res.data;
      setData({
        products: body.products || (Array.isArray(body) ? body : []),
        pagination: body.pagination || { total: (body.products || []).length, page: 1, pages: 1, limit: 20 },
      });
      setError(null);
    } catch (e: any) {
      if (id !== latest.current) return;
      setError(e?.response?.data?.message || 'Failed to load products');
    } finally {
      if (id === latest.current) setFetching(false);
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, fetching, error, reload: load };
}

/** Per-status product counts; keeps the last known numbers while refreshing. */
export function useModerationCounts() {
  const [counts, setCounts] = useState<ModerationCounts | null>(null);
  const reload = useCallback(async () => {
    try {
      const res = await productAPI.moderationCounts();
      setCounts(res.data.data);
    } catch {
      /* counts are decoration — the list itself reports errors */
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { counts, reload };
}
