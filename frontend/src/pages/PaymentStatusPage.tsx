import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useParams } from 'react-router-dom';

import { HoneypotField } from '../components/HoneypotField';
import { Link } from '../components/LocalizedLink';
import { usePageMeta } from '../components/Page';
import { HOTEL } from '../config/hotel';
import { useI18n } from '../i18n-context';
import { ApiError } from '../lib/api/client';
import { checkCardPaymentStatus } from '../lib/api/endpoints';
import type { CardPaymentStatus } from '../lib/api/types';
import { useFormGuard } from '../lib/forms/useFormGuard';
import { firstFieldMessage } from '../lib/query/errors';
import {
  bookingLookupSchema,
  fieldErrorKeys,
  normaliseKenyanPhone,
} from '../lib/validation';import { Icon } from '../components/icons';


type Outcome =
  | 'pending'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'refunded'
  | 'partially_refunded'
  | 'review'
  | 'unknown'
  | 'error';

interface VerifiedContact {
  reference: string;
  email?: string;
  phone?: string;
}

interface LookupForm {
  reference: string;
  email: string;
  phone: string;
}

type Errors = Partial<Record<keyof LookupForm, string>>;

interface CheckError {
  kind: 'not_found' | 'validation' | 'rate_limited' | 'network' | 'generic';
  message: string;
}

const POLL_INTERVAL_MS = 4_000;
const MAX_ATTEMPTS = 8;
const PUBLIC_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STATUS_TONES: Record<Outcome, string> = {
  pending: 'bg-gold-pale text-gold-deep ring-gold/30',
  succeeded: 'bg-forest-50 text-forest ring-forest/20',
  failed: 'bg-red-50 text-red-700 ring-red-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
  expired: 'bg-red-50 text-red-700 ring-red-200',
  refunded: 'bg-gold-soft text-gold-deep ring-gold/30',
  partially_refunded: 'bg-gold-soft text-gold-deep ring-gold/30',
  review: 'bg-gold-pale text-gold-deep ring-gold/30',
  unknown: 'bg-sand text-forest ring-line',
  error: 'bg-red-50 text-red-700 ring-red-200',
};

function outcomeOf(status: CardPaymentStatus | null): Outcome {
  if (!status) return 'unknown';
  if (status.requires_review) return 'review';
  switch (status.status) {
    case 'initiated':
    case 'pending':
      return 'pending';
    case 'succeeded':
      return 'succeeded';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'cancelled';
    case 'expired':
      return 'expired';
    case 'refunded':
      return 'refunded';
    case 'partially_refunded':
      return 'partially_refunded';
    default:
      return 'unknown';
  }
}

function statusLabelKey(outcome: Outcome): string {
  switch (outcome) {
    case 'succeeded':
      return 'payment.statusSucceeded';
    case 'failed':
      return 'payment.statusFailed';
    case 'cancelled':
      return 'payment.statusCancelled';
    case 'expired':
      return 'payment.statusExpired';
    case 'refunded':
      return 'payment.statusRefunded';
    case 'partially_refunded':
      return 'payment.statusPartiallyRefunded';
    case 'review':
      return 'payment.statusReview';
    case 'pending':
      return 'payment.statusPending';
    default:
      return 'payment.statusUnknown';
  }
}

function contactFromState(state: unknown): VerifiedContact | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = state as Partial<VerifiedContact>;
  const reference = typeof candidate.reference === 'string' ? candidate.reference.trim() : '';
  const email = typeof candidate.email === 'string' ? candidate.email.trim() : '';
  const phone = typeof candidate.phone === 'string' ? candidate.phone.trim() : '';
  const parsed = bookingLookupSchema.safeParse({ reference, email, phone });
  if (!parsed.success) return null;
  return {
    reference: reference.toUpperCase(),
    email: email || undefined,
    phone: phone ? normaliseKenyanPhone(phone) || undefined : undefined,
  };
}

function errorClass(hasError: boolean): string {
  return hasError ? '!border-red-400' : '';
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1.5 text-[12px] font-medium text-red-600">{message}</p>;
}

export interface PaymentStatusPageProps {
  intent: 'return' | 'cancel';
}

/**
 * Shared hosted-card status screen. It verifies through the server handler and
 * only ever displays the status the server returned; it never marks a payment
 * as paid on its own.
 */
export function PaymentStatusPage({ intent }: PaymentStatusPageProps) {
  const { publicId } = useParams<{ publicId: string }>();
  const location = useLocation();
  const { t, formatMoney } = useI18n();
  const { honeypotRef, guardPayload } = useFormGuard();

  usePageMeta(
    t(intent === 'cancel' ? 'meta.paymentCancel.title' : 'meta.paymentReturn.title'),
    t(intent === 'cancel' ? 'meta.paymentCancel.description' : 'meta.paymentReturn.description'),
    true,
  );

  // Router state is read once, kept in component state only, and never written
  // to storage. Guests without it use the verification form below.
  const [initialContact] = useState(() => contactFromState(location.state));
  const [form, setForm] = useState<LookupForm>(() => ({
    reference: initialContact?.reference ?? '',
    email: initialContact?.email ?? '',
    phone: initialContact?.phone ?? '',
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [formOpen, setFormOpen] = useState(!initialContact);
  const [contact, setContact] = useState<VerifiedContact | null>(initialContact);
  const [status, setStatus] = useState<CardPaymentStatus | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<CheckError | null>(null);
  const [restartKey, setRestartKey] = useState(0);

  const guardRef = useRef(guardPayload);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const validPublicId = Boolean(publicId && PUBLIC_ID_PATTERN.test(publicId));

  useEffect(() => {
    guardRef.current = guardPayload;
  }, [guardPayload]);

  useEffect(() => {
    if (!contact || !publicId || !validPublicId) return;

    let cancelled = false;
    let timer: number | undefined;
    let attempt = 0;
    let latest: CardPaymentStatus | null = null;

    const classify = (error: unknown): CheckError => {
      if (error instanceof ApiError) {
        if (error.status === 404) {
          return { kind: 'not_found', message: t('payment.check.error.notFound') };
        }
        if (error.status === 400 || error.status === 422) {
          return {
            kind: 'validation',
            message: firstFieldMessage(error) ?? t('payment.check.error.validation'),
          };
        }
        if (error.status === 429) {
          return { kind: 'rate_limited', message: t('payment.check.error.rateLimited') };
        }
      }
      return { kind: 'generic', message: t('payment.check.error.generic') };
    };

    const run = async () => {
      if (cancelled) return;
      attempt += 1;
      setAttempts(attempt);
      setChecking(true);
      setCheckError(null);
      try {
        const result = await checkCardPaymentStatus(publicId, {
          ...contact,
          ...guardRef.current(),
        });
        if (cancelled) return;
        latest = result;
        setStatus(result);
      } catch (error) {
        if (cancelled) return;
        const classified = classify(error);
        setCheckError(classified);
        if (classified.kind !== 'generic') return;
      } finally {
        if (!cancelled) setChecking(false);
      }
      if (latest && outcomeOf(latest) !== 'pending') return;
      if (attempt < MAX_ATTEMPTS) {
        timer = window.setTimeout(() => void run(), POLL_INTERVAL_MS);
      }
    };

    void run();
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [contact, publicId, validPublicId, restartKey, t]);

  const outcome = outcomeOf(status);
  const viewOutcome: Outcome = checkError
    ? checkError.kind === 'not_found'
      ? 'unknown'
      : 'error'
    : outcome;

  useEffect(() => {
    if (contact && !checking && (checkError || viewOutcome !== 'pending')) {
      headingRef.current?.focus();
    }
  }, [contact, checking, viewOutcome, checkError]);

  const setValue = (key: keyof LookupForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const validate = (): boolean => {
    const result = bookingLookupSchema.safeParse(form);
    const keys = fieldErrorKeys(result);
    const next: Errors = {};
    for (const [field, key] of Object.entries(keys)) {
      next[field as keyof LookupForm] = t(key);
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      const first = Object.keys(next)[0];
      window.requestAnimationFrame(() => document.getElementById(first)?.focus());
      return false;
    }
    return true;
  };

  const startVerification = (next: VerifiedContact) => {
    setStatus(null);
    setCheckError(null);
    setAttempts(0);
    setContact(next);
    setFormOpen(false);
    setRestartKey((key) => key + 1);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validate()) return;
    startVerification({
      reference: form.reference.trim().toUpperCase(),
      email: form.email.trim() || undefined,
      phone: normaliseKenyanPhone(form.phone) || undefined,
    });
  };

  const liveMessage = checking
    ? t('payment.check.live.checking')
    : checkError
      ? checkError.message
      : status
        ? t('payment.check.live.updated', { status: t(statusLabelKey(viewOutcome)) })
        : attempts >= MAX_ATTEMPTS
          ? t('payment.check.live.stopped')
          : '';

  const introKey = intent === 'cancel' ? 'payment.check.cancelTitle' : 'payment.check.returnTitle';
  const introTextKey = intent === 'cancel' ? 'payment.check.cancelText' : 'payment.check.returnText';
  const canRetry =
    Boolean(contact) &&
    !checking &&
    (attempts >= MAX_ATTEMPTS || Boolean(checkError) || viewOutcome !== 'pending');

  return (
    <>
      <section className="border-b border-line bg-sand/60 py-10 md:py-14">
        <div className="container-page">
          <p className="eyebrow">{t('payment.check.eyebrow')}</p>
          <h1 className="heading mt-3">{t(introKey)}</h1>
          <p className="lede mt-3 max-w-2xl">{t(introTextKey)}</p>
        </div>
      </section>

      <section className="container-page py-8 lg:py-12">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">
            {formOpen ? (
              <div className="rounded-[28px] border border-line bg-white p-5 shadow-soft sm:p-7">
                <h2 className="heading-sm">{t('payment.check.formTitle')}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {t('payment.check.formText')}
                </p>
                <form onSubmit={handleSubmit} className="mt-6" noValidate>
                  <HoneypotField id="payment-check-website" ref={honeypotRef} />
                  <div>
                    <label className="field-label" htmlFor="payment-check-reference">
                      {t('manage.reference')}
                    </label>
                    <input
                      id="payment-check-reference"
                      name="reference"
                      type="text"
                      autoComplete="off"
                      value={form.reference}
                      onChange={(event) =>
                        setValue('reference', event.target.value.toUpperCase())
                      }
                      className={`field uppercase tracking-wide ${errorClass(Boolean(errors.reference))}`}
                      placeholder="WP-2026-0001"
                      aria-invalid={errors.reference ? 'true' : 'false'}
                    />
                    <FieldError message={errors.reference} />
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="field-label" htmlFor="payment-check-email">
                        {t('field.email')}
                      </label>
                      <input
                        id="payment-check-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={(event) => setValue('email', event.target.value)}
                        className={`field ${errorClass(Boolean(errors.email))}`}
                        aria-invalid={errors.email ? 'true' : 'false'}
                      />
                      <FieldError message={errors.email} />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="payment-check-phone">
                        {t('field.phone')}
                      </label>
                      <input
                        id="payment-check-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        value={form.phone}
                        onChange={(event) => setValue('phone', event.target.value)}
                        className={`field ${errorClass(Boolean(errors.phone))}`}
                        placeholder="+254 712 345 678"
                        aria-invalid={errors.phone ? 'true' : 'false'}
                      />
                      <FieldError message={errors.phone} />
                    </div>
                  </div>
                  <p className="mt-3 inline-flex items-start gap-2 rounded-xl bg-sand/60 px-3 py-2 text-[11px] leading-relaxed text-muted">
                    <Icon name="lock" size={15} aria-hidden="true" />
                    <span>{t('payment.check.contactHint')}</span>
                  </p>
                  <button type="submit" className="btn-primary mt-6" disabled={checking}>
                    {checking ? t('payment.check.checking') : t('payment.check.submit')}
                  </button>
                </form>
              </div>
            ) : null}

            {contact && validPublicId ? (
              <div className="rounded-[28px] border border-line bg-white p-5 shadow-soft sm:p-7">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
                      {t('payment.check.statusLabel')}
                    </p>
                    <h2
                      ref={headingRef}
                      tabIndex={-1}
                      className="heading-sm mt-2 outline-none"
                    >
                      {t(`payment.check.state.${viewOutcome}.title`)}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {checkError?.message ?? t(`payment.check.state.${viewOutcome}.text`)}
                    </p>
                  </div>
                  <span className={`pill ring-1 ${STATUS_TONES[viewOutcome]}`}>
                    {t(statusLabelKey(viewOutcome))}
                  </span>
                </div>

                {status && status.amount !== undefined ? (
                  <p className="mt-5 rounded-xl bg-sand/60 px-4 py-3 text-[12px] text-muted">
                    {t('payment.check.amountLabel')}:{' '}
                    <span className="font-semibold text-forest">
                      {status.currency ?? 'KES'} {formatMoney(status.amount)}
                    </span>
                  </p>
                ) : null}

                {checking ? (
                  <p className="mt-5 flex items-center gap-2 text-[12px] font-semibold text-gold-deep">
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-gold/30 border-t-gold-deep"
                      aria-hidden="true"
                    />
                    {t('payment.check.checking')}
                  </p>
                ) : null}

                <p className="mt-4 text-[11px] text-muted">
                  {t('payment.check.attempts', { count: attempts, total: MAX_ATTEMPTS })}
                </p>
                {attempts >= MAX_ATTEMPTS ? (
                  <p className="mt-2 text-[12px] font-medium text-gold-deep">
                    {t('payment.check.pollLimit')}
                  </p>
                ) : null}

                {canRetry ? (
                  <div className="mt-5 flex flex-wrap gap-3">
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => startVerification(contact)}
                    >
                      {t('payment.check.retry')}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => {
                        setForm({
                          reference: contact.reference,
                          email: contact.email ?? '',
                          phone: contact.phone ?? '',
                        });
                        setErrors({});
                        setFormOpen(true);
                      }}
                    >
                      {t('payment.check.changeDetails')}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <p role="status" aria-live="polite" className="sr-only">
              {liveMessage}
            </p>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
            <div className="rounded-[24px] border border-line bg-white p-5 shadow-soft">
              <p className="font-serif text-lg text-forest">{t('payment.check.helpTitle')}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                {t('payment.check.helpText')}
              </p>
              <a
                href={HOTEL.contact.phoneHref}
                className="link-arrow mt-3 inline-flex text-forest hover:text-gold-deep"
              >
                {HOTEL.contact.phoneDisplay}
              </a>
            </div>
            <Link to="/" className="btn-outline w-full justify-center">
              {t('payment.check.backHome')}
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}

export function PaymentReturnPage() {
  return <PaymentStatusPage intent="return" />;
}

export function PaymentCancelPage() {
  return <PaymentStatusPage intent="cancel" />;
}
