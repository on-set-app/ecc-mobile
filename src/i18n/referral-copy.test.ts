import ar from './locales/ar.json';
import en from './locales/en.json';

// Every line the referral field and Invite friends can show exists in both
// languages (docs/referral/CONTRACT.md). The keys come from the pure modules,
// so a renamed key fails here rather than rendering the raw key.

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
  'referral.foundingTalent',
  'referral.field.label',
  'referral.field.helper',
  'referral.field.paste',
  'referral.field.pasteA11y',
  'referral.field.checking',
  'referral.field.invitedBy',
  'referral.field.valid',
  'referral.errors.required',
  'referral.errors.notFound',
  'referral.errors.usedUp',
  'referral.errors.justUsedUp',
  'referral.errors.expired',
  'referral.errors.revoked',
  'referral.errors.paused',
  'referral.errors.emailNotAllowed',
  'referral.invite.title',
  'referral.invite.rowTitle',
  'referral.invite.lead',
  'referral.invite.copy',
  'referral.invite.copyA11y',
  'referral.invite.copied',
  'referral.invite.shareWhatsApp',
  'referral.invite.shareOther',
  'referral.invite.shareMessage',
  'referral.invite.codePaused',
  'referral.invite.joinedHeader',
  'referral.invite.empty',
  'referral.invite.inviteeA11y',
  'referral.invite.inviteeFallbackName',
  'referral.invite.status.joined',
  'referral.invite.status.profileDone',
  'referral.invite.status.verified',
  'referral.invite.errors.load',
];

const PLURAL_KEYS = ['referral.invite.rowValue', 'referral.invite.seatsLeft', 'referral.invite.seatEarned'];
const AR_PLURAL_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];

describe('referral copy', () => {
  it.each(KEYS)('%s exists in English and Arabic', (key) => {
    expect(lookup(en as Tree, key)).toBeTruthy();
    expect(lookup(ar as Tree, key)).toBeTruthy();
  });

  it.each(PLURAL_KEYS)('%s has every plural form', (key) => {
    for (const form of ['one', 'other']) expect(lookup(en as Tree, `${key}_${form}`)).toBeTruthy();
    for (const form of AR_PLURAL_FORMS) expect(lookup(ar as Tree, `${key}_${form}`)).toBeTruthy();
  });

  it('puts the invite link in the share text in both languages', () => {
    expect(lookup(en as Tree, 'referral.invite.shareMessage')).toContain('{{link}}');
    expect(lookup(ar as Tree, 'referral.invite.shareMessage')).toContain('{{link}}');
  });
});
