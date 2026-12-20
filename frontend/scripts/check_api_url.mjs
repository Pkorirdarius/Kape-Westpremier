#!/usr/bin/env node
/**
 * Production builds must point at a real HTTPS backend.
 *
 * A missing value bakes a relative URL into the SPA; on a static host the
 * catch-all rewrite then returns index.html for /api/* calls. Localhost and
 * plain HTTP either break for guests or get blocked as mixed content. Run
 * before `vite build` so a bad deploy cannot be produced.
 */

import { loadEnv } from 'vite';

const env = loadEnv('production', process.cwd(), 'VITE_');
const apiUrl = (env.VITE_API_URL ?? '').trim();

function fail(message) {
  console.error(`[fail] ${message}`);
  process.exit(1);
}

if (!apiUrl) {
  fail('VITE_API_URL is required for a production build (absolute HTTPS URL).');
}
if (/localhost|127\.0\.0\.1/i.test(apiUrl)) {
  fail(`VITE_API_URL points to localhost: ${apiUrl}`);
}
if (!apiUrl.startsWith('https://')) {
  fail(`VITE_API_URL must use HTTPS in production: ${apiUrl}`);
}
try {
  const parsed = new URL(apiUrl);
  if (!parsed.hostname || !parsed.pathname.startsWith('/')) {
    fail(`VITE_API_URL is not a usable absolute URL: ${apiUrl}`);
  }
} catch {
  fail(`VITE_API_URL is not a valid URL: ${apiUrl}`);
}

console.log(`[ok  ] VITE_API_URL: ${apiUrl}`);
