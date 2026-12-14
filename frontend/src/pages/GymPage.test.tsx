import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '../components/ToastProvider';
import { I18nProvider } from '../i18n-context';
import { createQueryClient } from '../lib/query/queryClient';
import { todayISO } from '../utils';
import { GymPage } from './GymPage';

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function dayPassBody(
  request: Record<string, unknown>,
  overrides: Record<string, unknown> = {},
) {
  return {
    reference: 'GYM-9001',
    date: request.date,
    full_name: request.full_name,
    phone: request.phone,
    email: request.email,
    amount: 500,
    payment_method: request.payment_method,
    payment_method_display: 'M-Pesa',
    status: 'pending_payment',
    status_display: 'Pending payment',
    qr_token: null,
    qr_url: null,
    paid_at: null,
    created_at: '2026-11-12T09:00:00Z',
    ...overrides,
  };
}

function renderGymPage() {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { retry: false },
    mutations: { retry: false },
  });
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/gym']}>
            <GymPage />
          </MemoryRouter>
        </ToastProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function mockFetch(options: {
  remaining?: number;
  price?: number;
  createStatus?: number;
  createBody?: unknown;
  paymentStatus?: 'succeeded' | 'failed';
} = {}) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';

    if (url.includes('/auth/csrf/')) return jsonResponse(200, {});
    if (url.includes('/facilities/gym/availability/') && method === 'GET') {
      const date = new URL(url, 'http://localhost').searchParams.get('date') ?? todayISO();
      return jsonResponse(200, {
        date,
        remaining: options.remaining ?? 7,
        price: options.price ?? 500,
      });
    }
    if (url.includes('/facilities/gym/day-passes/') && method === 'POST') {
      if (options.createStatus && options.createStatus !== 201) {
        return jsonResponse(options.createStatus, options.createBody);
      }
      return jsonResponse(201, {
        day_pass: dayPassBody(JSON.parse(String(init?.body)) as Record<string, unknown>),
      });
    }
    if (url.includes('/payments/gym/day-passes/') && method === 'POST') {
      return jsonResponse(201, {
        payment: {
          reference: 'PAY-GYM-0001',
          status: 'pending',
          provider: 'mpesa',
          amount: 500,
          currency: 'KES',
          failure_code: options.paymentStatus === 'failed' ? '1032' : '',
          failure_message: '',
        },
        message: 'Check your phone to approve the M-Pesa request.',
        sandbox: false,
      });
    }
    if (url.match(/\/payments\/PAY-GYM-0001\//) && method === 'GET') {
      return jsonResponse(200, {
        reference: 'PAY-GYM-0001',
        status: options.paymentStatus ?? 'succeeded',
        provider: 'mpesa',
        amount: 500,
        currency: 'KES',
        failure_code: options.paymentStatus === 'failed' ? '1032' : '',
        failure_message: '',
      });
    }
    if (
      url.includes('/facilities/gym/day-passes/GYM-9001/') &&
      method === 'GET'
    ) {
      const phone = new URL(url, 'http://localhost').searchParams.get('phone') ?? '';
      return jsonResponse(
        200,
        dayPassBody(
          { date: todayISO(), full_name: 'Amina Otieno', phone, email: '' },
          {
            status: 'confirmed',
            status_display: 'Confirmed',
            qr_token: 'qr-token-1',
            qr_url: 'http://localhost:8000/api/v1/facilities/gym/day-passes/GYM-9001/qr/',
            paid_at: '2026-11-12T09:01:00Z',
          },
        ),
      );
    }
    return jsonResponse(404, { detail: `Unhandled ${method} ${url}` });
  });
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole('button', { name: 'Book a day pass' })[0]);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});

describe('GymPage', () => {
  it('shows live places and price, then pays for a day pass with M-Pesa', async () => {
    const today = todayISO();
    const fetchMock = mockFetch({ remaining: 7, price: 500 });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderGymPage();

    await openDialog(user);
    expect(await screen.findByText('7 places left · KES 500 per person')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Full name'), 'Amina Otieno');
    await user.type(screen.getByLabelText('Phone number'), '0712 345 678');
    await user.click(screen.getByRole('button', { name: 'Pay & reserve' }));

    expect(await screen.findByText('Day pass confirmed')).toBeInTheDocument();
    expect(screen.getByText('GYM-9001')).toBeInTheDocument();
    expect(screen.getByText(/PAY-GYM-0001/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /QR code for day pass GYM-9001/ })).toHaveAttribute(
      'src',
      'http://localhost:8000/api/v1/facilities/gym/day-passes/GYM-9001/qr/?token=qr-token-1',
    );

    const createCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).includes('/facilities/gym/day-passes/') &&
        init?.method === 'POST',
    );
    expect(createCall).toBeTruthy();
    const createBody = JSON.parse(String(createCall?.[1]?.body)) as Record<string, unknown>;
    expect(createBody).toMatchObject({
      date: today,
      full_name: 'Amina Otieno',
      phone: '254712345678',
      payment_method: 'mpesa',
      website: '',
    });
    expect(typeof createBody.form_started_at).toBe('number');

    const paymentCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).includes('/payments/gym/day-passes/GYM-9001/') &&
        init?.method === 'POST',
    );
    expect(paymentCall).toBeTruthy();
    expect(JSON.parse(String(paymentCall?.[1]?.body))).toMatchObject({
      method: 'mpesa',
      phone: '254712345678',
    });
  });

  it('offers a retry without losing the reference when M-Pesa fails', async () => {
    vi.stubGlobal('fetch', mockFetch({ paymentStatus: 'failed' }));
    const user = userEvent.setup();
    renderGymPage();

    await openDialog(user);
    await user.type(screen.getByLabelText('Full name'), 'Amina Otieno');
    await user.type(screen.getByLabelText('Phone number'), '0712 345 678');
    await user.click(screen.getByRole('button', { name: 'Pay & reserve' }));

    expect(await screen.findByText('Payment not completed')).toBeInTheDocument();
    expect(screen.getByText('GYM-9001')).toBeInTheDocument();
    expect(screen.getByText(/cancelled on your phone/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try payment again' })).toBeInTheDocument();
  });

  it('disables the form when the gym is fully booked', async () => {
    vi.stubGlobal('fetch', mockFetch({ remaining: 0 }));
    const user = userEvent.setup();
    renderGymPage();

    await openDialog(user);
    expect(await screen.findByText(/fully booked for this date/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pay & reserve' })).toBeDisabled();
  });

  it('shows the server message when the date is unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch({
        createStatus: 400,
        createBody: {
          error: {
            code: 'validation_error',
            message: 'That date is not available.',
            fields: { date: ['The gym is closed on this date.'] },
            request_id: null,
          },
        },
      }),
    );
    const user = userEvent.setup();
    renderGymPage();

    await openDialog(user);
    await user.type(screen.getByLabelText('Full name'), 'Amina Otieno');
    await user.type(screen.getByLabelText('Phone number'), '0712 345 678');
    await user.click(screen.getByRole('button', { name: 'Pay & reserve' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The gym is closed on this date.');
    expect(screen.getAllByText('The gym is closed on this date.').length).toBeGreaterThan(0);
  });
});
