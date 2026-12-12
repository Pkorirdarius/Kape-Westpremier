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
          .map((element) => ({
            element,
            nodes: element.childNodes,
          }))
          .flatMap((nodes) =>
            Array.from(nodes.nodes)
              .filter((node) => node.nodeType === Node.TEXT_NODE)
              .map((node) => ({
                text: node.textContent?.trim() ?? '',
                html: nodes.element.outerHTML.slice(0, 240),
              })),
          )
          .filter(
            ({ text }) =>
              /^[A-Z_]{4,}$/.test(text) ||
              /[a-z]+_[a-z_]+/.test(text),
          ),
      );
      expect(leaks).toEqual([]);
    }
  });

  test('room cards stay within 320, 375, 768 and 1280 px widths', async ({ page }) => {
    await installApiMocks(page);

    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await gotoApp(page, '/rooms');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    }
  });
});
