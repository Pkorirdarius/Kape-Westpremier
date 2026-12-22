import { expect, test, type Page } from '@playwright/test';
import { gotoApp } from './helpers';
import { installApiMocks } from './mocks';

// A leaked Material Symbols ligature is a lowercase name with underscores
// (for example `square_foot`). Uppercase navigation labels such as FACILITIES
// are legitimate body text and must not fail this check.
const LIGATURE_PATTERNS = [/[a-z]+_[a-z_]+/];

async function expectNoLigatureText(page: Page): Promise<void> {
  const text = await page.locator('body').innerText();
  for (const pattern of LIGATURE_PATTERNS) {
    expect(text).not.toMatch(pattern);
  }
}

async function expectBedFirst(page: Page, roomId: string, src: string): Promise<void> {
  const article = page.locator(`article#${roomId}`);
  await expect(article).toBeVisible();
  await expect(article.locator('img').first()).toHaveAttribute('src', src);
  await expect(article.locator('svg').first()).toBeVisible();
}

test.describe('room imagery and inline icons', () => {
  test('English rooms page leads with bed photos and has no icon ligatures', async ({ page }) => {
    await installApiMocks(page);
    await gotoApp(page, '/rooms');

    await expect(page.getByRole('heading', { name: /Choose your kind of calm/i })).toBeVisible();
    await expectBedFirst(page, 'superior', '/images/room-superior-3.webp');
    await expectBedFirst(page, 'deluxe', '/images/room-deluxe-2.webp');
    await expectNoLigatureText(page);
    // Each room card renders the amenity inside a wrapper span, so getByText
    // matches two nested elements per card. Assert on cards, not raw matches.
    await expect(page.locator('article').filter({ hasText: 'Ironing Facilities' })).toHaveCount(4);
    await expect(page.getByText('Ironing box')).toHaveCount(0);
  });

  test('Swahili rooms page keeps the same images and labels', async ({ page }) => {
    await installApiMocks(page);
    await gotoApp(page, '/sw/rooms');

    await expect(page.getByRole('heading', { name: /Chagua aina yako ya utulivu/i })).toBeVisible();
    await expectBedFirst(page, 'superior', '/images/room-superior-3.webp');
    await expectBedFirst(page, 'deluxe', '/images/room-deluxe-2.webp');
    await expectNoLigatureText(page);
    await expect(page.locator('article').filter({ hasText: 'Vifaa vya kupasia' })).toHaveCount(4);
    await expect(page.getByText('Sanduku la pasi')).toHaveCount(0);
  });

  test('detail anchors open on the right room in both languages', async ({ page }) => {
    await installApiMocks(page);
    await gotoApp(page, '/rooms#deluxe');
    await expect(page.locator('article#deluxe')).toBeVisible();
    await expectNoLigatureText(page);

    await gotoApp(page, '/sw/rooms#en-suite');
    await expect(page.locator('article#en-suite')).toBeVisible();
    await expectNoLigatureText(page);
  });
});

test.describe('Deluxe feature row layout', () => {
  for (const width of [320, 375, 768, 1280]) {
    test(`keeps the icon box clear of the label at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await installApiMocks(page);
      await gotoApp(page, '/rooms');

      const deluxe = page.locator('article#deluxe');
      const label = deluxe.getByText('Spacious room and bathroom', { exact: true });
      const row = label.locator('xpath=..');
      const iconBox = row.locator('svg').first().locator('xpath=..');

      await expect(label).toBeVisible();
      await expect(iconBox).toBeVisible();
      const [icon, text] = await Promise.all([
        iconBox.boundingBox(),
        label.boundingBox(),
      ]);
      expect(icon).not.toBeNull();
      expect(text).not.toBeNull();
      if (icon && text) {
        expect(icon.width).toBeGreaterThan(0);
        expect(icon.x + icon.width).toBeLessThanOrEqual(text.x + 1);
      }
    });
  }
});
