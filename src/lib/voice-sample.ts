import {
  MEDIA_ALLOWED_AUDIO_TYPES,
  MEDIA_MAX_AUDIO_BYTES,
  MEDIA_MAX_AUDIO_DURATION_MS,
} from '../shared/dto/media';

import { zodIssuesOf } from './form-errors';

// =============================================================================
// The voice sample upload (UX phase B3b, MediaKind AUDIO), as pure rules.
// The talent picks an audio file (expo-document-picker); before any bytes
// move the app checks what it can:
//   - the type: audio/mp4, audio/x-m4a, audio/mpeg or audio/aac. The
//     aliases Android pickers report (audio/mp3, audio/m4a, audio/x-aac…)
//     count as their canonical type; no type, a generic one or another
//     audio type is read by the file's extension.
//   - the size: up to 10 MB, when the picker says it.
//   Then, only for a file that passed those, the length: up to 60 s when the
//   app could read it (audio-duration.ts), with a little slack for how the
//   player rounds; it is sent as whole milliseconds.
// The server checks the same three (415 MEDIA_CONTENT_TYPE_UNSUPPORTED,
// 413 MEDIA_TOO_LARGE, 400 VALIDATION_FAILED on durationMs); its refusal
// maps to the same copy.
// =============================================================================

export type AllowedAudioType = (typeof MEDIA_ALLOWED_AUDIO_TYPES)[number];

export type VoiceSampleProblem = 'type' | 'size' | 'duration' | 'empty';

/** The copy for each problem, under profile.voiceSample.errors. */
export const VOICE_SAMPLE_PROBLEM_COPY: Readonly<Record<VoiceSampleProblem, string>> = {
  type: 'profile.voiceSample.errors.type',
  size: 'profile.voiceSample.errors.size',
  duration: 'profile.voiceSample.errors.duration',
  empty: 'profile.voiceSample.errors.empty',
};

/** What the picker says about the file. */
export interface PickedAudio {
  readonly name?: string | null;
  readonly mimeType?: string | null;
  /** Bytes, when the picker knows. */
  readonly size?: number | null;
}

const EXTENSION_TYPES: Readonly<Record<string, AllowedAudioType>> = {
  m4a: 'audio/x-m4a',
  mp4: 'audio/mp4',
  mp3: 'audio/mpeg',
  aac: 'audio/aac',
};

/** Other names pickers give the allowed types (Android in particular). */
const TYPE_ALIASES: Readonly<Record<string, AllowedAudioType>> = {
  'audio/mp3': 'audio/mpeg',
  'audio/x-mp3': 'audio/mpeg',
  'audio/mpeg3': 'audio/mpeg',
  'audio/x-mpeg': 'audio/mpeg',
  'audio/m4a': 'audio/x-m4a',
  'audio/x-aac': 'audio/aac',
  'audio/aacp': 'audio/aac',
};

/** Types a picker gives when it does not know: read the extension instead. */
const GENERIC_TYPES: ReadonlySet<string> = new Set(['', 'application/octet-stream']);

/** How far over 60 s a read length may be and still go (the player's rounding). */
export const VOICE_SAMPLE_DURATION_SLACK_MS = 250;

function isAllowedAudioType(value: string): value is AllowedAudioType {
  return (MEDIA_ALLOWED_AUDIO_TYPES as readonly string[]).includes(value);
}

/** The content type to send, or null when the file is not one the server takes. */
export function voiceSampleContentType(file: PickedAudio): AllowedAudioType | null {
  const mime = (file.mimeType ?? '').trim().toLowerCase();
  if (isAllowedAudioType(mime)) return mime;
  const alias = TYPE_ALIASES[mime];
  if (alias !== undefined) return alias;
  if (!GENERIC_TYPES.has(mime) && !mime.startsWith('audio/')) return null;
  const extension = /\.([a-z0-9]+)$/i.exec(file.name ?? '')?.[1]?.toLowerCase();
  return extension !== undefined ? (EXTENSION_TYPES[extension] ?? null) : null;
}

/** The type and size checks, before the length is read. */
export function checkVoiceSampleFile(
  file: PickedAudio,
): { readonly ok: true; readonly contentType: AllowedAudioType } | { readonly ok: false; readonly problem: VoiceSampleProblem } {
  const contentType = voiceSampleContentType(file);
  if (contentType === null) return { ok: false, problem: 'type' };
  const size = file.size ?? null;
  if (size !== null && size <= 0) return { ok: false, problem: 'empty' };
  if (size !== null && size > MEDIA_MAX_AUDIO_BYTES) return { ok: false, problem: 'size' };
  return { ok: true, contentType };
}

/**
 * The length check. `readMs`: what the player read, or null when it could
 * not (the server checks the length then, and none is sent). Whole
 * milliseconds; up to the slack over 60 s is taken and sent as 60 000.
 */
export function checkVoiceSampleDuration(
  readMs: number | null,
): { readonly ok: true; readonly durationMs: number | null } | { readonly ok: false; readonly problem: 'duration' } {
  if (readMs === null || !Number.isFinite(readMs) || readMs <= 0) return { ok: true, durationMs: null };
  const ms = Math.floor(readMs);
  if (ms > MEDIA_MAX_AUDIO_DURATION_MS + VOICE_SAMPLE_DURATION_SLACK_MS) return { ok: false, problem: 'duration' };
  return { ok: true, durationMs: Math.min(ms, MEDIA_MAX_AUDIO_DURATION_MS) };
}

interface ServerErrorLike {
  readonly code?: unknown;
  readonly params?: Record<string, unknown>;
}

function serverErrorOf(err: unknown): ServerErrorLike | null {
  if (typeof err !== 'object' || err === null) return null;
  if ('code' in err && typeof err.code === 'string') return err as ServerErrorLike;
  // An upload wraps the API error (UploadError.cause).
  const cause = (err as { cause?: unknown }).cause;
  return typeof cause === 'object' && cause !== null && 'code' in cause ? (cause as ServerErrorLike) : null;
}

/** The problem behind a server refusal of the upload, or null for any other failure. */
export function voiceSampleUploadProblem(err: unknown): VoiceSampleProblem | null {
  const server = serverErrorOf(err);
  switch (server?.code) {
    case 'MEDIA_CONTENT_TYPE_UNSUPPORTED':
      return 'type';
    case 'MEDIA_TOO_LARGE':
      return 'size';
    case 'VALIDATION_FAILED': {
      const issues = zodIssuesOf(server.params);
      return issues?.some((issue) => issue.path.includes('durationMs')) ? 'duration' : null;
    }
    default:
      return null;
  }
}
