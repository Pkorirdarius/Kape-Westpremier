/**
 * Typed endpoint functions for the hotel public + staff API.
 *
 * Everything here is generated from `backend/openapi.yaml` via `npm run api:types`.
 * Pages and hooks call these functions; they never build URLs themselves.
 */

import { API_BASE_URL, apiRequest } from './client';
import type {
  AvailabilityRow,
  BlogPost,
  Booking,
  BookingCreate,
  BookingCreateResponse,
  CardPaymentStatus,
  CardVerificationRequest,
  ConferenceAvailability,
  ConferenceEnquiryCreate,
  ConferenceEnquiryCreateResponse,
  ContactMessageCreate,
  ContentConfirmationSummary,
  ContactMessageEnvelope,
  BankQueueResponse,
  DeskAction,
  DeskActionRequest,
  GymAvailability,
  GymDayPass,
  GymDayPassCreate,
  GymDayPassCreateResponse,
  HotelSettings,
  MealPlan,
  MenuItem,
  NewsletterSubscribe,
  NewsletterSubscribeResponse,
  OccupancyResponse,
  NewBookingAlert,
  Offer,
  Overview,
  Payment,
  PaymentInitiate,
  PaymentInitiateResponse,
  PolicyPage,
  PaymentMethodsResponse,
  PaymentRefreshResponse,
  PaymentReportResponse,
  PaymentReviewResponse,
  QueueResponse,
  Quote,
  RefundPreview,
  RefundRow,
  RestaurantSlot,
  ReviewList,
  Room,
  RoomDetail,
  StaffRoom,
  StaffRoomHoldRequest,
  StaffRoomStatusRequest,
  TableBookingCreate,
  TableBookingCreateResponse,
  User,
} from './types';

// ---------------------------------------------------------------------------
// Hotel content
// ---------------------------------------------------------------------------

export const getHotelSettings = () => apiRequest<HotelSettings>('/common/hotel/');

export const getRooms = () => apiRequest<Room[]>('/rooms/');

export const getRoom = (slug: string) => apiRequest<RoomDetail>(`/rooms/${slug}/`);

export const getMealPlans = () => apiRequest<MealPlan[]>('/meal-plans/');

export const getOffers = () => apiRequest<Offer[]>('/content/offers/');

export const getPosts = () => apiRequest<BlogPost[]>('/content/posts/');

export const getPost = (slug: string) => apiRequest<BlogPost>(`/content/posts/${slug}/`);

export const getReviews = () => apiRequest<ReviewList>('/content/reviews/');

export const getPolicy = (slug: string) =>
  apiRequest<PolicyPage>(`/content/policies/${slug}/`);

export const getMenu = (params?: { venue?: string; category?: string }) =>
  apiRequest<MenuItem[]>('/facilities/menu/', { params });

// ---------------------------------------------------------------------------
// Room bookings + availability
// ---------------------------------------------------------------------------

export const getRoomAvailability = (params: {
  checkin: string;
  checkout: string;
  guests?: number;
}) => apiRequest<AvailabilityRow[]>('/bookings/availability/', { params });

export const getQuote = (body: {
  room_type: string;
  meal_plan: string;
  checkin: string;
  checkout: string;
  guests: number;
  rate_plan?: number | null;
}) => apiRequest<Quote>('/bookings/quote/', { method: 'POST', body });

export const createBooking = (body: BookingCreate) =>
  apiRequest<BookingCreateResponse>('/bookings/', { method: 'POST', body });

export const getBooking = (
  reference: string,
  contact: { email?: string; phone?: string },
) => apiRequest<Booking>(`/bookings/${encodeURIComponent(reference)}/`, { params: contact });

export const cancelBooking = (
  reference: string,
  contact: { email?: string; phone?: string },
  reason?: string,
) =>
  apiRequest<Booking>(`/bookings/${encodeURIComponent(reference)}/cancel/`, {
    method: 'POST',
    params: contact,
    body: { reason: reason ?? '' },
  });

// ---------------------------------------------------------------------------
// Restaurant
// ---------------------------------------------------------------------------

export const getRestaurantSlots = (date: string) =>
  apiRequest<RestaurantSlot[]>('/facilities/restaurant/slots/', {
    params: { date },
  });

export const createTableBooking = (body: TableBookingCreate) =>
  apiRequest<TableBookingCreateResponse>('/facilities/restaurant/bookings/', {
    method: 'POST',
    body,
  });

// ---------------------------------------------------------------------------
// Conference
// ---------------------------------------------------------------------------

export const getConferenceAvailability = (params?: { date?: string; session?: string }) =>
  apiRequest<ConferenceAvailability[]>('/facilities/conference/availability/', { params });

export const createConferenceEnquiry = (body: ConferenceEnquiryCreate) =>
  apiRequest<ConferenceEnquiryCreateResponse>('/facilities/conference/enquiries/', {
    method: 'POST',
    body,
  });

// ---------------------------------------------------------------------------
// Gym
// ---------------------------------------------------------------------------

export const getGymAvailability = (date?: string) =>
  apiRequest<GymAvailability>('/facilities/gym/availability/', { params: { date } });

export const createGymDayPass = (body: GymDayPassCreate) =>
  apiRequest<GymDayPassCreateResponse>('/facilities/gym/day-passes/', {
    method: 'POST',
    body,
  });

/** Re-read a day pass after payment so the guest receives the QR token. */
export const getGymDayPass = (reference: string, phone: string) =>
  apiRequest<GymDayPass>(
    `/facilities/gym/day-passes/${encodeURIComponent(reference)}/`,
    { params: { phone } },
  );

// ---------------------------------------------------------------------------
// Marketing
// ---------------------------------------------------------------------------

export const subscribeNewsletter = (body: NewsletterSubscribe) =>
  apiRequest<NewsletterSubscribeResponse>('/marketing/newsletter/', {
    method: 'POST',
    body,
  });

export const sendContactMessage = (body: ContactMessageCreate) =>
  apiRequest<ContactMessageEnvelope>('/marketing/contact/', {
    method: 'POST',
    body,
  });

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

export const getPaymentMethods = () =>
  apiRequest<PaymentMethodsResponse>('/payments/methods/');

export const initiateBookingPayment = (reference: string, body: PaymentInitiate) =>
  apiRequest<PaymentInitiateResponse>(
    `/payments/bookings/${encodeURIComponent(reference)}/`,
    { method: 'POST', body },
  );

export const initiateGymPayment = (reference: string, body: PaymentInitiate) =>
  apiRequest<PaymentInitiateResponse>(
    `/payments/gym/day-passes/${encodeURIComponent(reference)}/`,
    { method: 'POST', body },
  );

export const getPayment = (reference: string) =>
  apiRequest<Payment>(`/payments/${encodeURIComponent(reference)}/`);

/**
 * Guest-side verification for hosted-card return/cancel pages.
 *
 * Both the request and the guest-safe response come from the generated schema.
 * The same server handler is mounted at `/return/`, `/status/` and `/cancel/`.
 */
export const checkCardPaymentStatus = (
  publicId: string,
  body: CardVerificationRequest,
) =>
  apiRequest<CardPaymentStatus>(
    `/payments/card/${encodeURIComponent(publicId)}/return/`,
    { method: 'POST', body },
  );

export const completeSandboxPayment = (reference: string, success = true) =>
  apiRequest<Payment>(`/payments/${encodeURIComponent(reference)}/sandbox-complete/`, {
    method: 'POST',
    body: { success },
  });

// ---------------------------------------------------------------------------
// Staff auth + front desk
// ---------------------------------------------------------------------------

export interface LoginBody {
  username: string;
  password: string;
}

export interface UserEnvelope {
  user: User;
}

export const staffLogin = (body: LoginBody) =>
  apiRequest<UserEnvelope>('/staff/auth/login/', { method: 'POST', body });

export const staffLogout = () =>
  apiRequest<void>('/staff/auth/logout/', { method: 'POST' });

export const staffMe = () => apiRequest<UserEnvelope>('/staff/auth/me/');

export const getContentConfirmation = (params?: { limit?: number }) =>
  apiRequest<ContentConfirmationSummary>('/staff/common/content-confirmation/', {
    params,
  });

export const getStaffRooms = () => apiRequest<StaffRoom[]>('/staff/rooms/');

export const setStaffRoomStatus = (id: number, body: StaffRoomStatusRequest) =>
  apiRequest<StaffRoom>(`/staff/rooms/${id}/status/`, {
    method: 'PATCH',
    body,
  });

export const checkOutStaffRoom = (id: number) =>
  apiRequest<StaffRoom>(`/staff/rooms/${id}/check-out/`, { method: 'POST' });

export const setStaffRoomHold = (id: number, body: StaffRoomHoldRequest) =>
  apiRequest<StaffRoom>(`/staff/rooms/${id}/hold/`, { method: 'POST', body });

export const getFrontDeskQueue = () =>
  apiRequest<QueueResponse>('/staff/frontdesk/queue/');

export const acknowledgeBookingAlert = (bookingId: number) =>
  apiRequest<NewBookingAlert>('/staff/frontdesk/alerts/acknowledge/', {
    method: 'POST',
    body: { booking_id: bookingId },
  });

export const getBankTransferQueue = (params?: {
  status?: string;
  proof?: string;
}) =>
  apiRequest<BankQueueResponse>('/staff/frontdesk/bank-transfers/', { params });

export const frontDeskAction = (body: DeskActionRequest) =>
  apiRequest<DeskAction>('/staff/frontdesk/actions/', { method: 'POST', body });

export const getPaymentReviewQueue = () =>
  apiRequest<PaymentReviewResponse>('/staff/payments/review/');

export const refreshPaymentStatus = (reference: string) =>
  apiRequest<PaymentRefreshResponse>(
    `/staff/payments/${encodeURIComponent(reference)}/refresh/`,
    { method: 'POST' },
  );

/** Staff-only download URL for an uploaded bank-transfer proof. */
export const bankProofDownloadUrl = (proofId: number) =>
  `${API_BASE_URL}/payments/bank-proofs/${proofId}/download/`;

export const manualMatchPayment = (
  reference: string,
  body: { booking_reference: string; note?: string; confirm?: boolean },
) =>
  apiRequest<Payment>(
    `/staff/payments/${encodeURIComponent(reference)}/match/`,
    { method: 'POST', body },
  );

export const getRefundPreview = (reference: string) =>
  apiRequest<RefundPreview>(
    `/staff/payments/${encodeURIComponent(reference)}/refund-preview/`,
  );

export const createPaymentRefund = (
  reference: string,
  body: { amount?: number; reason: string; use_policy?: boolean },
) =>
  apiRequest<RefundRow>(
    `/staff/payments/${encodeURIComponent(reference)}/refund/`,
    { method: 'POST', body },
  );

/** Upload bank-transfer proof as multipart form data (never JSON). */
export const uploadBankProof = (
  publicId: string,
  file: File,
  fields: { reference: string; email: string; phone: string; note?: string },
) => {
  const body = new FormData();
  body.append('file', file);
  body.append('reference', fields.reference);
  body.append('email', fields.email);
  body.append('phone', fields.phone);
  if (fields.note) body.append('note', fields.note);
  return apiRequest<{ status: string; message: string }>(
    `/payments/${encodeURIComponent(publicId)}/bank-proof/`,
    { method: 'POST', body },
  );
};

export const getFrontDeskActivity = (limit = 12) =>
  apiRequest<import('./types').ActivityResponse>('/staff/frontdesk/activity/', {
    params: { limit },
  });

export const escalateOverdue = () =>
  apiRequest<import('./types').EscalateResponse>('/staff/frontdesk/escalate/', {
    method: 'POST',
  });

// ---------------------------------------------------------------------------
// Staff reports + exports
// ---------------------------------------------------------------------------

export const getStaffOverview = (params: { date?: string } = {}) =>
  apiRequest<Overview>('/staff/reports/overview/', { params });

export const getOccupancyReport = (params: { start?: string; end?: string }) =>
  apiRequest<OccupancyResponse>('/staff/reports/occupancy/', { params });

export const getPaymentReport = (params: {
  start?: string;
  end?: string;
  preset?: 'shift' | 'month' | '';
  provider?: string;
  status?: string;
}) =>
  apiRequest<PaymentReportResponse>('/staff/reports/payments/', {
    params: { ...params, format: 'json' },
  });

/** Direct link for the browser to download the CSV with the session cookie. */
export function paymentReportCsvUrl(params: {
  start?: string;
  end?: string;
  preset?: 'shift' | 'month' | '';
  provider?: string;
  status?: string;
}) {
  const search = new URLSearchParams({ format: 'csv' });
  if (params.start) search.set('start', params.start);
  if (params.end) search.set('end', params.end);
  if (params.preset) search.set('preset', params.preset);
  if (params.provider) search.set('provider', params.provider);
  if (params.status) search.set('status', params.status);
  return `${API_BASE_URL}/staff/reports/payments/?${search.toString()}`;
}
