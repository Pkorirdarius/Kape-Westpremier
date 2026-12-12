import { afterEach, describe, expect, it, vi } from 'vitest';

import { clearFrontDeskAppCaches } from './cache';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('clearFrontDeskAppCaches', () => {
  it('deletes only caches owned by this app', async () => {
    const remove = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue([
        'wp-front-desk-precache-abc',
        'wp-front-desk-runtime-data',
        'other-app-precache',
        'workbox-precache-v2',
      ]),
      delete: remove,
    });

    await clearFrontDeskAppCaches();

    expect(remove).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalledWith('wp-front-desk-precache-abc');
    expect(remove).toHaveBeenCalledWith('wp-front-desk-runtime-data');
  });

  it('is safe where the Cache API is unavailable', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(clearFrontDeskAppCaches()).resolves.toBeUndefined();
  });
});
