import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isVercelDeployment, staffApiConfigIssue } from './config';

describe('staffApiConfigIssue', () => {
  beforeEach(() => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VERCEL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('allows a same-origin API outside Vercel', () => {
    expect(staffApiConfigIssue('/api/v1', false)).toBeNull();
  });

  it('flags a relative API on Vercel', () => {
    expect(staffApiConfigIssue('/api/v1', true)).toBe('relative-api');
  });

  it('flags a remote http API in production', () => {
    expect(staffApiConfigIssue('http://api.example.com/api/v1', false)).toBe(
      'insecure-api',
    );
  });

  it('allows a localhost API in production preview', () => {
    expect(staffApiConfigIssue('http://localhost:8000/api/v1', true)).toBeNull();
  });

  it('does not check deployment config in development', () => {
    vi.stubEnv('PROD', false);
    expect(staffApiConfigIssue('/api/v1', true)).toBeNull();
  });

  it('detects Vercel from the build flag', () => {
    vi.stubEnv('VERCEL', '1');
    expect(isVercelDeployment()).toBe(true);
  });
});
