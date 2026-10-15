import { Plus, X } from 'lucide-react';
import { Input } from './ui/input';
import { Button } from './ui/button';

/**
 * Seller-side editor for product variants (size / colour ...). A seller lists
 * up to 3 options with their values ("S, M, L"); one sellable row per
 * combination is generated, each with its own SKU, price and stock. Existing
 * rows keep their `_id` (matched by their option values) so customers' carts
 * and past orders stay valid when the seller edits a product.
 */

export type OptionDraft = { name: string; values: string };
export type VariantRow = {
  _id?: string;
  key: string;
  optionValues: Record<string, string>;
  sku: string;
  price: string;
  stock: string;
};
export interface VariantsState {
  enabled: boolean;
  options: OptionDraft[];
  rows: VariantRow[];
}

export const emptyVariants: VariantsState = { enabled: false, options: [], rows: [] };

export const parseValues = (text: string): string[] =>
  [...new Set(text.split(',').map((v) => v.trim()).filter(Boolean))];

const combinations = (options: { name: string; values: string[] }[]): Record<string, string>[] =>
  options.reduce<Record<string, string>[]>(
    (acc, option) => acc.flatMap((combo) => option.values.map((value) => ({ ...combo, [option.name]: value }))),
    [{}],
  );

const keyOf = (optionValues: Record<string, string>, names: string[]) => names.map((n) => optionValues[n]).join('||');

/** Rebuilds the row list for the current options, keeping whatever the seller already typed for combinations that still exist. */
export const syncRows = (options: OptionDraft[], rows: VariantRow[], defaultPrice: string): VariantRow[] => {
  const usable = options
    .map((o) => ({ name: o.name.trim(), values: parseValues(o.values) }))
    .filter((o) => o.name && o.values.length);
  if (!usable.length) return [];
  const names = usable.map((o) => o.name);
  const existing = new Map(rows.map((r) => [r.key, r]));
  return combinations(usable).map((optionValues) => {
    const key = keyOf(optionValues, names);
    const previous = existing.get(key);
    return previous
      ? { ...previous, optionValues }
      : { key, optionValues, sku: '', price: defaultPrice, stock: '0' };
  });
};

export const variantsFromProduct = (product: any): VariantsState => {
  if (!product?.variants?.length) return emptyVariants;
  const options: OptionDraft[] = (product.options || []).map((o: any) => ({ name: o.name, values: o.values.join(', ') }));
  const names = options.map((o) => o.name);
  const rows: VariantRow[] = product.variants.map((v: any) => ({
    _id: v._id,
    key: keyOf(v.optionValues, names),
    optionValues: v.optionValues,
    sku: v.sku,
    price: String(v.price),
    stock: String(v.stock),
  }));
  return { enabled: true, options, rows };
};

export const variantLabel = (row: VariantRow) => Object.values(row.optionValues).join(' / ');

/** Turns the editor state into the API payload, or a human-readable problem. */
export const buildVariantPayload = (
  state: VariantsState,
  baseSku: string,
): { options: any[]; variants: any[] } | { error: string } => {
  const options = state.options
    .map((o) => ({ name: o.name.trim(), values: parseValues(o.values) }))
    .filter((o) => o.name || o.values.length);
  if (!options.length) return { error: 'Add at least one option (for example Size) with its values' };
  if (options.some((o) => !o.name || !o.values.length)) return { error: 'Every option needs a name and at least one value' };
  if (new Set(options.map((o) => o.name.toLowerCase())).size !== options.length) return { error: 'Option names must be different' };
  if (!state.rows.length) return { error: 'No variants to save yet' };

  const seenSkus = new Set<string>();
  const variants: any[] = [];
  for (const row of state.rows) {
    const label = variantLabel(row);
    const price = parseFloat(row.price);
    const stock = parseInt(row.stock, 10);
    if (Number.isNaN(price) || price < 0) return { error: `Enter a price for ${label}` };
    if (Number.isNaN(stock) || stock < 0) return { error: `Enter the stock for ${label} (0 if none)` };
    const sku = (row.sku.trim() || `${baseSku}-${Object.values(row.optionValues).join('-')}`)
      .toUpperCase()
      .replace(/[^A-Z0-9_-]+/g, '-');
    if (seenSkus.has(sku)) return { error: `Two variants share the SKU ${sku} — make them different` };
    seenSkus.add(sku);
    variants.push({ ...(row._id ? { _id: row._id } : {}), sku, optionValues: row.optionValues, price, stock });
  }
  return { options, variants };
};

interface Props {
  state: VariantsState;
  onChange: (next: VariantsState) => void;
  defaultPrice: string;
  /** Stock is entered per warehouse elsewhere, so this table leaves the stock column out */
  hideStock?: boolean;
}

export function VariantsEditor({ state, onChange, defaultPrice, hideStock }: Props) {
  const update = (options: OptionDraft[]) =>
    onChange({ ...state, options, rows: syncRows(options, state.rows, defaultPrice) });

  const updateRow = (key: string, patch: Partial<VariantRow>) =>
    onChange({ ...state, rows: state.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) });

  return (
    <section className="rounded-xl border bg-card">
      <div className="px-5 py-4 border-b">
        <h2 className="font-semibold">Options</h2>
        <p className="text-sm text-muted-foreground mt-0.5">For products that come in sizes, colours or other choices.</p>
      </div>
      <div className="space-y-5 p-5">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={state.enabled}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? { enabled: true, options: state.options.length ? state.options : [{ name: 'Size', values: '' }], rows: state.rows }
                  : { ...state, enabled: false },
              )
            }
            className="mt-1 h-4 w-4 accent-[var(--accent)]"
          />
          <span>
            <span className="block text-sm font-medium">This product comes in different options</span>
            <span className="block text-xs text-muted-foreground">
              Each option combination is sold and stocked separately, with its own price and SKU.
            </span>
          </span>
        </label>

        {state.enabled && (
          <>
            <div className="space-y-3">
              {state.options.map((option, i) => (
                <div key={i} className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr_auto]">
                  <Input
                    aria-label={`Option ${i + 1} name`}
                    placeholder="Option name, e.g. Size"
                    maxLength={30}
                    value={option.name}
                    onChange={(e) => update(state.options.map((o, j) => (j === i ? { ...o, name: e.target.value } : o)))}
                  />
                  <Input
                    aria-label={`Option ${i + 1} values`}
                    placeholder="Values, separated by commas — S, M, L"
                    value={option.values}
                    onChange={(e) => update(state.options.map((o, j) => (j === i ? { ...o, values: e.target.value } : o)))}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove option ${i + 1}`}
                    disabled={state.options.length === 1}
                    onClick={() => update(state.options.filter((_, j) => j !== i))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {state.options.length < 3 && (
                <Button type="button" variant="outline" size="sm" onClick={() => update([...state.options, { name: '', values: '' }])}>
                  <Plus className="mr-1.5 h-4 w-4" /> Add another option
                </Button>
              )}
            </div>

            {state.rows.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-secondary/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Variant</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Price (₹)</th>
                      {!hideStock && <th className="px-3 py-2">Stock</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {state.rows.map((row) => (
                      <tr key={row.key} className="border-t border-border">
                        <td className="px-3 py-2 font-medium">{variantLabel(row)}</td>
                        <td className="px-3 py-2">
                          <Input
                            aria-label={`SKU for ${variantLabel(row)}`}
                            className="h-9 min-w-[130px] font-mono text-xs"
                            placeholder="auto"
                            value={row.sku}
                            onChange={(e) => updateRow(row.key, { sku: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            aria-label={`Price for ${variantLabel(row)}`}
                            className="h-9 w-28"
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.price}
                            onChange={(e) => updateRow(row.key, { price: e.target.value })}
                          />
                        </td>
                        {!hideStock && <td className="px-3 py-2">
                          <Input
                            aria-label={`Stock for ${variantLabel(row)}`}
                            className="h-9 w-24"
                            type="number"
                            min="0"
                            value={row.stock}
                            onChange={(e) => updateRow(row.key, { stock: e.target.value })}
                          />
                        </td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Add an option name and its values to generate the variants.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
