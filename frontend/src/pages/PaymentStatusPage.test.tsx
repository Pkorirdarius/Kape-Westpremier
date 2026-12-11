import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLanguage } from '../i18n';
import { I18nProvider } from '../i18n-context';
import { PaymentCancelPage, PaymentReturnPage } from './PaymentStatusPage';

const PUBLIC_ID = '123e4567-e89b-12d3-a456-426614174000';
const REFERENCE = 'WP-2026-0001';
const POLL_INTERVAL_MS = 4_000;

function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name] ?? 'application/json',
    },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function statusBody(overrides: Record<string, unknown> = {}) {
  return {
    public_id: PUBLIC_ID,
    status: 'succeeded',
    status_display: 'Succeeded',
    provider: 'card',
    amount: 19400,
    currency: 'KES',
    requires_review: false,
    message: 'Your payment has been received.',
    ...overrides,
  };
}

function mockStatusFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void init;
    const url = String(input);
    if (url.includes('/auth/csrf/')) return jsonResponse(200, {});
    if (url.includes(`/payments/card/${PUBLIC_ID}/`)) {
      return jsonResponse(status, body, headers);
    }
    return jsonResponse(404, { detail: `Unexpected request: ${url}` });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function verificationCalls(fetchMock: ReturnType<typeof mockStatusFetch>) {
  return fetchMock.mock.calls.filter(
    ([input, init]) =>
      String(input).includes(`/payments/card/${PUBLIC_ID}/`) &&
      (init?.method ?? 'GET') === 'POST',
  );
}

function renderPage(intent: 'return' | 'cancel', state?: unknown) {
  const Page = intent === 'cancel' ? PaymentCancelPage : PaymentReturnPage;
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: `/payment/${intent}/${PUBLIC_ID}`, state }]}
    >
      <I18nProvider>
        <Routes>
          <Route path={`/payment/${intent}/:publicId`} element={<Page />} />
        </Routes>
      </I18nProvider>
    </MemoryRouter>,
  );
}

const knownContact = { reference: REFERENCE, email: 'amina@example.com' };

beforeEach(() => {
  setLanguage('en', false);
  window.scrollTo = vi.fn();
  if (!document.head.querySelector('meta[name="robots"]')) {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    document.head.appendChild(robots);
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  setLanguage('en', false);
  document.head.querySelector('meta[name="robots"]')?.remove();
});

describe('hosted card return/cancel pages', () => {
  it('verifies router-state contact and shows only the server-reported status', async () => {
    const fetchMock = mockStatusFetch(200, statusBody());
    renderPage('return', knownContact);

    expect(
      await screen.findByRole('heading', { name: 'Payment received' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/you are booked/i)).not.toBeInTheDocument();
    expect(screen.queryByText(PUBLIC_ID)).not.toBeInTheDocument();
    expect(screen.queryByText(REFERENCE)).not.toBeInTheDocument();
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex,nofollow',
    );

    const calls = verificationCalls(fetchMock);
    expect(calls).toHaveLength(1);
    expect(String(calls[0][0])).toContain('/return/');
    expect(JSON.parse(String(calls[0][1]?.body))).toMatchObject({
      reference: REFERENCE,
      email: 'amina@example.com',
      form_started_at: expect.any(Number),
    });
  });

  it('polls only while pending, then stops at the bounded attempt count', async () => {
    vi.useFakeTimers();
    const fetchMock = mockStatusFetch(200, statusBody({ status: 'pending' }));
    renderPage('return', { reference: REFERENCE, phone: '0712345678' });

    await act(async () => {
      await Promise.resolve();
    });
    expect(verificationCalls(fetchMock)).toHaveLength(1);

    for (let expected = 2; expected <= 8; expected += 1) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
      });
      expect(verificationCalls(fetchMock)).toHaveLength(expected);
    }

    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3);
    });
    expect(verificationCalls(fetchMock)).toHaveLength(8);
    expect(screen.getByText(/Automatic checks have stopped/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
  });

  it.each([
    ['failed', 'Payment not completed'],
    ['cancelled', 'Payment cancelled'],
    ['expired', 'Payment window closed'],
    ['refunded', 'Payment returned'],
    ['partially_refunded', 'Part of the payment returned'],
    ['new_gateway_status', 'Payment status unavailable'],
  ])('shows the %s state from the server', async (status, heading) => {
    mockStatusFetch(200, statusBody({ status }));
    renderPage('return', knownContact);

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
    expect(screen.queryByText('Payment received')).not.toBeInTheDocument();
  });

  it('keeps review-required payments separate from received payments', async () => {
    mockStatusFetch(200, statusBody({ status: 'succeeded', requires_review: true }));
    renderPage('return', knownContact);

    expect(await screen.findByRole('heading', { name: 'Payment needs review' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Payment received' })).not.toBeInTheDocument();
    expect(screen.getByText(/Our team has been notified/i)).toBeInTheDocument();
  });

  it('does not poll after a 404 and lets the guest try other details', async () => {
    const fetchMock = mockStatusFetch(404, {
      error: {
        code: 'not_found',
        message: 'We could not find that payment.',
        fields: null,
        request_id: null,
      },
    });
    vi.useFakeTimers();
    renderPage('return', knownContact);

    await act(async () => {
      await Promise.resolve();
    });
    expect(verificationCalls(fetchMock)).toHaveLength(1);
    expect(
      screen.getByRole('heading', { name: "We couldn't find this payment" }),
    ).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 2);
    });
    expect(verificationCalls(fetchMock)).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Use different details' }));
    fireEvent.change(screen.getByLabelText('Booking reference'), {
      target: { value: 'WP-2026-0002' },
    });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check status' }));

    await act(async () => {
      await Promise.resolve();
    });
    const calls = verificationCalls(fetchMock);
    expect(calls).toHaveLength(2);
    expect(JSON.parse(String(calls[1][1]?.body))).toMatchObject({
      reference: 'WP-2026-0002',
      email: 'new@example.com',
    });
  });

  it('handles 429 safely and stops automatic checks', async () => {
    const fetchMock = mockStatusFetch(
      429,
      {
        error: {
          code: 'throttled',
          message: 'Too many requests.',
          fields: null,
          request_id: null,
        },
      },
      { 'retry-after': '30' },
    );
    vi.useFakeTimers();
    renderPage('cancel', knownContact);

    await act(async () => {
      await Promise.resolve();
    });
    expect(
      screen.getAllByText('Too many checks. Please wait a moment and try again.'),
    ).toHaveLength(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3);
    });
    expect(verificationCalls(fetchMock)).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
  });

  it('supports a guest who arrives without saved contact details', async () => {
    const fetchMock = mockStatusFetch(200, statusBody({ status: 'cancelled' }));
    const user = userEvent.setup();
    renderPage('cancel');

    expect(screen.getByRole('heading', { name: 'You left the payment page' })).toBeInTheDocument();
    expect(screen.getByLabelText('Booking reference')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Check status' }));
    expect(await screen.findByText('Please complete this field.')).toBeInTheDocument();
    expect(verificationCalls(fetchMock)).toHaveLength(0);

    await user.type(screen.getByLabelText('Booking reference'), 'wp-2026-0001');
    await user.type(screen.getByLabelText('Phone number'), '0712345678');
    await user.click(screen.getByRole('button', { name: 'Check status' }));

    expect(await screen.findByRole('heading', { name: 'Payment cancelled' })).toBeInTheDocument();
    expect(screen.queryByText(/you are booked/i)).not.toBeInTheDocument();
    await waitFor(() => expect(verificationCalls(fetchMock)).toHaveLength(1));
    expect(JSON.parse(String(verificationCalls(fetchMock)[0][1]?.body))).toMatchObject({
      reference: REFERENCE,
      phone: '254712345678',
    });
  });
});
