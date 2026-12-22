import { appleFullName, appleNameParts, bytesToHex, googleIosUrlScheme, googleSignInSetup } from './social-auth';

const IDS = {
  ios: '123-ios.apps.googleusercontent.com',
  web: '123-web.apps.googleusercontent.com',
  android: '123-android.apps.googleusercontent.com',
};

describe('googleSignInSetup', () => {
  it('configures iOS with the iOS and web ids', () => {
    expect(googleSignInSetup('ios', IDS)).toEqual({ webClientId: IDS.web, iosClientId: IDS.ios });
  });

  it('configures Android with the web id, once an Android client is registered', () => {
    expect(googleSignInSetup('android', IDS)).toEqual({ webClientId: IDS.web });
  });

  it('hides the button when an id is missing or blank', () => {
    expect(googleSignInSetup('ios', { ...IDS, ios: undefined })).toBeNull();
    expect(googleSignInSetup('ios', { ...IDS, web: ' ' })).toBeNull();
    expect(googleSignInSetup('android', { ...IDS, android: '' })).toBeNull();
    expect(googleSignInSetup('android', { ...IDS, web: undefined })).toBeNull();
    expect(googleSignInSetup('web', IDS)).toBeNull();
  });
});

describe('googleIosUrlScheme', () => {
  it('reverses the iOS client id', () => {
    expect(googleIosUrlScheme(IDS.ios)).toBe('com.googleusercontent.apps.123-ios');
  });

  it('is null for a missing or malformed id', () => {
    expect(googleIosUrlScheme(undefined)).toBeNull();
    expect(googleIosUrlScheme('123-ios')).toBeNull();
    expect(googleIosUrlScheme('.apps.googleusercontent.com')).toBeNull();
  });
});

describe('appleFullName', () => {
  it('joins the parts Apple sent', () => {
    expect(appleFullName({ givenName: 'Mona', middleName: null, familyName: 'Zaki' })).toBe('Mona Zaki');
  });

  it('is undefined when Apple sent nothing (every sign-in after the first)', () => {
    expect(appleFullName(null)).toBeUndefined();
    expect(appleFullName({ givenName: null, familyName: ' ' })).toBeUndefined();
  });
});

describe('appleNameParts', () => {
  it('sends the given and family parts, trimmed', () => {
    expect(appleNameParts({ givenName: ' Mona ', familyName: 'Zaki' })).toEqual({ givenName: 'Mona', familyName: 'Zaki' });
    expect(appleNameParts({ givenName: 'Mona', familyName: null })).toEqual({ givenName: 'Mona' });
  });

  it('is undefined when Apple sent no name', () => {
    expect(appleNameParts(null)).toBeUndefined();
    expect(appleNameParts({ givenName: ' ', familyName: null })).toBeUndefined();
  });
});

describe('bytesToHex', () => {
  it('pads every byte to two lower-case digits', () => {
    expect(bytesToHex(new Uint8Array([0, 15, 16, 255]))).toBe('000f10ff');
  });
});
