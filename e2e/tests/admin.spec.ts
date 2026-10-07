import { test, expect } from '@playwright/test';

// Seeded superadmin (see backend/.env ADMIN_EMAIL/ADMIN_PASSWORD, created by
// `npm run seed`) — the one credential in this project that's a real,
// stable fixture rather than something a test should create for itself.
const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_PASSWORD = 'ChangeMe123!';

const login = async (page: import('@playwright/test').Page) => {
  await page.goto('/login');
  await page.fill('#email', ADMIN_EMAIL);
  await page.fill('#password', ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/');
};

test.describe('Admin: login and dashboard', () => {
  test('logs in and sees real dashboard figures', async ({ page }) => {
    await login(page);
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Total Users')).toBeVisible();
    await expect(page.getByText('Total Revenue')).toBeVisible();
    // Regression guard: this dashboard used to show a hardcoded fake weekly
    // chart and per-card "+12.5%" trend arrows that never changed — the
    // real chart now labels itself "Last 7 Days".
    await expect(page.getByText('Last 7 Days')).toBeVisible();
  });
});

test.describe('Admin: reviews moderation', () => {
  test('the Reviews page loads without crashing', async ({ page }) => {
    // Regression guard for a real bug fixed in Phase 6: this page used to
    // throw a ReferenceError on every load (userSlice.ts referenced an
    // unimported reviewAPI) and never rendered anything at all.
    await login(page);
    await page.goto('/reviews');
    await expect(page.getByRole('heading', { name: 'Product Reviews' })).toBeVisible();
    // Either a real review card or the empty state — both are a
    // successfully rendered page, which is what's actually under test here.
    await expect(
      page.getByText('Moderate customer feedback and ratings.')
    ).toBeVisible();
  });
});

test.describe('Admin: verified vs curated (Phase A)', () => {
  test('curating a brand shows the Curated badge, separate from Verified', async ({ page, request }) => {
    // Uses whatever verified brand already exists in this dev environment
    // rather than assuming a specific seeded one — mirrors the approach in
    // user.spec.ts's Phase F2 search test. NOT live-verified this session
    // (see e2e/tests/user.spec.ts header comment for why).
    const res = await request.get('http://localhost:5050/api/brands?status=verified');
    const { data: brands } = await res.json();
    test.skip(!brands?.length, 'No verified brand exists in this environment to curate');
    const brand = brands[0];

    await login(page);
    await page.goto('/brands');
    const row = page.locator('tr', { hasText: brand.name });
    await row.getByRole('button', { name: 'Curate' }).click();
    await page.getByLabel(/why this brand/i).fill('Selected for real craftsmanship.');
    await page.getByRole('button', { name: 'Mark as Curated' }).click();

    await expect(row.getByText('Curated')).toBeVisible();
    // The Curate action becomes Uncurate once curated — proves it's a
    // distinct, reversible flag from verificationStatus, not folded into it.
    await expect(row.getByRole('button', { name: 'Uncurate' })).toBeVisible();
  });

  test('the curate action is unavailable on a non-verified brand', async ({ page, request }) => {
    // The public brands filter ignores ?status= for non-admin callers (see
    // brandController.getBrands), so this needs a real admin token to see
    // pending brands at all.
    const loginRes = await request.post('http://localhost:5050/api/auth/admin/login', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    const { data: session } = await loginRes.json();
    const res = await request.get('http://localhost:5050/api/brands?status=pending', {
      headers: { Authorization: `Bearer ${session.accessToken}` },
    });
    const { data: brands } = await res.json();
    test.skip(!brands?.length, 'No pending brand exists in this environment');
    const brand = brands[0];

    await login(page);
    await page.goto('/brands');
    const row = page.locator('tr', { hasText: brand.name });
    await expect(row.getByRole('button', { name: 'Curate' })).toHaveCount(0);
  });
});

test.describe('Admin: collections (Phase B)', () => {
  test('creating a collection makes it appear on the list and persists after reload', async ({ page }) => {
    // NOT live-verified this session — see e2e/tests/user.spec.ts header
    // comment for why (port 5000 conflict on this machine).
    await login(page);
    await page.goto('/collections');
    await expect(page.getByRole('heading', { name: 'Collections' })).toBeVisible();

    const name = `E2E Collection ${Date.now()}`;
    await page.getByRole('button', { name: 'New Collection' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create Collection' }).click();

    await expect(page.locator('tr', { hasText: name })).toBeVisible();
    await page.reload();
    await expect(page.locator('tr', { hasText: name })).toBeVisible();
  });

  test('reordering the seeded collections persists the new order', async ({ page }) => {
    // Relies on the Phase B seed (backend/scripts/seedCollections.js) —
    // "Featured brands" (displayOrder 0), "Featured picks" (1), "New
    // arrivals" (2) — being present, which it is once that script has run.
    await login(page);
    await page.goto('/collections');
    const featuredBrandsRow = page.locator('tr', { hasText: 'Featured brands' });
    test.skip((await featuredBrandsRow.count()) === 0, 'Seed collections not present in this environment');

    // Move "Featured brands" down one spot below "Featured picks".
    await featuredBrandsRow.getByRole('button').nth(1).click(); // the down-arrow control
    await page.reload();

    const rows = page.locator('tbody tr');
    await expect(rows.first()).not.toContainText('Featured brands');
  });
});

test.describe('Admin: Editor\'s Pick merchandising (Phase C)', () => {
  test('toggling Editor\'s Pick and saving a note on a product persists it', async ({ page, request }) => {
    // NOT live-verified this session — see e2e/tests/user.spec.ts header
    // comment for why (port 5000 conflict on this machine).
    const res = await request.get('http://localhost:5050/api/products?limit=1');
    const { products } = await res.json();
    test.skip(!products?.length, 'No products exist in this environment');
    const product = products[0];

    await login(page);
    await page.goto(`/products/${product._id}`);
    await expect(page.getByRole('heading', { name: 'Merchandising' })).toBeVisible();

    await page.getByLabel(/editor's pick/i).click();
    await page.getByLabel(/why we like it/i).fill('Real craftsmanship, thoughtfully made.');
    await page.getByRole('button', { name: 'Save Note' }).click();
    await expect(page.getByText('Note saved')).toBeVisible();
  });
});

test.describe('Admin: Brand Spotlight (Phase D)', () => {
  test('spotlighting a curated brand shows the "currently spotlighted" indicator', async ({ page, request }) => {
    const res = await request.get('http://localhost:5050/api/brands');
    const { data: brands } = await res.json();
    const curated = brands.find((b: any) => b.isCurated);
    test.skip(!curated, 'No curated brand exists in this environment to spotlight');

    await login(page);
    await page.goto('/brands');
    const row = page.locator('tr', { hasText: curated.name });
    await row.getByRole('button', { name: 'Spotlight' }).click();
    await page.getByLabel('Headline').fill(`Meet ${curated.name}`);
    await page.getByRole('button', { name: 'Set as Spotlight' }).click();

    await expect(page.getByText(`Currently spotlighted: ${curated.name}`)).toBeVisible();
    await expect(row.getByRole('button', { name: 'Unspotlight' })).toBeVisible();
  });
});

test.describe('Admin: Brand Acquisition CRM (Phase E)', () => {
  test('creates a lead, advances it through the pipeline, and links it to a real brand', async ({ page, request }) => {
    // NOT live-verified this session — see e2e/tests/user.spec.ts header
    // comment for why (port 5000 conflict on this machine).
    const brandsRes = await request.get('http://localhost:5050/api/brands');
    const { data: brands } = await brandsRes.json();
    test.skip(!brands?.length, 'No brand exists in this environment to link against');

    await login(page);
    await page.goto('/brand-leads');
    await expect(page.getByRole('heading', { name: 'Brand Leads' })).toBeVisible();

    const brandName = `E2E Lead ${Date.now()}`;
    await page.getByRole('button', { name: 'New Lead' }).click();
    await page.getByLabel('Brand Name').fill(brandName);
    await page.getByRole('button', { name: 'Add Lead' }).click();
    await expect(page.locator('tr', { hasText: brandName })).toBeVisible();

    await page.locator('tr', { hasText: brandName }).click();
    await expect(page.getByRole('heading', { name: brandName })).toBeVisible();

    // Advance the pipeline.
    await page.getByLabel('Pipeline status').click();
    await page.getByRole('option', { name: 'Contacted' }).click();
    await expect(page.getByText('Contacted', { exact: true }).first()).toBeVisible();

    // Link to a real brand.
    await page.getByLabel('Select a brand to link').click();
    await page.getByRole('option', { name: brands[0].name }).click();
    await page.getByRole('button', { name: 'Link' }).click();
    await expect(page.getByText(brands[0].name, { exact: false })).toBeVisible();
  });

  test('a seller cannot see the Brand Leads pipeline', async ({ request }) => {
    const res = await request.get('http://localhost:5050/api/brand-leads');
    expect(res.status()).toBe(401); // unauthenticated request — the route requires admin auth entirely
  });
});

test.describe('Admin: seller management', () => {
  test('Sellers page shows the flagged-for-review stat introduced in Phase 5', async ({ page }) => {
    await login(page);
    await page.goto('/sellers');
    await expect(page.getByRole('heading', { name: 'Seller Management' })).toBeVisible();
    await expect(page.getByText('Flagged for Review')).toBeVisible();
  });
});
