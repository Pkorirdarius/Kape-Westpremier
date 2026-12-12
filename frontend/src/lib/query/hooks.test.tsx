import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createQueryClient } from './queryClient';
import {
  paymentRefetchInterval,
  useHotelSettings,
  useRooms,
  useRoomAvailability,
} from './hooks';

function makeWrapper() {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { retry: false },
    mutations: { retry: false },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function fakeResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('query hooks', () => {
  it('backoffs payment polling and stops on terminal or expired status', () => {
    expect(paymentRefetchInterval(0, 'pending')).toBe(3000);
    expect(paymentRefetchInterval(1, 'initiated')).toBe(5000);
    expect(paymentRefetchInterval(2, 'new_unknown_status')).toBe(8000);
    expect(paymentRefetchInterval(3, 'pending')).toBe(10000);
    expect(paymentRefetchInterval(4, 'pending')).toBe(10000);
    expect(paymentRefetchInterval(0, 'succeeded')).toBe(false);
    expect(paymentRefetchInterval(0, 'cancelled')).toBe(false);
    expect(paymentRefetchInterval(0, 'pending', Date.now() - 1)).toBe(false);
  });
  it('loads hotel settings', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(fakeResponse(200, { name: 'Example Hotel' })),
    );

    const { result } = renderHook(() => useHotelSettings(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.name).toBe('Example Hotel');
  });

  it('does not call the API when availability dates are missing', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderHook(
      () => useRoomAvailability({ checkin: '', checkout: '' }),
      { wrapper: makeWrapper() },
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('exposes API errors to the caller', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        fakeResponse(500, { detail: 'Server exploded' }),
      ),
    );

    const { result } = renderHook(() => useRooms(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeTruthy();
  });
});
