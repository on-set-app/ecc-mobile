import { isolateLines } from './isolate-lines';

describe('isolateLines', () => {
  test('isolates each line on its own and leaves blank lines empty', () => {
    expect(isolateLines('DANIEL: Six.\n\nMARIAM: I tried.')).toBe(
      '⁨DANIEL: Six.⁩\n\n⁨MARIAM: I tried.⁩',
    );
  });

  test('a single line is one isolate', () => {
    expect(isolateLines('Happy to tape this week.')).toBe('⁨Happy to tape this week.⁩');
  });
});
