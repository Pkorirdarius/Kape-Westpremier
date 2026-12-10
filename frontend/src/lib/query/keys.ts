/** Typed query keys. Centralised so invalidation cannot drift from fetching. */

export interface Contact {
  email?: string;
  phone?: string;
  /** Anti-spam fields sent with booking lookups; ignored by the cancel call. */
  website?: string;
  form_started_at?: number;
}

export interface AvailabilityParams {
  checkin: string;
  checkout: string;
  guests?: number;
}

export const queryKeys = {
  hotel: ['hotel'] as const,
  rooms: ['rooms'] as const,
  room: (slug: string) => ['rooms', slug] as const,
  mealPlans: ['meal-plans'] as const,
  offers: ['offers'] as const,
  posts: ['posts'] as const,
  post: (slug: string) => ['posts', slug] as const,
  reviews: ['reviews'] as const,
  menu: (params?: { venue?: string; category?: string }) => ['menu', params ?? {}] as const,
  policy: (slug: string) => ['policy', slug] as const,
  availability: (params: AvailabilityParams) => ['availability', params] as const,
  booking: (reference: string, contact: Contact) => ['booking', reference, contact] as const,
  restaurantSlots: (date: string) => ['restaurant-slots', date] as const,
  conferenceAvailability: (params?: { date?: string; session?: string }) =>
    ['conference-availability', params ?? {}] as const,
  gymAvailability: (date?: string) => ['gym-availability', date ?? 'today'] as const,
  gymDayPass: (reference: string) => ['gym-day-pass', reference] as const,
  paymentMethods: ['payment-methods'] as const,
  payment: (reference: string) => ['payment', reference] as const,
  staffMe: ['staff', 'me'] as const,
  contentConfirmation: ['staff', 'content-confirmation'] as const,
  staffRooms: ['staff', 'rooms'] as const,
  frontDeskQueue: ['frontdesk', 'queue'] as const,
  frontDeskActivity: (limit: number) => ['frontdesk', 'activity', limit] as const,
  bankTransferQueue: (status?: string, proof?: string) =>
    ['frontdesk', 'bank-transfers', status ?? '', proof ?? ''] as const,
  paymentReviewQueue: ['staff', 'payments', 'review'] as const,
  refundPreview: (reference: string) =>
    ['staff', 'payments', reference, 'refund-preview'] as const,
  staffOverview: (date: string) => ['staff', 'reports', 'overview', date] as const,
  occupancyReport: (start: string, end: string) =>
    ['staff', 'reports', 'occupancy', start, end] as const,
  paymentReport: (
    start: string,
    end: string,
    preset?: string,
    provider?: string,
    status?: string,
  ) =>
    [
      'staff',
      'reports',
      'payments',
      start,
      end,
      preset ?? '',
      provider ?? '',
      status ?? '',
    ] as const,
} as const;
