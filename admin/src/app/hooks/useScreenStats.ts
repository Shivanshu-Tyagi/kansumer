import { useEffect, useState } from 'react';
import api from '../services/api';

/**
 * Headline numbers for a screen's stat tiles (see backend screenStatsService).
 * Returns null until the first response; after that it keeps the last numbers
 * while refetching, so tiles update in place instead of blinking back to a
 * skeleton. Pass `refreshKey` (e.g. the list data) to refetch after the screen
 * changes something.
 */
export function useScreenStats<T = Record<string, number>>(scope: 'seller' | 'admin', screen: string, refreshKey?: unknown): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let cancelled = false;
    api
      .get(`/stats/${scope}/${screen}`)
      .then((res: any) => {
        if (!cancelled) setData(res.data.data);
      })
      .catch(() => {
        /* the tiles are a summary — a failed fetch just leaves them as they were */
      });
    return () => {
      cancelled = true;
    };
  }, [scope, screen, refreshKey]);
  return data;
}
