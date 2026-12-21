import { CreateUploadUrlInput, RegisterMediaInput, SHOT_TYPE_LIMITS, shotTypeLimit } from './media';

// Talent profile phase (contract B1, delta 2): DIGITALS holds 4 and NATURAL 6;
// an upload that fills a new digitals / natural cell says so with addToSlot,
// on the presign and on register.

describe('shot type limits', () => {
  test('4 digitals, 6 natural, one of each typed slot; portfolio unlimited', () => {
    expect(SHOT_TYPE_LIMITS).toEqual({
      HEADSHOT: 1,
      FULL_BODY: 1,
      PROFILE: 1,
      THREE_QUARTER: 1,
      DIGITALS: 4,
      NATURAL: 6,
    });
    expect(shotTypeLimit('OTHER')).toBeNull();
  });
});

describe('addToSlot (delta 2)', () => {
  const presign = { kind: 'IMAGE', contentType: 'image/jpeg', sizeBytes: 1000, shotType: 'DIGITALS' } as const;
  const register = { key: 'k', kind: 'IMAGE', shotType: 'NATURAL' } as const;

  test('the presign carries it', () => {
    expect(CreateUploadUrlInput.parse({ ...presign, addToSlot: true })).toMatchObject({ addToSlot: true });
  });

  test('register carries it', () => {
    expect(RegisterMediaInput.parse({ ...register, addToSlot: true })).toMatchObject({ addToSlot: true });
  });

  test('optional: absent stays absent (a digital then replaces the first one)', () => {
    expect(CreateUploadUrlInput.parse(presign)).not.toHaveProperty('addToSlot');
    expect(RegisterMediaInput.parse(register)).not.toHaveProperty('addToSlot');
  });

  test('a boolean only', () => {
    expect(RegisterMediaInput.safeParse({ ...register, addToSlot: 'yes' }).success).toBe(false);
  });
});
