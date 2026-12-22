import { z } from 'zod';
import { MediaKindValues, ShotTypeValues, type ShotType } from '../enums';

// Mirrors ecc-backend/src/shared/dto/media.ts. Keep in sync manually when
// backend tightens limits — the values here drive client-side validation
// and the wire-format DTOs we send/receive.

// Gallery cap counts every active IMAGE and VIDEO asset. The voice sample
// (AUDIO, UX phase B3b) is never in the gallery and the cap does not apply.
export const MEDIA_MAX_GALLERY_ASSETS_PER_TALENT = 15;
export const MEDIA_MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MEDIA_MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
export const MEDIA_MAX_VIDEO_DURATION_MS = 60_000;

export const MEDIA_ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MEDIA_ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/quicktime'] as const;

// UX phase B3b: the voice sample. One live sample per talent; a new one
// replaces it. Another content type is 415 MEDIA_CONTENT_TYPE_UNSUPPORTED,
// a bigger file 413 MEDIA_TOO_LARGE.
export const MEDIA_ALLOWED_AUDIO_TYPES = ['audio/mp4', 'audio/x-m4a', 'audio/mpeg', 'audio/aac'] as const;
export const MEDIA_MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
export const MEDIA_MAX_AUDIO_DURATION_MS = 60_000;

// Video poster thumbnails: client-generated JPEG uploaded alongside the
// video. Never becomes a MediaAsset row (doesn't count toward the gallery
// cap); its key lives under the `thumb/` segment and is referenced via
// RegisterMediaInput.thumbKey.
export const MEDIA_THUMB_KEY_SEGMENT = 'thumb';
export const MEDIA_MAX_THUMB_BYTES = 1 * 1024 * 1024; // 1 MB

// Typed comp-card slots. HEADSHOT, FULL_BODY, PROFILE and THREE_QUARTER are
// one-per-slot: registering a new IMAGE with one of them supersedes
// (soft-deletes) the previous active asset of the same slot, so a
// replacement is net-zero against the gallery cap. Since the talent profile
// phase DIGITALS holds several photos (SHOT_TYPE_LIMITS below). OTHER
// (portfolio) stays unlimited within the cap.
export const TYPED_SHOT_TYPES = [
  'HEADSHOT',
  'FULL_BODY',
  'PROFILE',
  'THREE_QUARTER',
  'DIGITALS',
] as const;
export type TypedShotType = (typeof TYPED_SHOT_TYPES)[number];

export function isTypedShotType(value: unknown): value is TypedShotType {
  return (
    typeof value === 'string' && (TYPED_SHOT_TYPES as readonly string[]).includes(value)
  );
}

/**
 * Talent profile phase (contract B1): how many active photos each labelled
 * shot type holds. Past the limit the server answers 409 MEDIA_SLOT_FULL
 * with params {shotType, max}. OTHER is not limited (the gallery cap is).
 */
export const SHOT_TYPE_LIMITS: Readonly<Record<Exclude<ShotType, 'OTHER'>, number>> = {
  HEADSHOT: 1,
  FULL_BODY: 1,
  PROFILE: 1,
  THREE_QUARTER: 1,
  DIGITALS: 4,
  NATURAL: 6,
};

/** The most active photos of this shot type; null when only the gallery cap applies. */
export function shotTypeLimit(shotType: ShotType): number | null {
  return shotType === 'OTHER' ? null : SHOT_TYPE_LIMITS[shotType];
}

export const MediaUploadPurposeValues = ['ASSET', 'THUMBNAIL'] as const;
export type MediaUploadPurpose = (typeof MediaUploadPurposeValues)[number];

export const CreateUploadUrlInput = z
  .object({
    kind: z.enum(MediaKindValues),
    contentType: z.string().trim().min(1).max(120),
    sizeBytes: z.number().int().positive().max(MEDIA_MAX_VIDEO_BYTES),
    purpose: z.enum(MediaUploadPurposeValues).default('ASSET'),
    // Phase 4: the typed comp-card slot this upload is destined for, so the
    // presign can apply the same gallery-cap exemption `register` does —
    // replacing an occupied slot supersedes the old asset, so it is
    // net-zero and must not be refused at the cap (review finding).
    shotType: z.enum(ShotTypeValues).optional(),
    // Delta 2: see RegisterMediaInput.addToSlot. A full slot is refused
    // here already (409 MEDIA_SLOT_FULL), before any bytes move.
    addToSlot: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purpose !== 'THUMBNAIL') return;
    if (data.kind !== 'IMAGE') {
      ctx.addIssue({
        code: 'custom',
        path: ['kind'],
        message: 'thumbnails must be IMAGE kind',
      });
    }
    if (data.sizeBytes > MEDIA_MAX_THUMB_BYTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['sizeBytes'],
        message: `thumbnails are capped at ${MEDIA_MAX_THUMB_BYTES} bytes`,
      });
    }
  });
export type CreateUploadUrlInput = z.infer<typeof CreateUploadUrlInput>;

export const CreateUploadUrlResponse = z.object({
  key: z.string(),
  uploadUrl: z.string().url(),
  // Q1.6 (QA F-17): absent for private upload purposes.
  publicUrl: z.string().url().optional(),
  expiresAt: z.string().datetime(),
  headers: z.record(z.string(), z.string()),
});
export type CreateUploadUrlResponse = z.infer<typeof CreateUploadUrlResponse>;

export const RegisterMediaInput = z
  .object({
    key: z.string().trim().min(1),
    kind: z.enum(MediaKindValues),
    isPrimary: z.boolean().default(false),
    durationMs: z.number().int().positive().max(MEDIA_MAX_VIDEO_DURATION_MS).optional(),
    sizeBytes: z.number().int().positive().optional(),
    mimeType: z.string().trim().min(1).max(120).optional(),
    // For IMAGE/VIDEO assets: key of a previously-uploaded thumbnail
    // (uploaded with purpose THUMBNAIL) — video poster or downsized image
    // for grid/avatar surfaces. Resolved to thumbUrl on register.
    thumbKey: z.string().trim().min(1).optional(),
    // ON-SET Phase 3: wizard photo slots. Optional typed shot + the
    // self-declared capture date (month precision in the UI; stored as a
    // full timestamp; backend rejects future dates). IMAGE-only until
    // Phase 4's typed-gallery pass.
    shotType: z.enum(ShotTypeValues).optional(),
    capturedAt: z.string().datetime().optional(),
    // Talent profile phase (B1): register a VIDEO as the introduction
    // video. Never auto-made the showreel. IMAGE → 400 VALIDATION_FAILED.
    isIntro: z.boolean().optional(),
    // Delta 2: a DIGITALS photo with addToSlot true ADDS (up to 4, then 409
    // MEDIA_SLOT_FULL); without it, it replaces the first digital (the
    // pre-phase behaviour). NATURAL always adds (up to 6). Ignored on other
    // shot types and on videos. To replace one cell: relabel, or delete
    // and add.
    addToSlot: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    // B3b: a voice sample is never the cover and has no poster, shot type,
    // capture date or intro flag.
    if (data.kind === 'AUDIO') {
      for (const key of ['thumbKey', 'shotType', 'capturedAt', 'isIntro'] as const) {
        if (data[key] !== undefined) {
          ctx.addIssue({ code: 'custom', path: [key], message: `${key} does not apply to AUDIO assets` });
        }
      }
      if (data.isPrimary) {
        ctx.addIssue({ code: 'custom', path: ['isPrimary'], message: 'an AUDIO asset is never primary' });
      }
    }
    if (data.kind !== 'VIDEO' && data.isIntro) {
      ctx.addIssue({
        code: 'custom',
        path: ['isIntro'],
        message: 'isIntro only applies to VIDEO assets',
      });
    }
    if (data.kind !== 'IMAGE' && data.shotType) {
      ctx.addIssue({
        code: 'custom',
        path: ['shotType'],
        message: 'shotType only applies to IMAGE assets',
      });
    }
    if (data.kind !== 'IMAGE' && data.capturedAt) {
      ctx.addIssue({
        code: 'custom',
        path: ['capturedAt'],
        message: 'capturedAt only applies to IMAGE assets',
      });
    }
  });
export type RegisterMediaInput = z.infer<typeof RegisterMediaInput>;

// Full-array replace of the caller's gallery order. `ids` must be exactly
// the set of the talent's active asset ids — index in the array becomes the
// asset's position.
export const ReorderMediaInput = z.object({
  ids: z
    .array(z.string().trim().min(1))
    .min(1)
    .max(MEDIA_MAX_GALLERY_ASSETS_PER_TALENT),
});
export type ReorderMediaInput = z.infer<typeof ReorderMediaInput>;

/**
 * PATCH /v1/media/:id (B1): relabel a photo's shot type or capture month.
 * IMAGE and owner only; never deletes a photo. Into a full slot → 409
 * MEDIA_SLOT_FULL; a VIDEO → 400 MEDIA_SHOT_TYPE_INVALID_KIND.
 */
export const RelabelMediaInput = z.object({
  shotType: z.enum(ShotTypeValues).nullable().optional(),
  capturedAt: z.string().datetime().nullable().optional(),
});
export type RelabelMediaInput = z.infer<typeof RelabelMediaInput>;

export const MediaAssetView = z.object({
  id: z.string(),
  kind: z.enum(MediaKindValues),
  url: z.string().url(),
  thumbUrl: z.string().url().nullable(),
  durationMs: z.number().int().nullable(),
  sizeBytes: z.number().int().nullable(),
  mimeType: z.string().nullable(),
  isPrimary: z.boolean(),
  // ON-SET Phase 4: the profile's designated showreel (VIDEO only, at most
  // one active per talent — first registered video auto-designates).
  isShowreel: z.boolean(),
  // Talent profile phase (B1): the introduction video (VIDEO only, at most
  // one active per talent; never also the showreel). Optional: older
  // servers don't send it.
  isIntro: z.boolean().optional(),
  shotType: z.enum(ShotTypeValues).nullable(),
  capturedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type MediaAssetView = z.infer<typeof MediaAssetView>;
