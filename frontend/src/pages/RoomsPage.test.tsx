import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setLanguage } from '../i18n';
import { I18nProvider } from '../i18n-context';
import { RoomsPage } from './RoomsPage';

beforeEach(() => {
  setLanguage('en', false);
});

afterEach(() => {
  setLanguage('en', false);
});

function renderRooms() {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={['/rooms']}>
        <RoomsPage />
      </MemoryRouter>
    </I18nProvider>,
  );
}

function roomArticle(container: HTMLElement, id: string): HTMLElement {
  const article = container.querySelector<HTMLElement>(`article#${id}`);
  if (!article) throw new Error(`missing room ${id}`);
  return article;
}

describe('rooms imagery and amenity rows', () => {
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
    expect(mainPhoto).toHaveAttribute('src', '/images/room-standard.webp');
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
    expect(row).toHaveClass('min-w-0');
    expect(row?.querySelector('.amenity-icon-box')).toBeTruthy();
    expect(row?.querySelector('.amenity-icon-box')).toHaveClass('shrink-0');
  });

  it('uses the same deduplicated room copy in Swahili', () => {
    setLanguage('sw', false);
    const { container } = render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/sw/rooms']}>
          <RoomsPage />
        </MemoryRouter>
      </I18nProvider>,
    );

    expect(within(container).getAllByText('Vifaa vya kupasia')).toHaveLength(4);
    expect(container.textContent).not.toContain('Sanduku la pasi');
  });
});
