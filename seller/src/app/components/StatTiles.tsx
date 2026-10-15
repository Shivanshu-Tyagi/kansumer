import type { LucideIcon } from 'lucide-react';
import { Skeleton } from './ui/skeleton';

export type StatTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface StatTile {
  label: string;
  /** undefined while the first fetch is in flight → skeleton */
  value?: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: StatTone;
  /** Makes the tile a filter shortcut */
  onClick?: () => void;
  active?: boolean;
}

const COLS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
};

const TONE: Record<StatTone, string> = {
  neutral: 'bg-secondary text-foreground',
  info: 'bg-[var(--info)]/10 text-[var(--info)]',
  success: 'bg-[var(--success)]/10 text-[var(--success)]',
  warning: 'bg-[var(--warning)]/10 text-[var(--warning)]',
  danger: 'bg-[var(--destructive)]/10 text-[var(--destructive)]',
};
const RING = 'ring-[var(--accent)]';

export function StatTiles({ tiles }: { tiles: StatTile[] }) {
  return (
    <div className={`grid gap-3 ${COLS[tiles.length] || COLS[4]}`}>
      {tiles.map((t) => {
        const Icon = t.icon;
        const content = (
          <>
            <div className="flex items-center justify-between">
              <span className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${TONE[t.tone || 'neutral']}`}>
                <Icon className="h-[18px] w-[18px]" />
              </span>
            </div>
            <div className="mt-3 text-2xl font-semibold tabular-nums leading-none min-h-[1.5rem]">
              {t.value === undefined ? <Skeleton className="h-6 w-12" /> : t.value}
            </div>
            <div className="mt-1.5 text-sm font-medium">{t.label}</div>
            <div className={`text-xs text-muted-foreground min-h-4 ${tiles.length === 3 ? 'hidden sm:block' : ''}`}>{t.hint || '\u00a0'}</div>
          </>
        );
        const base = `text-left rounded-xl border bg-card transition-all ${tiles.length === 3 ? 'p-3 sm:p-4' : 'p-4'}`;
        return t.onClick ? (
          <button
            key={t.label}
            type="button"
            onClick={t.onClick}
            aria-pressed={t.active}
            className={`${base} hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 ${RING} ${t.active ? `ring-2 ${RING} shadow-sm` : ''}`}
          >
            {content}
          </button>
        ) : (
          <div key={t.label} className={base}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
