import type { ShotType } from '../shared/enums';

// =============================================================================
// The talent setup's portfolio (the design's talentMedia): four photo slots
// and the introduction video. Each slot is one labelled shot type of the
// media API, so a photo added here lands in the same place on the profile:
//
//   Natural headshot (main)  HEADSHOT, the profile's main photo (isPrimary)
//   Full-body photo          FULL_BODY
//   Alternate headshot       THREE_QUARTER, the second headshot angle
//   Lifestyle / smile        NATURAL, the Commercial tab's natural photos
//
// HEADSHOT, FULL_BODY and THREE_QUARTER hold one photo each, so adding
// again replaces it; NATURAL holds several (SHOT_TYPE_LIMITS).
// =============================================================================

export interface PortfolioSlot {
  readonly shotType: Extract<ShotType, 'HEADSHOT' | 'FULL_BODY' | 'THREE_QUARTER' | 'NATURAL'>;
  /** Copy key of the row's title. */
  readonly titleKey: string;
  /** Sent as isPrimary: the photo producers see first. */
  readonly primary: boolean;
}

export const PORTFOLIO_SLOTS: readonly PortfolioSlot[] = [
  { shotType: 'HEADSHOT', titleKey: 'setup.portfolio.slots.headshot', primary: true },
  { shotType: 'FULL_BODY', titleKey: 'setup.portfolio.slots.fullBody', primary: false },
  { shotType: 'THREE_QUARTER', titleKey: 'setup.portfolio.slots.alternate', primary: false },
  { shotType: 'NATURAL', titleKey: 'setup.portfolio.slots.lifestyle', primary: false },
];

export type PortfolioShotType = PortfolioSlot['shotType'];

/** The upload request's typed fields for a slot (POST /media/register via uploadImageOptimized). */
export function portfolioUploadFields(slot: PortfolioSlot, capturedAt: string) {
  return { isPrimary: slot.primary, shotType: slot.shotType, capturedAt };
}
