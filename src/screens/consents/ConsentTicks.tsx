import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { TickBox } from '@/src/design/components';
import { allTicked, consentTickCopyKey, tickedConsents, toggleTick } from '@/src/lib/consent-ticks';
import type { ConsentTickKind } from '@/src/shared/constants/consents';
import type { ConsentItem } from '@/src/shared/dto/consent';

// =============================================================================
// ConsentTicks — the stored ticks an action asks for (contract B5), one
// TickBox each, worded at the version the app sends.
// -----------------------------------------------------------------------------
//   const ticks = useConsentTicks(CONSENT_TICKS_FOR.offer);
//   <ConsentTicks ticks={ticks} disabled={busy} />
//   <Button disabled={!ticks.complete} onPress={() => send({ consents: ticks.consents() })} />
// =============================================================================

export interface ConsentTicksState {
  readonly kinds: readonly ConsentTickKind[];
  readonly ticked: ReadonlySet<ConsentTickKind>;
  /** Every tick the action asks for is ticked: the action may go. */
  readonly complete: boolean;
  readonly toggle: (kind: ConsentTickKind) => void;
  /** Untick all (the sheet closed, or the action went through). */
  readonly reset: () => void;
  /** The `consents` to send; undefined while nothing is ticked. */
  readonly consents: () => ConsentItem[] | undefined;
}

export function useConsentTicks(kinds: readonly ConsentTickKind[]): ConsentTicksState {
  const [ticked, setTicked] = useState<ReadonlySet<ConsentTickKind>>(() => new Set());
  const toggle = useCallback((kind: ConsentTickKind) => setTicked((prev) => toggleTick(prev, kind)), []);
  const reset = useCallback(() => setTicked(new Set()), []);
  return useMemo(
    () => ({
      kinds,
      ticked,
      complete: allTicked(kinds, ticked),
      toggle,
      reset,
      consents: () => tickedConsents(kinds, ticked),
    }),
    [kinds, ticked, toggle, reset],
  );
}

export function ConsentTicks({
  ticks,
  disabled = false,
  style,
}: {
  ticks: ConsentTicksState;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  return (
    <View style={style}>
      {ticks.kinds.map((kind) => (
        <TickBox
          key={kind}
          label={t(consentTickCopyKey(kind))}
          checked={ticks.ticked.has(kind)}
          disabled={disabled}
          onToggle={() => ticks.toggle(kind)}
        />
      ))}
    </View>
  );
}
