import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider } from '../i18n-context';
import {
  resetPwaRegisterState,
  pwaRegisterState,
} from '../test/pwaRegisterStub';
import { FrontDeskPwaControls, isIosWithoutStandalone } from './FrontDeskPwa';
import { canRegisterFrontDeskPwa } from './sw-config';

function renderControls() {
  return render(
    <I18nProvider>
      <FrontDeskPwaControls />
    </I18nProvider>,
  );
}

beforeEach(() => {
  resetPwaRegisterState();
});

describe('staff PWA registration gate', () => {
  it('registers only for production HTTPS staff routes', () => {
    const base = {
      production: true,
      secureContext: true,
      hasServiceWorker: true,
    };

    expect(canRegisterFrontDeskPwa({ ...base, pathname: '/dashboard' })).toBe(true);
    expect(canRegisterFrontDeskPwa({ ...base, pathname: '/sw/dashboard' })).toBe(true);
    expect(canRegisterFrontDeskPwa({ ...base, pathname: '/content-review' })).toBe(true);
    expect(canRegisterFrontDeskPwa({ ...base, pathname: '/' })).toBe(false);
    expect(canRegisterFrontDeskPwa({ ...base, pathname: '/booking' })).toBe(false);
    expect(
      canRegisterFrontDeskPwa({ ...base, pathname: '/dashboard', production: false }),
    ).toBe(false);
    expect(
      canRegisterFrontDeskPwa({ ...base, pathname: '/dashboard', secureContext: false }),
    ).toBe(false);
    expect(
      canRegisterFrontDeskPwa({ ...base, pathname: '/dashboard', hasServiceWorker: false }),
    ).toBe(false);
  });

  it('detects iOS browsers that are not installed', () => {
    expect(isIosWithoutStandalone({ userAgent: 'iPhone' })).toBe(true);
    expect(isIosWithoutStandalone({ userAgent: 'iPad', standalone: true })).toBe(false);
    expect(isIosWithoutStandalone({ userAgent: 'Android' })).toBe(false);
  });
});

describe('FrontDeskPwaControls', () => {
  it('shows the install button after the browser install prompt', async () => {
    const user = userEvent.setup();
    const prompt = vi.fn().mockResolvedValue(undefined);
    const event = new Event('beforeinstallprompt');
    Object.defineProperties(event, {
      prompt: { value: prompt },
      userChoice: { value: Promise.resolve({ outcome: 'accepted' }) },
    });

    renderControls();
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();

    fireEvent(window, event);
    await user.click(await screen.findByRole('button', { name: 'Install app' }));

    expect(prompt).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Install app' })).not.toBeInTheDocument();
  });

  it('offers an auto-update refresh when a new worker is waiting', async () => {
    pwaRegisterState.needRefresh = true;
    const user = userEvent.setup();

    renderControls();
    expect(screen.getByText('New version available')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(pwaRegisterState.updateServiceWorkerCalls).toEqual([true]);
  });

  it('shows an unmissable offline overlay and a retry control', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });

    renderControls();

    expect(screen.getByRole('alert')).toHaveTextContent('You are offline');
    expect(
      screen.getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument();

    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  it('gives iPhone and iPad users an Add to Home Screen hint', () => {
    const original = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
    });

    renderControls();

    expect(screen.getByRole('note')).toHaveTextContent('Add to Home Screen');

    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: original });
  });
});
