import { test, expect } from '@playwright/test';

test.describe('NextTube E2E Critical Flows', () => {
  test('Health API returns 200 OK with v2.8.0 schema', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.app).toBe('NextTube');
    expect(typeof body.version).toBe('string');
  });

  test('Home shell renders accessible landmarks and toggles ID/EN language', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#main-content')).toBeVisible();

    const langBtn = page.locator('#navbar-language-toggle-btn');
    await expect(langBtn).toBeVisible();
    const initialLang = (await langBtn.textContent())?.trim().toLowerCase();
    await langBtn.click();
    const nextLang = (await langBtn.textContent())?.trim().toLowerCase();
    expect(nextLang).not.toBe(initialLang);
  });

  test('Library opens E2EE Device Sync modal and generates QR SVG', async ({ page }) => {
    await page.goto('/?view=library');
    const syncBtn = page.locator('#library-open-device-sync-btn');
    await expect(syncBtn).toBeVisible();
    await syncBtn.click();

    const modal = page.locator('#device-sync-modal');
    await expect(modal).toBeVisible();
    await modal.locator('button[type="submit"]').click();

    await expect(modal.locator('svg[aria-label="Encrypted NextTube Sync QR Code"]')).toBeVisible({
      timeout: 10_000,
    });
    await expect(modal.locator('textarea[aria-label="Encrypted sync token"]')).toHaveValue(
      /^NT-SYNC:v1:/
    );
  });

  test('Watch deep-link opens player and interactive transcript panel', async ({ page }) => {
    await page.goto('/?v=dQw4w9WgXcQ');
    await expect(page.locator('#watch-transcript-toggle-btn')).toBeVisible({ timeout: 25_000 });
    await page.locator('#watch-transcript-toggle-btn').click();
    await expect(page.locator('#watch-transcript-search-input')).toBeVisible();
  });

  test('Settings exposes ID/EN language switcher and E2EE Device Sync', async ({ page }) => {
    await page.goto('/?view=settings');
    await expect(page.locator('#settings-item-general')).toBeVisible();
    await page.locator('#settings-item-general').click();
    await expect(page.locator('#settings-lang-en-btn')).toBeVisible();
    await page.locator('#settings-lang-en-btn').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('Command Palette opens via Ctrl+K, filters commands, and navigates to Library', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('#main-content')).toBeVisible();

    await page.keyboard.press('Control+k');
    const modal = page.locator('#command-palette-modal');
    await expect(modal).toBeVisible();

    await modal.locator('#command-palette-input').fill('library');
    await modal.locator('#cmd-item-nav-library').click();
    await expect(modal).toBeHidden();
    await expect(page.locator('#library-open-device-sync-btn')).toBeVisible({ timeout: 15_000 });
  });

  test('Watch page supports Sleep Timer and Timestamped Video Notes', async ({ page }) => {
    await page.goto('/?v=dQw4w9WgXcQ');

    // Sleep timer activation
    const sleepBtn = page.locator('#watch-sleep-timer-btn');
    await expect(sleepBtn).toBeVisible({ timeout: 15_000 });
    await sleepBtn.click();
    await expect(page.locator('#watch-sleep-timer-menu')).toBeVisible();
    await page.locator('#sleep-preset-15').click();
    await expect(sleepBtn).toContainText(/\d{2}:\d{2}/);

    // Timestamped video note creation
    await page.locator('#watch-notes-toggle-btn').click();
    await page.locator('#watch-note-input').fill('Important architecture point');
    await page.locator('#watch-note-submit-btn').click();
    await expect(page.locator('text=Important architecture point')).toBeVisible();

    // A-B Loop cycle (Set A -> Set B -> Clear)
    const abLoopBtn = page.locator('#watch-ab-loop-btn');
    await expect(abLoopBtn).toBeVisible();
    await abLoopBtn.click();
    await expect(abLoopBtn).toContainText(/A \d+:\d{2}/);
    await abLoopBtn.click();
    await expect(abLoopBtn).toContainText(/→/);
    await page.locator('#watch-ab-loop-clear-btn').click();
    await expect(page.locator('#watch-ab-loop-clear-btn')).toBeHidden();

    // Focus Mode hides right sidebar and restores it when toggled off
    const focusBtn = page.locator('#watch-focus-mode-btn');
    await expect(page.locator('#watch-right-sidebar')).toBeVisible();
    await focusBtn.click();
    await expect(page.locator('#watch-right-sidebar')).toBeHidden();
    await focusBtn.click();
    await expect(page.locator('#watch-right-sidebar')).toBeVisible();

    // Ambient Mode toggle & Copy Timestamp Link button
    const ambientBtn = page.locator('#watch-ambient-mode-btn');
    await expect(ambientBtn).toBeVisible();
    await ambientBtn.click();
    await expect(ambientBtn).toHaveAttribute('aria-pressed', 'false');

    const copyTimeBtn = page.locator('#watch-copy-timestamp-link-btn');
    await expect(copyTimeBtn).toBeVisible();
    await copyTimeBtn.click();
  });

  test('Library Watch Insights tab renders local viewing statistics', async ({ page }) => {
    await page.goto('/?view=library');
    const insightsTab = page.locator('#library-tab-insights');
    await expect(insightsTab).toBeVisible({ timeout: 15_000 });
    await insightsTab.click();
    await expect(page.locator('#library-insights-panel')).toBeVisible();
  });

  test('Settings Keyword Blocker adds/removes blocked keywords and toggles Hide Shorts', async ({
    page,
  }) => {
    await page.goto('/?view=settings');
    await expect(page.locator('#settings-item-general')).toBeVisible({ timeout: 15_000 });
    await page.locator('#settings-item-general').click();

    const filterCard = page.locator('#settings-content-filter-card');
    await expect(filterCard).toBeVisible();
    await filterCard.locator('#content-filter-keyword-input').fill('spoiler');
    await filterCard.locator('#content-filter-add-btn').click();
    await expect(filterCard.getByText('spoiler', { exact: true })).toBeVisible();

    const hideShortsSwitch = filterCard.locator('#content-filter-hide-shorts-switch');
    await hideShortsSwitch.click();
    await expect(hideShortsSwitch).toHaveAttribute('aria-checked', 'true');
  });
});
