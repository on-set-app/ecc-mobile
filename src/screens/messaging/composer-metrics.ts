import { space } from '@/src/design/tokens';

// =============================================================================
// Chat composer metrics, shared by the composer (app/threads/[id].tsx) and
// the reply chips above it (ChatQuickBar), so the chips' gap is computed from
// the composer's real geometry, not a copy of it.
// -----------------------------------------------------------------------------
// The design's composer is one pill: a 44 pt text line and the 44 pt gold
// send disc inside it, 5 pt in from its edge, and the reply being quoted (if
// any) above the text in the same pill.
// =============================================================================

/** The text line's one-line height, and the send disc's. */
export const COMPOSER_MIN_HEIGHT = 44;

/** Padding inside the pill, all round. */
export const COMPOSER_PADDING = 5;

/** The pill's distance from the screen's sides. */
export const COMPOSER_SIDE_INSET = space[3];

/** The pill's corner: a capsule while it holds one line. */
export const COMPOSER_RADIUS = (COMPOSER_MIN_HEIGHT + 2 * COMPOSER_PADDING) / 2;
