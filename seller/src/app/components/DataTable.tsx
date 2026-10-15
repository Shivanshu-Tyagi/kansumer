import React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Skeleton } from './ui/skeleton';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { SortHead, useSort } from './SortHeader';

interface Column<T> {
  key: string;
  label: string;
  /** Headers sort by the cell's raw value unless a column opts out or supplies its own comparison value */
  sortable?: boolean;
  sortValue?: (row: any) => number | string;
  render?: (value: any, row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  loading?: boolean;
  onRowClick?: (row: T) => void;
  // Opt-in row selection (checkboxes) — every existing caller is unaffected
  // unless it passes `selectable`. `getRowId` defaults to `row._id`, which
  // covers every real row shape (orders, returns, complaints, products) this
  // table is used for.
  selectable?: boolean;
  selectedIds?: Set<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  getRowId?: (row: T) => string;
  // Only rows this returns true for get a selectable checkbox at all — lets
  // a caller restrict bulk actions to rows actually eligible for them
  // (e.g. only 'pending' orders can be bulk-accepted).
  isRowSelectable?: (row: T) => boolean;
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  loading = false,
  onRowClick,
  selectable = false,
  selectedIds,
  onSelectionChange,
  getRowId = (row: T) => row._id,
  isRowSelectable = () => true,
}: DataTableProps<T>) {
  const [currentPage, setCurrentPage] = React.useState(1);
  const itemsPerPage = 10;

  // Sorting happens before paging, so it orders the whole list, not just the visible page
  const accessors = Object.fromEntries(
    columns.filter((c) => c.sortable !== false).map((c) => [c.key, c.sortValue || ((row: any) => {
      const v = row[c.key];
      if (typeof v === 'number') return v;
      const asDate = typeof v === 'string' && /\d{4}|\d{1,2}[/-]\d{1,2}/.test(v) ? Date.parse(v) : NaN;
      return Number.isNaN(asDate) ? String(v ?? '') : asDate;
    })]),
  );
  const { rows: sortedData, sort, toggle } = useSort(data, accessors);
  const totalPages = Math.ceil(sortedData.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentData = sortedData.slice(startIndex, endIndex);

  if (loading) {
    return (
      <div className="divide-y" aria-busy="true" aria-label="Loading">
        {Array.from({ length: 6 }).map((_, row) => (
          <div key={row} className="flex items-center gap-6 px-4 py-4">
            {columns.map((c, i) => (
              <Skeleton key={c.key} className={`h-4 ${i === 0 ? 'w-1/4' : 'flex-1'}`} />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <Inbox className="h-8 w-8 mb-3 text-border" />
        <p className="text-sm">No data available</p>
      </div>
    );
  }

  const selectableRowsOnPage = currentData.filter(isRowSelectable);
  const selectableIdsOnPage = selectableRowsOnPage.map(getRowId);
  const allOnPageSelected = selectableIdsOnPage.length > 0 && selectableIdsOnPage.every((id) => selectedIds?.has(id));

  const toggleRow = (id: string, checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedIds);
    if (checked) next.add(id);
    else next.delete(id);
    onSelectionChange(next);
  };

  const toggleAllOnPage = (checked: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedIds);
    selectableIdsOnPage.forEach((id) => (checked ? next.add(id) : next.delete(id)));
    onSelectionChange(next);
  };

  return (
    <div>
      <div className="rounded-md border border-border overflow-hidden">
        <Table>
          <TableHeader className="bg-secondary/60">
            <TableRow className="hover:bg-transparent">
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allOnPageSelected}
                    onCheckedChange={(checked) => toggleAllOnPage(!!checked)}
                    aria-label="Select all rows on this page"
                  />
                </TableHead>
              )}
              {columns.map((column) =>
                column.sortable === false ? (
                  <TableHead key={column.key} className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {column.label}
                  </TableHead>
                ) : (
                  <SortHead key={column.key} label={column.label} sortKey={column.key} sort={sort} onSort={(k) => { setCurrentPage(1); toggle(k); }} className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground" />
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {currentData.map((row, index) => {
              const rowId = getRowId(row);
              const rowSelectable = isRowSelectable(row);
              return (
              <TableRow
                key={index}
                className={onRowClick ? 'cursor-pointer' : ''}
                onClick={() => onRowClick?.(row)}
              >
                {selectable && (
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {rowSelectable && (
                      <Checkbox
                        checked={!!selectedIds?.has(rowId)}
                        onCheckedChange={(checked) => toggleRow(rowId, !!checked)}
                        aria-label="Select row"
                      />
                    )}
                  </TableCell>
                )}
                {columns.map((column) => (
                  <TableCell key={column.key}>
                    {column.render
                      ? column.render(row[column.key], row)
                      : row[column.key]}
                  </TableCell>
                ))}
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-1 py-4">
          <div className="text-sm text-muted-foreground">
            Showing {startIndex + 1} to {Math.min(endIndex, data.length)} of{' '}
            {data.length} results
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <div className="text-sm font-mono text-muted-foreground">
              {currentPage} / {totalPages}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
