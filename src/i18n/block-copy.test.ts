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
];

const PLURAL_KEYS = BLOCK_COUNT_ORDER.map(BLOCK_COPY_KEYS.count);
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

  it('tells the talent confirmed bookings stay and the producer is never told why', () => {
    expect(lookup(en as Tree, 'block.sheet.happens.bookingsStay')).toMatch(/Confirmed bookings stay/);
    expect(lookup(en as Tree, 'block.sheet.happens.notice')).toMatch(/never that you blocked them or why/);
  });
});
