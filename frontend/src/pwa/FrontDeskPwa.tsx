import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';

import { useI18n } from '../i18n-context';
import { canRegisterFrontDeskPwa } from './sw-config';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface IosNavigator extends Navigator {
  standalone?: boolean;
}

export function isIosWithoutStandalone(
  navigatorLike: Pick<Navigator, 'userAgent'> & { standalone?: boolean },
): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigatorLike.userAgent) &&
    navigatorLike.standalone !== true
  );
}

/** Mounted only by private staff pages; public pages never register a worker. */
export function FrontDeskPwa() {
  const { pathname } = useLocation();
  const allowed = canRegisterFrontDeskPwa({
    pathname,
    production: import.meta.env.PROD,
    secureContext: typeof window !== 'undefined' && window.isSecureContext === true,
    hasServiceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  });

  return allowed ? <FrontDeskPwaControls /> : null;
}

export function FrontDeskPwaControls() {
  const { t } = useI18n();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true });
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine,
  );

  useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);

    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const install = useCallback(async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      await installEvent.userChoice;
    } finally {
      setInstallEvent(null);
    }
  }, [installEvent]);

  const refresh = useCallback(async () => {
    await updateServiceWorker(true);
    setNeedRefresh(false);
  }, [setNeedRefresh, updateServiceWorker]);

  const iosHint = isIosWithoutStandalone(navigator as IosNavigator) && !installEvent;

  return (
    <>
      {installEvent ? (
        <button
          type="button"
          onClick={() => void install()}
          className="fixed bottom-4 right-4 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-gold px-5 text-[12px] font-bold uppercase tracking-[0.08em] text-forest-dark shadow-lift transition hover:bg-white"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            install_app
          </span>
          {t('pwa.install')}
        </button>
      ) : null}

      {iosHint ? (
        <p
          role="note"
          className="fixed bottom-4 left-1/2 z-40 w-[min(92vw,28rem)] -translate-x-1/2 rounded-2xl border border-gold/30 bg-[#071a14]/95 px-4 py-3 text-center text-[12px] leading-relaxed text-white/80"
        >
          {t('pwa.install.ios')}
        </p>
      ) : null}

      {needRefresh ? (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 flex w-[min(92vw,30rem)] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/40 bg-[#071a14] px-4 py-3 shadow-lift"
        >
          <p className="text-[12px] font-semibold text-white">{t('pwa.update.title')}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex min-h-[44px] items-center rounded-full bg-gold px-4 text-[11px] font-bold uppercase tracking-[0.08em] text-forest-dark transition hover:bg-white"
          >
            {t('pwa.update.button')}
          </button>
        </div>
      ) : null}

      {offline ? (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#071a14] px-4"
        >
          <div className="w-full max-w-md text-center">
            <span className="material-symbols-outlined text-4xl text-gold" aria-hidden="true">
              wifi_off
            </span>
            <h2 className="mt-4 font-serif text-3xl text-white">{t('pwa.offline.title')}</h2>
            <p className="mt-3 text-[13px] leading-relaxed text-white/65">
              {t('pwa.offline.body')}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex min-h-[44px] items-center rounded-full bg-gold px-5 text-[12px] font-bold uppercase tracking-[0.08em] text-forest-dark transition hover:bg-white"
            >
              {t('pwa.offline.retry')}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
