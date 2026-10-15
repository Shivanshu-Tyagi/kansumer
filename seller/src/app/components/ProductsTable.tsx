import { ArrowDown, ArrowUp, Edit, MoreVertical, Package, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu';
import { getImageUrl } from '../utils/imageHelper';

export type SortColumn = 'name' | 'price' | 'stock' | 'status';

interface Props {
  products: any[];
  /** First load only — row-shaped skeletons. Refetches keep the rows and just dim them. */
  firstLoad: boolean;
  refreshing: boolean;
  /** Name the brand under each product, for sellers who run more than one */
  showBrand?: boolean;
  /** Status is only worth a column on the "All" tab — on "Live" every row would say Live */
  showStatus: boolean;
  sortState: (col: SortColumn) => 'asc' | 'desc' | null;
  onSort: (col: SortColumn) => void;
  onEdit: (p: any) => void;
  onOpenReturns: () => void;
  onToggleActive: (p: any) => void;
  onDelete: (p: any) => void;
}

// Colour is reserved for things that need the seller's attention. Healthy = plain text.
const STATUS: Record<string, { label: string; dot: string; text: string }> = {
  approved: { label: 'Live', dot: 'bg-[var(--success)]', text: 'text-foreground' },
  paused: { label: 'Paused', dot: 'bg-muted-foreground/50', text: 'text-muted-foreground' },
  pending: { label: 'Awaiting approval', dot: 'bg-[var(--warning)]', text: 'text-[var(--warning)]' },
  rejected: { label: 'Rejected', dot: 'bg-[var(--destructive)]', text: 'text-[var(--destructive)]' },
  blocked: { label: 'Blocked', dot: 'bg-[var(--destructive)]', text: 'text-[var(--destructive)]' },
};

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

function Thumb({ p }: { p: any }) {
  return (
    <div className="h-10 w-10 shrink-0 rounded-md border bg-secondary overflow-hidden flex items-center justify-center text-muted-foreground">
      {p.images?.[0] ? <img src={getImageUrl(p.images[0])} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Package className="h-4 w-4" />}
    </div>
  );
}

const Price = ({ p }: { p: any }) => (
  <span className="tabular-nums">
    {p.variants?.length > 0 && <span className="text-xs text-muted-foreground mr-1">From</span>}
    {inr(p.price)}
  </span>
);

const Stock = ({ p }: { p: any }) => {
  const out = p.stock <= 0;
  const low = !out && p.stock <= (p.lowStockThreshold ?? 10);
  return (
    <span className={`tabular-nums ${out ? 'text-[var(--destructive)]' : low ? 'text-[var(--warning)]' : ''}`}>
      {out ? 'Out of stock' : low ? `${p.stock} · low` : `${p.stock} in stock`}
    </span>
  );
};

function Status({ p }: { p: any }) {
  const key = p.status === 'approved' && !p.isActive ? 'paused' : p.status;
  const s = STATUS[key] || STATUS.blocked;
  return (
    <span className={`inline-flex items-center gap-2 text-sm ${s.text}`}>
      <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}

/** The second line under the name: SKU, plus anything the seller should know about this product. */
function SubLine({ p, onOpenReturns, showBrand }: { p: any; onOpenReturns: () => void; showBrand?: boolean }) {
  const r = p.returnStats;
  const reason = (p.status === 'rejected' || p.status === 'blocked') && p.rejectionReason;
  return (
    <p className="text-xs text-muted-foreground truncate max-w-[420px]">
      <span className="font-mono">{p.sku}</span>
      {showBrand && p.brand?.name && <span> · {p.brand.name}</span>}
      {p.returnWindowDays != null && <span> · {p.returnWindowDays === 0 ? 'No returns' : `${p.returnWindowDays}d returns`}</span>}
      {p.dispatchTimeDays != null && <span> · ships in {p.dispatchTimeDays === 0 ? '0d' : `${p.dispatchTimeDays}d`}</span>}
      {reason && <span className="text-[var(--destructive)]"> · {p.rejectionReason}</span>}
      {r?.returns > 0 && (
        <>
          {' · '}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOpenReturns(); }}
            className={`text-xs hover:underline ${r.open > 0 ? 'text-[var(--warning)] font-medium' : ''}`}
            title={`${r.returns} return${r.returns === 1 ? '' : 's'}${r.unitsSold > 0 ? ` · ${r.rate}% of units sold` : ''}`}
          >
            {r.open > 0 ? `${r.open} return${r.open === 1 ? '' : 's'} open` : `${r.returns} return${r.returns === 1 ? '' : 's'}`}
          </button>
        </>
      )}
    </p>
  );
}

function RowMenu({ p, onEdit, onToggleActive, onDelete }: Pick<Props, 'onEdit' | 'onToggleActive' | 'onDelete'> & { p: any }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label={`Actions for ${p.title}`} onClick={(e) => e.stopPropagation()}>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      {/* stopPropagation: menu clicks bubble (React tree) to the clickable row otherwise */}
      <DropdownMenuContent align="end" className="w-56" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={() => onEdit(p)}>
          <Edit className="mr-2 h-4 w-4" />
          {p.status === 'rejected' ? 'Fix & resubmit' : 'Edit product'}
        </DropdownMenuItem>
        {p.status === 'approved' && (
          <DropdownMenuItem onClick={() => onToggleActive(p)}>
            {p.isActive ? <PauseCircle className="mr-2 h-4 w-4" /> : <PlayCircle className="mr-2 h-4 w-4" />}
            {p.isActive ? 'Pause listing' : 'Resume listing'}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onDelete(p)}>
          <Trash2 className="mr-2 h-4 w-4" />
          Delete product
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SortHeader({ col, label, align, state, onSort, className = '' }: { col: SortColumn; label: string; align?: 'right'; state: 'asc' | 'desc' | null; onSort: (c: SortColumn) => void; className?: string }) {
  return (
    <th className={`py-2.5 pr-6 font-medium ${align === 'right' ? 'text-right' : ''} ${className}`} aria-sort={state === 'asc' ? 'ascending' : state === 'desc' ? 'descending' : 'none'}>
      <button type="button" onClick={() => onSort(col)} className={`inline-flex items-center gap-1 text-xs font-medium hover:text-foreground ${state ? 'text-foreground' : ''}`}>
        {label}
        {state === 'asc' && <ArrowUp className="h-3 w-3" />}
        {state === 'desc' && <ArrowDown className="h-3 w-3" />}
      </button>
    </th>
  );
}

export function ProductsTable({ showBrand, products, firstLoad, refreshing, showStatus, sortState, onSort, onEdit, onOpenReturns, onToggleActive, onDelete }: Props) {
  const dim = `transition-opacity duration-200 ${refreshing ? 'opacity-60' : 'opacity-100'}`;
  const cols = showStatus ? 5 : 4;

  return (
    <>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground border-b">
              <SortHeader col="name" label="Product" state={sortState('name')} onSort={onSort} className="pl-5" />
              <SortHeader col="stock" label="Stock" align="right" state={sortState('stock')} onSort={onSort} className="w-36" />
              <SortHeader col="price" label="Price" align="right" state={sortState('price')} onSort={onSort} className="w-32" />
              {showStatus && <SortHeader col="status" label="Status" state={sortState('status')} onSort={onSort} className="w-44" />}
              <th className="py-2.5 pr-3 w-12" />
            </tr>
          </thead>
          <tbody className={dim}>
            {firstLoad &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} className="border-b h-14">
                  <td colSpan={cols} className="px-5">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 rounded-md shrink-0" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-3.5 w-1/3" />
                        <Skeleton className="h-3 w-1/6" />
                      </div>
                      <Skeleton className="h-3.5 w-20" />
                    </div>
                  </td>
                </tr>
              ))}

            {products.map((p) => (
              <tr key={p._id} onClick={() => onEdit(p)} className="border-b last:border-b-0 h-14 cursor-pointer hover:bg-secondary/40 transition-colors">
                <td className="pl-5 py-2 pr-6">
                  <div className="flex items-center gap-3 min-w-0">
                    <Thumb p={p} />
                    <div className="min-w-0">
                      <p className="font-medium truncate max-w-[420px]">{p.title}</p>
                      <SubLine p={p} onOpenReturns={onOpenReturns} showBrand={showBrand} />
                    </div>
                  </div>
                </td>
                <td className="py-2 pr-6 text-right"><Stock p={p} /></td>
                <td className="py-2 pr-6 text-right"><Price p={p} /></td>
                {showStatus && <td className="py-2 pr-6"><Status p={p} /></td>}
                <td className="py-2 pr-3 text-right" onClick={(e) => e.stopPropagation()}>
                  <RowMenu p={p} onEdit={onEdit} onToggleActive={onToggleActive} onDelete={onDelete} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: one simple line-up per product */}
      <div className={`md:hidden divide-y ${dim}`}>
        {firstLoad &&
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-4">
              <Skeleton className="h-10 w-10 rounded-md shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        {products.map((p) => (
          <div key={p._id} className="flex items-center gap-3 px-4 py-3" onClick={() => onEdit(p)}>
            <Thumb p={p} />
            <div className="min-w-0 flex-1">
              <p className="font-medium truncate">{p.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                <Price p={p} /> · <Stock p={p} />
              </p>
              {showStatus && <div className="mt-1"><Status p={p} /></div>}
            </div>
            <span onClick={(e) => e.stopPropagation()}>
              <RowMenu p={p} onEdit={onEdit} onToggleActive={onToggleActive} onDelete={onDelete} />
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
