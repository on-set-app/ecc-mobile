import type { TFunction } from 'i18next';

import { talentTerms } from './booking-facts';
import type { BookingView } from '../shared/dto/booking';

// The app's tsconfig has no Node types; Jest runs this under Node, so the two
// modules it reads files with are typed here, narrowly (as in notice-route.test).
interface FsLike {
  readFileSync(path: string, encoding: 'utf8'): string;
}
interface PathLike {
  join(...parts: string[]): string;
}
declare const __dirname: string;
declare function require(id: 'fs'): FsLike;
declare function require(id: 'path'): PathLike;
const { readFileSync } = require('fs');
const { join } = require('path');

const t = ((key: string) => key) as unknown as TFunction;

function booking(overrides: Partial<BookingView> = {}): BookingView {
  return {
    status: 'ISSUED',
    agreedPayStatus: 'PAID',
    agreedPayAmountEgp: 5000,
    usageTerms: 'TV and social, 1 year, Egypt',
    ...overrides,
  } as BookingView;
}

describe('talentTerms', () => {
  it('words the fee as proposed on an open offer', () => {
    expect(talentTerms(booking(), 'en', t).feeLabelKey).toBe('bookings.rateLabel');
  });

  it.each(['ACCEPTED', 'COMPLETED', 'DECLINED', 'CANCELLED'] as const)(
    'keeps the fee and usage rights on a %s booking, as the agreed pay',
    (status) => {
      const terms = talentTerms(booking({ status }), 'en', t);
      expect(terms.feeLabelKey).toBe('bookings.payLabel');
      expect(terms.fee).toMatch(/5,000/);
      expect(terms.usageTerms).toBe('TV and social, 1 year, Egypt');
    },
  );

  it('prints the pay status in words when there is no amount', () => {
    const terms = talentTerms(booking({ status: 'ACCEPTED', agreedPayStatus: 'UNPAID', agreedPayAmountEgp: null }), 'en', t);
    expect(terms.fee).toBe('projects.role.payStatus.UNPAID');
  });

  it.each([null, undefined, '', '   '])('reads usage terms %p as "discuss directly" (null)', (usageTerms) => {
    expect(talentTerms(booking({ status: 'ACCEPTED', usageTerms }), 'en', t).usageTerms).toBeNull();
  });
});

describe('the talent booking card', () => {
  const source = readFileSync(
    join(__dirname, '..', 'screens', 'booking', 'TalentBookingBody.tsx'),
    'utf8',
  );

  // The agreed pay and usage rights once vanished after Accept: the rows sat
  // behind `!booked`. They render in every status now.
  it('renders the fee and usage rows without a status gate', () => {
    expect(source).toMatch(/<ListRow key="fee"[^>]*title=\{t\(terms\.feeLabelKey\)\}/);
    expect(source).toMatch(/\{terms\.usageTerms \? \(/);
    expect(source).not.toMatch(/!booked \? \(\s*<ListRow\s+key="fee"/);
    expect(source).not.toMatch(/!booked \? \(\s*booking\.usageTerms/);
  });
});
