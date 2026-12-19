import { APPLICATION_CLOSED_COPY_KEY } from '../lib/application-error-codes';
import { BLOCK_PREVIEW_COPY_KEYS } from '../lib/block-preview';
import { BULK_REJECT_COPY_KEYS } from '../lib/bulk-reject';
import { BOOKING_CLOSED_COPY_KEYS, THREAD_LOCK_COPY_KEYS } from '../lib/booking-closed';
import { BLOCK_COPY_KEYS, BLOCK_COUNT_ORDER } from '../lib/producer-block';
import { BlockReasonValues } from '../shared/dto/block';
import ar from './locales/ar.json';
import en from './locales/en.json';

// Every line the block sheet and its result toast can show exists in both
// languages (SET3-CONTRACT Part 4). The keys come from the pure module and the
// reason list, so a renamed key fails here rather than rendering the raw key.

type Tree = { readonly [key: string]: string | Tree };

function lookup(tree: Tree, path: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of path.split('.')) {
    if (typeof node !== 'object' || node === null) return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

const KEYS = [
  'block.confirmTitle',
  'block.blockCta',
  'block.unblockBody',
  BLOCK_COPY_KEYS.blocked,
  BLOCK_COPY_KEYS.reported,
  BLOCK_COPY_KEYS.reportFailed,
  'block.errors.noteRequired',
  'block.errors.limit',
  'block.sheet.happensTitle',
  'block.sheet.happens.search',
  'block.sheet.happens.applications',
  'block.sheet.happens.declined',
  'block.sheet.happens.chats',
  'block.sheet.happens.bookingsStay',
  'block.sheet.happens.notice',
  'block.sheet.reasonLabel',
  'block.sheet.reasonHelper',
  'block.sheet.noteLabel',
  'block.sheet.noteLabelRequired',
  'block.sheet.notePlaceholder',
  'block.sheet.alsoReport',
  'block.sheet.alsoReportHint',
  ...BlockReasonValues.map((reason) => `block.reasons.${reason}`),
  // Simplification step 2: the block preview, the closed booking and thread.
  ...Object.values(BLOCK_PREVIEW_COPY_KEYS).filter((key) => key !== BLOCK_PREVIEW_COPY_KEYS.many),
  ...Object.values(BOOKING_CLOSED_COPY_KEYS),
  ...Object.values(THREAD_LOCK_COPY_KEYS),
];

const PLURAL_KEYS = [
  ...BLOCK_COUNT_ORDER.map(BLOCK_COPY_KEYS.count),
  BLOCK_PREVIEW_COPY_KEYS.many,
  BULK_REJECT_COPY_KEYS.skipped,
];

/** Everything the producer can read about a closed booking or chat. */
const PRODUCER_FACING_KEYS = [
  BOOKING_CLOSED_COPY_KEYS.cancelled,
  BOOKING_CLOSED_COPY_KEYS.producerNote,
  THREAD_LOCK_COPY_KEYS.closed,
  BOOKING_CLOSED_COPY_KEYS.refused,
  // 404 TALENT_PROFILE_UNAVAILABLE while blocked (profile-load-error.ts).
  'profile.errors.talentLoad.unavailable',
  // 403 APPLICATION_CLOSED on shortlist, un-shortlist, reject or a note.
  APPLICATION_CLOSED_COPY_KEY,
];
const BLOCK_WORDS = { en: /block/i, ar: /حظر|حظرت|بلوك/ };
const AR_PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];

describe('block copy', () => {
  it.each(KEYS)('%s exists in English and Arabic', (key) => {
    expect(lookup(en as Tree, key)).toBeTruthy();
    expect(lookup(ar as Tree, key)).toBeTruthy();
  });

  it.each(PLURAL_KEYS)('%s has every plural form', (key) => {
    for (const form of ['one', 'other']) expect(lookup(en as Tree, `${key}_${form}`)).toBeTruthy();
    for (const form of AR_PLURAL_FORMS) expect(lookup(ar as Tree, `${key}_${form}`)).toBeTruthy();
  });

  it('uses the owner wording for the reasons', () => {
    expect(BlockReasonValues.map((r) => lookup(en as Tree, `block.reasons.${r}`))).toEqual([
      'Unprofessional behaviour',
      'Harassment or abuse',
      'Scam or a suspicious request',
      'A payment problem',
      "I didn't feel safe",
      'Not interested in their work',
      'Something else',
    ]);
  });

  it('tells the talent past bookings stay and the producer is never told why', () => {
    expect(lookup(en as Tree, 'block.sheet.happens.bookingsStay')).toMatch(/Past bookings .* stay as they are, read only/);
    expect(lookup(en as Tree, 'block.sheet.happens.notice')).toMatch(/never that you blocked them or why/);
  });

  it('warns that upcoming bookings will be cancelled', () => {
    expect(lookup(en as Tree, BLOCK_PREVIEW_COPY_KEYS.unknown)).toBe('Any upcoming booking with them will be cancelled.');
    expect(lookup(en as Tree, BLOCK_PREVIEW_COPY_KEYS.one)).toBe(
      'Your booking for {{role}} in {{project}} on {{date}} will be cancelled.',
    );
  });

  it('tells the talent they blocked this producer', () => {
    expect(lookup(en as Tree, THREAD_LOCK_COPY_KEYS.youBlocked)).toBe('You blocked this producer');
    expect(lookup(en as Tree, BOOKING_CLOSED_COPY_KEYS.talentCancelledByBlock)).toBe(
      'Cancelled because you blocked this producer.',
    );
  });

  it('says the producer’s skipped applications neutrally', () => {
    for (const form of ['one', 'other']) {
      expect(lookup(en as Tree, `${BULK_REJECT_COPY_KEYS.skipped}_${form}`)).not.toMatch(BLOCK_WORDS.en);
    }
    expect(lookup(en as Tree, `${BULK_REJECT_COPY_KEYS.skipped}_other`)).toBe("{{count}} people couldn't be changed.");
  });

  it('never promises that an unblock reopens anything', () => {
    expect(lookup(en as Tree, 'block.unblockBody')).not.toMatch(/reopen/i);
    expect(lookup(en as Tree, 'block.unblockBody')).toMatch(/stay that way/);
    expect(lookup(ar as Tree, 'block.unblockBody')).not.toMatch(/هترجع تتفتح/);
  });

  it.each(PRODUCER_FACING_KEYS)('never mentions a block in what the producer reads (%s)', (key) => {
    expect(lookup(en as Tree, key)).not.toMatch(BLOCK_WORDS.en);
    expect(lookup(ar as Tree, key)).not.toMatch(BLOCK_WORDS.ar);
  });

  it('gives the producer the neutral closed lines', () => {
    expect(lookup(en as Tree, THREAD_LOCK_COPY_KEYS.closed)).toBe('This conversation is closed');
    expect(lookup(en as Tree, BOOKING_CLOSED_COPY_KEYS.refused)).toBe('This booking is closed.');
  });
});
