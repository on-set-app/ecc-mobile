import ar from '../i18n/locales/ar.json';
import en from '../i18n/locales/en.json';

import {
  VOICE_SAMPLE_PROBLEM_COPY,
  checkVoiceSampleDuration,
  checkVoiceSampleFile,
  voiceSampleContentType,
  voiceSampleUploadProblem,
} from './voice-sample';

const MB = 1024 * 1024;

function lookup(dict: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    dict,
  );
}

describe('voiceSampleContentType', () => {
  test('takes the four audio types the server allows', () => {
    for (const mimeType of ['audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/aac']) {
      expect(voiceSampleContentType({ name: 'a', mimeType })).toBe(mimeType);
    }
    expect(voiceSampleContentType({ name: 'a', mimeType: 'AUDIO/MPEG' })).toBe('audio/mpeg');
  });

  test('maps the aliases Android pickers report to the canonical type', () => {
    expect(voiceSampleContentType({ name: 'a', mimeType: 'audio/mp3' })).toBe('audio/mpeg');
    expect(voiceSampleContentType({ name: 'a', mimeType: 'audio/x-mp3' })).toBe('audio/mpeg');
    expect(voiceSampleContentType({ name: 'a', mimeType: 'audio/m4a' })).toBe('audio/x-m4a');
    expect(voiceSampleContentType({ name: 'a', mimeType: 'audio/x-aac' })).toBe('audio/aac');
    expect(voiceSampleContentType({ name: 'a', mimeType: 'audio/aacp' })).toBe('audio/aac');
  });

  test('another audio type falls back to the extension', () => {
    expect(voiceSampleContentType({ name: 'a.mp3', mimeType: 'audio/ogg' })).toBe('audio/mpeg');
    expect(voiceSampleContentType({ name: 'a.m4a', mimeType: 'audio/mp4a-latm' })).toBe('audio/x-m4a');
    expect(voiceSampleContentType({ name: 'a.wav', mimeType: 'audio/wav' })).toBeNull();
    expect(voiceSampleContentType({ name: 'a', mimeType: 'audio/ogg' })).toBeNull();
  });

  test('a type that is not audio is refused, whatever the extension', () => {
    expect(voiceSampleContentType({ name: 'a.mp4', mimeType: 'video/mp4' })).toBeNull();
    expect(voiceSampleContentType({ name: 'a.mp3', mimeType: 'image/png' })).toBeNull();
  });

  test('reads the extension when the picker gives no type or a generic one', () => {
    expect(voiceSampleContentType({ name: 'take.M4A', mimeType: null })).toBe('audio/x-m4a');
    expect(voiceSampleContentType({ name: 'take.mp3', mimeType: 'application/octet-stream' })).toBe('audio/mpeg');
    expect(voiceSampleContentType({ name: 'take.aac' })).toBe('audio/aac');
    expect(voiceSampleContentType({ name: 'take.flac' })).toBeNull();
    expect(voiceSampleContentType({ name: 'take' })).toBeNull();
  });
});

describe('checkVoiceSampleFile', () => {
  const file = { name: 'take.m4a', mimeType: 'audio/x-m4a', size: 2 * MB };

  test('a file within the type and size limits goes, with its content type', () => {
    expect(checkVoiceSampleFile(file)).toEqual({ ok: true, contentType: 'audio/x-m4a' });
    expect(checkVoiceSampleFile({ ...file, size: 10 * MB })).toMatchObject({ ok: true });
  });

  test('refuses the type and the size', () => {
    expect(checkVoiceSampleFile({ ...file, mimeType: 'audio/wav', name: 'a.wav' })).toEqual({
      ok: false,
      problem: 'type',
    });
    expect(checkVoiceSampleFile({ ...file, size: 10 * MB + 1 })).toEqual({ ok: false, problem: 'size' });
    expect(checkVoiceSampleFile({ ...file, size: 0 })).toEqual({ ok: false, problem: 'empty' });
  });

  test('an unknown size is left to the server', () => {
    expect(checkVoiceSampleFile({ ...file, size: null })).toMatchObject({ ok: true });
  });
});

describe('checkVoiceSampleDuration', () => {
  test('whole milliseconds, up to 60 s', () => {
    expect(checkVoiceSampleDuration(42_000.9)).toEqual({ ok: true, durationMs: 42_000 });
    expect(checkVoiceSampleDuration(60_000)).toEqual({ ok: true, durationMs: 60_000 });
  });

  test('a little over 60 s is the player rounding: taken, sent as 60 000', () => {
    expect(checkVoiceSampleDuration(60_250.7)).toEqual({ ok: true, durationMs: 60_000 });
    expect(checkVoiceSampleDuration(60_251)).toEqual({ ok: false, problem: 'duration' });
  });

  test('an unread length is left to the server and not sent', () => {
    expect(checkVoiceSampleDuration(null)).toEqual({ ok: true, durationMs: null });
    expect(checkVoiceSampleDuration(Number.NaN)).toEqual({ ok: true, durationMs: null });
  });
});

describe('voiceSampleUploadProblem', () => {
  const wrapped = (cause: object) => Object.assign(new Error('upload'), { cause });

  test('maps the server refusals, bare or wrapped by the upload', () => {
    expect(voiceSampleUploadProblem({ code: 'MEDIA_CONTENT_TYPE_UNSUPPORTED' })).toBe('type');
    expect(voiceSampleUploadProblem(wrapped({ code: 'MEDIA_TOO_LARGE' }))).toBe('size');
    expect(
      voiceSampleUploadProblem(
        wrapped({ code: 'VALIDATION_FAILED', params: { issues: [{ path: ['durationMs'], message: 'too big' }] } }),
      ),
    ).toBe('duration');
  });

  test('anything else is not a file problem', () => {
    expect(
      voiceSampleUploadProblem({ code: 'VALIDATION_FAILED', params: { issues: [{ path: ['key'], message: 'x' }] } }),
    ).toBeNull();
    expect(voiceSampleUploadProblem({ code: 'MEDIA_SLOT_FULL' })).toBeNull();
    expect(voiceSampleUploadProblem(new Error('network'))).toBeNull();
    expect(voiceSampleUploadProblem(null)).toBeNull();
  });

  test('every problem has copy in both languages', () => {
    for (const key of Object.values(VOICE_SAMPLE_PROBLEM_COPY)) {
      expect(typeof lookup(en, key)).toBe('string');
      expect(typeof lookup(ar, key)).toBe('string');
    }
  });
});
