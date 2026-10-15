import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { TableHead } from './ui/table';

export type SortDir = 'asc' | 'desc';
export interface SortState { key: string; dir: SortDir }
type Accessor<T> = (row: T) => number | string | null | undefined;

const norm = (v: number | string | null | undefined) => (typeof v === 'string' ? v.toLowerCase() : v ?? '');

/**
 * Client-side sorting for tables that already hold every row.
 * A first click sorts ascending (or `firstDir`), the second reverses, the third restores the original order.
 */
export function useSort<T>(rows: T[], accessors: Record<string, Accessor<T>>, firstDir: Record<string, SortDir> = {}) {
  const [sort, setSort] = React.useState<SortState | null>(null);
  const sorted = React.useMemo(() => {
    const get = sort && accessors[sort.key];
    if (!sort || !get) return rows;
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = norm(get(a));
      const y = norm(get(b));
      return (x < y ? -1 : x > y ? 1 : 0) * sign;
    });
    // accessors are recreated every render by the caller; the sort key is what matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);
  const toggle = (key: string) =>
    setSort((cur) => {
      const first = firstDir[key] || 'asc';
      if (!cur || cur.key !== key) return { key, dir: first };
      if (cur.dir === first) return { key, dir: first === 'asc' ? 'desc' : 'asc' };
      return null;
    });
  return { rows: sorted, sort, toggle };
}

interface HeadProps {
  label: React.ReactNode;
  sortKey: string;
  sort: SortState | null;
  onSort: (key: string) => void;
  align?: 'right' | 'center';
  className?: string;
  /** Plain <th> for hand-written tables; the default wraps the shared TableHead */
  plain?: boolean;
}

/** A header cell you can click to sort. Only the sorted column shows an arrow. */
export function SortHead({ label, sortKey, sort, onSort, align, className = '', plain }: HeadProps) {
  const active = sort?.key === sortKey;
  const justify = align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : '';
  const button = (
    <button type="button" onClick={() => onSort(sortKey)} className={`inline-flex items-center gap-1 hover:text-foreground ${justify} ${active ? 'text-foreground' : ''}`}>
      {label}
      {active && (sort!.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
    </button>
  );
  const aria = active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const text = align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : '';
  if (plain) {
    return <th className={`${text} ${className}`} aria-sort={aria}>{button}</th>;
  }
  return <TableHead className={`${text} ${className}`} aria-sort={aria}>{button}</TableHead>;
}
