import { describe, expect, it } from 'vitest';

import { translations } from './i18n';

describe('translation parity', () => {
  it('provides non-empty English and Kiswahili copy for every key', () => {
    const incomplete = Object.entries(translations)
      .filter(([, entry]) => !entry.en.trim() || !entry.sw.trim())
      .map(([key]) => key);

    expect(incomplete).toEqual([]);
  });
});
