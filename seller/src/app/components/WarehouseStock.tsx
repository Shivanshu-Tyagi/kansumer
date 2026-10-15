import { Input } from './ui/input';

export interface Warehouse { locationId: string; name: string; isDefault?: boolean }
export interface StockItem { key: string; label: string }
/** `${item key}|${locationId}` → the units typed in that cell */
export type StockCells = Record<string, string>;

export const cellKey = (itemKey: string, locationId: string) => `${itemKey}|${locationId}`;

/** Active warehouses of the seller, default first. */
export const activeWarehouses = (profile: any): Warehouse[] =>
  ((profile?.pickupLocations || []) as any[])
    .filter((l) => l.isActive !== false)
    .sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault));

export const cellsFromRows = (items: StockItem[], rows: any[], skuOf: (itemKey: string) => string | null): StockCells => {
  const cells: StockCells = {};
  for (const item of items) {
    const sku = skuOf(item.key);
    for (const r of rows || []) if ((r.variantSku || null) === sku) cells[cellKey(item.key, r.locationId)] = String(r.stock);
  }
  return cells;
};

/** Typed cells → rows for the API. Blank cells are left out; returns an error message if any is not a whole number ≥ 0. */
export const rowsFromCells = (items: StockItem[], warehouses: Warehouse[], cells: StockCells, skuOf: (itemKey: string) => string | null) => {
  const rows: { locationId: string; variantSku: string | null; stock: number }[] = [];
  for (const item of items) {
    for (const w of warehouses) {
      const raw = (cells[cellKey(item.key, w.locationId)] ?? '').trim();
      if (raw === '') continue;
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 0) return { error: `Stock for ${item.label || 'this product'} at ${w.name} must be a whole number (0 if none)` };
      rows.push({ locationId: w.locationId, variantSku: skuOf(item.key), stock: n });
    }
  }
  return { rows };
};

export const totalFor = (itemKey: string, warehouses: Warehouse[], cells: StockCells) =>
  warehouses.reduce((sum, w) => sum + (parseInt(cells[cellKey(itemKey, w.locationId)] || '0', 10) || 0), 0);

interface Props {
  warehouses: Warehouse[];
  items: StockItem[];
  cells: StockCells;
  onChange: (cells: StockCells) => void;
  /** Mark which input to describe for screen readers, e.g. product title */
  describe?: string;
  invalid?: boolean;
  /** The caller already shows a total */
  hideTotal?: boolean;
}

/** Units per warehouse. One row per product (or per variant); one column per warehouse. */
export function WarehouseStock({ warehouses, items, cells, onChange, describe = 'Stock', invalid, hideTotal }: Props) {
  const set = (k: string, v: string) => onChange({ ...cells, [k]: v.replace(/\D/g, '').slice(0, 7) });
  const single = items.length === 1 && !items[0].label;

  if (single) {
    const item = items[0];
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {warehouses.map((w) => (
            <label key={w.locationId} className="space-y-1.5 block">
              <span className="text-sm font-medium">{w.name}{w.isDefault && <span className="ml-1.5 text-xs font-normal text-muted-foreground">default</span>}</span>
              <Input
                inputMode="numeric"
                value={cells[cellKey(item.key, w.locationId)] ?? ''}
                onChange={(e) => set(cellKey(item.key, w.locationId), e.target.value)}
                placeholder="0"
                aria-label={`${describe} at ${w.name}`}
                aria-invalid={invalid}
              />
            </label>
          ))}
        </div>
        {!hideTotal && <p className="text-xs text-muted-foreground">Total in stock: <span className="font-medium text-foreground tabular-nums">{totalFor(item.key, warehouses, cells)}</span></p>}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-secondary/40 text-left text-xs text-muted-foreground">
            <th className="px-3 py-2 font-medium">Option</th>
            {warehouses.map((w) => <th key={w.locationId} className="px-3 py-2 font-medium min-w-28">{w.name}</th>)}
            <th className="px-3 py-2 font-medium text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.key} className="border-b last:border-b-0">
              <td className="px-3 py-2 font-medium whitespace-nowrap">{item.label}</td>
              {warehouses.map((w) => (
                <td key={w.locationId} className="px-3 py-1.5">
                  <Input
                    inputMode="numeric"
                    className="h-9"
                    value={cells[cellKey(item.key, w.locationId)] ?? ''}
                    onChange={(e) => set(cellKey(item.key, w.locationId), e.target.value)}
                    placeholder="0"
                    aria-label={`${item.label} stock at ${w.name}`}
                    aria-invalid={invalid}
                  />
                </td>
              ))}
              <td className="px-3 py-2 text-right tabular-nums font-medium">{totalFor(item.key, warehouses, cells)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
