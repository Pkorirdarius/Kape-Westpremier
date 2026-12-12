import { describe, expect, it } from 'vitest';

import { hotelFromEnv } from '../config/hotel';
import {
  isEnStaffPath,
  isStaffPath,
  isSwStaffPath,
  matchesSensitiveUrl,
  networkOnlyRoutes,
  pwaManifest,
  workboxOptions,
} from './sw-config';

describe('staff PWA build configuration', () => {
  it('registers only on staff routes in both languages', () => {
    expect(isStaffPath('/dashboard')).toBe(true);
    expect(isStaffPath('/content-review')).toBe(true);
    expect(isStaffPath('/sw/dashboard')).toBe(true);
    expect(isStaffPath('/sw/content-review')).toBe(true);
    expect(isEnStaffPath('/dashboard')).toBe(true);
    expect(isSwStaffPath('/sw/dashboard')).toBe(true);
    expect(isStaffPath('/')).toBe(false);
    expect(isStaffPath('/rooms')).toBe(false);
    expect(isStaffPath('/booking')).toBe(false);
    expect(isStaffPath('/api/v1/staff/auth/me/')).toBe(false);
  });

  it('treats API, payment and callback URLs as sensitive on every method', () => {
    expect(matchesSensitiveUrl('https://backend.example/api/v1/staff/auth/me/')).toBe(true);
    expect(matchesSensitiveUrl('/api/v1/payments/initiate/')).toBe(true);
    expect(matchesSensitiveUrl('/payments/ipn/?provider=mpesa')).toBe(true);
    expect(matchesSensitiveUrl('/callbacks/bank-transfer/')).toBe(true);
    expect(matchesSensitiveUrl('/webhooks/payment/')).toBe(true);
    expect(matchesSensitiveUrl('/images/room.webp')).toBe(false);
    expect(matchesSensitiveUrl('/dashboard')).toBe(false);

    const routes = networkOnlyRoutes();
    expect(routes.map((route) => route.method)).toEqual([
      'GET',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
    ]);
    expect(routes.every((route) => route.handler === 'NetworkOnly')).toBe(true);
    expect(routes.every((route) => route.options.cacheName === null)).toBe(true);
  });

  it('precache only the app shell and route offline staff pages per language', () => {
    const workbox = workboxOptions();
    expect(workbox.cleanupOutdatedCaches).toBe(true);
    expect(workbox.navigateFallback).toBeNull();
    expect(workbox.globPatterns).toContain('index.html');
    expect(workbox.globPatterns).toContain('offline.html');
    expect(workbox.globPatterns).toContain('offline-sw.html');
    expect(workbox.globPatterns.some((pattern) => pattern.includes('images/'))).toBe(false);
    expect(workbox.globPatterns.some((pattern) => pattern.includes('api'))).toBe(false);

    const offlineRoutes = workbox.runtimeCaching.slice(-2);
    expect(
      offlineRoutes.map((route) =>
        'precacheFallback' in route.options
          ? route.options.precacheFallback.fallbackURL
          : null,
      ),
    ).toEqual(['/offline-sw.html', '/offline.html']);
  });

  it('ships an installable staff manifest with versionable cache names', () => {
    const brand = hotelFromEnv({});
    const manifest = pwaManifest(brand);
    expect(manifest.name).toBe(`${brand.shortName} Front Desk`);
    expect(manifest.short_name).toBe('WP Desk');
    expect(manifest.start_url).toBe('/dashboard');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual([
      '192x192',
      '512x512',
      '512x512',
      '180x180',
    ]);
    expect(manifest.icons[2].purpose).toBe('maskable');
    expect(workboxOptions().cacheId).toContain('front-desk');
  });
});
