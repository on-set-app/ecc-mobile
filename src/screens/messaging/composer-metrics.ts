import { MIN_TOUCH_TARGET } from '@/src/design/tokens';

// =============================================================================
// Chat composer metrics, shared by the composer (app/threads/[id].tsx) and
// the reply strip that sits on top of it (ChatQuickBar), so the strip's 8 pt
// gap is computed from the composer's real geometry, not a copy of it.
// =============================================================================

/** The text field's one-line height. */
export const COMPOSER_MIN_HEIGHT = 44;

/**
 * The composer row bottom-aligns a 44 pt field against 48 pt buttons and
 * gives the field this much bottom margin, so on one line the field's top
 * sits this far below the row's content top.
 */
export const COMPOSER_FIELD_LIFT = (MIN_TOUCH_TARGET - COMPOSER_MIN_HEIGHT) / 2;
