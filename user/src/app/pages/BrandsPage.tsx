import { getImageUrl } from '../utils/imageHelper';
import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { Award, ArrowRight, AlertTriangle } from 'lucide-react';
import { brandsAPI } from '../services/api';
import { BrandGridSkeleton } from '../components/Skeletons';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';
import { VerifiedSeal } from '../components/VerifiedSeal';

interface Brand {
  _id: string;
  name: string;
  slug: string;
  logo?: string;
  description?: string;
  category?: string;
}

/**
 * Brand index — alphabetical grouping + real category filter, built from
 * the same verified-brand list the old plain grid used. No fabricated
 * categories/counts: filter options come only from categories that at
 * least one real brand actually has.
 */
export const BrandsPage = () => {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [activeCategory, setActiveCategory] = useState('All');

  const loadBrands = () => {
    setLoading(true);
    setError(false);
    brandsAPI
      .getAll()
      .then((res: any) => setBrands(res.data.data || []))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBrands();
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(brands.map((b) => b.category).filter(Boolean))) as string[],
    [brands],
  );

  const filtered = useMemo(
    () => (activeCategory === 'All' ? brands : brands.filter((b) => b.category === activeCategory)),
    [brands, activeCategory],
  );

  const grouped = useMemo(() => {
    const groups: Record<string, Brand[]> = {};
    [...filtered]
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((b) => {
        const letter = b.name.charAt(0).toUpperCase();
        (groups[letter] = groups[letter] || []).push(b);
      });
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  return (
    <div className="min-h-screen bg-[var(--secondary)]">
      <div className="bg-[var(--foreground)] py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 text-white text-xs font-mono uppercase tracking-widest px-4 py-2 rounded-full mb-4">
            <Award className="h-4 w-4" /> Brand Index
          </div>
          <h1 className="font-display text-4xl md:text-5xl text-white tracking-tight">Every brand, verified.</h1>
          <p className="text-[var(--border)] mt-4 max-w-xl mx-auto">
            Every brand here is verified before it goes live — buy directly from the people who make what you're
            buying.
          </p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {loading ? (
          <BrandGridSkeleton count={6} />
        ) : error ? (
          <div className="text-center py-20">
            <AlertTriangle className="h-10 w-10 text-red-400 mx-auto mb-4" />
            <p className="text-[var(--foreground)] font-semibold mb-1">We couldn't load brands right now.</p>
            <button onClick={loadBrands} className="text-[var(--accent)] font-bold hover:underline mt-2">Try again</button>
          </div>
        ) : brands.length === 0 ? (
          <div className="text-center py-20 text-[var(--muted-foreground)]">No verified brands yet — check back soon.</div>
        ) : (
          <>
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-10">
                <button
                  onClick={() => setActiveCategory('All')}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                    activeCategory === 'All'
                      ? 'bg-[var(--primary)] text-[var(--background)] border-[var(--primary)]'
                      : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:border-[var(--foreground)]/30'
                  }`}
                >
                  All brands
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                      activeCategory === cat
                        ? 'bg-[var(--primary)] text-[var(--background)] border-[var(--primary)]'
                        : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:border-[var(--foreground)]/30'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {filtered.length === 0 ? (
              <div className="text-center py-20 text-[var(--muted-foreground)]">No brands in this category yet.</div>
            ) : (
              grouped.map(([letter, group]) => (
                <div key={letter} className="mb-10">
                  <h2 className="font-mono text-sm font-semibold text-[var(--accent)] tracking-widest sticky top-16 md:top-20 bg-[var(--secondary)] py-2 z-10 border-b border-[var(--border)] mb-4">
                    {letter}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {group.map((brand) => (
                      <Link
                        key={brand._id}
                        to={`/brands/${brand.slug}`}
                        className="group bg-[var(--card)] rounded-lg border border-[var(--border)] p-6 flex items-center gap-4 hover:shadow-2xl hover:shadow-[var(--accent)]/10 transition-all duration-500"
                      >
                        <div className="h-16 w-16 rounded-lg bg-[var(--secondary)] border border-[var(--border)] flex items-center justify-center overflow-hidden shrink-0">
                          {brand.logo ? (
                            <ImageWithFallback src={getImageUrl(brand.logo)} alt={brand.name} className="w-full h-full object-cover" />
                          ) : (
                            <Award className="h-7 w-7 text-[var(--border)]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h3 className="font-bold text-[var(--foreground)] group-hover:text-[var(--accent)] transition-colors truncate">
                              {brand.name}
                            </h3>
                            <VerifiedSeal label="" className="shrink-0" />
                          </div>
                          {brand.category && (
                            <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--muted-foreground)]">
                              {brand.category}
                            </span>
                          )}
                          {brand.description && (
                            <p className="text-sm text-[var(--muted-foreground)] mt-1 line-clamp-2">{brand.description}</p>
                          )}
                        </div>
                        <ArrowRight className="h-5 w-5 text-[var(--border)] group-hover:text-[var(--accent)] group-hover:translate-x-1 transition-all shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
};
