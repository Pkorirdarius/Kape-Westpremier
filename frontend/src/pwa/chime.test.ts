import { afterEach, describe, expect, it, vi } from 'vitest';

import { playNewBookingChime } from './chime';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('playNewBookingChime', () => {
  it('plays a short local tone when Web Audio is available', () => {
    const start = vi.fn();
    const stop = vi.fn();
    const close = vi.fn().mockResolvedValue(undefined);

    class FakeAudioContext {
      currentTime = 0;
      destination = {};
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start,
          stop,
          onended: null,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
      close() {
        return close();
      }
    }

    vi.stubGlobal('AudioContext', FakeAudioContext);

    expect(playNewBookingChime()).toBe(true);
    expect(start).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('is safe when Web Audio is unavailable or blocked', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(playNewBookingChime()).toBe(false);

    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('blocked');
        }
      },
    );
    expect(playNewBookingChime()).toBe(false);
  });
});
