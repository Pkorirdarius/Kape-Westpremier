import { useEffect, useState, type FormEvent } from 'react';

import { useI18n } from '../i18n-context';
import { ApiError } from '../lib/api/client';
import { bankProofDownloadUrl } from '../lib/api/endpoints';
import type {
  BankQueueItem,
  DeskActionRequest,
  PaymentReviewRow,
  User,
} from '../lib/api/types';
import {
  useBankTransferQueue,
  useFrontDeskActionMutation,
  useManualMatchMutation,
  usePaymentRefreshMutation,
  usePaymentReviewQueue,
} from '../lib/query/hooks';
import { formatCountdown, paymentStatusLabelKey } from '../pages/bookingFlow';
import { useToast } from './ToastProvider';

type Filter = 'all' | 'review' | 'overdue';

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.fields) {
    const first = Object.values(error.fields)[0];
    if (first && first.length > 0) return first[0];
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function PaymentsPanel({ user }: { user: User }) {
  const { t } = useI18n();
  const canMatch = Boolean(user.capabilities.manage_finance);
  if (!user.capabilities.view_guest_data) return null;

  return (
    <section className="mt-8 rounded-3xl border border-white/10 bg-white/[0.04] p-5 lg:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold">
            {t('dash.payments.eyebrow')}
          </p>
          <h2 className="mt-1 font-serif text-2xl text-white">{t('dash.payments.title')}</h2>
          <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-white/60">
            {t('dash.payments.text')}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <BankTransfersPanel />
        <PaymentReviewPanel canMatch={canMatch} />
      </div>
    </section>
  );
}

function BankTransfersPanel() {
  const { t, formatMoney } = useI18n();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [now, setNow] = useState(() => Date.now());
  const queue = useBankTransferQueue(
    filter === 'all' ? undefined : filter,
    undefined,
    { poll: true },
  );
  const actionMutation = useFrontDeskActionMutation();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleAction = async (
    item: BankQueueItem,
    action: 'confirm' | 'decline',
    bankReference: string,
    amount: number,
  ) => {
    const body: DeskActionRequest = {
      entity_type: 'booking',
      entity_id: item.booking_id,
      action,
    };
    if (action === 'confirm') {
      body.bank_reference = bankReference;
      body.amount = amount;
    }
    try {
      await actionMutation.mutateAsync(body);
      showToast(
        t(action === 'confirm' ? 'dash.payments.confirmSuccess' : 'dash.payments.declineSuccess'),
        'success',
      );
    } catch (error) {
      showToast(
        errorMessage(
          error,
          t(action === 'confirm' ? 'dash.payments.confirmError' : 'dash.payments.declineError'),
        ),
        'error',
      );
      throw error;
    }
  };

  const items = queue.data?.items ?? [];
  const busy = actionMutation.isPending;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-white">{t('dash.payments.bankTitle')}</h3>
          <p className="mt-0.5 text-[10px] leading-relaxed text-white/60">
            {t('dash.payments.bankText')}
          </p>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label={t('dash.payments.bankTitle')}>
          {(['all', 'review', 'overdue'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`min-h-[32px] rounded-full px-2.5 text-[10px] font-bold uppercase tracking-wide transition ${
                filter === value
                  ? 'bg-gold text-forest-dark'
                  : 'border border-white/15 text-white/60 hover:text-white'
              }`}
            >
              {t(`dash.payments.filter${value[0].toUpperCase()}${value.slice(1)}`)}
            </button>
          ))}
        </div>
      </div>

      {queue.isPending ? (
        <p className="mt-4 text-[12px] text-white/60" role="status">
          {t('dash.payments.loading')}
        </p>
      ) : queue.isError ? (
        <div className="mt-4 rounded-xl border border-red-300/20 bg-red-500/10 p-3 text-[11px] text-red-100">
          <p>{t('dash.payments.error')}</p>
          <button
            type="button"
            onClick={() => void queue.refetch()}
            className="mt-2 font-semibold underline"
          >
            {t('dash.payments.retry')}
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="mt-4 text-[12px] text-white/60">{t('dash.payments.bankEmpty')}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {items.map((item) => (
            <BankTransferCard
              key={item.payment_reference}
              item={item}
              now={now}
              busy={busy}
              formatMoney={formatMoney}
              onSubmit={handleAction}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function BankTransferCard({
  item,
  now,
  busy,
  formatMoney,
  onSubmit,
}: {
  item: BankQueueItem;
  now: number;
  busy: boolean;
  formatMoney: (amount: number) => string;
  onSubmit: (
    item: BankQueueItem,
    action: 'confirm' | 'decline',
    bankReference: string,
    amount: number,
  ) => Promise<void>;
}) {
  const { t } = useI18n();
  const [bankReference, setBankReference] = useState('');
  const [amount, setAmount] = useState(String(item.amount));
  const secondsLeft = item.hold_expires_at
    ? Math.max(0, Math.ceil((Date.parse(item.hold_expires_at) - now) / 1000))
    : null;
  const overdue = item.overdue || (secondsLeft !== null && secondsLeft <= 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await onSubmit(item, 'confirm', bankReference.trim(), Number(amount));
      setBankReference('');
    } catch {
      // The parent already showed a toast with the reason.
    }
  };

  return (
    <article className="rounded-xl border border-white/10 bg-black/10 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[13px] font-bold text-white">{item.guest_name}</p>
          <p className="text-[10px] text-white/55">
            {t('dash.payments.booking')}: {item.booking_reference} · {item.phone}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[13px] font-bold text-gold">{formatMoney(item.amount)}</p>
          <p className={`text-[10px] ${overdue ? 'text-red-300' : 'text-white/55'}`}>
            {secondsLeft === null
              ? t('dash.payments.noHold')
              : t(overdue ? 'dash.payments.holdOverdue' : 'dash.payments.holdLeft', {
                  time: formatCountdown(secondsLeft),
                })}
          </p>
        </div>
      </div>

      {item.requires_review ? (
        <p className="mt-2 rounded-lg border border-gold/30 bg-gold/10 px-2 py-1 text-[10px] text-gold">
          {t('dash.payments.reviewTitle')}: {item.review_reason}
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-white/60">
        <span>
          {item.proof_count > 0
            ? t('dash.payments.proofs', { count: item.proof_count })
            : t('dash.payments.noProof')}
        </span>
        {item.proofs.map((proof) => (
          <a
            key={proof.id}
            href={bankProofDownloadUrl(proof.id)}
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-gold underline"
          >
            {t('dash.payments.viewProof')}
            {proof.original_name ? ` · ${proof.original_name}` : ''}
          </a>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="block">
          <span className="sr-only">{t('dash.payments.bankReference')}</span>
          <input
            value={bankReference}
            onChange={(event) => setBankReference(event.target.value)}
            required
            maxLength={120}
            placeholder={t('dash.payments.bankReferenceHint')}
            className="h-9 w-full rounded-lg border border-white/15 bg-white/[0.08] px-2 text-[11px] text-white placeholder:text-white/40 focus:border-gold focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="sr-only">{t('dash.payments.amountReceived')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            required
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="h-9 w-full rounded-lg border border-white/15 bg-white/[0.08] px-2 text-[11px] text-white focus:border-gold focus:outline-none sm:w-28"
          />
        </label>
        <div className="flex gap-1">
          <button type="submit" disabled={busy} className="btn-gold btn-sm">
            {t('dash.payments.confirm')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void onSubmit(item, 'decline', '', 0).catch(() => undefined);
            }}
            className="inline-flex min-h-[36px] items-center rounded-full border border-white/20 px-3 text-[11px] font-semibold text-white/70 transition hover:border-red-300/40 hover:text-red-200 disabled:opacity-40"
          >
            {t('dash.payments.decline')}
          </button>
        </div>
      </form>
      <p className="mt-1 text-[9px] leading-relaxed text-white/45">
        {t('dash.payments.confirmHint')}
      </p>
    </article>
  );
}

function PaymentReviewPanel({ canMatch }: { canMatch: boolean }) {
  const { t, formatMoney } = useI18n();
  const { showToast } = useToast();
  const review = usePaymentReviewQueue();
  const refreshMutation = usePaymentRefreshMutation();
  const [refreshing, setRefreshing] = useState<string | null>(null);

  const handleRefresh = async (row: PaymentReviewRow) => {
    setRefreshing(row.reference);
    try {
      const result = await refreshMutation.mutateAsync(row.reference);
      const key =
        result.outcome === 'final'
          ? 'dash.payments.statusFinal'
          : result.outcome === 'manual'
            ? 'dash.payments.statusManual'
            : result.outcome === 'error' || result.outcome === 'errors'
              ? 'dash.payments.statusError'
              : result.outcome === 'unsupported' || result.outcome === 'disabled'
                ? 'dash.payments.statusUnsupported'
                : result.changed
                  ? 'dash.payments.statusChanged'
                  : 'dash.payments.statusUnchanged';
      showToast(t(key), result.changed ? 'success' : 'info');
    } catch {
      showToast(t('dash.payments.statusError'), 'error');
    } finally {
      setRefreshing(null);
    }
  };

  const rows = review.data?.results ?? [];

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-bold text-white">{t('dash.payments.reviewTitle')}</h3>
          <p className="mt-0.5 text-[10px] leading-relaxed text-white/60">
            {t('dash.payments.reviewText')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void review.refetch()}
          className="inline-flex min-h-[32px] items-center rounded-full border border-white/15 px-3 text-[10px] font-bold uppercase tracking-wide text-white/70 transition hover:border-gold/40 hover:text-gold"
        >
          {t('dash.payments.refresh')}
        </button>
      </div>

      {review.isPending ? (
        <p className="mt-4 text-[12px] text-white/60" role="status">
          {t('dash.payments.loading')}
        </p>
      ) : review.isError ? (
        <div className="mt-4 rounded-xl border border-red-300/20 bg-red-500/10 p-3 text-[11px] text-red-100">
          <p>{t('dash.payments.error')}</p>
          <button
            type="button"
            onClick={() => void review.refetch()}
            className="mt-2 font-semibold underline"
          >
            {t('dash.payments.retry')}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-[12px] text-white/60">{t('dash.payments.reviewEmpty')}</p>
      ) : (
        <div className="mt-3 space-y-3">
          {rows.map((row) => (
            <ReviewCard
              key={row.reference}
              row={row}
              canMatch={canMatch}
              busy={refreshing === row.reference}
              formatMoney={formatMoney}
              onRefresh={handleRefresh}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ReviewCard({
  row,
  canMatch,
  busy,
  formatMoney,
  onRefresh,
}: {
  row: PaymentReviewRow;
  canMatch: boolean;
  busy: boolean;
  formatMoney: (amount: number) => string;
  onRefresh: (row: PaymentReviewRow) => Promise<void>;
}) {
  const { t } = useI18n();
  const { showToast } = useToast();
  const matchMutation = useManualMatchMutation();
  const [bookingReference, setBookingReference] = useState(row.booking_reference ?? '');

  const handleMatch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await matchMutation.mutateAsync({
        reference: row.reference,
        body: { booking_reference: bookingReference.trim(), confirm: true },
      });
      showToast(t('dash.payments.matchSuccess'), 'success');
    } catch (error) {
      showToast(errorMessage(error, t('dash.payments.matchError')), 'error');
    }
  };

  const showMatch = canMatch && row.purpose === 'room_booking' && !row.booking_reference;

  return (
    <article className="rounded-xl border border-white/10 bg-black/10 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[12px] font-bold text-white">
            {row.guest_name || row.reference}{' '}
            <span className="font-normal text-white/50">· {row.reference}</span>
          </p>
          <p className="text-[10px] text-white/55">
            {row.provider_display} · {row.purpose_display} · {row.review_reason}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[12px] font-bold text-gold">{formatMoney(row.amount)}</p>
          <p className="text-[10px] text-white/55">
            {t(paymentStatusLabelKey(row.status))}
          </p>
        </div>
      </div>

      {row.booking_reference ? (
        <p className="mt-1 text-[10px] text-white/55">
          {t('dash.payments.booking')}: {row.booking_reference}
        </p>
      ) : (
        <p className="mt-1 text-[10px] text-gold">{t('dash.payments.notLinked')}</p>
      )}

      <div className="mt-2 flex flex-wrap items-end gap-2">
        <button
          type="button"
          onClick={() => void onRefresh(row)}
          disabled={busy}
          className="inline-flex min-h-[32px] items-center rounded-full border border-gold/40 px-3 text-[10px] font-bold uppercase tracking-wide text-gold transition hover:bg-gold/10 disabled:opacity-40"
        >
          {t(busy ? 'dash.payments.checking' : 'dash.payments.checkStatus')}
        </button>
      </div>

      {showMatch ? (
        <form onSubmit={handleMatch} className="mt-2 flex flex-wrap items-center gap-2">
          <label className="min-w-[160px] flex-1">
            <span className="sr-only">{t('dash.payments.bookingReference')}</span>
            <input
              value={bookingReference}
              onChange={(event) => setBookingReference(event.target.value)}
              required
              maxLength={24}
              placeholder={t('dash.payments.bookingReference')}
              className="h-9 w-full rounded-lg border border-white/15 bg-white/[0.08] px-2 text-[11px] text-white placeholder:text-white/40 focus:border-gold focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={matchMutation.isPending}
            className="inline-flex min-h-[36px] items-center rounded-full border border-white/20 px-3 text-[11px] font-semibold text-white/80 transition hover:border-gold/40 hover:text-gold disabled:opacity-40"
          >
            {t(matchMutation.isPending ? 'dash.payments.matching' : 'dash.payments.match')}
          </button>
        </form>
      ) : null}
    </article>
  );
}
