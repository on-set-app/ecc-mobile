import { lineBoxScript, needsScriptRuns, scriptRuns, Scripts } from './script-runs';

describe('scriptRuns', () => {
  it('keeps a one-script string as one run', () => {
    expect(scriptRuns('أهلاً بيك', Scripts.Arabic)).toEqual([
      { script: Scripts.Arabic, text: 'أهلاً بيك' },
    ]);
    expect(scriptRuns('Hello there', Scripts.Arabic)).toEqual([
      { script: Scripts.Latin, text: 'Hello there' },
    ]);
  });

  it('sets digits inside an Arabic sentence as a Latin run', () => {
    expect(scriptRuns('عندك 3 أدوار', Scripts.Arabic)).toEqual([
      { script: Scripts.Arabic, text: 'عندك ' },
      { script: Scripts.Latin, text: '3 ' },
      { script: Scripts.Arabic, text: 'أدوار' },
    ]);
  });

  it('splits a Latin name inside Arabic copy, keeping neutrals in their run', () => {
    const runs = scriptRuns('مرحباً Omar، إزيك؟', Scripts.Arabic);
    expect(runs.map((r) => r.script)).toEqual([Scripts.Arabic, Scripts.Latin, Scripts.Arabic]);
    expect(runs.map((r) => r.text).join('')).toBe('مرحباً Omar، إزيك؟');
  });

  it('joins leading neutrals to the first strong run', () => {
    expect(scriptRuns('· 12 يناير', Scripts.Arabic)).toEqual([
      { script: Scripts.Latin, text: '· 12 ' },
      { script: Scripts.Arabic, text: 'يناير' },
    ]);
  });

  it('gives a string with no strong character the fallback script', () => {
    expect(scriptRuns('— · …', Scripts.Arabic)).toEqual([{ script: Scripts.Arabic, text: '— · …' }]);
    expect(scriptRuns('', Scripts.Latin)).toEqual([]);
  });

  it('treats accented Latin letters as Latin', () => {
    expect(scriptRuns('Café', Scripts.Latin)).toEqual([{ script: Scripts.Latin, text: 'Café' }]);
  });

  it('keeps surrogate pairs whole (emoji are neutral)', () => {
    const runs = scriptRuns('تمام 👍 OK', Scripts.Arabic);
    expect(runs.map((r) => r.text).join('')).toBe('تمام 👍 OK');
    expect(runs[runs.length - 1]).toEqual({ script: Scripts.Latin, text: 'OK' });
  });
});

describe('needsScriptRuns', () => {
  it('is true only when the other script appears', () => {
    expect(needsScriptRuns('أهلاً', Scripts.Arabic)).toBe(false);
    expect(needsScriptRuns('أهلاً 2', Scripts.Arabic)).toBe(true);
    expect(needsScriptRuns('Hello 2', Scripts.Latin)).toBe(false);
    expect(needsScriptRuns('Hello سلمى', Scripts.Latin)).toBe(true);
  });
});

describe('lineBoxScript', () => {
  it('gives an Arabic UI the Arabic line box, whatever the text', () => {
    expect(lineBoxScript('Hello', Scripts.Arabic)).toBe(Scripts.Arabic);
    expect(lineBoxScript(null, Scripts.Arabic)).toBe(Scripts.Arabic);
  });

  it('gives an English string with Arabic in it the Arabic line box', () => {
    expect(lineBoxScript('Role: مساعد مخرج', Scripts.Latin)).toBe(Scripts.Arabic);
    expect(lineBoxScript('Assistant director', Scripts.Latin)).toBe(Scripts.Latin);
  });

  it('keeps the locale line box for children that are not plain text', () => {
    expect(lineBoxScript(null, Scripts.Latin)).toBe(Scripts.Latin);
  });
});
