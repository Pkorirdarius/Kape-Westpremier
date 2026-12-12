/** Remove only caches created by this app, never browser or third-party caches. */

import { PWA_CACHE_PREFIX } from './sw-config';

export async function clearFrontDeskAppCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;

  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key.startsWith(`${PWA_CACHE_PREFIX}-`))
      .map((key) => caches.delete(key)),
  );
}
