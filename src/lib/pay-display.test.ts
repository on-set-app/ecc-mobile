import { formatEgp, isPaidStatus, payDisplayOf } from './pay-display';

describe('payDisplayOf', () => {
  it('shows the amount for a PAID role that has one', () => {
    expect(payDisplayOf('PAID', 5000)).toEqual({ kind: 'amount', amountEgp: 5000 });
  });

  it('falls back to the PAID status label when the amount is missing', () => {
    expect(payDisplayOf('PAID', null)).toEqual({ kind: 'status', status: 'PAID' });
  });

  it('treats a zero amount as no amount', () => {
    expect(payDisplayOf('PAID', 0)).toEqual({ kind: 'status', status: 'PAID' });
  });

  it('keeps legacy statuses readable', () => {
    expect(payDisplayOf('DEFERRED', null)).toEqual({ kind: 'status', status: 'DEFERRED' });
    expect(payDisplayOf('BARTER', null)).toEqual({ kind: 'status', status: 'BARTER' });
  });

  it('ignores a stray amount on a non-PAID role', () => {
    expect(payDisplayOf('UNPAID', 300)).toEqual({ kind: 'status', status: 'UNPAID' });
  });

  it('reads an unknown status as UNPAID', () => {
    expect(payDisplayOf('SOMETHING', null)).toEqual({ kind: 'status', status: 'UNPAID' });
  });
});

describe('isPaidStatus', () => {
  it('is true only for PAID', () => {
    expect(isPaidStatus('PAID')).toBe(true);
    expect(isPaidStatus('UNPAID')).toBe(false);
    expect(isPaidStatus('DEFERRED')).toBe(false);
  });
});

describe('formatEgp', () => {
  it('formats with Western digits in both languages', () => {
    expect(formatEgp(5000, 'en')).toMatch(/5,000/);
    expect(formatEgp(5000, 'ar')).toMatch(/5[,٬]?000/);
  });
});
