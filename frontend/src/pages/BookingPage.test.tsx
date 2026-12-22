import { QueryClientProvider } from '@tanstack/react-query';
import axe from 'axe-core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '../components/ToastProvider';
import { I18nProvider } from '../i18n-context';
import { createQueryClient } from '../lib/query/queryClient';
import { BookingPage, escapeIcsText } from './BookingPage';

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function renderBookingPage() {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { retry: false },
    mutations: { retry: false },
  });
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/booking']}>
            <BookingPage />
          </MemoryRouter>
        </ToastProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

const availability = [
  {
    room_type: 'superior',
    name: 'Superior Room',
    available_rooms: 2,
    sleeps: 2,
    fits_guests: true,
    from_price: 7000,
  },
  {
    room_type: 'deluxe',
    name: 'Deluxe Room',
    available_rooms: 5,
    sleeps: 2,
    fits_guests: true,
    from_price: 7000,
  },
  {
    room_type: 'en-suite',
    name: 'En-suite Room',
    available_rooms: 3,
    sleeps: 2,
    fits_guests: true,
    from_price: 10000,
  },
];

function quoteBody() {
  return {
    room_type: 'superior',
    room_type_name: 'Superior Room',
    rate_plan: 'flexible',
    meal_plan: 'breakfast',
    checkin: '2026-12-01',
    checkout: '2026-12-03',
    guests: 2,
    nights: 2,
    currency: 'KES',
    nightly_rates: [],
    room_base_total: 12000,
    accommodation_total: 14000,
    extra_guest_total: 3000,
    meal_total: 0,
    discount_percent: 0,
    discount_total: 0,
    tax_total: 0,
    tax_included: true,
    tax_rate_percent: 0,
    total: 17000,
    breakdown_lines: [
      {
        code: 'board',
        description_en: 'Superior Room, Bed & breakfast',
        description_sw: 'Chumba cha Superior, Chumba na kifungua kinywa',
        detail_en: '2 nights × KES 7,000',
        detail_sw: 'usiku 2 × KES 7,000',
        quantity: 2,
        nights: 2,
        guests: 0,
        unit_amount: 7000,
        amount: 14000,
        is_deduction: false,
      },
      {
        code: 'extra_guest',
        description_en: 'Extra guest',
        description_sw: 'Mgeni wa ziada',
        detail_en: '1 guest × 2 nights × KES 1,500',
        detail_sw: 'mgeni 1 × usiku 2 × KES 1,500',
        quantity: 2,
        nights: 2,
        guests: 1,
        unit_amount: 1500,
        amount: 3000,
        is_deduction: false,
      },
    ],
    cancellation_cutoff_hours: 24,
    cancellation_policy: {
      cutoff_hours: 24,
      summary_en:
        'Free cancellation until 24 hours before check-in. Within 24 hours with notice: 50% refund. No-show: no refund.',
      summary_sw:
        'Kughairi bila malipo hadi saa 24 kabla ya kuingia. Ndani ya saa 24 ukiwajulisha: 50% hurejeshwa. Usipofika: hakuna kurejeshewa.',
    },
    free_cancellation_until: null,
    available_rooms: 2,
  };
}

const bookingBreakdown = quoteBody().breakdown_lines;

const bookingBody = {
  reference: 'WP-2026-0001',
  status: 'pending_payment',
  status_display: 'Pending payment',
  room_type: 'superior',
  room_type_name: 'Superior Room',
  room_type_image: '',
  rate_plan: 'flexible',
  meal_plan: 'breakfast',
  meal_plan_name: 'Breakfast included',
  checkin: '2026-12-01',
  checkout: '2026-12-03',
  nights: 2,
  guests: 2,
  guest_name: 'Amina Otieno',
  first_name: 'Amina',
  last_name: 'Otieno',
  email: 'amina@example.com',
  phone: '0712345678',
  country: 'Kenya',
  accommodation_total: 14000,
  extra_guest_total: 3000,
  meal_total: 0,
  discount_total: 0,
  total: 17000,
  tax_total: 0,
  tax_included: true,
  breakdown_lines: bookingBreakdown,
  cancellation_cutoff_hours: 48,
  cancellation_policy: {
    cutoff_hours: 48,
    summary_en:
      'Free cancellation until 48 hours before check-in. Within 48 hours with notice: 50% refund. No-show: no refund.',
    summary_sw:
      'Kughairi bila malipo hadi saa 48 kabla ya kuingia. Ndani ya saa 48 ukiwajulisha: 50% hurejeshwa. Usipofika: hakuna kurejeshewa.',
  },
  can_cancel: true,
  created_at: '2026-11-12T09:00:00Z',
  hold_expires_at: new Date(Date.now() + 20 * 60_000).toISOString(),
  latest_payment: null,
};

function paymentBody(status: 'pending' | 'succeeded' | 'failed') {
  return {
    reference: 'PAY-0001',
    purpose: 'booking',
    purpose_display: 'Booking',
    provider: 'mpesa',
    provider_display: 'M-Pesa',
    status,
    amount: 17000,
    currency: 'KES',
    phone: '0712345678',
    failure_message: status === 'failed' ? 'The request was cancelled.' : '',
    paid_at: status === 'succeeded' ? '2026-11-12T09:05:00Z' : null,
    created_at: '2026-11-12T09:00:00Z',
    instructions: {},
    redirect_url: '',
  };
}

function mockFetch(
  onQuote?: () => Response,
  bookingOverrides: Record<string, unknown> = {},
  availabilityRows = availability,
  settings: { dinner_plan_enabled?: boolean } = {},
  paymentOverrides: Record<string, unknown> = {},
) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';

    if (url.includes('/auth/csrf/')) {
      return jsonResponse(200, {});
    }
    if (url.includes('/common/hotel/')) {
      return jsonResponse(200, {
        dinner_plan_enabled: settings.dinner_plan_enabled ?? false,
      });
    }
    if (url.includes('/payments/methods/')) {
      return jsonResponse(200, {
        methods: [
          { code: 'mpesa', label: 'M-Pesa', enabled: true },
          { code: 'card', label: 'Card', enabled: true },
          { code: 'bank', label: 'Bank transfer', enabled: true },
        ],
        bank: { bank_name: 'Test Bank', account_number: '000123' },
        sandbox: true,
      });
    }
    if (url.includes('/bookings/availability/')) {
      return jsonResponse(200, availabilityRows);
    }
    if (url.includes('/bookings/quote/') && method === 'POST') {
      return onQuote ? onQuote() : jsonResponse(200, quoteBody());
    }
    if (url.endsWith('/bookings/') && method === 'POST') {
      return jsonResponse(201, { booking: { ...bookingBody, ...bookingOverrides } });
    }
    if (url.includes('/payments/bookings/') && method === 'POST') {
      return jsonResponse(200, {
        payment: { ...paymentBody('pending'), ...paymentOverrides },
        message: 'Approve the prompt on your phone.',
        sandbox: true,
      });
    }
    if (url.includes('/sandbox-complete/') && method === 'POST') {
      return jsonResponse(200, paymentBody('succeeded'));
    }
    if (url.includes('/payments/') && method === 'GET') {
      return jsonResponse(200, paymentBody('pending'));
    }
    return jsonResponse(404, { detail: `Unhandled ${method} ${url}` });
  });
}

async function reachStepTwo(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Choose a room' }));
  // Date validation loads lazily, so wait for the next step rather than for a
  // transient availability message that may not have rendered yet.
  const addGuestDetails = await screen.findByRole('button', {
    name: 'Add guest details',
  });
  await user.click(addGuestDetails);
  await screen.findByLabelText('First name');
}

async function reachStepFour(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('First name'), 'Amina');
  await user.type(screen.getByLabelText('Last name'), 'Otieno');
  await user.type(screen.getByLabelText('Email address'), 'amina@example.com');
  await user.type(screen.getByLabelText('Phone number'), '0712345678');
  await user.click(screen.getByLabelText(/agree to the booking terms/i));
  await user.click(screen.getByRole('button', { name: 'Continue to payment' }));
  await screen.findByRole('button', { name: /pay & confirm booking/i });
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BookingPage', () => {
  it('completes a sandbox booking from availability to confirmation', async () => {
    const fetchMock = mockFetch();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    const { container } = renderBookingPage();

    await reachStepTwo(user);
    await reachStepFour(user);

    // The sidebar renders the server's breakdown lines verbatim; the browser
    // never recomputes the board or extra-guest amounts.
    expect(screen.getAllByText('Superior Room, Bed & breakfast').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2 nights × KES 7,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('KES 14,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Extra guest').length).toBeGreaterThan(0);
    expect(screen.getAllByText('KES 3,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('KES 17,000').length).toBeGreaterThan(0);
    expect(screen.queryByText('Meals')).not.toBeInTheDocument();
    expect(screen.queryByText(/\+ KES \d/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Full amount payable today').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /pay & confirm booking/i }));

    expect(await screen.findByText('WP-2026-0001')).toBeInTheDocument();
    expect(await screen.findByTestId('payment-countdown')).toHaveTextContent(
      /^\d{2}:\d{2}$/,
    );
    expect(
      await screen.findByRole('button', { name: 'Simulate successful payment' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Simulate successful payment' }));

    expect(await screen.findByText('You are booked.')).toBeInTheDocument();
    expect(screen.getByText('Payment received')).toBeInTheDocument();
    const accessibility = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(accessibility.violations.map(({ id }) => id)).toEqual([]);

    const createCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).endsWith('/bookings/') && (init?.method ?? 'GET') === 'POST',
    );
    expect(createCall).toBeTruthy();
    const createBody = JSON.parse(String(createCall?.[1]?.body));
    expect(createBody.quote).toMatchObject({
      room_type: 'superior',
      meal_plan: 'breakfast',
      guests: 2,
    });
    expect(createBody).toMatchObject({
      first_name: 'Amina',
      last_name: 'Otieno',
      email: 'amina@example.com',
      consent_privacy: true,
      website: '',
    });
    expect(typeof createBody.form_started_at).toBe('number');
    expect(createBody.client_request_id).toBeTruthy();
  });

  it('fades out a room type missing from the availability response', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(undefined, {}, availability.filter((row) => row.room_type !== 'twin')),
    );
    const user = userEvent.setup();
    renderBookingPage();

    await user.click(screen.getByRole('button', { name: 'Choose a room' }));

    const twinRadio = await screen.findByRole('radio', { name: /Twin Room/ });
    await waitFor(() => expect(twinRadio).toBeDisabled());
    expect(screen.getAllByText(/Room not available — choose another room/)).toHaveLength(1);
    expect(screen.getByRole('radio', { name: /Superior Room/ })).toBeEnabled();
  });

  it('hides the unconfirmed dinner plan from guests', async () => {
    vi.stubGlobal('fetch', mockFetch());
    const user = userEvent.setup();
    renderBookingPage();

    await user.click(screen.getByRole('button', { name: 'Choose a room' }));
    await waitFor(() => {
      expect(screen.queryAllByText(/checking availability/i)).toHaveLength(0);
    });

    expect(screen.queryByRole('radio', { name: /Dinner, bed & breakfast/ })).toBeNull();
    expect(screen.getByRole('radio', { name: /Breakfast included/ })).toBeInTheDocument();
  });

  it('shows the full bank-transfer balance without calling it payable today', async () => {
    vi.stubGlobal('fetch', mockFetch());
    const user = userEvent.setup();
    renderBookingPage();

    await reachStepTwo(user);
    await reachStepFour(user);
    await user.click(screen.getByRole('radio', { name: /Bank transfer/ }));

    expect(screen.getByText('Full amount due by bank transfer')).toBeInTheDocument();
    expect(
      screen.getByText('No payment is taken online today. Transfer the full booking amount using the bank instructions.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Full amount payable today')).not.toBeInTheDocument();
  });

  it('uses the same sold-out wording for a zero-availability row', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(
        undefined,
        {},
        availability.map((row) =>
          row.room_type === 'twin' ? { ...row, available_rooms: 0 } : row,
        ),
      ),
    );
    const user = userEvent.setup();
    renderBookingPage();

    await user.click(screen.getByRole('button', { name: 'Choose a room' }));

    const twinRadio = await screen.findByRole('radio', { name: /Twin Room/ });
    await waitFor(() => expect(twinRadio).toBeDisabled());
    expect(screen.getByText('Room not available — choose another room')).toBeInTheDocument();
    expect(screen.queryByText(/Fully booked for these dates/i)).not.toBeInTheDocument();
  });

  it('keeps the guest on the room step when the quote is rejected', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(() =>
        jsonResponse(422, {
          error: {
            code: 'validation_error',
            message: 'Those dates are no longer available.',
            fields: { checkin: ['Those dates are no longer available.'] },
            request_id: null,
          },
        }),
      ),
    );
    const user = userEvent.setup();
    renderBookingPage();

    await user.click(screen.getByRole('button', { name: 'Choose a room' }));
    await waitFor(() => {
      expect(screen.queryAllByText(/checking availability/i)).toHaveLength(0);
    });
    await user.click(screen.getByRole('button', { name: 'Add guest details' }));

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Those dates are no longer available.');
    expect(screen.queryByLabelText('First name')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Add guest details' })).toBeInTheDocument(),
    );
  });

  it('redirects card checkouts to the hosted URL without rendering card fields', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    vi.stubGlobal(
      'fetch',
      mockFetch(undefined, {}, availability, {}, {
        redirect_url: 'https://pay.example.test/checkout/abc?step=card',
      }),
    );
    const user = userEvent.setup();
    renderBookingPage();

    await reachStepTwo(user);
    await reachStepFour(user);
    await user.click(screen.getByRole('radio', { name: /Card/ }));

    expect(screen.queryByLabelText(/card number/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/cvv/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/expiry/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /pay & confirm booking/i }));

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://pay.example.test/checkout/abc?step=card'),
    );
    expect(screen.queryByText('You are booked.')).not.toBeInTheDocument();
  });

  it('closes the payment window and hides simulation once the hold expires', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(undefined, { hold_expires_at: '2020-01-01T00:00:00Z' }),
    );
    const user = userEvent.setup();
    renderBookingPage();

    await reachStepTwo(user);
    await reachStepFour(user);
    await user.click(screen.getByRole('button', { name: /pay & confirm booking/i }));

    expect(
      await screen.findByText('The payment window has closed'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('payment-countdown')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Simulate successful payment' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Choose another method' }),
    ).not.toBeInTheDocument();
  });
});

describe('escapeIcsText', () => {
  it('escapes backslashes first, then semicolons, commas and line breaks', () => {
    const input = `Suite\\A; Wing B, Floor 3
Front desk`;

    expect(escapeIcsText(input)).toBe(
      String.raw`Suite\\A\; Wing B\, Floor 3\nFront desk`,
    );
  });

  it('normalises CRLF and CR line breaks', () => {
    expect(escapeIcsText('A\r\nB\rC')).toBe(String.raw`A\nB\nC`);
  });
});
