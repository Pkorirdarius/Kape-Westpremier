import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BrandLockup } from '../components/Logo';
import { Link } from '../components/LocalizedLink';
import { PaymentsPanel } from '../components/PaymentsPanel';

import { usePageMeta } from '../components/Page';
import { useToast } from '../components/ToastProvider';
import { HOTEL } from '../config/hotel';
import { useI18n } from '../i18n-context';
import { setPendingBadge } from '../pwa/badge';
import { playNewBookingChime } from '../pwa/chime';
import { FrontDeskPwa } from '../pwa/FrontDeskPwa';
import { paymentReportCsvUrl } from '../lib/api/endpoints';
import { staffApiConfigIssue } from '../lib/api/config';
import { staffErrorKind } from '../lib/api/errorKind';
import type {
  ActivityRow,
  DeskAction,
  DeskActionRequest,
  QueueItem,
  StaffRoom,
  User,
} from '../lib/api/types';
import {
  useEscalateOverdueMutation,
  useFrontDeskActionMutation,
  useFrontDeskActivity,
  useFrontDeskQueue,
  useHotelSettings,
  useOccupancyReport,
  usePaymentReport,
  useStaffLoginMutation,
  useStaffLogoutMutation,
  useStaffMe,
  useStaffOverview,
  useStaffRoomCheckoutMutation,
  useStaffRoomHoldMutation,
  useStaffRoomStatusMutation,
  useStaffRooms,
} from '../lib/query/hooks';
import { addDaysISO, todayISO } from '../utils';
import { ROOMS } from '../types';

interface RecentAction {
  action: DeskAction;
  item: QueueItem;
}

const SOUND_KEY = 'frontdesk.sound.enabled';

function readSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_KEY, enabled ? '1' : '0');
  } catch {
    // A private browser may refuse storage; the button still works this visit.
  }
}

const PAYMENT_KEY: Record<string, string> = {
  unpaid: 'dash.payment.unpaid',
  pending: 'dash.payment.pending',
  initiated: 'dash.payment.initiated',
  paid: 'dash.payment.paid',
  succeeded: 'dash.payment.succeeded',
  failed: 'dash.payment.failed',
  cancelled: 'dash.payment.cancelled',
  refunded: 'dash.payment.refunded',
};

const ACTION_KEY: Record<string, string> = {
  confirm: 'dash.activity.confirm',
  decline: 'dash.activity.decline',
  undo: 'dash.activity.undo',
};

function localeFor(language: string): string {
  return language === 'sw' ? 'sw-KE' : 'en-GB';
}

function formatCountdown(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

function parseTime(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function secondsUntil(iso: string, now: number): number {
  const target = parseTime(iso);
  if (!target) return 0;
  return Math.max(0, Math.ceil((target - now) / 1000));
}

function formatClock(iso: string, language: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(localeFor(language), {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date);
}

function formatStamp(iso: string, language: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(localeFor(language), {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(date);
}

function localDateTimeInput(iso: string, timeZone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function hotelDateTimeToIso(value: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const target = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let timestamp = target;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(timestamp));
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    const represented = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
    );
    const difference = target - represented;
    if (!difference) break;
    timestamp += difference;
  }

  const result = new Date(timestamp);
  return localDateTimeInput(result.toISOString(), timeZone) === value
    ? result.toISOString()
    : null;
}

function displayName(user: User): string {
  const full = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
  return full || user.username;
}

function initialsFor(user: User): string {
  const first = user.first_name?.trim()?.[0] ?? '';
  const last = user.last_name?.trim()?.[0] ?? '';
  const initials = `${first}${last}`.toUpperCase();
  return initials || user.username.slice(0, 2).toUpperCase();
}

function itemKey(item: Pick<QueueItem, 'entity_type' | 'id'>): string {
  return `${item.entity_type}:${item.id}`;
}

function DashboardBrand() {
  const { t } = useI18n();
  return (
    <Link to="/" className="group flex min-w-0 items-center">
      <BrandLockup dark compact />
      <span className="ml-2 hidden text-[9px] font-bold uppercase tracking-[0.24em] text-white/55 sm:inline sm:ml-3">
        {t('dash.frontDesk')}
      </span>
    </Link>
  );
}

function BrandHeader({ children }: { children: ReactNode }) {
  return (
    <header className="border-b border-white/10 bg-forest-dark">
      <div className="mx-auto flex min-h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-8">
        <DashboardBrand />
        <div className="flex items-center gap-2 sm:gap-3">{children}</div>
      </div>
    </header>
  );
}

function LanguageButton() {
  const { t, language, toggleLanguage } = useI18n();
  return (
    <button
      type="button"
      onClick={toggleLanguage}
      aria-label={`EN | SW — ${t('header.language')}`}
      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/[0.08] px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-white ring-1 ring-white/10 transition hover:bg-white/[0.12] sm:px-3"
    >
      <span className={language === 'en' ? 'text-gold' : 'text-white/60'}>EN</span>
      <span className="text-white/55">|</span>
      <span className={language === 'sw' ? 'text-gold' : 'text-white/60'}>SW</span>
    </button>
  );
}

function ViewSiteLink() {
  const { t } = useI18n();
  return (
    <Link
      to="/"
      className="hidden min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 px-3 text-[11px] font-semibold text-white/70 transition hover:text-white sm:inline-flex"
    >
      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
        open_in_new
      </span>
      <span>{t('dash.viewSite')}</span>
    </Link>
  );
}

function LoadingScreen() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen flex-col bg-[#071a14]">
      <BrandHeader>
        <LanguageButton />
      </BrandHeader>
      <main className="flex flex-1 items-center justify-center px-4">
        <div className="flex flex-col items-center gap-4 text-center" role="status" aria-live="polite">
          <span className="h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-gold" />
          <p className="text-sm text-white/60">{t('dash.login.loading')}</p>
        </div>
      </main>
    </div>
  );
}

function LoginScreen({ notice }: { notice?: string | null }) {
  const { t } = useI18n();
  const login = useStaffLoginMutation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const loginKind = login.isError ? staffErrorKind(login.error) : null;
  const errorMessage = loginKind
    ? loginKind === 'config' || loginKind === 'offline' || loginKind === 'server'
      ? t(`dash.error.${loginKind}`)
      : t(`dash.login.error.${loginKind}`)
    : null;

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!username.trim() || !password) return;
    login.mutate({ username: username.trim(), password });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#071a14]">
      <BrandHeader>
        <LanguageButton />
        <ViewSiteLink />
      </BrandHeader>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <section className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.06] p-6 shadow-lift backdrop-blur sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold/15 text-gold ring-1 ring-gold/25">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              badge
            </span>
          </span>
          <h1 className="mt-5 font-serif text-3xl text-white">{t('dash.login.title')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/55">{t('dash.login.subtitle')}</p>

          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            <div>
              <label
                htmlFor="staff-username"
                className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-white/55"
              >
                {t('dash.login.username')}
              </label>
              <input
                id="staff-username"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value);
                  if (login.isError) login.reset();
                }}
                className="h-12 w-full rounded-xl border border-white/15 bg-white/[0.08] px-4 text-[15px] text-white placeholder:text-white/55 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/20"
              />
            </div>
            <div>
              <label
                htmlFor="staff-password"
                className="mb-2 block text-[11px] font-bold uppercase tracking-[0.14em] text-white/55"
              >
                {t('dash.login.password')}
              </label>
              <input
                id="staff-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (login.isError) login.reset();
                }}
                className="h-12 w-full rounded-xl border border-white/15 bg-white/[0.08] px-4 text-[15px] text-white placeholder:text-white/55 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/20"
              />
            </div>

            {notice ? (
              <p
                role="alert"
                className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-[12px] leading-relaxed text-amber-100"
              >
                {notice}
              </p>
            ) : null}
            {errorMessage ? (
              <p
                role="alert"
                className="rounded-xl border border-red-300/30 bg-red-500/10 px-3 py-2 text-[12px] leading-relaxed text-red-200"
              >
                {errorMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={login.isPending || !username.trim() || !password}
              className="btn-gold w-full"
            >
              {login.isPending ? t('dash.login.submitting') : t('dash.login.submit')}
            </button>
          </form>

          <p className="mt-5 text-[11px] leading-relaxed text-white/60">{t('dash.login.note')}</p>
        </section>
      </main>
      <footer className="border-t border-white/5 py-4 text-center text-[10px] text-white/25">
        {HOTEL.name}
      </footer>
    </div>
  );
}

function RoomsPanel({
  hotelTimezone,
  hotelTimezoneReady,
}: {
  hotelTimezone: string;
  hotelTimezoneReady: boolean;
}) {
  const { t, language } = useI18n();
  const { showToast } = useToast();
  const rooms = useStaffRooms();
  const statusMutation = useStaffRoomStatusMutation();
  const checkoutMutation = useStaffRoomCheckoutMutation();
  const holdMutation = useStaffRoomHoldMutation();
  const [holdRoomId, setHoldRoomId] = useState<number | null>(null);
  const [holdReason, setHoldReason] = useState('');
  const [expectedReleaseAt, setExpectedReleaseAt] = useState('');

  const rows = [...(rooms.data ?? [])].sort((a, b) =>
    a.number.localeCompare(b.number, undefined, { numeric: true }),
  );
  const freeCount = rows.filter((room) => room.status === 'free').length;
  const occupiedCount = rows.length - freeCount;
  const hasProvisional = rows.some((room) => room.number.startsWith('TWIN-'));

  const changeStatus = async (room: StaffRoom) => {
    const target = room.status === 'occupied' || room.booking_reference ? 'free' : 'occupied';
    try {
      await statusMutation.mutateAsync({ id: room.id, status: target });
      showToast(
        t(
          target === 'occupied'
            ? 'dash.rooms.markedOccupied'
            : 'dash.rooms.markedFree',
          { number: room.number },
        ),
        'success',
      );
    } catch {
      showToast(t('dash.rooms.toggleError'), 'error');
    }
  };

  const recordCheckout = async (room: StaffRoom) => {
    try {
      await checkoutMutation.mutateAsync(room.id);
      showToast(t('dash.rooms.checkedOut'), 'success');
    } catch {
      showToast(t('dash.rooms.checkOutError'), 'error');
    }
  };

  const saveHold = async (event: FormEvent<HTMLFormElement>, room: StaffRoom) => {
    event.preventDefault();
    const releaseAt = hotelDateTimeToIso(expectedReleaseAt, hotelTimezone);
    if (!releaseAt || !hotelTimezoneReady) {
      showToast(t('dash.rooms.holdError'), 'error');
      return;
    }
    try {
      await holdMutation.mutateAsync({
        id: room.id,
        reason: holdReason.trim(),
        expected_release_at: releaseAt,
      });
      setHoldRoomId(null);
      setHoldReason('');
      setExpectedReleaseAt('');
      showToast(t('dash.rooms.holdSaved'), 'success');
    } catch {
      showToast(t('dash.rooms.holdError'), 'error');
    }
  };

  return (
    <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-5 lg:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold">
            {t('dash.rooms.eyebrow')}
          </p>
          <h2 className="mt-1 font-serif text-2xl text-white">{t('dash.rooms.title')}</h2>
          <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-white/60">
            {t('dash.rooms.text')}
          </p>
        </div>
        <div className="flex gap-2 text-[11px]">
          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-emerald-200">
            {t('dash.rooms.free')}: <strong>{rooms.isPending ? '—' : freeCount}</strong>
          </span>
          <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-amber-200">
            {t('dash.rooms.occupied')}:{' '}
            <strong>{rooms.isPending ? '—' : occupiedCount}</strong>
          </span>
        </div>
      </div>

      {rooms.isError ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-red-300/20 bg-red-500/10 px-3 py-2 text-[12px] text-red-100">
          <span>{t('dash.rooms.error')}</span>
          <button
            type="button"
            onClick={() => void rooms.refetch()}
            className="font-semibold underline"
          >
            {t('dash.rooms.retry')}
          </button>
        </div>
      ) : null}

      {hasProvisional ? (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[0.07] px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">
          <span className="material-symbols-outlined text-[16px] text-amber-200" aria-hidden="true">
            info
          </span>
          <span>{t('dash.rooms.provisional')}</span>
        </p>
      ) : null}

      {rooms.isPending ? (
        <p className="mt-4 text-[12px] text-white/60" role="status">
          {t('dash.rooms.loading')}
        </p>
      ) : rooms.isError ? null : rows.length === 0 ? (
        <p className="mt-4 text-[12px] text-white/60">{t('dash.rooms.empty')}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-[11px]">
            <thead className="text-white/60">
              <tr>
                <th className="py-2 pr-3 font-semibold">{t('dash.rooms.column.room')}</th>
                <th className="py-2 pr-3 font-semibold">{t('dash.rooms.column.type')}</th>
                <th className="py-2 pr-3 font-semibold">{t('dash.rooms.column.status')}</th>
                <th className="py-2 pr-3 text-right font-semibold">
                  {t('dash.rooms.column.action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((room) => {
                const occupied = room.status === 'occupied';
                const hasAllocation = Boolean(room.booking_reference);
                const canRelease = occupied || hasAllocation;
                return (
                  <tr key={room.id}>
                    <td className="py-2 pr-3 font-bold text-white">{room.number}</td>
                    <td className="py-2 pr-3 text-white/55">{room.room_type_name}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={
                          occupied
                            ? 'rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-amber-200'
                            : 'rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-emerald-200'
                        }
                      >
                        {t(occupied ? 'dash.rooms.status.occupied' : 'dash.rooms.status.free')}
                      </span>
                      {room.expected_release_at ? (
                        <p className="mt-1 text-[10px] text-white/55">
                          {formatStamp(room.expected_release_at, language, hotelTimezone)}
                        </p>
                      ) : null}
                      {room.release_alert ? (
                        <p role="alert" className="mt-2 max-w-xs rounded-lg bg-red-500/15 p-2 text-left text-[10px] leading-relaxed text-red-100">
                          {t('dash.rooms.releaseAlert', { number: room.number })}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <div className="flex flex-col items-end gap-2">
                        <button
                          type="button"
                          disabled={statusMutation.isPending}
                          aria-label={t(
                            canRelease ? 'dash.rooms.markFree.aria' : 'dash.rooms.markOccupied.aria',
                            { number: room.number },
                          )}
                          onClick={() => void changeStatus(room)}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-gold/40 px-3 text-[11px] font-bold text-gold transition hover:bg-gold/10 disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            {canRelease ? 'cancel' : 'check_circle'}
                          </span>
                          <span>
                            {t(canRelease ? 'dash.rooms.markFree' : 'dash.rooms.markOccupied')}
                          </span>
                        </button>
                        {hasAllocation ? (
                          <>
                            {!room.checked_out_at ? (
                              <button
                                type="button"
                                disabled={checkoutMutation.isPending}
                                onClick={() => void recordCheckout(room)}
                                className="min-h-[32px] rounded-full border border-white/20 px-3 text-[10px] font-semibold text-white/80 disabled:opacity-50"
                              >
                                {t('dash.rooms.checkOut')}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                setHoldRoomId(holdRoomId === room.id ? null : room.id);
                                setHoldReason(room.hold_reason);
                                setExpectedReleaseAt(
                                  room.expected_release_at
                                    ? localDateTimeInput(room.expected_release_at, hotelTimezone)
                                    : '',
                                );
                              }}
                              className="min-h-[32px] rounded-full border border-gold/40 px-3 text-[10px] font-semibold text-gold"
                            >
                              {t('dash.rooms.hold')}
                            </button>
                          </>
                        ) : null}
                        {holdRoomId === room.id ? (
                          <form
                            className="w-64 space-y-2 rounded-xl border border-white/15 bg-forest-dark p-3 text-left"
                            onSubmit={(event) => void saveHold(event, room)}
                          >
                            <label className="block text-[10px] text-white/75">
                              {t('dash.rooms.holdReason')}
                              <input
                                required
                                maxLength={200}
                                value={holdReason}
                                onChange={(event) => setHoldReason(event.target.value)}
                                className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-2 py-2 text-[11px] text-white"
                              />
                            </label>
                            <label className="block text-[10px] text-white/75">
                              {t('dash.rooms.expectedRelease')}
                              <input
                                required
                                type="datetime-local"
                                value={expectedReleaseAt}
                                onChange={(event) => setExpectedReleaseAt(event.target.value)}
                                className="mt-1 w-full rounded-lg border border-white/20 bg-white/10 px-2 py-2 text-[11px] text-white"
                              />
                            </label>
                            {!hotelTimezoneReady ? (
                            <p role="alert" className="text-[10px] text-red-200">
                              {t('dash.rooms.timezoneUnavailable')}
                            </p>
                            ) : null}
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setHoldRoomId(null)}
                                className="min-h-[32px] px-2 text-[10px] text-white/70"
                              >
                                {t('dash.rooms.cancelHold')}
                              </button>
                              <button
                                type="submit"
                                disabled={holdMutation.isPending || !hotelTimezoneReady}
                                className="btn-gold btn-sm"
                              >
                                {t('dash.rooms.saveHold')}
                              </button>
                            </div>
                          </form>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ReportsPanel() {
  const { t, language, formatMoney } = useI18n();
  const today = todayISO();
  const weekStart = addDaysISO(today, -6);
  const [start, setStart] = useState(() => addDaysISO(today, -29));
  const [end, setEnd] = useState(today);
  const validRange = start <= end;

  const overview = useStaffOverview(today);
  const occupancy = useOccupancyReport(weekStart, today);
  const payments = usePaymentReport(start, end, { enabled: validRange });

  const pending =
    (overview.data?.pending.room_bookings ?? 0) +
    (overview.data?.pending.table_bookings ?? 0) +
    (overview.data?.pending.conference_enquiries ?? 0) +
    (overview.data?.pending.gym_day_passes ?? 0);

  const stats = [
    {
      key: 'arrivals',
      value: overview.data ? String(overview.data.arrivals) : '—',
      note: overview.data
        ? t('dash.reports.guests', { count: overview.data.in_house_guests })
        : '',
    },
    {
      key: 'departures',
      value: overview.data ? String(overview.data.departures) : '—',
      note: overview.data
        ? t('dash.reports.rooms', { count: overview.data.in_house_bookings })
        : '',
    },
    {
      key: 'inHouse',
      value: overview.data ? String(overview.data.in_house_guests) : '—',
      note: overview.data
        ? t('dash.reports.rooms', { count: overview.data.in_house_bookings })
        : '',
    },
    {
      key: 'occupancy',
      value: overview.data ? `${overview.data.occupancy_percent}%` : '—',
      note: overview.data
        ? t('dash.reports.rooms', { count: overview.data.total_rooms })
        : '',
    },
  ];

  const retryAll = () => {
    void overview.refetch();
    void occupancy.refetch();
    void payments.refetch();
  };

  const paymentStatus = (status: string) =>
    t(PAYMENT_KEY[status] ?? 'dash.payment.pending');

  return (
    <section
      id="front-desk-reports"
      className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-5 lg:p-6"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold">
            {t('dash.reports.eyebrow')}
          </p>
          <h2 className="mt-1 font-serif text-2xl text-white">{t('dash.reports.title')}</h2>
          <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-white/60">
            {t('dash.reports.text')}
          </p>
        </div>
        <div className="text-[11px] text-white/65">
          <span>{t('dash.reports.revenue')}: </span>
          <strong className="text-gold">
            {formatMoney(overview.data?.revenue_today ?? 0)}
          </strong>
          <span> · {t('dash.reports.pending', { count: pending })}</span>
        </div>
      </div>

      {overview.isError || occupancy.isError || payments.isError ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-red-300/20 bg-red-500/10 px-3 py-2 text-[12px] text-red-100">
          <span>{t('dash.reports.error')}</span>
          <button
            type="button"
            onClick={retryAll}
            className="font-semibold underline"
          >
            {t('dash.reports.retry')}
          </button>
        </div>
      ) : null}

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.key} className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">
              {t(`dash.reports.${stat.key}`)}
            </p>
            <p className="mt-1 font-serif text-3xl text-white">{stat.value}</p>
            {stat.note ? <p className="text-[10px] text-white/60">{stat.note}</p> : null}
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-bold text-white">
                {t('dash.reports.paymentsTitle')}
              </h3>
              <p className="mt-0.5 text-[10px] leading-relaxed text-white/60">
                {t('dash.reports.paymentsText')}
              </p>
            </div>
            <a
              href={paymentReportCsvUrl({ start, end })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-gold/40 px-3 text-[11px] font-bold text-gold transition hover:bg-gold/10"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                download
              </span>
              <span>{t('dash.reports.download')}</span>
            </a>
          </div>

          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="report-start"
                className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-white/60"
              >
                {t('dash.reports.start')}
              </label>
              <input
                id="report-start"
                type="date"
                value={start}
                max={end}
                onChange={(event) => setStart(event.target.value)}
                className="h-9 rounded-lg border border-white/15 bg-white/[0.08] px-2 text-[12px] text-white focus:border-gold focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="report-end"
                className="mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-white/60"
              >
                {t('dash.reports.end')}
              </label>
              <input
                id="report-end"
                type="date"
                value={end}
                min={start}
                max={today}
                onChange={(event) => setEnd(event.target.value)}
                className="h-9 rounded-lg border border-white/15 bg-white/[0.08] px-2 text-[12px] text-white focus:border-gold focus:outline-none"
              />
            </div>
          </div>

          {payments.isPending ? (
            <p className="mt-4 text-[12px] text-white/60" role="status">
              {t('dash.reports.loading')}
            </p>
          ) : payments.isError ? (
            <button
              type="button"
              onClick={() => void payments.refetch()}
              className="mt-4 text-[12px] font-semibold text-gold underline"
            >
              {t('dash.reports.retry')}
            </button>
          ) : (payments.data?.results.length ?? 0) === 0 ? (
            <p className="mt-4 text-[12px] text-white/60">{t('dash.reports.empty')}</p>
          ) : (
            <>
              <p className="mt-3 text-[11px] text-white/65">
                {t('dash.reports.count', { count: payments.data?.count ?? 0 })} ·{' '}
                {t('dash.reports.total')}:{' '}
                <strong className="text-white">
                  {formatMoney(payments.data?.total_amount ?? 0)}
                </strong>
              </p>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-[11px]">
                  <thead className="text-white/60">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">{t('dash.reports.reference')}</th>
                      <th className="py-2 pr-3 font-semibold">{t('dash.reports.provider')}</th>
                      <th className="py-2 pr-3 font-semibold">{t('dash.reports.status')}</th>
                      <th className="py-2 text-right font-semibold">{t('dash.reports.amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.data?.results.slice(0, 6).map((row) => (
                      <tr key={row.reference} className="border-t border-white/10">
                        <td className="py-2 pr-3 text-white/80">
                          {row.reference}
                          {row.requires_review ? (
                            <span className="ml-2 rounded-full bg-gold/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-gold">
                              {t('dash.reports.review')}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3 text-white/55">{row.provider_display}</td>
                        <td className="py-2 pr-3 text-white/55">
                          {paymentStatus(row.status)}
                        </td>
                        <td className="py-2 text-right font-semibold text-white">
                          {formatMoney(row.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
          <h3 className="text-[15px] font-bold text-white">
            {t('dash.reports.occupancyTitle')}
          </h3>
          <p className="mt-0.5 text-[10px] leading-relaxed text-white/60">
            {t('dash.reports.occupancyText')}
          </p>

          {occupancy.isPending ? (
            <p className="mt-4 text-[12px] text-white/60" role="status">
              {t('dash.reports.loading')}
            </p>
          ) : (occupancy.data?.results.length ?? 0) === 0 ? (
            <p className="mt-4 text-[12px] text-white/60">
              {t('dash.reports.noOccupancy')}
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {occupancy.data?.results.map((row) => (
                <li
                  key={row.date}
                  className="flex items-center justify-between gap-2 border-b border-white/10 pb-2 text-[11px] last:border-0 last:pb-0"
                >
                  <span className="text-white/60">
                    {new Intl.DateTimeFormat(localeFor(language), {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    }).format(new Date(`${row.date}T12:00:00`))}
                  </span>
                  <span className="text-white/60">
                    {t('dash.reports.nights', {
                      percent: row.occupancy_percent,
                      bookings: row.in_house_bookings,
                    })}
                  </span>
                  <span className="font-semibold text-white">
                    {formatMoney(row.revenue_today)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export function DashboardPage() {
  const { t } = useI18n();
  const staff = useStaffMe();
  usePageMeta(t('meta.dashboard.title'), undefined, true);

  if (staff.isPending) {
    return <LoadingScreen />;
  }

  const configIssue = staffApiConfigIssue();
  if (configIssue) {
    return <LoginScreen notice={t('dash.error.config')} />;
  }

  const user = staff.data?.user;
  if (!user) {
    const kind = staff.isError ? staffErrorKind(staff.error) : 'unauthenticated';
    const notice = kind === 'other' ? null : t(`dash.error.${kind}`);
    return <LoginScreen notice={notice} />;
  }

  return <FrontDeskBoard user={user} />;
}

function FrontDeskBoard({ user }: { user: User }) {
  const { t, language, formatMoney } = useI18n();
  const { showToast } = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [lastAction, setLastAction] = useState<RecentAction | null>(null);
  const [hiddenItems, setHiddenItems] = useState<Set<string>>(() => new Set());

  const queue = useFrontDeskQueue({ poll: true });
  const hotelSettings = useHotelSettings();
  const hotelTimezone = hotelSettings.data?.timezone ?? 'Africa/Nairobi';
  const activity = useFrontDeskActivity(12);
  const today = todayISO();
  const overview = useStaffOverview(today);
  const payments = usePaymentReport(addDaysISO(today, -29), today);
  const actionMutation = useFrontDeskActionMutation();
  const escalateMutation = useEscalateOverdueMutation();
  const logoutMutation = useStaffLogoutMutation();
  const [soundEnabled, setSoundEnabled] = useState(readSoundEnabled);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const newBookingCount = queue.data?.new_booking_count ?? 0;
  const previousNewCount = useRef(newBookingCount);

  useEffect(() => {
    if (newBookingCount > previousNewCount.current && soundEnabled) {
      playNewBookingChime();
    }
    previousNewCount.current = newBookingCount;
  }, [newBookingCount, soundEnabled]);

  useEffect(() => {
    const baseTitle = t('meta.dashboard.title');
    const title = newBookingCount > 0 ? `(${newBookingCount}) ${baseTitle}` : baseTitle;
    // Parent page metadata also writes document.title; defer so the count wins.
    const timer = window.setTimeout(() => {
      document.title = title;
    }, 0);
    setPendingBadge(newBookingCount);
    return () => {
      window.clearTimeout(timer);
      setPendingBadge(0);
    };
  }, [newBookingCount, t]);

  const items = useMemo(
    () => (queue.data?.items ?? []).filter((item) => !hiddenItems.has(itemKey(item))),
    [queue.data?.items, hiddenItems],
  );

  const overdueCount = items.filter((item) => secondsUntil(item.deadline_at, now) <= 0).length;
  const oldestSeconds = items.reduce((longest, item) => {
    const created = parseTime(item.created_at);
    if (!created) return longest;
    return Math.max(longest, Math.max(0, Math.floor((now - created) / 1000)));
  }, 0);

  const targetMinutes = queue.data?.target_minutes ?? 10;
  const escalateMinutes = queue.data?.escalate_minutes ?? 8;
  const newBookingWindow = queue.data?.new_booking_window_minutes ?? 10;
  const undoSecondsLeft =
    lastAction?.action.undo_deadline != null
      ? secondsUntil(lastAction.action.undo_deadline, now)
      : 0;
  const showUndo = Boolean(lastAction && undoSecondsLeft > 0);

  const hour = new Date(now).getHours();
  const greeting = t(
    hour < 12 ? 'dash.greeting.morning' : hour < 17 ? 'dash.greeting.afternoon' : 'dash.greeting.evening',
  );
  const dateLabel = new Intl.DateTimeFormat(localeFor(language), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(now));

  const busyItem = actionMutation.isPending ? actionMutation.variables : undefined;

  const handleAction = async (item: QueueItem, action: 'confirm' | 'decline') => {
    try {
      const result = await actionMutation.mutateAsync({
        entity_type: item.entity_type as DeskActionRequest['entity_type'],
        entity_id: item.id,
        action,
      });
      setHiddenItems((current) => new Set(current).add(itemKey(item)));
      setLastAction({ action: result, item });
      showToast(
        t(action === 'confirm' ? 'dash.undo.confirmed' : 'dash.undo.declined'),
        action === 'confirm' ? 'success' : 'info',
      );
    } catch {
      showToast(t('dash.queue.actionError'), 'error');
    }
  };

  const handleUndo = async () => {
    if (!lastAction) return;
    try {
      await actionMutation.mutateAsync({
        entity_type: lastAction.item.entity_type as DeskActionRequest['entity_type'],
        entity_id: lastAction.item.id,
        action: 'undo',
      });
      setHiddenItems((current) => {
        const next = new Set(current);
        next.delete(itemKey(lastAction.item));
        return next;
      });
      setLastAction(null);
      showToast(t('dash.undo.toast'), 'success');
    } catch {
      showToast(t('dash.undo.error'), 'error');
    }
  };

  const handleEscalate = async () => {
    try {
      const result = await escalateMutation.mutateAsync();
      showToast(
        result.escalated > 0
          ? t('dash.escalate.result', { count: result.escalated })
          : t('dash.escalate.none'),
        result.escalated > 0 ? 'success' : 'info',
      );
    } catch {
      showToast(t('dash.escalate.error'), 'error');
    }
  };

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync();
    } catch {
      showToast(t('dash.logout.error'), 'error');
    }
  };

  const enableSound = () => {
    if (!playNewBookingChime()) {
      showToast(t('dash.sound.error'), 'error');
      return;
    }
    writeSoundEnabled(true);
    setSoundEnabled(true);
    showToast(t('dash.sound.toast'), 'success');
  };

  const focusSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const reportRows = payments.data?.results ?? [];
  const bankPendingCount = reportRows.filter(
    (row) => row.provider === 'bank_transfer' && row.status === 'pending',
  ).length;
  const reviewCount = reportRows.filter((row) => row.requires_review).length;
  const canSeeReports = Boolean(user.capabilities.export_guest_data);

  const refresh = () => {
    void queue.refetch();
    void activity.refetch();
  };

  const paymentLabel = (status: string) =>
    t(PAYMENT_KEY[status] ?? 'dash.payment.pending');

  return (
    <div className="min-h-screen bg-[#071a14]">
      <FrontDeskPwa />
      <main className="min-h-screen">
        <header className="border-b border-white/10 bg-forest-dark">
          <div className="mx-auto flex min-h-[68px] max-w-[1440px] items-center justify-between gap-2 px-4 sm:gap-4 lg:px-8">
            <div className="flex items-center gap-6">
              <DashboardBrand />
              <div className="hidden h-8 w-px bg-white/10 md:block" />
              <div className="hidden items-center gap-2 md:flex">
                <span className="h-2 w-2 rounded-full bg-[#3DDC84]" />
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">
                  {t('dash.live')}
                </span>
                <span className="text-[11px] text-white/60">{dateLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3">
              <Link
                to="/content-review"
                className="hidden min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 px-3 text-[11px] font-semibold text-white/70 transition hover:border-white/30 hover:text-white sm:inline-flex"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  fact_check
                </span>
                <span>{t('dash.contentReview')}</span>
              </Link>
              <LanguageButton />
              <ViewSiteLink />
              <div className="flex items-center gap-2 rounded-full bg-white/[0.08] py-1 pl-1 pr-1 ring-1 ring-white/10 sm:gap-2.5 sm:pr-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gold text-[11px] font-extrabold text-forest-dark">
                  {initialsFor(user)}
                </span>
                <span className="hidden flex-col leading-tight sm:flex">
                  <span className="text-[11px] font-bold text-white">{displayName(user)}</span>
                  <span className="text-[9px] text-white/65">{user.role_display}</span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={logoutMutation.isPending}
                  aria-label={t('dash.logout')}
                  className="ml-1 inline-flex min-h-[34px] items-center gap-1 rounded-full px-2 text-[10px] font-bold uppercase tracking-[0.1em] text-white/60 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    logout
                  </span>
                  <span className="hidden lg:inline">{t('dash.logout')}</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[1440px] px-4 py-6 lg:px-8 lg:py-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">{t('dash.eyebrow')}</p>
              <h1 className="mt-2 font-serif text-3xl text-white sm:text-4xl">
                {greeting}, {displayName(user).split(' ')[0]}.
              </h1>
              <p className="mt-1 text-sm text-white/65">{t('dash.subtitle')}</p>
            </div>
            <div className="flex flex-col items-start gap-1 sm:items-end">
              <button
                type="button"
                onClick={refresh}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-white/15 px-4 text-[12px] font-semibold text-white/70 transition hover:border-white/30 hover:text-white"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  refresh
                </span>
                <span>{t('dash.refresh')}</span>
              </button>
              {soundEnabled ? (
                <span
                  role="status"
                  className="inline-flex min-h-[28px] items-center gap-1 text-[10px] font-bold text-[#3DDC84]"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    volume_up
                  </span>
                  {t('dash.sound.on')}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={enableSound}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#3DDC84]/30 px-3 text-[10px] font-bold text-[#3DDC84] transition hover:bg-[#3DDC84]/10"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    volume_off
                  </span>
                  {t('dash.sound.enable')}
                </button>
              )}
              {queue.data?.generated_at ? (
                <p className="text-[10px] text-white/60">
                  {t('dash.updated', {
                    time: formatClock(queue.data.generated_at, language, hotelTimezone),
                  })}
                </p>
              ) : null}
            </div>
          </div>

          {newBookingCount > 0 ? (
            <div
              role="status"
              className="mt-5 flex items-start gap-3 rounded-2xl border border-[#3DDC84]/30 bg-[#3DDC84]/10 px-4 py-3"
            >
              <span
                className="material-symbols-outlined inline-flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden text-[20px] leading-none text-[#3DDC84]"
                aria-hidden="true"
              >
                notifications
              </span>
              <p className="min-w-0 flex-1 break-words text-[12px] leading-relaxed text-white/80">
                {t('dash.newBooking.alert', {
                  count: newBookingCount,
                  minutes: newBookingWindow,
                })}
              </p>
            </div>
          ) : null}

          <section
            aria-label={t('dash.quick.eyebrow')}
            className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            {[
              {
                key: 'bookings',
                value: String(newBookingCount),
                target: 'front-desk-queue',
                enabled: true,
              },
              {
                key: 'arrivals',
                value: overview.data ? String(overview.data.arrivals) : '—',
                target: 'front-desk-reports',
                enabled: canSeeReports,
              },
              {
                key: 'transfers',
                value: payments.data ? String(bankPendingCount) : '—',
                target: 'front-desk-reports',
                enabled: canSeeReports,
              },
              {
                key: 'review',
                value: payments.data ? String(reviewCount) : '—',
                target: 'front-desk-reports',
                enabled: canSeeReports,
              },
            ].map((card) => (
              <button
                key={card.key}
                type="button"
                disabled={!card.enabled}
                onClick={() => focusSection(card.target)}
                className="flex min-h-[104px] flex-col items-start justify-between rounded-2xl border border-white/10 bg-white/[0.06] p-4 text-left transition hover:border-gold/40 hover:bg-white/[0.09] disabled:cursor-default disabled:hover:border-white/10 disabled:hover:bg-white/[0.06]"
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">
                  {t(`dash.quick.${card.key}`)}
                </span>
                <span className="font-serif text-4xl text-white">{card.value}</span>
                <span className="text-[10px] font-semibold text-gold">
                  {card.enabled ? t('dash.quick.note') : '\u00a0'}
                </span>
              </button>
            ))}
          </section>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                key: 'waiting',
                value: String(items.length),
                note: t('dash.stats.waitingNote', { count: items.length }),
                icon: 'inbox',
                accent: false,
              },
              {
                key: 'overdue',
                value: String(overdueCount),
                note: t('dash.stats.overdueNote', { minutes: targetMinutes }),
                icon: 'timer',
                accent: overdueCount > 0,
              },
              {
                key: 'target',
                value: `${targetMinutes} min`,
                note: t('dash.stats.targetNote', { minutes: targetMinutes }),
                icon: 'schedule',
                accent: false,
              },
              {
                key: 'oldest',
                value: items.length > 0 ? formatCountdown(oldestSeconds) : '—',
                note: t('dash.stats.oldestNote'),
                icon: 'hourglass_top',
                accent: false,
              },
            ].map((stat) => (
              <div
                key={stat.key}
                className={`rounded-2xl border p-4 ${
                  stat.accent ? 'border-gold/30 bg-gold/10' : 'border-white/10 bg-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`text-[10px] font-bold uppercase tracking-[0.14em] ${
                      stat.accent ? 'text-gold' : 'text-white/60'
                    }`}
                  >
                    {t(`dash.stats.${stat.key}`)}
                  </p>
                  <span className="material-symbols-outlined text-[18px] text-gold" aria-hidden="true">
                    {stat.icon}
                  </span>
                </div>
                <p className="mt-2 font-serif text-4xl text-white">{stat.value}</p>
                <p className={`mt-0.5 text-[10px] ${stat.accent ? 'text-gold/70' : 'text-white/60'}`}>
                  {stat.note}
                </p>
              </div>
            ))}
          </div>

          {showUndo && lastAction ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3">
              <p className="text-[12px] text-white/75">
                <span className="font-bold text-white">{lastAction.item.reference}</span>{' '}
                {t(
                  lastAction.action.action === 'confirm'
                    ? 'dash.undo.confirmed'
                    : 'dash.undo.declined',
                )}
              </p>
              <button
                type="button"
                onClick={handleUndo}
                disabled={actionMutation.isPending}
                className="btn-gold btn-sm"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  undo
                </span>
                <span>{t('dash.undo.button')}</span>
                <span className="text-[11px] font-bold opacity-70">
                  {t('dash.undo.window', { seconds: undoSecondsLeft })}
                </span>
              </button>
            </div>
          ) : null}

          {(queue.data?.room_allocation_alerts?.length ?? 0) > 0 ? (
            <section
              role="alert"
              aria-label={t('dash.rooms.allocationAlerts')}
              className="mt-5 space-y-2 rounded-2xl border border-red-300/25 bg-red-500/10 p-4 text-red-50"
            >
              <h2 className="text-sm font-bold">{t('dash.rooms.allocationAlerts')}</h2>
              {queue.data?.room_allocation_alerts?.map((alert) => {
                const roomType = ROOMS.find((room) => room.id === alert.room_type);
                return (
                  <p key={alert.id} className="text-[11px] leading-relaxed">
                    {t('dash.rooms.noFreeAllocation', {
                      roomType: roomType ? t(roomType.nameKey) : alert.room_type,
                      checkin: alert.checkin,
                      checkout: alert.checkout,
                    })}
                  </p>
                );
              })}
            </section>
          ) : null}

          <div className="mt-6 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <section id="front-desk-queue">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">
                    {t('dash.queue.eyebrow')}
                  </p>
                  <h2 className="mt-1 font-serif text-2xl text-white">{t('dash.queue.title')}</h2>
                  <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-white/60">
                    {t('dash.queue.text')}
                  </p>
                </div>
                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <button
                    type="button"
                    onClick={handleEscalate}
                    disabled={escalateMutation.isPending || items.length === 0}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 px-3.5 text-[11px] font-semibold text-white/70 transition hover:border-gold/40 hover:text-gold disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      campaign
                    </span>
                    <span>
                      {escalateMutation.isPending
                        ? t('dash.escalate.busy')
                        : t('dash.escalate.button')}
                    </span>
                  </button>
                  <p className="max-w-[240px] text-right text-[10px] leading-relaxed text-white/55">
                    {t('dash.escalate.note', { minutes: escalateMinutes })}
                  </p>
                </div>
              </div>

              {queue.isPending ? (
                <div className="mt-4 flex min-h-[160px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-sm text-white/65" role="status">
                  {t('dash.queue.loading')}
                </div>
              ) : queue.isError ? (
                <div className="mt-4 rounded-2xl border border-red-300/20 bg-red-500/10 p-5 text-sm text-red-100">
                  <p>{t('dash.queue.error')}</p>
                  <button
                    type="button"
                    onClick={() => void queue.refetch()}
                    className="mt-3 inline-flex min-h-[38px] items-center rounded-full border border-white/20 px-3 text-[11px] font-semibold text-white/80 transition hover:bg-white/10"
                  >
                    {t('dash.queue.retry')}
                  </button>
                </div>
              ) : items.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center">
                  <span className="material-symbols-outlined text-[32px] text-gold" aria-hidden="true">
                    task_alt
                  </span>
                  <h3 className="mt-2 font-serif text-xl text-white">{t('dash.queue.emptyTitle')}</h3>
                  <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-white/60">
                    {t('dash.queue.emptyText')}
                  </p>
                </div>
              ) : (
                <div className="mt-4 grid gap-3">
                  {items.map((item) => {
                    const remaining = secondsUntil(item.deadline_at, now);
                    const overdue = remaining <= 0;
                    const overdueFor = parseTime(item.deadline_at)
                      ? Math.max(0, Math.floor((now - parseTime(item.deadline_at)) / 1000))
                      : 0;
                    const deadlineLabel = overdue
                      ? t('dash.queue.overdue', { time: formatCountdown(overdueFor) })
                      : t('dash.queue.due', { time: formatCountdown(remaining) });
                    const nearTarget =
                      !overdue && remaining > 0 && remaining <= targetMinutes * 60;
                    const busy =
                      Boolean(busyItem) &&
                      busyItem?.entity_type === item.entity_type &&
                      busyItem?.entity_id === item.id;

                    return (
                      <article
                        key={itemKey(item)}
                        className={`rounded-2xl border bg-white p-4 shadow-soft ${
                          overdue
                            ? 'border-red-200 ring-1 ring-red-100'
                            : nearTarget
                              ? 'border-gold/50 ring-1 ring-gold/20'
                              : 'border-white/10'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="pill bg-forest-50 text-forest">
                              {t(`dash.type.${item.entity_type}`)}
                            </span>
                            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                              {item.reference}
                            </span>
                            <span
                              className={`pill ${
                                overdue ? 'bg-red-100 text-red-700' : 'bg-gold-soft text-gold-deep'
                              }`}
                            >
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                timer
                              </span>
                              {deadlineLabel}
                            </span>
                            {nearTarget ? (
                              <span className="pill bg-gold-soft text-gold-deep">
                                {t('dash.queue.targetSoon', { minutes: targetMinutes })}
                              </span>
                            ) : null}
                          </div>
                          <span className="text-[11px] text-muted">
                            {t('dash.queue.received', {
                              time: formatClock(item.created_at, language, hotelTimezone),
                            })}
                          </span>
                        </div>

                        <h3 className="mt-3 text-[16px] font-bold text-forest-dark">{item.guest_name}</h3>
                        <p className="mt-1 text-[12px] leading-relaxed text-muted">{item.summary}</p>

                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                          <span>{item.phone}</span>
                          {item.amount !== null ? (
                            <span>
                              {t('dash.queue.amount')}:{' '}
                              <strong className="text-ink">{formatMoney(item.amount)}</strong>
                            </span>
                          ) : null}
                          {item.payment_status ? (
                            <span>
                              {t('dash.queue.payment')}: {paymentLabel(item.payment_status)}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleAction(item, 'confirm')}
                            disabled={busy}
                            aria-label={t('dash.queue.confirmLabel', { name: item.guest_name })}
                            className="btn-primary btn-sm"
                          >
                            {t('dash.confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleAction(item, 'decline')}
                            disabled={busy}
                            aria-label={t('dash.queue.declineLabel', { name: item.guest_name })}
                            className="btn-outline btn-sm"
                          >
                            {t('dash.decline')}
                          </button>
                          <a
                            href={`tel:${item.phone}`}
                            aria-label={t('dash.queue.callLabel', { name: item.guest_name })}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold text-forest transition hover:bg-forest-50"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              call
                            </span>
                            <span>{t('dash.call')}</span>
                          </a>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <aside className="grid content-start gap-5">
              <section className="rounded-2xl border border-line bg-white p-5 shadow-soft">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                      {t('dash.activity.eyebrow')}
                    </p>
                    <h2 className="mt-1 text-[17px] font-bold text-forest-dark">
                      {t('dash.activity.title')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void activity.refetch()}
                    aria-label={t('dash.refresh')}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-forest-50 text-forest transition hover:bg-forest/10"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      refresh
                    </span>
                  </button>
                </div>

                {activity.isPending ? (
                  <p className="mt-4 text-[12px] text-muted" role="status">
                    {t('dash.queue.loading')}
                  </p>
                ) : activity.isError ? (
                  <div className="mt-4 rounded-xl bg-red-50 p-3 text-[11px] text-red-700">
                    <p>{t('dash.activity.error')}</p>
                    <button
                      type="button"
                      onClick={() => void activity.refetch()}
                      className="mt-2 font-semibold underline"
                    >
                      {t('dash.activity.retry')}
                    </button>
                  </div>
                ) : (activity.data?.results.length ?? 0) === 0 ? (
                  <p className="mt-4 text-[12px] leading-relaxed text-muted">
                    {t('dash.activity.empty')}
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {activity.data?.results.map((row: ActivityRow) => (
                      <li key={row.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                        <p className="text-[12px] leading-relaxed text-ink">
                          {t('dash.activity.line', {
                            actor: row.actor,
                            action: t(ACTION_KEY[row.action] ?? row.action),
                            type: t(`dash.type.${row.entity_type}`),
                          })}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                          <span>{formatStamp(row.created_at, language, hotelTimezone)}</span>
                          {row.undone_at ? (
                            <span className="pill bg-sand text-muted">{t('dash.activity.undone')}</span>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <p className="flex items-start gap-2 text-[11px] leading-relaxed text-white/60">
                  <span className="material-symbols-outlined text-[16px] text-gold" aria-hidden="true">
                    verified_user
                  </span>
                  <span>{t('dash.login.note')}</span>
                </p>
              </section>
            </aside>
          </div>

          {user.capabilities.manage_bookings ? (
            <RoomsPanel
              hotelTimezone={hotelTimezone}
              hotelTimezoneReady={Boolean(hotelSettings.data?.timezone)}
            />
          ) : null}
          <PaymentsPanel user={user} />
          {user.capabilities.export_guest_data ? <ReportsPanel /> : null}

          <p className="mt-6 flex items-center justify-center gap-2 text-center text-[10px] text-white/55">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              lock
            </span>
            <span>{t('dash.footer')}</span>
          </p>
        </div>
      </main>
    </div>
  );
}
