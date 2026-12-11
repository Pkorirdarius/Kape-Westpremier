import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { I18nProvider } from '../i18n-context';
import { RoomsPage } from './RoomsPage';

describe('RoomsPage', () => {
  it('renders room images and amenity icons without ligature text', () => {
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={['/rooms']}>
          <RoomsPage />
        </MemoryRouter>
      </I18nProvider>,
    );

    expect(screen.getAllByAltText(/bed|kitanda/i).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/[A-Z_]{4,}|[a-z]+_[a-z_]+/);
  });
});
