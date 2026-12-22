import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { I18nProvider, useI18n } from './i18n-context';
import { LANGUAGE_CHANGE_EVENT, setLanguage } from './i18n';
import { queryKeys } from './lib/query/keys';
import { setPendingBadge } from './pwa/badge';
import {
  addDaysISO,
  escapeHtml,
  isValidEmail,
  isValidKenyanPhone,
  newRequestId,
  nightsBetween,
  pad,
} from './utils';

describe('date and string utilities', () => {
  it('returns zero nights for missing, invalid or reversed dates', () => {
    expect(nightsBetween('', '2026-05-02')).toBe(0);
    expect(nightsBetween('2026-05-01', '')).toBe(0);
    expect(nightsBetween('not-a-date', '2026-05-02')).toBe(0);
    expect(nightsBetween('2026-05-01', 'not-a-date')).toBe(0);
    expect(nightsBetween('2026-05-02', '2026-05-01')).toBe(0);
  });

  it('counts nights and shifts dates across month boundaries', () => {
    expect(nightsBetween('2026-05-01', '2026-05-04')).toBe(3);
    expect(addDaysISO('2026-01-30', 3)).toBe('2026-02-02');
    expect(pad(7)).toBe('07');
  });

  it('validates emails and Kenyan phone numbers', () => {
    expect(isValidEmail(' guest@example.com ')).toBe(true);
    expect(isValidEmail('guest@localhost')).toBe(false);
    expect(isValidKenyanPhone('0712 345 678')).toBe(true);
    expect(isValidKenyanPhone('+254 712 345 678')).toBe(true);
    expect(isValidKenyanPhone('254110123456')).toBe(true);
    expect(isValidKenyanPhone('+1 555 0100')).toBe(false);
  });

  it('escapes HTML and generates a request id', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&#039;&lt;/a&gt;',
    );
    expect(newRequestId()).toMatch(/^(?:[0-9a-f-]{36}|req-\d+-[0-9a-z]+)$/i);
  });
});

describe('query key defaults and badge helpers', () => {
  it('uses stable defaults for optional filter parameters', () => {
    expect(queryKeys.menu()).toEqual(['menu', {}]);
    expect(queryKeys.conferenceAvailability()).toEqual(['conference-availability', {}]);
    expect(queryKeys.gymAvailability()).toEqual(['gym-availability', 'today']);
    expect(queryKeys.bankTransferQueue()).toEqual(['frontdesk', 'bank-transfers', '', '']);
    expect(queryKeys.paymentReport('2026-01-01', '2026-01-31')).toEqual([
      'staff',
      'reports',
      'payments',
      '2026-01-01',
      '2026-01-31',
      '',
      '',
      '',
    ]);
  });

  it('sets and clears the app badge when supported, and tolerates errors', () => {
    const setAppBadge = vi.fn(async () => undefined);
    const clearAppBadge = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'setAppBadge', {
      configurable: true,
      value: setAppBadge,
    });
    Object.defineProperty(navigator, 'clearAppBadge', {
      configurable: true,
      value: clearAppBadge,
    });

    setPendingBadge(2);
    setPendingBadge(0);
    expect(setAppBadge).toHaveBeenCalledWith(2);
    expect(clearAppBadge).toHaveBeenCalledTimes(1);

    Object.defineProperty(navigator, 'setAppBadge', {
      configurable: true,
      value: () => Promise.reject(new Error('unsupported')),
    });
    expect(() => setPendingBadge(3)).not.toThrow();
  });
});

describe('I18nProvider', () => {
  it('toggles language and falls back when a language-change event has no detail', async () => {
    const user = userEvent.setup();
    setLanguage('en', false);

    function Probe() {
      const { language, toggleLanguage } = useI18n();
      return (
        <div>
          <span data-testid="language">{language}</span>
          <button type="button" onClick={toggleLanguage}>
            Toggle
          </button>
        </div>
      );
    }

    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Toggle' }));
    expect(screen.getByTestId('language')).toHaveTextContent('sw');

    document.dispatchEvent(new CustomEvent(LANGUAGE_CHANGE_EVENT));
    expect(screen.getByTestId('language')).toHaveTextContent('sw');
    setLanguage('en', false);
  });

  it('throws when useI18n is used outside the provider', () => {
    function Outside() {
      useI18n();
      return null;
    }

    expect(() => render(<Outside />)).toThrow('useI18n must be used inside I18nProvider');
  });
});
