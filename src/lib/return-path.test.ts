import {
  clearReturnPath,
  isReturnablePath,
  peekReturnPath,
  setReturnPath,
  shouldRememberReturnPath,
  takeReturnPath,
} from './return-path';

beforeEach(() => {
  clearReturnPath();
});

describe('isReturnablePath', () => {
  it('accepts an in-app path, with or without a query', () => {
    expect(isReturnablePath('/roles/abc')).toBe(true);
    expect(isReturnablePath('/threads/abc?focus=1')).toBe(true);
  });

  it('rejects anything that is not an in-app absolute path', () => {
    expect(isReturnablePath(null)).toBe(false);
    expect(isReturnablePath(undefined)).toBe(false);
    expect(isReturnablePath('')).toBe(false);
    expect(isReturnablePath('roles/abc')).toBe(false);
    expect(isReturnablePath('https://evil.example/roles/abc')).toBe(false);
  });

  it('rejects a protocol-relative path — a browser reads //host as another origin', () => {
    expect(isReturnablePath('//evil.example/roles/abc')).toBe(false);
  });

  it('rejects the sign-in flow itself, which would loop', () => {
    expect(isReturnablePath('/')).toBe(false);
    expect(isReturnablePath('/welcome')).toBe(false);
    expect(isReturnablePath('/role')).toBe(false);
    expect(isReturnablePath('/auth/login')).toBe(false);
    expect(isReturnablePath('/auth/verify?phone=%2B20100')).toBe(false);
    expect(isReturnablePath('/funnel/cats')).toBe(false);
    expect(isReturnablePath('/talent-onboarding')).toBe(false);
    expect(isReturnablePath('/producer-onboarding')).toBe(false);
  });

  it('does not reject a path that merely starts with the same letters', () => {
    expect(isReturnablePath('/rolesmith')).toBe(true);
    expect(isReturnablePath('/authors/7')).toBe(true);
  });
});

describe('return path store', () => {
  it('hands the path back exactly once', () => {
    setReturnPath('/bookings/b1');
    expect(peekReturnPath()).toBe('/bookings/b1');
    expect(takeReturnPath()).toBe('/bookings/b1');
    expect(takeReturnPath()).toBeNull();
  });

  it('ignores a path it would refuse to navigate to', () => {
    setReturnPath('https://evil.example');
    expect(takeReturnPath()).toBeNull();
  });

  it('keeps the newest destination when a second deep link arrives', () => {
    setReturnPath('/roles/a');
    setReturnPath('/roles/b');
    expect(takeReturnPath()).toBe('/roles/b');
  });

  it('clears on demand, so a sign-out cannot leak it into the next user', () => {
    setReturnPath('/threads/t1');
    clearReturnPath();
    expect(peekReturnPath()).toBeNull();
  });
});

describe('shouldRememberReturnPath', () => {
  it('remembers a screen opened while signed out (a deep link)', () => {
    expect(shouldRememberReturnPath({ reason: 'signed-out', hadAccess: false })).toBe(true);
  });

  it('never remembers a screen that just lost its session (sign-out from Settings)', () => {
    expect(shouldRememberReturnPath({ reason: 'signed-out', hadAccess: true })).toBe(false);
  });

  it('never remembers a wrong-role or unconfirmed-role bounce', () => {
    expect(shouldRememberReturnPath({ reason: 'wrong-role', hadAccess: false })).toBe(false);
    expect(shouldRememberReturnPath({ reason: null, hadAccess: false })).toBe(false);
  });
});
