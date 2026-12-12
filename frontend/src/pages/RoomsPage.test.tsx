import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider } from '../i18n-context';
import { createQueryClient } from '../lib/query/queryClient';
import { RoomsPage } from './RoomsPage';

function roomResponse() {
  return {
    ok: true,
    status: 200,
    headers: { get: () => 'application/json' },
    json: async () => [
      { slug: 'superior', from_price: 7000 },
      { slug: 'deluxe', from_price: 7000 },
      { slug: 'twin', from_price: 7000 },
      { slug: 'en-suite', from_price: 10000 },
    ],
    text: async () => '[]',
  } as unknown as Response;
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => roomResponse()));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RoomsPage', () => {
  it('renders room images and amenity icons without ligature text', () => {
    const client = createQueryClient();
    client.setDefaultOptions({
      queries: { retry: false },
      mutations: { retry: false },
    });
    render(
      <QueryClientProvider client={client}>
        <I18nProvider>
          <MemoryRouter initialEntries={['/rooms']}>
            <RoomsPage />
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>,
    );

    expect(screen.getAllByAltText(/bed|kitanda/i).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/[A-Z_]{4,}|[a-z]+_[a-z_]+/);
  });

  it('shows server-calculated bed-and-breakfast starting rates', async () => {
    const client = createQueryClient();
    client.setDefaultOptions({
      queries: { retry: false },
      mutations: { retry: false },
    });
    render(
      <QueryClientProvider client={client}>
        <I18nProvider>
          <MemoryRouter initialEntries={['/rooms']}>
            <RoomsPage />
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findAllByText('KES 7,000 per night')).toHaveLength(3);
    expect(screen.getByText('KES 10,000 per night')).toBeInTheDocument();
  });
});
