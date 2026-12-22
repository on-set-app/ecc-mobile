import {
  EMAIL_VERIFY_OFFER_KEY,
  clearEmailVerifyOffer,
  hydrateEmailVerifyOffer,
  isEmailVerifyOffered,
  offerEmailVerify,
  resetEmailVerifyOfferForTests,
  type OfferStorage,
} from './email-verify-offer';

function memoryStorage(initial: Record<string, string> = {}): OfferStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async (key) => {
      data.delete(key);
    },
  };
}

beforeEach(() => resetEmailVerifyOfferForTests());

describe('the "Verify your email" offer', () => {
  it('stands for the account that signed up here, and no other', async () => {
    const storage = memoryStorage();
    await offerEmailVerify('u1', storage);
    expect(isEmailVerifyOffered('u1')).toBe(true);
    expect(isEmailVerifyOffered('u2')).toBe(false);
    expect(storage.data.get(EMAIL_VERIFY_OFFER_KEY)).toBe('u1');
  });

  it('survives a restart', async () => {
    await hydrateEmailVerifyOffer(memoryStorage({ [EMAIL_VERIFY_OFFER_KEY]: 'u1' }));
    expect(isEmailVerifyOffered('u1')).toBe(true);
  });

  it('ends on verify, Skip for now or sign-out', async () => {
    const storage = memoryStorage();
    await offerEmailVerify('u1', storage);
    await clearEmailVerifyOffer(storage);
    expect(isEmailVerifyOffered('u1')).toBe(false);
    expect(storage.data.has(EMAIL_VERIFY_OFFER_KEY)).toBe(false);
  });

  it('is no offer when storage cannot be read', async () => {
    const broken: OfferStorage = {
      getItem: async () => {
        throw new Error('nope');
      },
      setItem: async () => undefined,
      removeItem: async () => undefined,
    };
    await hydrateEmailVerifyOffer(broken);
    expect(isEmailVerifyOffered('u1')).toBe(false);
  });

  it('keeps an offer made while hydrating', async () => {
    const storage = memoryStorage();
    await offerEmailVerify('u1', storage);
    await hydrateEmailVerifyOffer(memoryStorage());
    expect(isEmailVerifyOffered('u1')).toBe(true);
  });
});
