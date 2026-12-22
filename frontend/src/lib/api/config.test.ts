import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfigIssue, isVercelDeployment, staffApiConfigIssue } from './config';

describe('apiConfigIssue', () => {
  beforeEach(() => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VERCEL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('allows a same-origin API outside Vercel', () => {
    expect(apiConfigIssue('/api/v1')).toBeNull();
    expect(staffApiConfigIssue('/api/v1', false)).toBeNull();
  });

  it('flags a localhost API so guest flows fail visibly', () => {
    expect(apiConfigIssue('http://localhost:8000/api/v1')).toBe('localhost-api');
    expect(staffApiConfigIssue('http://localhost:8000/api/v1', true)).toBe(
      'localhost-api',
    );
  });

  it('flags a loopback IP API', () => {
    expect(apiConfigIssue('http://127.0.0.1:8000/api/v1')).toBe('localhost-api');
  });

  it('flags a remote http API in production', () => {
    expect(apiConfigIssue('http://api.example.com/api/v1')).toBe('insecure-api');
    expect(staffApiConfigIssue('http://api.example.com/api/v1', false)).toBe(
      'insecure-api',
    );
  });

  it('allows an absolute HTTPS API', () => {
    expect(apiConfigIssue('https://api.example.com/api/v1')).toBeNull();
  });

  it('does not check deployment config in development', () => {
    vi.stubEnv('PROD', false);
    expect(apiConfigIssue('http://localhost:8000/api/v1')).toBeNull();
    expect(staffApiConfigIssue('/api/v1', true)).toBeNull();
  });
});

describe('staffApiConfigIssue', () => {
  beforeEach(() => {
    vi.stubEnv('PROD', true);
    vi.stubEnv('VERCEL', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('flags a relative API on Vercel', () => {
    expect(staffApiConfigIssue('/api/v1', true)).toBe('relative-api');
  });

  it('detects Vercel from the build flag', () => {
    vi.stubEnv('VERCEL', '1');
    expect(isVercelDeployment()).toBe(true);
  });
});
