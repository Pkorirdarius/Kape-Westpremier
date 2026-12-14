import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastProvider } from '../components/ToastProvider';
import { I18nProvider } from '../i18n-context';
import { createQueryClient } from '../lib/query/queryClient';
import { DashboardPage } from './DashboardPage';

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function staffBody(exportGuestData = false) {
  return {
    user: {
      id: 3,
      username: 'frontdesk',
      email: 'frontdesk@example.com',
      first_name: 'Amina',
      last_name: 'Kip',
      role: 'front_desk',
      role_display: 'Front desk',
      phone: '',
      is_staff: true,
      capabilities: {
        view_guest_data: true,
        export_guest_data: exportGuestData,
        manage_bookings: true,
        manage_content: false,
        manage_system: false,
      },
    },
  };
}

function queueItem(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    entity_type: 'booking',
    id: 41,
    reference: 'WP-2026-0041',
    guest_name: 'Amina Wanjiku',
    phone: '254712345678',
    summary: 'Standard · 01 Dec → 03 Dec · 2 guests · 2 nights',
    amount: 19400,
    status: 'pending_payment',
    payment_status: 'unpaid',
    created_at: new Date(now - 120_000).toISOString(),
    deadline_at: new Date(now + 480_000).toISOString(),
    seconds_remaining: 480,
    overdue: false,
    actions: ['confirm', 'decline'],
    ...overrides,
  };
}

function bankTransferItem(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    payment_public_id: '11111111-1111-4111-8111-111111111111',
    payment_reference: 'PAY-2026-0100',
    booking_id: 41,
    booking_reference: 'WP-2026-0041',
    guest_name: 'Amina Wanjiku',
    phone: '254712345678',
    amount: 19400,
    currency: 'KES',
    provider_reference: '',
    status: 'pending',
    requires_review: false,
    review_reason: '',
    hold_expires_at: new Date(now + 600_000).toISOString(),
    seconds_left: 600,
    overdue: false,
    proof_count: 1,
    latest_proof_at: new Date(now).toISOString(),
    proofs: [
      {
        id: 5,
        created_at: new Date(now).toISOString(),
        note: 'Equity transfer',
        original_name: 'proof.png',
        size_bytes: 1200,
      },
    ],
    target_minutes: 10,
    ...overrides,
  };
}

function actionBody(
  item: Record<string, unknown>,
  action: 'confirm' | 'decline' | 'undo',
) {
  return {
    id: action === 'undo' ? 2 : 1,
    entity_type: item.entity_type,
    entity_id: item.id,
    action,
    previous_status: action === 'undo' ? 'confirmed' : item.status,
    new_status:
      action === 'undo'
        ? item.status
        : action === 'confirm'
          ? 'confirmed'
          : 'declined',
    actor_name: 'Amina Kip',
    undo_deadline:
      action === 'undo' ? null : new Date(Date.now() + 10_000).toISOString(),
    undone_at: null,
    created_at: new Date().toISOString(),
  };
}

function mockFetch(
  options: {
    authenticated?: boolean;
    exportGuestData?: boolean;
    newBookingCount?: number;
    roomReleaseAlert?: boolean;
    bankTransfer?: boolean;
    meStatus?: number;
    meNetworkError?: boolean;
    queue?: Array<Record<string, unknown>>;
  } = {},
) {
  let authenticated = options.authenticated ?? false;
  const exportGuestData = options.exportGuestData ?? false;
  const newBookingCount = options.newBookingCount ?? 0;
  const meStatus = options.meStatus ?? 403;
  let queue: Array<Record<string, unknown>> = options.queue ?? [
    queueItem(),
    queueItem({
      entity_type: 'table_booking',
      id: 7,
      reference: 'TB-2026-0007',
      guest_name: 'Grace Wanjiku',
      summary: 'Restaurant · 15 Nov · 19:00 · 2 guests',
      amount: null,
      status: 'pending',
      payment_status: '',
      created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
      deadline_at: new Date(Date.now() - 2 * 60_000).toISOString(),
      seconds_remaining: -120,
      overdue: true,
    }),
  ];
  const handled: Array<Record<string, unknown>> = [];
  let rooms: Array<{
    id: number;
    number: string;
    room_type: string;
    room_type_name: string;
    status: string;
    booking_reference: string;
    expected_release_at: string | null;
    checked_out_at: string | null;
    hold_reason: string;
    release_alert: boolean;
    updated_at: string;
  }> = [
    {
      id: 1,
      number: '201',
      room_type: 'superior',
      room_type_name: 'Superior Room',
      status: 'free',
      booking_reference: '',
      expected_release_at: null,
      checked_out_at: null,
      hold_reason: '',
      release_alert: false,
      updated_at: new Date().toISOString(),
    },
    {
      id: 2,
      number: 'TWIN-1',
      room_type: 'twin',
      room_type_name: 'Twin Room',
      status: 'occupied',
      booking_reference: options.roomReleaseAlert ? 'WP-2026-0099' : '',
      expected_release_at: new Date(Date.now() - 60_000).toISOString(),
      checked_out_at: null,
      hold_reason: '',
      release_alert: options.roomReleaseAlert ?? false,
      updated_at: new Date().toISOString(),
    },
  ];

  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';

    if (url.includes('/auth/csrf/')) return jsonResponse(200, {});
    if (url.includes('/common/hotel/')) {
      return jsonResponse(200, { timezone: 'Africa/Nairobi' });
    }
    if (url.includes('/staff/auth/me/')) {
      if (options.meNetworkError) return Promise.reject(new TypeError('Failed to fetch'));
      return authenticated
        ? jsonResponse(200, staffBody(exportGuestData))
        : jsonResponse(meStatus, {
            error: {
              code: meStatus === 401 ? 'not_authenticated' : 'permission_denied',
              message: 'Staff access required.',
              fields: null,
              request_id: null,
            },
          });
    }
    if (url.includes('/staff/auth/login/') && method === 'POST') {
      authenticated = true;
      return jsonResponse(200, staffBody(exportGuestData));
    }
    if (url.includes('/staff/auth/logout/') && method === 'POST') {
      authenticated = false;
      return jsonResponse(204, null);
    }
    if (url.includes('/staff/rooms/') && method === 'GET') {
      return jsonResponse(200, rooms);
    }
    if (url.includes('/staff/rooms/') && method === 'PATCH') {
      const body = JSON.parse(String(init?.body)) as { status: string };
      const id = Number(url.match(/\/staff\/rooms\/(\d+)\/status\//)?.[1]);
      rooms = rooms.map((room) =>
        room.id === id ? { ...room, status: body.status } : room,
      );
      return jsonResponse(200, rooms.find((room) => room.id === id));
    }
    if (url.includes('/staff/rooms/') && method === 'POST') {
      const id = Number(url.match(/\/staff\/rooms\/(\d+)\/(?:check-out|hold)\//)?.[1]);
      const room = rooms.find((item) => item.id === id);
      if (!room) return jsonResponse(404, { detail: 'Room not found.' });
      if (url.includes('/check-out/')) {
        room.checked_out_at = new Date().toISOString();
        room.release_alert = false;
      } else {
        const body = JSON.parse(String(init?.body)) as {
          reason: string;
          expected_release_at: string;
        };
        room.hold_reason = body.reason;
        room.expected_release_at = body.expected_release_at;
      }
      return jsonResponse(200, room);
    }
    if (url.includes('/staff/frontdesk/queue/') && method === 'GET') {
      return jsonResponse(200, {
        generated_at: new Date().toISOString(),
        target_minutes: 10,
        escalate_minutes: 8,
        undo_seconds: 10,
        new_booking_count: newBookingCount,
        new_booking_window_minutes: 10,
        room_allocation_alerts: [],
        items: queue,
      });
    }
    if (url.includes('/staff/frontdesk/bank-transfers/') && method === 'GET') {
      return jsonResponse(200, {
        generated_at: new Date().toISOString(),
        items: options.bankTransfer ? [bankTransferItem()] : [],
      });
    }
    if (url.includes('/staff/payments/review/') && method === 'GET') {
      return jsonResponse(200, {
        generated_at: new Date().toISOString(),
        results: [],
      });
    }
    if (url.includes('/staff/frontdesk/activity/') && method === 'GET') {
      return jsonResponse(200, {
        results: [
          {
            id: 12,
            entity_type: 'table_booking',
            entity_id: 6,
            action: 'confirm',
            previous_status: 'pending',
            new_status: 'confirmed',
            actor: 'Amina Kip',
            created_at: new Date(Date.now() - 5 * 60_000).toISOString(),
            undone_at: null,
          },
        ],
      });
    }
    if (url.includes('/staff/reports/overview/') && method === 'GET') {
      return jsonResponse(200, {
        date: new Date().toISOString().slice(0, 10),
        arrivals: 4,
        departures: 3,
        in_house_bookings: 6,
        in_house_guests: 11,
        total_rooms: 18,
        occupancy_percent: 33.3,
        revenue_today: 12400,
        pending: {
          room_bookings: 1,
          table_bookings: 1,
          conference_enquiries: 0,
          gym_day_passes: 0,
        },
      });
    }
    if (url.includes('/staff/reports/occupancy/') && method === 'GET') {
      return jsonResponse(200, {
        results: [
          {
            date: new Date().toISOString().slice(0, 10),
            in_house_bookings: 6,
            in_house_guests: 11,
            occupancy_percent: 33.3,
            revenue_today: 12400,
          },
        ],
      });
    }
    if (url.includes('/staff/reports/payments/') && method === 'GET') {
      const csv = url.includes('format=csv');
      if (csv) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'text/csv' },
          text: async () => 'Reference\nPAY-001',
          json: async () => ({}),
        } as unknown as Response;
      }
      return jsonResponse(200, {
        count: 2,
        total_amount: 21400,
        results: [
          {
            reference: 'PAY-2026-0001',
            booking_reference: 'WP-2026-0041',
            gym_pass_reference: '',
            purpose: 'booking',
            purpose_display: 'Room booking',
            provider: 'mpesa',
            provider_display: 'M-Pesa',
            status: 'succeeded',
            status_display: 'Paid',
            amount: 19400,
            currency: 'KES',
            phone: '254712345678',
            provider_reference: 'QK123',
            requires_review: false,
            created_at: new Date().toISOString(),
            paid_at: new Date().toISOString(),
          },
          {
            reference: 'PAY-2026-0002',
            booking_reference: '',
            gym_pass_reference: 'GY-2026-0002',
            purpose: 'gym',
            purpose_display: 'Gym day pass',
            provider: 'bank_transfer',
            provider_display: 'Bank transfer',
            status: 'pending',
            status_display: 'Pending',
            amount: 2000,
            currency: 'KES',
            phone: '254700000002',
            provider_reference: '',
            requires_review: true,
            created_at: new Date().toISOString(),
            paid_at: null,
          },
        ],
      });
    }
    if (url.includes('/staff/frontdesk/actions/') && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as {
        entity_type: string;
        entity_id: number;
        action: 'confirm' | 'decline' | 'undo';
      };
      if (body.action === 'undo') {
        const index = handled.findIndex(
          (item) => item.entity_type === body.entity_type && item.id === body.entity_id,
        );
        const item = index >= 0 ? handled.splice(index, 1)[0] : queueItem();
        queue = [item, ...queue];
        return jsonResponse(201, actionBody(item, 'undo'));
      }
      const index = queue.findIndex(
        (item) => item.entity_type === body.entity_type && item.id === body.entity_id,
      );
      const item = index >= 0 ? queue.splice(index, 1)[0] : queueItem();
      handled.push(item);
      return jsonResponse(201, actionBody(item, body.action));
    }
    if (url.includes('/staff/frontdesk/escalate/') && method === 'POST') {
      return jsonResponse(200, { escalated: 1 });
    }

    return jsonResponse(404, { detail: `Unhandled ${method} ${url}` });
  });
}

function renderDashboard() {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { retry: false },
    mutations: { retry: false },
  });
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/dashboard']}>
            <DashboardPage />
          </MemoryRouter>
        </ToastProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  const store = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'setAppBadge');
  Reflect.deleteProperty(navigator, 'clearAppBadge');
});

describe('DashboardPage', () => {
  it('gates the queue behind a staff login and loads it after signing in', async () => {
    const fetchMock = mockFetch({ authenticated: false });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderDashboard();

    expect(
      await screen.findByRole('heading', { name: 'Staff sign in' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('WP-2026-0041')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Username or email'), 'frontdesk');
    await user.type(screen.getByLabelText('Password'), 'strong-test-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();
    expect(screen.getByText('Amina Wanjiku')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs a decision' })).toBeInTheDocument();

    const loginCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).includes('/staff/auth/login/') && init?.method === 'POST',
    );
    expect(loginCall).toBeTruthy();
    expect(JSON.parse(String(loginCall?.[1]?.body))).toEqual({
      username: 'frontdesk',
      password: 'strong-test-password',
    });
    expect(
      screen.queryByRole('heading', { name: 'Today at a glance' }),
    ).not.toBeInTheDocument();
  });

  it('shows a sign-in prompt when the session check is unauthenticated', async () => {
    vi.stubGlobal('fetch', mockFetch({ meStatus: 401 }));
    renderDashboard();

    expect(
      await screen.findByText('Please sign in to open the front desk.'),
    ).toBeInTheDocument();
  });

  it('shows a permission message when the account is not front desk staff', async () => {
    vi.stubGlobal('fetch', mockFetch({ meStatus: 403 }));
    renderDashboard();

    expect(
      await screen.findByText('This account does not have front desk access.'),
    ).toBeInTheDocument();
  });

  it('shows a server-unreachable message when the session check fails', async () => {
    vi.stubGlobal('fetch', mockFetch({ meNetworkError: true }));
    renderDashboard();

    expect(
      await screen.findByText(
        'We could not reach the hotel server. Check the connection and try again.',
      ),
    ).toBeInTheDocument();
  });

  it('alerts the desk when a booking arrived within ten minutes', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch({ authenticated: true, newBookingCount: 2 }),
    );
    renderDashboard();

    expect(
      await screen.findByText('New bookings · 2 received in the last 10 minutes.'),
    ).toBeInTheDocument();
  });

  it('stays quiet when no booking arrived in the alert window', async () => {
    vi.stubGlobal('fetch', mockFetch({ authenticated: true }));
    renderDashboard();

    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();
    expect(screen.queryByText(/New bookings ·/)).not.toBeInTheDocument();
  });

  it('confirms an item and undoes the action inside the window', async () => {
    vi.stubGlobal('fetch', mockFetch({ authenticated: true }));
    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Confirm Amina Wanjiku' }),
    );

    await waitFor(() => {
      expect(screen.getAllByText('Marked as confirmed.').length).toBeGreaterThan(0);
    });
    // The undo banner intentionally still shows the reference; the queue card
    // is what disappears after a successful action.
    expect(
      screen.queryByRole('button', { name: 'Confirm Amina Wanjiku' }),
    ).not.toBeInTheDocument();

    const undoButton = await screen.findByRole('button', { name: /Undo/ });
    await user.click(undoButton);

    expect(
      await screen.findByText('Action undone. The item is back in the queue.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();
  });

  it('escalates overdue items and signs out', async () => {
    const fetchMock = mockFetch({ authenticated: true });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Escalate overdue' }));
    expect(await screen.findByText('Escalated 1 item(s).')).toBeInTheDocument();

    const escalateCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).includes('/staff/frontdesk/escalate/') && init?.method === 'POST',
    );
    expect(escalateCall).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(
      await screen.findByRole('heading', { name: 'Staff sign in' }),
    ).toBeInTheDocument();

    const logoutCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).includes('/staff/auth/logout/') && init?.method === 'POST',
    );
    expect(logoutCall).toBeTruthy();
  });

  it('shows live reports and a CSV export for staff who may export', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch({ authenticated: true, exportGuestData: true }),
    );
    renderDashboard();

    expect(
      await screen.findByRole('heading', { name: 'Today at a glance' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('PAY-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('21,400')).toBeInTheDocument();
    expect(screen.getByText('33.3%')).toBeInTheDocument();

    const download = screen.getByRole('link', { name: 'Download CSV' });
    const href = download.getAttribute('href') ?? '';
    expect(href).toContain('/staff/reports/payments/');
    expect(href).toContain('format=csv');
    expect(href).toContain('start=');
    expect(href).toContain('end=');
  });

  it('lists numbered rooms and lets front desk mark one occupied', async () => {
    const fetchMock = mockFetch({ authenticated: true });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderDashboard();

    expect(
      await screen.findByRole('heading', { name: 'Room status' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('201')).toBeInTheDocument();
    expect(screen.getByText('TWIN-1')).toBeInTheDocument();
    expect(screen.getByText(/TWIN-1 is a placeholder/)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Mark occupied — room 201' }),
    );

    expect(
      await screen.findByText('Room 201 marked occupied'),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Mark free — room 201' }),
    ).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input).includes('/staff/rooms/1/status/') && init?.method === 'PATCH',
    );
    expect(patchCall).toBeTruthy();
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({ status: 'occupied' });
  });

  it('surfaces a missed-checkout alert and lets staff record checkout', async () => {
    const fetchMock = mockFetch({ authenticated: true, roomReleaseAlert: true });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Room TWIN-1 was not checked out.',
    );
    await user.click(screen.getByRole('button', { name: 'Record checkout' }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) =>
            String(input).includes('/staff/rooms/2/check-out/') &&
            init?.method === 'POST',
        ),
      ).toBe(true);
    });
  });

  it('submits room hold times in the configured hotel timezone', async () => {
    const fetchMock = mockFetch({ authenticated: true, roomReleaseAlert: true });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderDashboard();

    await user.click(
      await screen.findByRole('button', { name: 'Extend / hold' }),
    );
    await user.type(screen.getByLabelText('Reason for hold'), 'Late checkout');
    fireEvent.change(screen.getByLabelText('Expected release (hotel local time)'), {
      target: { value: '2030-01-03T18:00' },
    });
    await user.click(screen.getByRole('button', { name: 'Save hold' }));

    await waitFor(() => {
      const holdCall = fetchMock.mock.calls.find(
        ([input, init]) =>
          String(input).includes('/staff/rooms/2/hold/') && init?.method === 'POST',
      );
      expect(holdCall).toBeTruthy();
      expect(JSON.parse(String(holdCall?.[1]?.body))).toEqual({
        reason: 'Late checkout',
        expected_release_at: '2030-01-03T15:00:00.000Z',
      });
    });
  });

  it('confirms a bank transfer with the bank reference and amount', async () => {
    const fetchMock = mockFetch({ authenticated: true, bankTransfer: true });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderDashboard();

    expect(
      await screen.findByRole('heading', { name: 'Bank transfers' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('link', { name: /View proof/ }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Bank reference'), 'BNK123');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([input, init]) => {
        if (
          !String(input).includes('/staff/frontdesk/actions/') ||
          init?.method !== 'POST'
        ) {
          return false;
        }
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        return body.bank_reference === 'BNK123';
      });
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        entity_type: 'booking',
        entity_id: 41,
        action: 'confirm',
        bank_reference: 'BNK123',
        amount: 19400,
      });
    });
  });

  it('clears only the app caches when staff sign out', async () => {
    const deleteCache = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue([
        'wp-front-desk-precache-v1',
        'wp-front-desk-runtime-data',
        'other-app-precache',
      ]),
      delete: deleteCache,
    });
    vi.stubGlobal('fetch', mockFetch({ authenticated: true }));
    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(deleteCache).toHaveBeenCalledTimes(2));
    expect(deleteCache).toHaveBeenCalledWith('wp-front-desk-precache-v1');
    expect(deleteCache).toHaveBeenCalledWith('wp-front-desk-runtime-data');
    expect(deleteCache).not.toHaveBeenCalledWith('other-app-precache');
  });

  it('shows large focus controls and puts the new-booking count in the tab title and badge', async () => {
    const setAppBadge = vi.fn().mockResolvedValue(undefined);
    const clearAppBadge = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'setAppBadge', {
      configurable: true,
      value: setAppBadge,
    });
    Object.defineProperty(navigator, 'clearAppBadge', {
      configurable: true,
      value: clearAppBadge,
    });

    vi.stubGlobal(
      'fetch',
      mockFetch({ authenticated: true, exportGuestData: true, newBookingCount: 3 }),
    );
    renderDashboard();

    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /New bookings/ })).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: /Today's arrivals/ })).toHaveTextContent('4');
    expect(screen.getByRole('button', { name: /Bank transfers pending/ })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /Payments to review/ })).toHaveTextContent('1');

    await waitFor(() => expect(document.title).toMatch(/^\(3\)/));
    expect(setAppBadge).toHaveBeenCalledWith(3);
  });

  it('lets staff enable the new-booking sound once from a user gesture', async () => {
    class FakeAudioContext {
      currentTime = 0;
      destination = {};
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
      close() {
        return Promise.resolve();
      }
    }

    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('fetch', mockFetch({ authenticated: true }));
    const user = userEvent.setup();
    renderDashboard();

    expect(await screen.findByText('WP-2026-0041')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enable booking sound' }));

    expect(await screen.findByText('Sound on')).toBeInTheDocument();
    expect(
      screen.getByText('New-booking sound enabled on this device.'),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem('frontdesk.sound.enabled')).toBe('1');
  });

  it('highlights a queue item that is inside the response target', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch({
        authenticated: true,
        queue: [
          queueItem({
            id: 42,
            reference: 'WP-NEAR',
            guest_name: 'Near Target',
            created_at: new Date(Date.now() - 2 * 60_000).toISOString(),
            deadline_at: new Date(Date.now() + 5 * 60_000).toISOString(),
            seconds_remaining: 300,
            overdue: false,
          }),
        ],
      }),
    );
    renderDashboard();

    expect(await screen.findByText('Near Target')).toBeInTheDocument();
    const card = screen.getByText('Near Target').closest('article');
    expect(card).toHaveClass('border-gold/50');
    expect(card).toHaveTextContent('Within 10 min');
  });
});
