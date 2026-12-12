import { afterEach, describe, expect, it, vi } from 'vitest';

import { setPendingBadge } from './badge';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('setPendingBadge', () => {
  it('shows the pending count and clears it when the queue is empty', () => {
    const setAppBadge = vi.fn().mockResolvedValue(undefined);
    const clearAppBadge = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { setAppBadge, clearAppBadge });

    setPendingBadge(3);
    setPendingBadge(0);

    expect(setAppBadge).toHaveBeenCalledWith(3);
    expect(clearAppBadge).toHaveBeenCalledOnce();
  });

  it('is safe where the Badging API is unavailable', () => {
    vi.stubGlobal('navigator', {});
    expect(() => setPendingBadge(2)).not.toThrow();
  });
});
