import React from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';

export interface ListColumn<T> {
  key: string;
  label: string;
  align?: 'right';
  className?: string;
  render: (row: T) => React.ReactNode;
  /** Makes the header clickable. Return a number/string to compare. */
  sortValue?: (row: T) => number | string;
  /** Direction of the first click (default asc). A 2nd click reverses, a 3rd restores the original order. */
  firstDir?: 'asc' | 'desc';
}

interface Props<T> {
  rows: T[];
  columns: ListColumn<T>[];
  rowKey: (row: T) => string;
  /** Card shown instead of a table row below the md breakpoint */
  mobileCard: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  empty: React.ReactNode;
  pageSize?: number;
}

/**
 * Client-side list for screens whose API already returns everything (returns,
 * complaints). Same look and behaviour as the server-paged Orders/Products
 * tables: quiet header with sort arrows only on the sorted column, 56px rows,
 * skeleton on first load, cards on phones.
 */
export function SimpleDataList<T>({ rows, columns, rowKey, mobileCard, onRowClick, loading, empty, pageSize = 20 }: Props<T>) {
  const [sort, setSort] = React.useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = React.useState(1);

  const sorted = React.useMemo(() => {
    const col = columns.find((c) => c.key === sort?.key);
    if (!sort || !col?.sortValue) return rows;
    const val = col.sortValue;
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sign;
    });
    // columns are recreated each render by the caller; the sort key is what matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages);
  const slice = sorted.slice((current - 1) * pageSize, current * pageSize);
  const from = sorted.length ? (current - 1) * pageSize + 1 : 0;
  const to = Math.min(current * pageSize, sorted.length);

  const toggle = (col: ListColumn<T>) => {
    const first = col.firstDir || 'asc';
    setPage(1);
    setSort((cur) => {
      if (!cur || cur.key !== col.key) return { key: col.key, dir: first };
      if (cur.dir === first) return { key: col.key, dir: first === 'asc' ? 'desc' : 'asc' };
      return null;
    });
  };

  const firstLoad = !!loading && rows.length === 0;

  return (
    <div>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground border-b">
              {columns.map((c, i) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    className={`py-2.5 pr-6 font-medium ${i === 0 ? 'pl-5' : ''} ${c.align === 'right' ? 'text-right' : ''} ${c.className || ''}`}
                    aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    {c.sortValue ? (
                      <button type="button" onClick={() => toggle(c)} className={`inline-flex items-center gap-1 text-xs font-medium hover:text-foreground ${active ? 'text-foreground' : ''}`}>
                        {c.label}
                        {active && (sort!.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {firstLoad &&
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b h-14">
                  <td colSpan={columns.length} className="px-5">
                    <div className="flex items-center gap-4">
                      <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-1/4" /><Skeleton className="h-3 w-1/6" /></div>
                      <Skeleton className="h-3.5 w-24" />
                      <Skeleton className="h-3.5 w-16" />
                    </div>
                  </td>
                </tr>
              ))}
            {slice.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`border-b last:border-b-0 h-14 transition-colors ${onRowClick ? 'cursor-pointer hover:bg-secondary/40' : ''}`}
              >
                {columns.map((c, i) => (
                  <td key={c.key} className={`py-2 pr-6 ${i === 0 ? 'pl-5' : ''} ${c.align === 'right' ? 'text-right' : ''}`}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="md:hidden divide-y">
        {firstLoad && Array.from({ length: 4 }).map((_, i) => <div key={i} className="p-4 space-y-2"><Skeleton className="h-3.5 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>)}
        {slice.map((row) => (
          <div key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}>{mobileCard(row)}</div>
        ))}
      </div>

      {!firstLoad && sorted.length === 0 && empty}

      {sorted.length > pageSize && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t text-sm">
          <span className="text-muted-foreground tabular-nums">Showing {from}–{to} of {sorted.length}</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => setPage(current - 1)}><ChevronLeft className="h-4 w-4" />Prev</Button>
            <span className="text-muted-foreground tabular-nums px-1">{current} / {pages}</span>
            <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next<ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
