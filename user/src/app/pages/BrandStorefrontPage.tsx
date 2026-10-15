import { getImageUrl } from '../utils/imageHelper';
import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchProducts } from '../store/productsSlice';
import { Award, Globe, Package, Sparkles } from 'lucide-react';
import { brandsAPI } from '../services/api';
import { BrandHeroSkeleton, ProductGridSkeleton } from '../components/Skeletons';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';
import { ProductCard } from '../components/ProductCard';
import { VerifiedSeal } from '../components/VerifiedSeal';

interface Brand {
  _id: string;
  name: string;
  slug: string;
  logo?: string;
  description?: string;
  story?: string;
  category?: string;
  website?: string;
  socialLinks?: { platform: string; url: string }[];
  verificationStatus?: string;
  approvedAt?: string;
  createdAt?: string;
  isCurated?: boolean;
  curationNote?: string;
}

export const BrandStorefrontPage = () => {
  const { slug } = useParams();
  const dispatch = useDispatch<AppDispatch>();
  const { products, loading: productsLoading } = useSelector((state: RootState) => state.products);

  const [brand, setBrand] = useState<Brand | null>(null);
  const [brandLoading, setBrandLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setBrandLoading(true);
    setNotFound(false);
    brandsAPI
      .getBySlug(slug)
      .then((res: any) => setBrand(res.data.data))
      .catch(() => setNotFound(true))
      .finally(() => setBrandLoading(false));
  }, [slug]);

  useEffect(() => {
    if (brand?._id) {
      dispatch(fetchProducts({ brand: brand._id }));
    }
  }, [dispatch, brand?._id]);

  if (brandLoading) {
    return (
      <div className="min-h-screen bg-[var(--secondary)]">
        <BrandHeroSkeleton />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <ProductGridSkeleton count={4} className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 lg:gap-x-6" />
        </div>
      </div>
    );
  }

  if (notFound || !brand) {
    return (
      <div className="min-h-screen bg-[var(--secondary)] flex items-center justify-center">
        <div className="text-center bg-white p-12 rounded-lg shadow-xl border border-[var(--border)] max-w-md">
          <div className="bg-red-50 h-20 w-20 rounded-full flex items-center justify-center mx-auto mb-6 text-red-500">
            <Award className="h-10 w-10" />
          </div>
          <h2 className="text-3xl font-bold text-[var(--foreground)] mb-4">Brand not found</h2>
          <p className="text-[var(--muted-foreground)] mb-8 leading-relaxed">
            This brand may not be verified yet, or the link is incorrect.
          </p>
          <Link
            to="/brands"
            className="inline-flex items-center justify-center w-full h-12 rounded-md bg-[var(--primary)] text-white font-bold hover:bg-[var(--primary-hover)] transition-colors"
          >
            Browse All Brands
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--secondary)]">
      {/* Brand Header */}
      <div className="bg-[var(--foreground)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 flex flex-col md:flex-row items-center md:items-start gap-8 text-center md:text-left">
          <div className="h-28 w-28 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
            {brand.logo ? (
              <ImageWithFallback src={getImageUrl(brand.logo)} alt={brand.name} className="w-full h-full object-cover" />
            ) : (
              <Award className="h-12 w-12 text-white/40" />
            )}
          </div>
          <div className="flex-1">
            {brand.category && (
              <span className="inline-block text-[10px] font-mono uppercase tracking-widest text-[#8ec9c2] mb-2">
                {brand.category}
              </span>
            )}
            <div className="flex items-center justify-center md:justify-start gap-2">
              <h1 className="font-display text-4xl md:text-5xl text-white tracking-tight">{brand.name}</h1>
              {brand.isCurated && (
                <span title="Curated pick — chosen by our editorial team">
                  <Sparkles className="h-6 w-6 text-[var(--brass)] shrink-0" />
                </span>
              )}
            </div>
            {brand.verificationStatus === 'verified' && (
              <VerifiedSeal
                variant="compact"
                label="Verified brand"
                className="mt-2 text-[#8ec9c2]"
              />
            )}
            {(brand.approvedAt || brand.createdAt) && brand.verificationStatus === 'verified' && (
              <span className="ml-2 font-mono text-[10px] uppercase tracking-widest text-white/40">
                Since {new Date(brand.approvedAt || brand.createdAt!).getFullYear()}
              </span>
            )}
            {brand.isCurated && (
              <div className="inline-flex items-center gap-1.5 mt-2 text-[11px] font-bold uppercase tracking-widest text-[var(--brass)]">
                <Sparkles className="h-3.5 w-3.5" /> Curated Pick
              </div>
            )}
            {brand.description && <p className="text-[var(--border)] mt-3 max-w-2xl">{brand.description}</p>}
            {brand.isCurated && brand.curationNote && (
              <p className="text-[var(--brass)]/90 mt-3 max-w-2xl text-sm italic">"{brand.curationNote}"</p>
            )}
            <div className="flex items-center justify-center md:justify-start gap-4 mt-5 flex-wrap">
              {brand.website && (
                <a
                  href={brand.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-white/80 hover:text-white transition-colors"
                >
                  <Globe className="h-4 w-4" /> {brand.website.replace(/^https?:\/\//, '')}
                </a>
              )}
              {brand.socialLinks
                ?.filter((l) => l.platform && l.url)
                .map((link) => (
                  <a
                    key={link.platform}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-bold text-white/80 hover:text-white transition-colors"
                  >
                    {link.platform}
                  </a>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* Brand Story */}
      {brand.story && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
          <div className="bg-white rounded-lg border border-[var(--border)] p-8 shadow-sm">
            <p className="text-sm font-bold uppercase tracking-widest text-[var(--muted-foreground)] mb-3">Our Story</p>
            <p className="text-[var(--muted-foreground)] leading-relaxed whitespace-pre-line">{brand.story}</p>
          </div>
        </div>
      )}

      {/* Products */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center gap-2 mb-8">
          <Package className="h-5 w-5 text-[var(--muted-foreground)]" />
          <h2 className="text-xl font-bold text-[var(--foreground)]">
            Products from {brand.name}
            {!productsLoading && products.length > 0 && (
              <span className="text-[var(--muted-foreground)] font-medium"> ({products.length})</span>
            )}
          </h2>
        </div>
        {productsLoading ? (
          <ProductGridSkeleton count={4} className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 lg:gap-x-6" />
        ) : products.length === 0 ? (
          <div className="text-center py-16 text-[var(--muted-foreground)]">This brand hasn't listed any products yet.</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 lg:gap-x-6">
            {products.map((product: any) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
