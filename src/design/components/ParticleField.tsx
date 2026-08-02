// =============================================================================
// DEPRECATED — ParticleField (gold-era ambient drift), neutralized for ON-SET.
// -----------------------------------------------------------------------------
// ON-SET has no ambient particle atmosphere. The exported name + props are
// kept so existing hero-form call sites (phone, OTP) keep compiling, but the
// component now renders nothing.
// =============================================================================

interface Props {
  /** @deprecated Ignored — ON-SET renders no particles. */
  count?: number;
}

/**
 * @deprecated ON-SET is flat and calm — this renders `null`. Remove call
 * sites during the screen sweep.
 */
export function ParticleField(_props: Props) {
  return null;
}
