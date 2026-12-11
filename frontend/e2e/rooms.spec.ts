import { test, expect } from '@playwright/test';

import { gotoApp } from './helpers';
import { installApiMocks } from './mocks';

test.describe('room imagery and icons', () => {
  test('EN and SW rooms pages have no ligature text leaks', async ({ page }) => {
    await installApiMocks(page);

    for (const language of ['en', 'sw'] as const) {
      await gotoApp(page, language === 'en' ? '/rooms' : '/sw/rooms');
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();

      const leaks = await page.locator('body *').evaluateAll((elements) =>
        elements
          .map((element) => element.childNodes)
          .flatMap((nodes) =>
            Array.from(nodes)
              .filter((node) => node.nodeType === Node.TEXT_NODE)
              .map((node) => node.textContent?.trim() ?? ''),
          )
          .filter(
            (text) =>
              /^[A-Z_]{4,}$/.test(text) ||
              /[a-z]+_[a-z_]+/.test(text),
          ),
      );
      expect(leaks).toEqual([]);
    }
  });
});
