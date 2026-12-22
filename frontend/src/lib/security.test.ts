import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface VercelConfig {
  headers?: Array<{
    source: string;
    headers: Array<{ key: string; value: string }>;
  }>;
  rewrites: Array<{ source: string; destination: string }>;
}

const config = JSON.parse(
  readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'),
) as VercelConfig;

describe('frontend deployment security headers', () => {
  it('ships a report-only CSP for every route', () => {
    const rule = config.headers?.find((entry) => entry.source === '/(.*)');
    const csp = rule?.headers.find(
      (header) => header.key === 'Content-Security-Policy-Report-Only',
    );

    expect(csp?.value).toContain("default-src 'self'");
    expect(csp?.value).toContain("frame-ancestors 'none'");
    expect(csp?.value).toContain('https://plausible.io');
    expect(csp?.value).toContain('https://www.google.com');
    expect(csp?.value).toContain("worker-src 'self'");
    expect(csp?.value).toContain("manifest-src 'self'");
    expect(rule?.headers.some((header) => header.key === 'Content-Security-Policy')).toBe(
      false,
    );
  });

  it('sends hardening headers on every route without enforcing CSP', () => {
    const rule = config.headers?.find((entry) => entry.source === '/(.*)');
    const value = (key: string) =>
      rule?.headers.find((header) => header.key === key)?.value;

    expect(value('Strict-Transport-Security')).toContain('max-age=31536000');
    expect(value('Strict-Transport-Security')).toContain('includeSubDomains');
    expect(value('X-Content-Type-Options')).toBe('nosniff');
    expect(value('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(value('Permissions-Policy')).toContain('geolocation=()');
  });

  it('serves the service worker and manifest from the site root', () => {
    const headerValue = (source: string, key: string) =>
      config.headers?.find((entry) => entry.source === source)?.headers.find(
        (header) => header.key === key,
      )?.value;

    expect(headerValue('/sw.js', 'Cache-Control')).toContain('no-cache');
    expect(headerValue('/sw.js', 'Content-Type')).toContain('application/javascript');
    expect(headerValue('/manifest.webmanifest', 'Content-Type')).toContain(
      'application/manifest+json',
    );
    expect(headerValue('/offline.html', 'Content-Type')).toContain('text/html');
    expect(headerValue('/offline-sw.html', 'Content-Type')).toContain('text/html');
  });

  it('keeps the SPA rewrite fallback', () => {
    expect(config.rewrites).toEqual([
      { source: '/(.*)', destination: '/index.html' },
    ]);
  });
});
