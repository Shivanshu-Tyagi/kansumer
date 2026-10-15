import { getImageUrl } from '../utils/imageHelper';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { ProductCard } from './ProductCard';
import { ImageWithFallback } from './figma/ImageWithFallback';

interface CollectionItem {
  _id: string;
  // product fields
  title?: string;
  images?: string[];
  // brand fields
  name?: string;
  slug?: string;
  logo?: string;
  description?: string;
}

export interface ResolvedCollection {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  entityType: 'product' | 'brand';
  items: CollectionItem[];
}

/** Generic renderer for one admin-configured homepage section — replaces
 * what used to be separate hardcoded JSX blocks for "Featured brands",
 * "Featured picks", and "New arrivals". `alt` toggles the light-gray
 * background to preserve the homepage's existing alternating rhythm. */
export const CollectionSection = ({ collection, alt = false }: { collection: ResolvedCollection; alt?: boolean }) => {
  if (!collection.items || collection.items.length === 0) return null;

  const viewAllHref = collection.entityType === 'brand' ? '/brands' : '/products';

  return (
    <section className={`py-16 lg:py-20 ${alt ? 'bg-[var(--secondary)]' : ''}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between mb-10">
          <div>
            <h2 className="font-display text-2xl md:text-3xl font-semibold text-[var(--foreground)]">{collection.name}</h2>
            {collection.description && <p className="text-[var(--muted-foreground)] mt-1.5">{collection.description}</p>}
          </div>
          <Link
            to={viewAllHref}
            className="hidden sm:flex items-center gap-1.5 text-sm font-semibold text-[var(--foreground)] hover:text-[var(--accent)] transition-colors shrink-0"
          >
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {collection.entityType === 'brand' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {collection.items.map((brand) => (
              <Link
                key={brand._id}
                to={`/brands/${brand.slug}`}
                className="group bg-white rounded-2xl border border-[var(--border)] p-6 flex items-center gap-4 hover:border-[var(--border)] hover:shadow-sm transition-all"
              >
                <div className="h-14 w-14 rounded-xl bg-[var(--secondary)] border border-[var(--border)] flex items-center justify-center overflow-hidden shrink-0">
                  {brand.logo ? (
                    <ImageWithFallback src={getImageUrl(brand.logo)} alt={brand.name || ''} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-lg font-bold text-[var(--muted-foreground)]">{brand.name?.charAt(0)}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-[var(--foreground)] group-hover:text-[var(--accent)] transition-colors truncate">
                    {brand.name}
                  </h3>
                  {brand.description && (
                    <p className="text-sm text-[var(--muted-foreground)] mt-0.5 line-clamp-1">{brand.description}</p>
                  )}
                </div>
                <ArrowRight className="h-4 w-4 text-[var(--border)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 lg:gap-x-6">
            {collection.items.map((product: any) => (
              <ProductCard key={product._id || product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
