// =============================================================================
// Reads one system accessibility setting without trusting the platform to
// have it. React Native Web has no isReduceTransparencyEnabled or
// isDarkerSystemColorsEnabled, so calling them throws at module load and the
// web build never renders. A missing or throwing reader answers "off", the
// same default the stores keep; where the reader exists (iOS, Android) it is
// called at once, on its own object, so native behaviour is unchanged.
// =============================================================================

type Reader = () => Promise<boolean>;

export function readAccessibilitySetting<K extends string>(
  source: Partial<Record<K, unknown>>,
  key: K,
): Promise<boolean> {
  const read = source[key];
  if (typeof read !== 'function') return Promise.resolve(false);
  try {
    return (read as Reader).call(source);
  } catch {
    return Promise.resolve(false);
  }
}
