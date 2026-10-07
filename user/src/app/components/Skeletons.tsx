import { Skeleton } from './ui/skeleton';

export const ProductCardSkeleton = () => (
  <div>
    <Skeleton className="aspect-[4/5] w-full rounded-xl" />
    <div className="pt-3 space-y-2">
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-1/4" />
    </div>
  </div>
);

export const ProductGridSkeleton = ({ count = 6, className }: { count?: number; className?: string }) => (
  <div className={className || 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8 lg:gap-x-6'}>
    {Array.from({ length: count }).map((_, i) => (
      <ProductCardSkeleton key={i} />
    ))}
  </div>
);

export const BrandCardSkeleton = () => (
  <div className="bg-white rounded-xl border border-[var(--border)] p-6 flex items-center gap-4">
    <Skeleton className="h-16 w-16 rounded-2xl shrink-0" />
    <div className="min-w-0 flex-1 space-y-2">
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="h-3 w-full" />
    </div>
  </div>
);

export const BrandGridSkeleton = ({ count = 6 }: { count?: number }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
    {Array.from({ length: count }).map((_, i) => (
      <BrandCardSkeleton key={i} />
    ))}
  </div>
);

export const OrderCardSkeleton = () => (
  <div className="bg-white rounded-2xl border border-[var(--border)] p-8 md:p-10">
    <div className="flex items-center justify-between gap-8 mb-10">
      <div className="flex items-center gap-6">
        <Skeleton className="h-16 w-16 rounded-2xl" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
      <Skeleton className="h-10 w-32 rounded-2xl" />
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 mb-10 p-8 bg-[var(--secondary)] rounded-xl">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
    <div className="flex gap-4">
      <Skeleton className="h-14 flex-1 rounded-2xl" />
      <Skeleton className="h-14 flex-1 rounded-2xl" />
    </div>
  </div>
);

export const OrderListSkeleton = ({ count = 3 }: { count?: number }) => (
  <div className="space-y-8">
    {Array.from({ length: count }).map((_, i) => (
      <OrderCardSkeleton key={i} />
    ))}
  </div>
);

export const ProductDetailSkeleton = () => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-16">
    <div className="bg-white rounded-lg border border-[var(--border)] p-8 flex items-center justify-center">
      <Skeleton className="aspect-square w-full max-w-lg rounded-2xl" />
    </div>
    <div className="space-y-5">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-10 w-40" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="flex gap-4 pt-4">
        <Skeleton className="h-14 flex-1 rounded-2xl" />
        <Skeleton className="h-14 flex-1 rounded-2xl" />
      </div>
    </div>
  </div>
);

export const BrandHeroSkeleton = () => (
  <div className="bg-[var(--foreground)]">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 flex flex-col md:flex-row items-center md:items-start gap-8">
      <Skeleton className="h-28 w-28 rounded-lg bg-white/10 shrink-0" />
      <div className="flex-1 w-full space-y-4">
        <Skeleton className="h-3 w-24 bg-white/10" />
        <Skeleton className="h-10 w-64 bg-white/10" />
        <Skeleton className="h-4 w-full max-w-xl bg-white/10" />
      </div>
    </div>
  </div>
);

export const ReviewListSkeleton = ({ count = 3 }: { count?: number }) => (
  <div className="space-y-6">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="border-b border-[var(--secondary)] last:border-0 pb-6 last:pb-0 space-y-2">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    ))}
  </div>
);

export const OrderTimelineSkeleton = () => (
  <div className="bg-white rounded-2xl border border-[var(--border)] p-8 md:p-10 space-y-8">
    <Skeleton className="h-6 w-48" />
    <div className="flex items-center justify-between gap-4">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-3">
          <Skeleton className="h-12 w-12 rounded-full" />
          <Skeleton className="h-3 w-16" />
        </div>
      ))}
    </div>
  </div>
);
