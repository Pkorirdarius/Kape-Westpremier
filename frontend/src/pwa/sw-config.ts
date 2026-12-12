/**
 * Shared service-worker settings for the staff PWA.
 *
 * The build config and the tests import the same constants so the generated
 * worker cannot drift from the documented safety rules: only the app shell is
 * precached, every API/payment/callback request is NetworkOnly, and guest
 * routes are never handled by the worker.
 */

import type { BrandConfig } from '../config/hotel';

export const PWA_CACHE_PREFIX = 'wp-front-desk';
export const SERVICE_WORKER_URL = '/sw.js';
export const MANIFEST_URL = '/manifest.webmanifest';
export const OFFLINE_URL = '/offline.html';
export const OFFLINE_URL_SW = '/offline-sw.html';

export const STAFF_PATHS = ['/dashboard', '/content-review'] as const;
export const SW_PATH_PREFIX = '/sw';

/** All methods must be listed: Workbox routes are method-specific. */
export const NETWORK_ONLY_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

/** Any URL with one of these path segments is live data, never a cache entry. */
export const SENSITIVE_URL_PATTERN =
  /(?:^|\/)(?:api|payments?|callbacks?|ipn|webhooks?|mpesa)(?:\/|\?|$)/i;

export function isStaffPath(pathname: string): boolean {
  const bare = pathname.startsWith(`${SW_PATH_PREFIX}/`)
    ? pathname.slice(SW_PATH_PREFIX.length)
    : pathname;
  return (STAFF_PATHS as readonly string[]).includes(bare.replace(/\/+$/, '') || '/');
}

export function isSwStaffPath(pathname: string): boolean {
  return pathname.startsWith(`${SW_PATH_PREFIX}/`) && isStaffPath(pathname);
}

export function isEnStaffPath(pathname: string): boolean {
  return !pathname.startsWith(`${SW_PATH_PREFIX}/`) && isStaffPath(pathname);
}

export interface PwaEnvironment {
  pathname: string;
  production: boolean;
  secureContext: boolean;
  hasServiceWorker: boolean;
}

/** Registration happens only on staff pages, over HTTPS, in production builds. */
export function canRegisterFrontDeskPwa(environment: PwaEnvironment): boolean {
  return (
    environment.production &&
    environment.secureContext &&
    environment.hasServiceWorker &&
    isStaffPath(environment.pathname)
  );
}

export function matchesSensitiveUrl(url: string): boolean {
  return SENSITIVE_URL_PATTERN.test(url);
}

/** Explicit NetworkOnly routes, including non-GET writes. */
export function networkOnlyRoutes() {
  return NETWORK_ONLY_METHODS.map((method) => ({
    urlPattern: SENSITIVE_URL_PATTERN,
    handler: 'NetworkOnly' as const,
    method,
    options: { cacheName: null },
  }));
}

export function pwaManifest(brand: BrandConfig) {
  return {
    name: `${brand.shortName} Front Desk`,
    short_name: 'WP Desk',
    description: 'Front desk dashboard for hotel staff.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone' as const,
    background_color: '#0B3B2E',
    theme_color: '#0B3B2E',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable' as const,
      },
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  };
}

export function workboxOptions() {
  return {
    cacheId: PWA_CACHE_PREFIX,
    cleanupOutdatedCaches: true,
    // Workbox adds a catch-all index.html NavigationRoute by default. Guests
    // must keep using the network, so the worker handles navigations only via
    // the explicit staff routes below.
    navigateFallback: null,
    globDirectory: 'dist',
    // App shell only. Guest room photography, CMS data and API responses are
    // deliberately absent from the precache manifest.
    globPatterns: [
      'index.html',
      'offline.html',
      'offline-sw.html',
      'favicon-32.png',
      'apple-touch-icon.png',
      'icons/*.png',
      'fonts/*.woff2',
      'assets/**/*.{js,css}',
    ],
    runtimeCaching: [
      // First match wins. These routes must stay ahead of the offline
      // navigation routes so a failed POST is never answered with a page.
      ...networkOnlyRoutes(),
      {
        // Keep this function self-contained: workbox-build serialises the
        // callback source into sw.js and does not carry imported helpers over.
        urlPattern: ({ url, request }: { url: URL; request: Request }) => {
          const path = url.pathname;
          if (!path.startsWith('/sw/')) return false;
          const bare = path.slice(3).replace(/\/+$/, '') || '/';
          return (
            request.mode === 'navigate' &&
            (bare === '/dashboard' || bare === '/content-review')
          );
        },
        handler: 'NetworkOnly' as const,
        options: { precacheFallback: { fallbackURL: OFFLINE_URL_SW } },
      },
      {
        urlPattern: ({ url, request }: { url: URL; request: Request }) => {
          const path = url.pathname;
          if (path.startsWith('/sw/')) return false;
          const bare = path.replace(/\/+$/, '') || '/';
          return (
            request.mode === 'navigate' &&
            (bare === '/dashboard' || bare === '/content-review')
          );
        },
        handler: 'NetworkOnly' as const,
        options: { precacheFallback: { fallbackURL: OFFLINE_URL } },
      },
    ],
  };
}
