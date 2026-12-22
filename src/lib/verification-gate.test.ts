import { verificationGateRoute } from './verification-gate';
import { VERIFY_PRODUCER_ROUTE } from './verification-routes';

describe('verificationGateRoute', () => {
  it('leads both producer verification gates to verification', () => {
    expect(verificationGateRoute({ status: 403, code: 'PRODUCER_NOT_VERIFIED' })).toBe(VERIFY_PRODUCER_ROUTE);
    expect(verificationGateRoute({ status: 409, code: 'PRODUCER_VERIFICATION_REQUIRED' })).toBe(
      VERIFY_PRODUCER_ROUTE,
    );
  });

  it('reads a thrown error carrying the code (as ApiError does)', () => {
    const err = Object.assign(new Error('not verified'), { status: 403, code: 'PRODUCER_NOT_VERIFIED' });
    expect(verificationGateRoute(err)).toBe(VERIFY_PRODUCER_ROUTE);
  });

  it('is null for anything that is not a gate', () => {
    expect(verificationGateRoute({ status: 403, code: 'PRODUCER_NOT_APPROVED_FOR_SEARCH' })).toBeNull();
    expect(verificationGateRoute({ status: 500 })).toBeNull();
    expect(verificationGateRoute(new Error('offline'))).toBeNull();
    expect(verificationGateRoute(null)).toBeNull();
  });
});
