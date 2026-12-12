import { describe, expect, it } from 'vitest';

import { ApiError } from './client';
import { staffErrorKind } from './errorKind';

function error(status: number, code = 'request_failed'): ApiError {
  return new ApiError(status, {
    code,
    message: 'test',
    fields: null,
    request_id: null,
  });
}

describe('staffErrorKind', () => {
  it('maps session, permission and availability failures to distinct states', () => {
    expect(staffErrorKind(error(401))).toBe('unauthenticated');
    expect(staffErrorKind(error(403))).toBe('forbidden');
    expect(staffErrorKind(error(0, 'network_error'))).toBe('offline');
    expect(staffErrorKind(error(503))).toBe('server');
  });

  it('treats a non-JSON shell as a configuration error', () => {
    expect(staffErrorKind(error(200, 'invalid_response'))).toBe('config');
  });

  it('falls back safely for unknown failures', () => {
    expect(staffErrorKind(new Error('unexpected'))).toBe('other');
  });
});
