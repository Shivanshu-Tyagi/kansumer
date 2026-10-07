import { test, expect } from '@playwright/test';

// A fresh account per run (real signup, not a seeded/injected one) so this
// test never depends on what's already in the database and can be re-run
// indefinitely without colliding with itself.
const uniqueEmail = () => `e2e-user-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.com`;
const KNOWN_PRODUCT_ID = '6a9bf959dec48c99cb33f9a4'; // "Classic Tee" — seeded, always in stock

test.describe('Customer: signup, browse, checkout', () => {
  test('can sign up, add a product to the basket, and place a COD order', async ({ page }) => {
    const email = uniqueEmail();

    await page.goto('/signup');
    await page.fill('#name', 'E2E Test Customer');
    await page.fill('#email', email);
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.check('#terms');
    await page.click('button[type="submit"]');

    // No mail integration configured in this environment (see
    // backend/.env) — signup activates immediately and lands on the
    // homepage already logged in, rather than a verify-email step.
    await expect(page).toHaveURL('/');
    await expect(page.getByText('E2E Test Customer', { exact: false })).toBeVisible({ timeout: 10_000 });

    await page.goto(`/product/${KNOWN_PRODUCT_ID}`);
    await expect(page.getByRole('heading', { name: 'Classic Tee' })).toBeVisible();
    await page.getByRole('button', { name: 'Add to Basket' }).click();
    await expect(page.getByText('Added to cart successfully!')).toBeVisible();

    await page.goto('/checkout');
    // Checkout is now a 3-step wizard (Address -> Payment -> Review), each
    // gated behind the sidebar's step-aware CTA (labelled "Continue" until
    // the final Review step, where it becomes "Confirm Order").
    await page.fill('#phone', '9999999999');
    await page.fill('#address', '1 E2E Test Street');
    await page.fill('#city', 'Mumbai');
    await page.fill('#state', 'Maharashtra');
    await page.fill('#zipCode', '400001');
    await page.getByRole('button', { name: 'Continue' }).click();

    // Payment step — Cash on Delivery is pre-selected and, per
    // backend/README.md, the only functional payment method until Phase 9.
    await expect(page.getByText('Payment Method')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();

    // Review step — final confirmation.
    await expect(page.getByText('Shipping Destination')).toBeVisible();
    await page.getByRole('button', { name: 'Confirm Order' }).click();

    await expect(page).toHaveURL(/\/order-success\//, { timeout: 15_000 });
  });
});

// Regression guards for the Waypoint redesign: the Orders log-list, the
// multi-shipment Order Detail command center, and Buy Again — none of this
// existed as a distinct, testable surface before (OrderTrackingPage used to
// be a single Order-level timeline with no per-seller-shipment rendering).
test.describe('Customer: Orders list and Order Detail (Waypoint redesign)', () => {
  test('a placed order appears in the Orders log and its detail page renders a real shipment timeline', async ({ page }) => {
    const email = uniqueEmail();

    await page.goto('/signup');
    await page.fill('#name', 'E2E Orders Customer');
    await page.fill('#email', email);
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.check('#terms');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');

    await page.goto(`/product/${KNOWN_PRODUCT_ID}`);
    await page.getByRole('button', { name: 'Add to Basket' }).click();
    await expect(page.getByText('Added to cart successfully!')).toBeVisible();

    await page.goto('/checkout');
    await page.fill('#phone', '9999999999');
    await page.fill('#address', '1 E2E Test Street');
    await page.fill('#city', 'Mumbai');
    await page.fill('#state', 'Maharashtra');
    await page.fill('#zipCode', '400001');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Payment Method')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Shipping Destination')).toBeVisible();
    await page.getByRole('button', { name: 'Confirm Order' }).click();
    await expect(page).toHaveURL(/\/order-success\//, { timeout: 15_000 });

    // Orders — a log row, not a card: real order number, a status marker
    // (dot + label, not a pill), and a "Track order" link into detail.
    await page.goto('/orders');
    await expect(page.getByText(/^#ORD-/).first()).toBeVisible({ timeout: 10_000 });
    await page.getByRole('link', { name: /track order/i }).first().click();

    // Order Detail — one RouteTimeline per seller sub-order. A single-seller
    // order still renders its own named block with the "Ordered" waypoint
    // reached (every real order has at least that one, from createdAt).
    await expect(page).toHaveURL(/\/orders\//);
    await expect(page.getByText('Ordered')).toBeVisible();
    await expect(page.getByRole('button', { name: /buy again/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /save receipt/i })).toBeVisible();
  });

  test('Buy again adds the order\'s real items back to the cart', async ({ page }) => {
    const email = uniqueEmail();

    await page.goto('/signup');
    // Deliberately not named anything containing "Buy Again" — the account
    // menu trigger renders the customer's full name, so that string would
    // collide with the real "Buy again" button below and make the locator
    // ambiguous (hit this for real while writing this test).
    await page.fill('#name', 'E2E Reorder Customer');
    await page.fill('#email', email);
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.check('#terms');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');

    await page.goto(`/product/${KNOWN_PRODUCT_ID}`);
    await page.getByRole('button', { name: 'Add to Basket' }).click();
    await expect(page.getByText('Added to cart successfully!')).toBeVisible();

    await page.goto('/checkout');
    await page.fill('#phone', '9999999999');
    await page.fill('#address', '1 E2E Test Street');
    await page.fill('#city', 'Mumbai');
    await page.fill('#state', 'Maharashtra');
    await page.fill('#zipCode', '400001');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Confirm Order' }).click();
    await expect(page).toHaveURL(/\/order-success\//, { timeout: 15_000 });

    await page.goto('/orders');
    await page.getByRole('link', { name: /track order/i }).first().click();
    await expect(page).toHaveURL(/\/orders\//);

    // The order was just placed from an empty cart, so the cart is empty
    // again post-checkout — Buy Again re-adds the same real item via the
    // real cart API, not a client-only state flip.
    await page.getByRole('button', { name: 'Buy again', exact: true }).click();
    await expect(page.getByText(/added to your cart/i)).toBeVisible({ timeout: 10_000 });

    await page.goto('/cart');
    await expect(page.getByText('Your basket is empty')).toHaveCount(0);
  });
});

test.describe('Customer: mobile navigation (Waypoint redesign)', () => {
  test('the mobile bottom tab bar shows exactly the four primary destinations', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const tabBar = page.getByRole('navigation', { name: 'Primary' });
    await expect(tabBar).toBeVisible();
    await expect(tabBar.getByText('Home')).toBeVisible();
    await expect(tabBar.getByText('Shop')).toBeVisible();
    await expect(tabBar.getByText('Orders')).toBeVisible();
    await expect(tabBar.getByText('Account')).toBeVisible();
    // Cart/Search/Wishlist are utility icons in the header now, not tabs —
    // the bar itself should have exactly four links.
    await expect(tabBar.getByRole('link')).toHaveCount(4);
  });
});

// Phase F1/F2 regression guards. Written against whatever products are
// already live rather than a specific seeded ID, since sorting/search need
// more than one product to be meaningful. Backend now runs on port 5050 (see
// backend/.env) specifically to stay clear of macOS AirPlay Receiver, which
// squats on 5000 and previously blocked these `request.get()` calls — live
// browser traffic through each frontend's own dev-server proxy was never
// affected, only Playwright's direct Node-side requests.
test.describe('Customer: product listing sort and search', () => {
  test('sorting by price actually reorders the results (Phase F1 regression)', async ({ page }) => {
    await page.goto('/products');
    await page.getByRole('combobox', { name: 'Sort products' }).click();
    await page.getByRole('option', { name: 'Price: Low to High' }).click();

    const prices = await page.locator('[data-testid="product-price"]').allInnerTexts();
    const numeric = prices.map((p) => Number(p.replace(/[^0-9.]/g, '')));
    expect(numeric.length).toBeGreaterThan(1);
    expect(numeric).toEqual([...numeric].sort((a, b) => a - b));
  });

  test('search matches a word that only appears in a product description (Phase F2 regression)', async ({ page, request }) => {
    // Pulls a real, currently-live product and picks a distinctive word out
    // of its longDescription, rather than assuming fixed seed content —
    // this dev environment's actual product data isn't controlled by this
    // spec. If the word also happens to appear in the title/sku, this test
    // would have passed even before the F2 fix, so skip such words.
    // Hardcoded to match every frontend's own .env (VITE_API_BASE_URL/
    // VITE_API_URL all point at http://localhost:5050/api in this dev setup).
    const res = await request.get('http://localhost:5050/api/products?limit=20');
    const { products } = await res.json();
    const candidate = products.find((p: any) => {
      const word = (p.longDescription || '').split(/\W+/).find((w: string) => w.length >= 7);
      return word && !p.title.toLowerCase().includes(word.toLowerCase()) && !p.sku.toLowerCase().includes(word.toLowerCase());
    });
    test.skip(!candidate, 'No live product with a distinctive long-description word to search for');

    const word = candidate.longDescription.split(/\W+/).find((w: string) => w.length >= 7);

    // Uses the Navbar's single search entry point — a trigger button that
    // opens a full search overlay (Ledger redesign), not an inline input.
    // Needs an actual page load first — this test never navigated anywhere
    // before this point, so the overlay trigger (part of Navbar, rendered
    // by Layout) didn't exist yet.
    await page.goto('/products');
    await page.getByRole('button', { name: /search products, brands/i }).click();
    const overlayInput = page.getByPlaceholder(/search products, brands/i);
    await overlayInput.fill(word);
    await overlayInput.press('Enter');

    await expect(page).toHaveURL(new RegExp(`search=${word}`, 'i'));
    await expect(page.getByRole('heading', { name: candidate.title })).toBeVisible({ timeout: 10_000 });
  });
});

test.describe('Customer: homepage collections (Phase B)', () => {
  test('homepage sections come from the live Collections API, in its order', async ({ page, request }) => {
    // Confirms the homepage no longer renders hardcoded section titles that
    // aren't backed by an actual active Collection.
    const [collectionsRes, spotlightRes] = await Promise.all([
      request.get('http://localhost:5050/api/collections'),
      request.get('http://localhost:5050/api/brands/spotlight'),
    ]);
    const { data: collections } = await collectionsRes.json();
    const { data: spotlight } = await spotlightRes.json();
    test.skip(!collections?.length, 'No active collections exist in this environment');

    await page.goto('/');
    const headings = await page.getByRole('heading', { level: 2 }).allInnerTexts();
    const collectionNames = collections.map((c: any) => c.name);
    const spotlightHeadline = spotlight ? (spotlight.spotlightHeadline || `Meet ${spotlight.name}`) : null;
    // Every section heading on the homepage should correspond to either a
    // real Collection name, one of the still-hardcoded static sections (kept
    // as-is — "Shop by category" per the original Phase B plan; the closing
    // "final discovery CTA" added during the visual redesign is static
    // invitation copy, not a data claim, so it's exempt the same way), or
    // the currently-spotlighted brand's own real headline (Phase D — a
    // single-brand feature, not a Collection).
    const STATIC_HEADINGS = ['Shop by category', "There's always something new to find."];
    headings.forEach((heading) => {
      expect(
        collectionNames.includes(heading) || STATIC_HEADINGS.includes(heading) || heading === spotlightHeadline,
      ).toBe(true);
    });
  });
});

test.describe("Customer: Editor's Pick (Phase C)", () => {
  test('an Editor\'s Pick product shows the "Why We Like It" note; a non-picked product does not', async ({ page, request }) => {
    const res = await request.get('http://localhost:5050/api/products?limit=50');
    const { products } = await res.json();
    const picked = products.find((p: any) => p.isEditorsPick && p.editorsNote);
    const notPicked = products.find((p: any) => !p.isEditorsPick);
    test.skip(!picked, 'No Editor\'s Pick product exists in this environment');

    await page.goto(`/product/${picked._id}`);
    await expect(page.getByText('Why We Like It')).toBeVisible();
    await expect(page.getByText(picked.editorsNote)).toBeVisible();

    if (notPicked) {
      await page.goto(`/product/${notPicked._id}`);
      await expect(page.getByText('Why We Like It')).toHaveCount(0);
    }
  });
});

test.describe('Customer: Brand Spotlight (Phase D)', () => {
  test('the homepage shows the currently spotlighted brand, or no section at all if none is set', async ({ page, request }) => {
    const res = await request.get('http://localhost:5050/api/brands/spotlight');
    const { data: spotlight } = await res.json();

    await page.goto('/');
    if (spotlight) {
      await expect(page.getByText('Brand Spotlight')).toBeVisible();
      await expect(page.getByRole('heading', { name: spotlight.spotlightHeadline || `Meet ${spotlight.name}` })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Visit Brand' })).toBeVisible();
    } else {
      await expect(page.getByText('Brand Spotlight')).toHaveCount(0);
    }
  });
});

test.describe('Customer: verified vs curated (Phase A)', () => {
  test('a curated brand shows both the Verified and Curated badges on its storefront page, not one standing in for the other', async ({ page, request }) => {
    // Finds a real curated brand rather than assuming one exists — NOT
    // live-verified this session, see header comment above.
    const res = await request.get('http://localhost:5050/api/brands');
    const { data: brands } = await res.json();
    const curated = brands.find((b: any) => b.isCurated);
    test.skip(!curated, 'No curated brand exists in this environment');

    await page.goto(`/brands/${curated.slug}`);
    await expect(page.getByTitle(/verified brand/i)).toBeVisible();
    await expect(page.getByTitle(/curated pick/i)).toBeVisible();
  });
});

test.describe('Customer: reviews', () => {
  test('the approved seed review is publicly visible on the product page', async ({ page }) => {
    await page.goto(`/product/${KNOWN_PRODUCT_ID}`);
    await expect(page.locator('#reviews')).toContainText('Customer Reviews');
    // Regression guard for the Phase 6 fix: this used to always show a
    // hardcoded "4.5" / "128 reviews" regardless of any real data.
    await expect(page.getByRole('link', { name: /^\d+ reviews?$/ })).toBeVisible();
  });
});

test.describe('Customer: return and refund lifecycle', () => {
  // Regression guard for the bug where, once a return request was raised,
  // the "Request Return" action never went away (orderStatus stays
  // 'delivered' for the whole return lifecycle — see
  // backend/services/orderService.js computeOverallStatus), so a second
  // click/retry hit the backend's dedup guard and — because that error used
  // to land in the same Redux field the page uses for its full-page
  // "Tracking Failed" crash screen — took down the whole order view. Also
  // exercises the full request -> approve -> receive -> refund lifecycle
  // across the customer UI and the admin-facing API (an admin token can act
  // on any seller's sub-order/return, same as a seller would — see
  // routes/sellerOrders.js and routes/sellerReturns.js's sellerOrAdmin
  // guards), confirming each side of the return is actually bidirectional:
  // the customer's request reaches the seller/admin side, and their
  // decisions flow back and are visible to the customer.
  test('a return request replaces the action button and the full lifecycle reaches Refunded', async ({ page, request }) => {
    const email = uniqueEmail();

    await page.goto('/signup');
    await page.fill('#name', 'E2E Return Customer');
    await page.fill('#email', email);
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.check('#terms');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');

    await page.goto(`/product/${KNOWN_PRODUCT_ID}`);
    await page.getByRole('button', { name: 'Add to Basket' }).click();
    await expect(page.getByText('Added to cart successfully!')).toBeVisible();

    await page.goto('/checkout');
    await page.fill('#phone', '9999999999');
    await page.fill('#address', '1 E2E Test Street');
    await page.fill('#city', 'Mumbai');
    await page.fill('#state', 'Maharashtra');
    await page.fill('#zipCode', '400001');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Payment Method')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Shipping Destination')).toBeVisible();
    await page.getByRole('button', { name: 'Confirm Order' }).click();
    await expect(page).toHaveURL(/\/order-success\//, { timeout: 15_000 });
    const orderId = page.url().split('/order-success/')[1].split(/[/?]/)[0];

    // Admin can act on any seller's sub-order/return (see the sellerOrAdmin
    // guards above) — used here instead of a seeded seller login, since
    // this dev environment has no stable seller credential fixture the way
    // ADMIN_EMAIL/ADMIN_PASSWORD is one for admin.
    const ADMIN_EMAIL = 'admin@example.com';
    const ADMIN_PASSWORD = 'ChangeMe123!';
    const loginRes = await request.post('http://localhost:5050/api/auth/admin/login', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    const { data: session } = await loginRes.json();
    const adminAuth = { headers: { Authorization: `Bearer ${session.token}` } };

    const orderRes = await request.get(`http://localhost:5050/api/orders/${orderId}`, adminAuth);
    const { data: adminOrder } = await orderRes.json();
    const sellerOrderId = adminOrder.sellerOrders[0]._id;

    // Admin bypasses the normal seller-only forward-transition guard (see
    // sellerOrderService.updateStatus), so this can jump straight to
    // 'delivered' without needing to also fast-forward shipped/in_transit.
    const deliverRes = await request.patch(`http://localhost:5050/api/seller-orders/${sellerOrderId}/status`, {
      data: { status: 'delivered' },
      ...adminAuth,
    });
    expect(deliverRes.ok()).toBe(true);

    await page.goto(`/track-order/${orderId}`);
    await page.reload();
    await expect(page.getByText('Request return', { exact: true })).toBeVisible();
    await page.getByText('Request return', { exact: true }).click();
    await page.getByPlaceholder('Reason for return...').fill('Wrong size delivered');
    await page.getByRole('button', { name: 'Submit Return' }).click();
    await expect(page.getByText('Return request submitted')).toBeVisible();

    // The actual regression guard: the action card must now show the
    // return's status instead of "Request return" — so there is no way to
    // trigger a second, redundant request from the UI — and the page must
    // still be showing the real order (not the "Tracking Failed" crash
    // screen a duplicate-request error used to cause).
    await expect(page.getByText('Request return', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Tracking Failed')).toHaveCount(0);
    const returnLink = page.getByRole('link', { name: /view return/i });
    await expect(returnLink).toBeVisible();
    const href = await returnLink.getAttribute('href');
    const returnId = href!.split('/returns/')[1];

    const reviewRes = await request.patch(`http://localhost:5050/api/seller/returns/${returnId}/review`, {
      data: { decision: 'approved' },
      ...adminAuth,
    });
    expect(reviewRes.ok()).toBe(true);

    const receivedRes = await request.patch(`http://localhost:5050/api/seller/returns/${returnId}/received`, {
      data: { inspectionResult: 'pass' },
      ...adminAuth,
    });
    expect(receivedRes.ok()).toBe(true);

    const refundRes = await request.post(`http://localhost:5050/api/returns/${returnId}/refund`, {
      data: {},
      ...adminAuth,
    });
    expect(refundRes.ok()).toBe(true);

    await page.goto(`/returns/${returnId}`);
    await expect(page.getByText(/^Refunded ₹/)).toBeVisible();
  });
});

test.describe('Customer: complaint thread', () => {
  // Regression guard: before this, a customer could raise a complaint but
  // never see it again — no status, no way to read the seller's/admin's
  // reply, no way to reply back — even though the backend thread and the
  // seller/admin UIs were fully built. This exercises the actual fix: the
  // customer raises a complaint from the order page, an admin (acting as
  // the seller would, via the same sellerOrAdmin-gated backend) replies,
  // the customer sees and can respond to that reply, and finally sees the
  // resolution — i.e. the seller's response actually reaches the customer.
  test('customer can raise a complaint, see the reply, respond, and see the resolution', async ({ page, request }) => {
    const email = uniqueEmail();

    await page.goto('/signup');
    await page.fill('#name', 'E2E Complaint Customer');
    await page.fill('#email', email);
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.check('#terms');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');

    await page.goto(`/product/${KNOWN_PRODUCT_ID}`);
    await page.getByRole('button', { name: 'Add to Basket' }).click();
    await expect(page.getByText('Added to cart successfully!')).toBeVisible();

    await page.goto('/checkout');
    await page.fill('#phone', '9999999999');
    await page.fill('#address', '1 E2E Test Street');
    await page.fill('#city', 'Mumbai');
    await page.fill('#state', 'Maharashtra');
    await page.fill('#zipCode', '400001');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Payment Method')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Shipping Destination')).toBeVisible();
    await page.getByRole('button', { name: 'Confirm Order' }).click();
    await expect(page).toHaveURL(/\/order-success\//, { timeout: 15_000 });
    const orderId = page.url().split('/order-success/')[1].split(/[/?]/)[0];

    // Unlike returns, a complaint needs no delivered/eligibility window — it
    // can be raised on a still-pending order (e.g. "delivery delay"), so no
    // seller-order status fast-forwarding is needed here at all.
    await page.goto(`/track-order/${orderId}`);
    await page.getByText('Contact support', { exact: true }).click();
    await page.getByPlaceholder('Describe what went wrong...').fill('Order has not shipped in 3 days.');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByText('Message sent — the seller will respond soon')).toBeVisible();

    // The actual regression guard: a live "Complaint Open" row now appears
    // in the "Need help?" sidebar, distinct from the always-available
    // "Contact support" entry — proving the customer's own submission is
    // now visible to them, not just fired-and-forgotten.
    const complaintLink = page.getByRole('link', { name: /complaint open/i });
    await expect(complaintLink).toBeVisible();
    const href = await complaintLink.getAttribute('href');
    const complaintId = href!.split('/complaints/')[1];

    const ADMIN_EMAIL = 'admin@example.com';
    const ADMIN_PASSWORD = 'ChangeMe123!';
    const loginRes = await request.post('http://localhost:5050/api/auth/admin/login', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    const { data: session } = await loginRes.json();
    const adminAuth = { headers: { Authorization: `Bearer ${session.token}` } };

    const replyRes = await request.post(`http://localhost:5050/api/complaints/${complaintId}/messages`, {
      data: { message: 'Apologies for the delay — dispatching today.' },
      ...adminAuth,
    });
    expect(replyRes.ok()).toBe(true);

    // The core fix: the seller's/admin's reply must actually reach the customer.
    await page.goto(`/complaints/${complaintId}`);
    await expect(page.getByText('Apologies for the delay — dispatching today.')).toBeVisible();

    // Bidirectional: the customer can reply back, and it's visible immediately.
    await page.getByPlaceholder('Type a reply...').fill('Thank you, appreciated!');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('Thank you, appreciated!')).toBeVisible();

    const resolveRes = await request.patch(`http://localhost:5050/api/complaints/${complaintId}/resolve`, {
      data: { resolution: 'Order dispatched, tracking shared with customer.' },
      ...adminAuth,
    });
    expect(resolveRes.ok()).toBe(true);

    await page.goto(`/complaints/${complaintId}`);
    await expect(page.getByText('Order dispatched, tracking shared with customer.')).toBeVisible();
  });
});

test.describe('Customer: cart', () => {
  // Regression guard: ProductCard's "Add to cart" button (used on the
  // listing page, homepage, and wishlist) used to dispatch a Redux-only
  // action that never hit the cart API. That looked fine in the moment —
  // toast fired, navbar badge went up — but the item was never actually
  // saved, so the basket appeared empty the moment CartPage fetched the
  // real server-side cart. The product details page's own "Add to Basket"
  // button was unaffected, since it already went through the real API.
  test('adding an item from a product card on the listing page persists to the basket', async ({ page }) => {
    const email = uniqueEmail();

    await page.goto('/signup');
    await page.fill('#name', 'E2E Cart Customer');
    await page.fill('#email', email);
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.check('#terms');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/');

    await page.goto('/products');
    const firstCard = page.locator('a.group').first();
    await firstCard.hover();
    await firstCard.getByRole('button', { name: /^add .*to cart$/i }).click();
    await expect(page.getByText(/added to cart/i)).toBeVisible();

    await page.goto('/cart');
    await expect(page.getByText('Your basket is empty')).toHaveCount(0);
    await expect(page.getByText('Shopping Basket')).toBeVisible();
  });
});
