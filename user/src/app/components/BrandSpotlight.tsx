import { getImageUrl } from '../utils/imageHelper';
import { Link } from 'react-router';
import { ArrowRight, Sparkles } from 'lucide-react';
import { ProductCard } from './ProductCard';
import { ImageWithFallback } from './figma/ImageWithFallback';

interface SpotlightBrand {
  _id: string;
  name: string;
  slug: string;
  logo?: string;
  story?: string;
  description?: string;
  spotlightHeadline?: string;
  spotlightNote?: string;
  featuredProducts?: any[];
}

/** Large single-brand homepage feature ("Meet XYZ") — only one brand can be
 * spotlighted at a time (enforced server-side, see brandController.setSpotlight).
 * Renders nothing when no brand is currently spotlighted, never a decorative
 * placeholder. */
export const BrandSpotlight = ({ brand }: { brand: SpotlightBrand | null }) => {
  if (!brand) return null;

  return (
    <section className="py-16 lg:py-24 bg-[var(--foreground)] text-[var(--background)] overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#8ec9c2] mb-4">
              <Sparkles className="h-3.5 w-3.5" /> Brand Spotlight
            </span>
            <div className="flex items-center gap-4 mb-6">
              {brand.logo && (
                <div className="h-16 w-16 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                  <ImageWithFallback src={getImageUrl(brand.logo)} alt={brand.name} className="w-full h-full object-cover" />
                </div>
              )}
              <h2 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
                {brand.spotlightHeadline || `Meet ${brand.name}`}
              </h2>
            </div>
            {brand.spotlightNote && (
              <p className="text-[#a39d90] text-lg leading-relaxed mb-8">{brand.spotlightNote}</p>
            )}
            <Link
              to={`/brands/${brand.slug}`}
              className="inline-flex items-center gap-2 bg-[var(--background)] text-[var(--foreground)] px-6 py-3 rounded-lg font-semibold hover:bg-white transition-colors"
            >
              Visit Brand <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {brand.featuredProducts && brand.featuredProducts.length > 0 && (
            <div className="grid grid-cols-2 gap-4">
              {brand.featuredProducts.slice(0, 4).map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
