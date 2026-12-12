import { expect, test } from '@playwright/test';

import { gotoApp } from './helpers';
import { installApiMocks, type ApiCall } from './mocks';

test('(d) completes a sandbox gym day pass and requests the QR with its phone', async ({
  page,
}) => {
  const { calls } = await installApiMocks(page, { gymPaymentStatus: 'succeeded' });
  await gotoApp(page, '/gym');
  await page.getByRole('button', { name: 'Book a day pass' }).click();
  await page.getByLabel('Full name').fill('E2E Guest');
  await page.getByLabel('Phone number').fill('0712 345 678');
  await page.getByRole('button', { name: 'Pay & reserve' }).click();

  await expect(page.getByRole('heading', { name: 'Day pass confirmed' })).toBeVisible();
  await expect(page.getByText('GYM-E2E-0001', { exact: true })).toBeVisible();
  const qr = page.getByRole('img', { name: /QR code for day pass GYM-E2E-0001/ });
  await expect(qr).toHaveAttribute(
    'src',
    '/api/v1/facilities/gym/day-passes/GYM-E2E-0001/qr/?token=gym-qr-token',
  );

  const created = calls.find(
    (call: ApiCall) =>
      call.method === 'POST' && call.path === '/facilities/gym/day-passes/',
  );
  const initiated = calls.find(
    (call: ApiCall) =>
      call.method === 'POST' &&
      call.path === '/payments/gym/day-passes/GYM-E2E-0001/',
  );
  const detail = calls.find(
    (call: ApiCall) =>
      call.method === 'GET' && call.path === '/facilities/gym/day-passes/GYM-E2E-0001/',
  );
  expect((created?.body as Record<string, unknown> | undefined)?.phone).toBe(
    '254712345678',
  );
  expect((initiated?.body as Record<string, unknown> | undefined)?.phone).toBe(
    '254712345678',
  );
  expect(new URLSearchParams(detail?.query ?? '').get('phone')).toBe('254712345678');
});
