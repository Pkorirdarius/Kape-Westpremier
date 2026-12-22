import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '../components/ToastProvider';
import { I18nProvider } from '../i18n-context';
import { createQueryClient } from '../lib/query/queryClient';
import { HomePage } from './HomePage';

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

function renderHome() {
  const client = createQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <HomePage />
          </MemoryRouter>
        </ToastProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => roomResponse()));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('home hero slideshow', () => {
  it('shows the real hotel photos and lets guests choose a slide', async () => {
    const user = userEvent.setup();
    renderHome();

    const building = screen.getByAltText(/Aerial view of the new/);
    const hall = screen.getByAltText(/A hallway and meeting space/);
    expect(building.className).toContain('opacity-100');
    expect(hall.className).toContain('opacity-0');

    await user.click(screen.getByRole('button', { name: 'The halls' }));

    expect(hall.className).toContain('opacity-100');
    expect(building.className).toContain('opacity-0');
    expect(screen.getByText('Meeting rooms ready when you are')).toBeInTheDocument();
  });

  it('includes all the parking photos and the two extra slides', () => {
    renderHome();

    expect(screen.getAllByAltText(/secure parking area/i)).toHaveLength(3);
    expect(screen.getByAltText(/^A view around/)).toBeInTheDocument();
    expect(screen.getByAltText(/^Another view around/)).toBeInTheDocument();
  });

  it('uses the new opening year', () => {
    renderHome();
    expect(screen.getByText(/Since 2026/)).toBeInTheDocument();
  });

  it('shows room starting prices returned by the server', async () => {
    renderHome();

    expect(await screen.findAllByText(/From KES 7,000 per night/)).toHaveLength(3);
    expect(screen.getByText(/From KES 10,000 per night/)).toBeInTheDocument();
  });
});
