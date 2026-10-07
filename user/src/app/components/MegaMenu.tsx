import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Link } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { productsAPI } from '../services/api';

const VIEWPORT_MARGIN = 16;

/**
 * Desktop category mega-menu. Driven entirely by the real curated
 * category/subcategory taxonomy already used by the product listing
 * filters (data/categories.js) — no separate fabricated nav structure.
 */
export const MegaMenu = () => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Real product counts per category (same /products/facets endpoint the
  // All Products sidebar uses) — the taxonomy lists more categories than
  // currently have any real product in them, and this menu used to list
  // every one of them regardless, so several led to an empty listing page
  // the sidebar itself would never even offer as a filter option. Null
  // while unloaded (or if the request fails) means "show everything" —
  // fails open rather than a blank menu; once loaded, narrows to real ones.
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    productsAPI
      .getFacets({})
      .then((res: any) => {
        const map: Record<string, number> = {};
        (res.data?.data?.categories || []).forEach((c: any) => {
          map[c.category] = c.count;
        });
        setCategoryCounts(map);
      })
      .catch(() => {});
  }, []);
  const filtered = categoryCounts ? CATEGORIES.filter((c) => categoryCounts[c.category] > 0) : CATEGORIES;
  // Defensive fallback only — every real category should have at least one
  // product once seeded; never render a completely empty menu.
  const visibleCategories = filtered.length > 0 ? filtered : CATEGORIES;
  // The list can narrow once real counts load — keep the highlighted/active
  // index in range rather than pointing past the end of a shorter list.
  useEffect(() => {
    if (active >= visibleCategories.length) setActive(0);
  }, [visibleCategories.length, active]);
  // Panel's left offset relative to the trigger, in px. Defaults to 0
  // (flush with the trigger's left edge) and only shifts left when the
  // panel would otherwise overflow the right edge of the viewport — real
  // measurement, not a guessed width, since "Shop" can sit at any x
  // position depending on viewport width.
  const [panelLeft, setPanelLeft] = useState(0);

  useLayoutEffect(() => {
    if (!open) return;
    const reposition = () => {
      const wrapper = wrapperRef.current;
      const panel = panelRef.current;
      if (!wrapper || !panel) return;
      const wrapperLeft = wrapper.getBoundingClientRect().left;
      const panelWidth = panel.offsetWidth;
      let left = 0;
      const rightOverflow = wrapperLeft + panelWidth - (window.innerWidth - VIEWPORT_MARGIN);
      if (rightOverflow > 0) left -= rightOverflow;
      const minLeft = -(wrapperLeft - VIEWPORT_MARGIN);
      if (left < minLeft) left = minLeft;
      setPanelLeft(left);
    };
    reposition();
    window.addEventListener('resize', reposition);
    return () => window.removeEventListener('resize', reposition);
  }, [open]);

  // The panel is wider than the trigger and sits below it, so there's an
  // unavoidable dead corner (above the panel, right of the trigger) that a
  // fast or diagonal cursor path can clip through even with zero gap. A
  // short cancelable close-delay gives the cursor room to recover onto the
  // panel instead of the menu vanishing on that single clipped frame — the
  // standard fix (Radix, most production mega menus use the same pattern).
  const scheduleClose = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 200);
  };
  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  useEffect(() => () => cancelClose(), []);

  return (
    <div ref={wrapperRef} className="relative" onMouseLeave={scheduleClose}>
      <button
        onMouseEnter={() => {
          cancelClose();
          setOpen(true);
        }}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        className="flex items-center gap-1 px-3.5 py-2 text-sm font-medium text-[var(--foreground)]/80 hover:text-[var(--foreground)] rounded-md hover:bg-[var(--secondary)] transition-colors"
      >
        Shop
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        // Defaults flush with the trigger's left edge (not centered on it —
        // "Shop" sits near the left of the navbar, so centering an 880px
        // panel here used to push its left half off the viewport) and the
        // useLayoutEffect above shifts it left, by real measurement, only
        // when it would otherwise overflow the right edge of the viewport.
        // No margin gap between trigger and panel, either: a margin is dead
        // space with nothing under the cursor, and since this wrapper's
        // hover box is only as tall as the trigger (an absolutely-positioned
        // child doesn't extend it), crossing that gap used to exit the
        // wrapper and close the menu before the cursor reached the panel.
        // The visual gap now lives inside the panel as padding, which IS
        // part of its hoverable box.
        <div
          ref={panelRef}
          onMouseEnter={cancelClose}
          style={{ left: panelLeft }}
          className="absolute top-full w-[min(880px,calc(100vw-2rem))] pt-2 z-50"
        >
          <div className="grid grid-cols-[220px_1fr] max-h-[420px] bg-[var(--card)] border border-[var(--border)] rounded-lg shadow-xl overflow-hidden">
            <div className="border-r border-[var(--border)] py-2 overflow-y-auto">
              {/* A real link, not a plain button — hovering (or, for keyboard
                  users, focusing) still drives the live preview on the right,
                  but clicking the category name itself used to do nothing at
                  all: no onClick, no href, nothing. Title attribute surfaces
                  the full name on hover since long names truncate. */}
              {visibleCategories.map((cat, i) => (
                <Link
                  key={cat.category}
                  to={`/products?category=${encodeURIComponent(cat.category)}`}
                  title={cat.category}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setOpen(false)}
                  className={`block w-full text-left px-4 py-2.5 text-sm truncate transition-colors ${
                    active === i
                      ? 'bg-[var(--secondary)] text-[var(--foreground)] font-semibold'
                      : 'text-[var(--muted-foreground)] hover:bg-[var(--secondary)]/60'
                  }`}
                >
                  {cat.category}
                </Link>
              ))}
            </div>
            <div className="p-6 overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-xl text-[var(--foreground)]">{visibleCategories[active].category}</h3>
                <Link
                  to={`/products?category=${encodeURIComponent(visibleCategories[active].category)}`}
                  onClick={() => setOpen(false)}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline underline-offset-2 shrink-0"
                >
                  Shop all
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2.5">
                {visibleCategories[active].subcategories.map((sub) => (
                  <Link
                    key={sub}
                    to={`/products?category=${encodeURIComponent(visibleCategories[active].category)}&subcategory=${encodeURIComponent(sub)}`}
                    onClick={() => setOpen(false)}
                    className="text-sm text-[var(--muted-foreground)] hover:text-[var(--accent)] truncate transition-colors"
                  >
                    {sub}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
