import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { fetchFeaturedProducts, fetchCategories } from '../store/productsSlice';
import { collectionsAPI, brandsAPI, productsAPI } from '../services/api';
import { ArrowRight, ShieldCheck, RotateCcw, LayoutGrid, MessageCircle } from 'lucide-react';
import { CollectionSection, ResolvedCollection } from '../components/CollectionSection';
import { BrandSpotlight } from '../components/BrandSpotlight';
import { VerifiedSeal } from '../components/VerifiedSeal';
import { Reveal } from '../components/Reveal';
import { ProductCard } from '../components/ProductCard';
import { ImageWithFallback } from '../components/figma/ImageWithFallback';
import { getImageUrl } from '../utils/imageHelper';
import { CATEGORIES } from '../data/categories';

export const HomePage = () => {
  const dispatch = useDispatch<AppDispatch>();
  // featuredProducts is kept only to sample a real product image per
  // category tile below — the former "Featured picks" rail itself now
  // comes from an admin-managed Collection, same as "Featured brands" and
  // "New arrivals" (see collections state below).
  const { featuredProducts, error } = useSelector((state: RootState) => state.products);
  const wishlistItems = useSelector((state: RootState) => state.wishlist.items);
  const [collections, setCollections] = useState<ResolvedCollection[]>([]);
  const [collectionsError, setCollectionsError] = useState(false);
  const [spotlightBrand, setSpotlightBrand] = useState<any>(null);
  const [pickedForYou, setPickedForYou] = useState<any[]>([]);
  const [pickedForYouCategory, setPickedForYouCategory] = useState<string | null>(null);

  const loadCollections = () => {
    setCollectionsError(false);
    collectionsAPI.getActive().then((res: any) => setCollections(res.data.data || [])).catch(() => setCollectionsError(true));
  };

  useEffect(() => {
    dispatch(fetchFeaturedProducts());
    dispatch(fetchCategories());
    loadCollections();
    // Spotlight is optional decoration, not core content — a fetch failure
    // here just means the section doesn't render, no need to fold it into
    // the shared error banner above.
    brandsAPI.getSpotlight().then((res: any) => setSpotlightBrand(res.data.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch]);

  // "Picked for you" — real personalization from a real signal (the
  // customer's own saved items), not a fabricated recommendation engine.
  // Takes the most-represented category across the wishlist and shows a few
  // more products from it, excluding whatever's already saved. Renders
  // nothing at all if the customer isn't logged in or hasn't saved anything
  // yet — this is a bonus for an established shopper, not a section every
  // visitor needs to see something in.
  const topWishlistCategory = useMemo(() => {
    const counts = new Map<string, number>();
    wishlistItems.forEach((item: any) => {
      const category = item.productId?.category;
      if (category) counts.set(category, (counts.get(category) || 0) + 1);
    });
    let top: string | null = null;
    let max = 0;
    counts.forEach((count, category) => {
      if (count > max) { max = count; top = category; }
    });
    return top;
  }, [wishlistItems]);

  useEffect(() => {
    if (!topWishlistCategory) {
      setPickedForYou([]);
      setPickedForYouCategory(null);
      return;
    }
    const savedIds = new Set(wishlistItems.map((item: any) => item.productId?._id));
    productsAPI
      .getAll({ category: topWishlistCategory, limit: 8 })
      .then((res: any) => {
        const products = (res.data.data || res.data.products || []).filter((p: any) => !savedIds.has(p._id));
        setPickedForYou(products.slice(0, 4));
        setPickedForYouCategory(topWishlistCategory);
      })
      .catch(() => setPickedForYou([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topWishlistCategory]);

  // The full real category taxonomy (data/categories.js — the same list the
  // mega-menu and listing filters use), not just the 4 the backend happens
  // to have live products in yet. Categories have no image field of their
  // own — rather than faking one, borrow a real product's own image when an
  // already-fetched featured product happens to be in that category, and
  // fall back to a plain icon tile otherwise.
  const displayCategories = CATEGORIES.map((c, index) => {
    const sample = featuredProducts.find((p: any) => p.category === c.category && p.images?.[0]);
    return {
      id: index.toString(),
      name: c.category,
      image: sample ? getImageUrl(sample.images[0]) : null,
    };
  });

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Hero */}
      <section className="bg-[var(--foreground)] text-[var(--background)] relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-[var(--accent)]/15 via-[var(--foreground)] to-[var(--foreground)]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 md:py-36 relative">
          <div className="max-w-2xl">
            <span className="inline-block text-xs font-bold uppercase tracking-widest text-[#8ec9c2] mb-6">
              A curated marketplace
            </span>
            <h1 className="font-display text-5xl md:text-7xl font-semibold mb-6 leading-[1.05] tracking-tight">
              Discover brands<br />worth knowing.
            </h1>
            <p className="text-lg md:text-xl mb-10 text-[#a39d90] max-w-xl leading-relaxed">
              Every product here comes from a brand we've verified — not an endless catalog,
              a selection worth your time.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/brands"
                className="inline-flex items-center justify-center gap-2 bg-[var(--background)] text-[var(--foreground)] px-7 py-3.5 rounded-lg font-semibold hover:bg-white transition-colors"
              >
                Explore Brands
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/products"
                className="inline-flex items-center justify-center gap-2 border border-white/20 text-[var(--background)] px-7 py-3.5 rounded-lg font-semibold hover:bg-white/5 transition-colors"
              >
                Shop Products
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Real fetch failure, not a "genuinely no content" empty state — these
          must never look the same (a blank/quiet section reads as "nothing
          to show" when the real problem is the request failed). */}
      {(error || collectionsError) && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
          <div className="flex items-center justify-between gap-4 bg-red-50 border border-red-100 rounded-lg px-5 py-4">
            <p className="text-sm font-semibold text-red-700">Some sections couldn't load right now.</p>
            <button
              onClick={() => { dispatch(fetchFeaturedProducts()); dispatch(fetchCategories()); loadCollections(); }}
              className="text-sm font-bold text-red-700 hover:text-red-900 underline underline-offset-2 shrink-0"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Trust bar — every claim here maps to something the platform actually does */}
      <section className="bg-white border-b border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
            <VerifiedSeal variant="full" label="Verified brands only" caption="Every seller is reviewed before listing" />
            <div className="flex items-center gap-4">
              <div className="bg-[var(--secondary)] p-3 rounded-lg shrink-0">
                <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
              </div>
              <div>
                <h3 className="text-[var(--foreground)] font-semibold text-sm">Secure checkout</h3>
                <p className="text-sm text-[var(--muted-foreground)]">Your details are encrypted end to end</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="bg-[var(--secondary)] p-3 rounded-lg shrink-0">
                <RotateCcw className="h-5 w-5 text-[var(--accent)]" />
              </div>
              <div>
                <h3 className="text-[var(--foreground)] font-semibold text-sm">Easy returns</h3>
                <p className="text-sm text-[var(--muted-foreground)]">Simple, trackable return requests</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      {displayCategories.length > 0 && (
        <section className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between mb-10">
              <div>
                <h2 className="font-display text-2xl md:text-3xl font-semibold text-[var(--foreground)]">Shop by category</h2>
                <p className="text-[var(--muted-foreground)] mt-1.5">Find exactly what you're looking for</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {displayCategories.map((category, i) => (
                <Reveal key={category.id} delay={Math.min(i, 6) * 0.04}>
                  <Link
                    to={`/products?category=${encodeURIComponent(category.name)}`}
                    className="group relative aspect-square rounded-lg overflow-hidden border border-[var(--border)] block"
                  >
                    {category.image ? (
                      <ImageWithFallback
                        src={category.image}
                        alt={category.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full bg-[var(--secondary)] flex items-center justify-center">
                        <LayoutGrid className="h-8 w-8 text-[var(--border)]" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent flex items-end p-3">
                      <h3 className="text-white text-xs md:text-sm font-semibold leading-tight">{category.name}</h3>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Picked for you — real personalization from the customer's own
          wishlist category, not a fabricated "for you" recommendation
          engine. Renders nothing for a new/anonymous visitor. */}
      {pickedForYou.length > 0 && (
        <section className="py-16 lg:py-20 bg-white border-y border-[var(--border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-10">
              <h2 className="font-display text-2xl md:text-3xl font-semibold text-[var(--foreground)]">Picked for you</h2>
              <p className="text-[var(--muted-foreground)] mt-1.5">Because you saved something in {pickedForYouCategory}</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {pickedForYou.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      <BrandSpotlight brand={spotlightBrand} />

      {/* Admin-managed homepage sections — Collections replace what used to
          be separate hardcoded "Featured brands" / "Featured picks" /
          "New arrivals" blocks. Order, content, and visibility all come
          from the admin Collections page now, not this file. id="collections"
          is the target of the Navbar/Footer "Collections" nav links. */}
      <div id="collections" className="scroll-mt-20">
        {collections.map((collection, index) => (
          <CollectionSection key={collection._id} collection={collection} alt={index % 2 === 0} />
        ))}
      </div>

      {/* Final discovery CTA */}
      <section className="py-20 lg:py-28 bg-[var(--secondary)] text-center">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-3xl md:text-4xl font-semibold text-[var(--foreground)] mb-4">
            There's always something new to find.
          </h2>
          <p className="text-[var(--muted-foreground)] text-lg mb-10">
            New brands and products are added regularly — come back and discover what's next.
          </p>
          <Link
            to="/brands"
            className="inline-flex items-center justify-center gap-2 bg-[var(--primary)] text-[var(--background)] px-8 py-4 rounded-lg font-semibold hover:bg-[var(--primary-hover)] transition-colors"
          >
            Keep Exploring
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* One subtle, low-emphasis entry point to support — not a card, not
          a banner, just a line. Help is a real destination (Complaints),
          it just isn't something most visits need. */}
      <div className="py-8 text-center border-t border-[var(--border)]">
        <Link
          to="/complaints"
          className="inline-flex items-center gap-2 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
        >
          <MessageCircle className="h-4 w-4" />
          Need a hand with something? Get help
        </Link>
      </div>
    </div>
  );
};
