import { expect, test } from '@playwright/test';

import { gotoApp } from './helpers';
import { installApiMocks } from './mocks';

const publicId = '123e4567-e89b-12d3-a456-426614174000';

for (const scenario of [
  {
    path: `/payment/return/${publicId}`,
    status: 'succeeded' as const,
    heading: 'Payment received',
  },
  {
    path: `/payment/cancel/${publicId}`,
    status: 'cancelled' as const,
    heading: 'Payment cancelled',
  },
]) {
  test(`(b) verifies a hosted-card ${scenario.status} return from the server`, async ({
    page,
  }) => {
    const { calls } = await installApiMocks(page, {
      cardReturnStatus: scenario.status,
    });
    await gotoApp(page, scenario.path);
    await page.getByLabel('Booking reference').fill('WP-E2E-0001');
    await page.getByLabel('Email address').fill('guest@example.test');
    await page.getByRole('button', { name: 'Check status' }).click();

    await expect(page.getByRole('heading', { name: scenario.heading })).toBeVisible();
    expect(
      calls.some(
        (call) =>
          call.method === 'POST' &&
          call.path === `/payments/card/${publicId}/return/`,
      ),
    ).toBe(true);
  });
}
