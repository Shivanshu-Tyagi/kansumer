import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search, TrendingUp, X } from 'lucide-react';
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from './ui/command';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { searchAPI } from '../services/api';
import { getImageUrl } from '../utils/imageHelper';
import { ImageWithFallback } from './figma/ImageWithFallback';

const RECENT_KEY = 'kansumer_recent_searches';
const MAX_RECENT = 5;

const getRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
};

const pushRecent = (term: string) => {
  try {
    const next = [term, ...getRecent().filter((t) => t.toLowerCase() !== term.toLowerCase())].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // localStorage unavailable (private mode etc.) — recent searches just won't persist
  }
};

interface SuggestProduct {
  id: string;
  slug?: string;
  title: string;
  price: number;
  image?: string;
}
interface SuggestBrand {
  id: string;
  name: string;
  slug: string;
  logo?: string;
}

interface SearchOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Full search overlay reachable from Navbar (desktop) and the mobile tab
 * bar. Recent searches are per-viewer localStorage only, never shared/
 * fabricated. Live results come from the real /api/search/suggest endpoint
 * — no client-side fake matching.
 */
export const SearchOverlay = ({ open, onOpenChange }: SearchOverlayProps) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<SuggestProduct[]>([]);
  const [brands, setBrands] = useState<SuggestBrand[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (open) setRecent(getRecent());
  }, [open]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 2) {
      setProducts([]);
      setBrands([]);
      return;
    }
    debounceRef.current = setTimeout(() => {
      searchAPI
        .suggest(query.trim())
        .then((res: any) => {
          setProducts(res.data?.data?.products || []);
          setBrands(res.data?.data?.brands || []);
        })
        .catch(() => {
          setProducts([]);
          setBrands([]);
        });
    }, 250);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  const runSearch = (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    pushRecent(trimmed);
    onOpenChange(false);
    setQuery('');
    navigate(`/products?search=${encodeURIComponent(trimmed)}`);
  };

  const clearRecent = () => {
    localStorage.removeItem(RECENT_KEY);
    setRecent([]);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery('');
      }}
    >
      {/* DialogTitle/Description must live inside DialogContent — placed as
          a sibling instead (as the shadcn CommandDialog boilerplate does),
          Radix's Title renders unconditionally in the DOM regardless of
          open state, since only Content is gated by Presence/Portal. That
          bug showed up as a permanently-mounted sr-only "Search" heading
          breaking an unrelated homepage heading-count test. */}
      <DialogContent className="overflow-hidden p-0 [&_[cmdk-group-heading]]:text-muted-foreground **:data-[slot=command-input-wrapper]:h-12 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group]]:px-2 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5">
      <DialogHeader className="sr-only">
        <DialogTitle>Search</DialogTitle>
        <DialogDescription>Search products and brands</DialogDescription>
      </DialogHeader>
      <Command>
      <CommandInput
        placeholder="Search products, brands..."
        value={query}
        onValueChange={setQuery}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && query.trim()) runSearch(query);
        }}
      />
      <CommandList>
        {query.trim().length < 2 && recent.length > 0 && (
          <CommandGroup heading="Recent searches">
            {recent.map((term) => (
              <CommandItem key={term} onSelect={() => runSearch(term)}>
                <Search className="text-[var(--muted-foreground)]" />
                {term}
              </CommandItem>
            ))}
            <button
              onClick={clearRecent}
              className="w-full text-left px-3 py-1.5 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)] flex items-center gap-1"
            >
              <X className="h-3 w-3" /> Clear recent searches
            </button>
          </CommandGroup>
        )}

        {query.trim().length >= 2 && (
          <>
            <CommandEmpty>No matches for "{query}". Press Enter to search anyway.</CommandEmpty>
            {brands.length > 0 && (
              <CommandGroup heading="Brands">
                {brands.map((b) => (
                  <CommandItem
                    key={b.id}
                    onSelect={() => {
                      pushRecent(query);
                      onOpenChange(false);
                      setQuery('');
                      navigate(`/brands/${b.slug}`);
                    }}
                  >
                    <div className="h-6 w-6 rounded-full overflow-hidden bg-[var(--secondary)] shrink-0">
                      {b.logo && <ImageWithFallback src={getImageUrl(b.logo)} alt={b.name} className="w-full h-full object-cover" />}
                    </div>
                    {b.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {products.length > 0 && (
              <CommandGroup heading="Products">
                {products.map((p) => (
                  <CommandItem
                    key={p.id}
                    onSelect={() => {
                      pushRecent(query);
                      onOpenChange(false);
                      setQuery('');
                      navigate(`/product/${p.id}`);
                    }}
                  >
                    <div className="h-8 w-8 rounded-md overflow-hidden bg-[var(--secondary)] shrink-0">
                      {p.image && (
                        <ImageWithFallback src={getImageUrl(p.image)} alt={p.title} className="w-full h-full object-cover" />
                      )}
                    </div>
                    <span className="flex-1 truncate">{p.title}</span>
                    <span className="font-mono text-xs text-[var(--muted-foreground)]">₹{p.price?.toLocaleString()}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            <CommandGroup>
              <CommandItem onSelect={() => runSearch(query)}>
                <TrendingUp className="text-[var(--accent)]" />
                Search for "{query}"
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>
      </Command>
      </DialogContent>
    </Dialog>
  );
};
