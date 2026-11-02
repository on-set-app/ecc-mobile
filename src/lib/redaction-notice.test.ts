import { redactedFields } from './redaction-notice';

describe('redactedFields', () => {
  it('names a field the server rewrote', () => {
    expect(
      redactedFields(
        { bio: 'Call me on 010 1234 5678' },
        { bio: 'Call me on [contact hidden]' },
      ),
    ).toEqual(['bio']);
  });

  it('ignores whitespace-only differences and untouched fields', () => {
    expect(redactedFields({ bio: ' Actor ' }, { bio: 'Actor' })).toEqual([]);
    expect(redactedFields({ bio: undefined }, { bio: 'whatever' })).toEqual([]);
  });

  it('treats null and empty as the same', () => {
    expect(redactedFields({ bio: null }, { bio: '' })).toEqual([]);
  });
});
