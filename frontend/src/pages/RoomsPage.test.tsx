import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLanguage } from '../i18n';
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
  setLanguage('en', false);
  vi.stubGlobal('fetch', vi.fn(async () => roomResponse()));
});

afterEach(() => {
  setLanguage('en', false);
  vi.unstubAllGlobals();
});

function renderRooms(path = '/rooms') {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { retry: false },
    mutations: { retry: false },
  });
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <MemoryRouter initialEntries={[path]}>
          <RoomsPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function roomArticle(container: HTMLElement, id: string): HTMLElement {
  const article = container.querySelector<HTMLElement>(`article#${id}`);
  if (!article) throw new Error(`missing room ${id}`);
  return article;
}

describe('RoomsPage', () => {
  it('renders room images and amenity icons without ligature text', () => {
    renderRooms();

    expect(screen.getAllByAltText(/bed|kitanda/i).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/[A-Z_]{4,}|[a-z]+_[a-z_]+/);
  });

  it('shows server-calculated bed-and-breakfast starting rates', async () => {
    renderRooms();

    expect(await screen.findAllByText('KES 7,000 per night')).toHaveLength(3);
    expect(screen.getByText('KES 10,000 per night')).toBeInTheDocument();
  });

  it('leads Superior and Deluxe with the bed photo', () => {
    const { container } = renderRooms();

    const superior = roomArticle(container, 'superior');
    const deluxe = roomArticle(container, 'deluxe');

    expect(within(superior).getByAltText(/King bed with orthopedic mattress/i)).toHaveAttribute(
      'src',
      '/images/room-superior-3.webp',
    );
    expect(within(deluxe).getByAltText(/Queen bed with orthopedic mattress/i)).toHaveAttribute(
      'src',
      '/images/room-deluxe-2.webp',
    );
  });

  it('lets guests switch to the next room photo without losing the bed alt text', async () => {
    const user = userEvent.setup();
    const { container } = renderRooms();
    const superior = roomArticle(container, 'superior');
    const gallery = within(superior).getByRole('group');

    await user.click(within(gallery).getAllByRole('button')[1]);

    const mainPhoto = superior.querySelector('img');
    expect(mainPhoto).toHaveAttribute('src', '/images/room-superior-2.webp');
    expect(mainPhoto).toHaveAttribute('alt', /King bed with orthopedic mattress/i);
  });

  it('does not leak Material icon ligature names into the page text', () => {
    const { container } = renderRooms();
    const text = container.textContent ?? '';

    expect(text).not.toMatch(/[a-z]+_[a-z_]+/);
    expect(text).not.toMatch(/\b[A-Z_]{4,}\b/);
    expect(text).not.toContain('square_foot');
    expect(text).not.toContain('room_service');
  });

  it('deduplicates ironing and keeps the Deluxe feature row aligned', () => {
    const { container } = renderRooms();
    const text = container.textContent ?? '';

    expect(text).not.toContain('Ironing box');
    expect(text).not.toContain('Ironing stand');
    expect(screen.getAllByText('Ironing Facilities')).toHaveLength(4);

    const deluxe = roomArticle(container, 'deluxe');
    const feature = within(deluxe).getByText('Spacious room and bathroom');
    const row = feature.parentElement;
    expect(row).toHaveClass('leading-5');
    expect(row?.parentElement?.querySelector('svg')).toBeTruthy();
  });

  it('uses the same deduplicated room copy in Swahili', () => {
    setLanguage('sw', false);
    const { container } = renderRooms('/sw/rooms');

    expect(within(container).getAllByText('Vifaa vya kupasia')).toHaveLength(4);
    expect(container.textContent).not.toContain('Sanduku la pasi');
  });
});
