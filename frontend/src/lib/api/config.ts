/** Deployment checks for the hotel API. Used by staff and guest surfaces. */

import { API_BASE_URL } from './client';

export type ApiConfigIssue =
  | 'relative-api'
  | 'localhost-api'
  | 'insecure-api'
  | null;

/** Kept as an alias so existing staff call sites do not need to change. */
export type StaffApiConfigIssue = ApiConfigIssue;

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
 * Deployment problems that break guest flows too. Production builds reject
 * these outright (scripts/check_api_url.mjs); this is the runtime safety net.
 * A same-origin `/api/v1` is allowed for reverse-proxy deployments and local
 * preview builds; `staffApiConfigIssue` rejects it specifically on Vercel.
 */
export function apiConfigIssue(
  apiBaseUrl: string = API_BASE_URL,
): ApiConfigIssue {
  if (!import.meta.env.PROD) return null;
  if (
    apiBaseUrl.startsWith('http://localhost') ||
    apiBaseUrl.startsWith('http://127.0.0.1')
  ) {
    return 'localhost-api';
  }
  if (apiBaseUrl.startsWith('http://')) return 'insecure-api';
  return null;
}

export function staffApiConfigIssue(
  apiBaseUrl: string = API_BASE_URL,
  onVercel: boolean = isVercelDeployment(),
): StaffApiConfigIssue {
  const issue = apiConfigIssue(apiBaseUrl);
  if (issue) return issue;
  if (!import.meta.env.PROD) return null;
  if (onVercel && apiBaseUrl.startsWith('/')) return 'relative-api';
  return null;
}
