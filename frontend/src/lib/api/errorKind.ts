/** Coarse error classes used by staff surfaces to pick a translated message. */

import { ApiError } from './client';
import { staffApiConfigIssue } from './config';

export type StaffErrorKind =
  | 'config'
  | 'offline'
  | 'unauthenticated'
  | 'forbidden'
  | 'server'
  | 'other';

export function staffErrorKind(error: unknown): StaffErrorKind {
  if (staffApiConfigIssue()) return 'config';
  if (!(error instanceof ApiError)) return 'other';
  if (error.code === 'invalid_response') return 'config';
  if (error.status === 0 || error.code === 'network_error') return 'offline';
  if (error.status === 401) return 'unauthenticated';
  if (error.status === 403) return 'forbidden';
  if (error.status >= 500) return 'server';
  return 'other';
}
