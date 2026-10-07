import { test, expect } from '@playwright/test';

const uniqueEmail = () => `e2e-seller-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.com`;

test.describe('Seller: signup and dashboard', () => {
  test('can register and land on a working dashboard, not stuck loading forever', async ({ page }) => {
    const email = uniqueEmail();

    await page.goto('/register');
    await page.fill('#name', 'E2E Test Seller');
    await page.fill('#email', email);
    await page.fill('#phone', '9999999999');
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.click('button[type="submit"]');

    // No mail integration configured in this environment — registration
    // activates immediately rather than requiring a verification code.
    await expect(page).toHaveURL('/', { timeout: 10_000 });

    // Regression guard for a real bug fixed in Phase 6: on a failed stats
    // fetch, `loading || !stats` in Dashboard.tsx never resolved once
    // `loading` went false but `stats` stayed null forever — the spinner
    // never went away. A brand new seller with zero orders is exactly the
    // "stats look empty" case that must still resolve to a real dashboard.
    await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Total Revenue')).toBeVisible();
  });
});

test.describe('Seller: reviews page', () => {
  test('loads real data instead of the admin-only endpoint it used to call (always 403)', async ({ page }) => {
    const email = uniqueEmail();
    await page.goto('/register');
    await page.fill('#name', 'E2E Reviews Seller');
    await page.fill('#email', email);
    await page.fill('#phone', '9999999999');
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL('/', { timeout: 10_000 });

    await page.goto('/reviews');
    await expect(page.getByRole('heading', { name: 'Reviews & Ratings' })).toBeVisible();
    // A seller with no products yet has zero reviews — the meaningful
    // assertion is that the page renders its real empty state instead of
    // silently failing on a 403 from the wrong endpoint.
    await expect(page.getByText('Average Rating')).toBeVisible();
    await expect(page.getByText(/Failed to fetch reviews/i)).not.toBeVisible();
  });
});
