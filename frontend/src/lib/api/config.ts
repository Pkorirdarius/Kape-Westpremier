/** Deployment checks for the staff API. Public pages keep their existing fallback. */

import { API_BASE_URL } from './client';

export type StaffApiConfigIssue = 'relative-api' | 'insecure-api' | null;

/**
 * Vercel sets `VERCEL=1` at build time. Preview URLs and custom domains are
 * covered by that flag; the hostname check also catches `*.vercel.app` previews
 * built elsewhere.
 */
export function isVercelDeployment(): boolean {
  if (import.meta.env.VERCEL === '1') return true;
  if (typeof window === 'undefined') return false;
  return window.location.hostname.endsWith('.vercel.app');
}

/**
 * A Vercel bundle with a relative API URL will be rewritten to the SPA shell
 * and return HTML 200. Same-origin reverse proxies (staging) and local preview
 * E2E builds may legitimately use `/api/v1`. An http:// backend from an
 * https:// site is blocked as mixed content everywhere in production.
 */
export function staffApiConfigIssue(
  apiBaseUrl: string = API_BASE_URL,
  onVercel: boolean = isVercelDeployment(),
): StaffApiConfigIssue {
  if (!import.meta.env.PROD) return null;
  if (onVercel && apiBaseUrl.startsWith('/')) return 'relative-api';
  if (
    apiBaseUrl.startsWith('http://') &&
    !apiBaseUrl.startsWith('http://localhost') &&
    !apiBaseUrl.startsWith('http://127.0.0.1')
  ) {
    return 'insecure-api';
  }
  return null;
}
