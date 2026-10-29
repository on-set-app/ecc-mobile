import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { formatEgp, isPaidStatus, payDisplayOf } from '../../lib/pay-display';
import { space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// PayIcon / PayBadge (production round 1) — a role's pay at a glance.
// -----------------------------------------------------------------------------
// The banknote mark sits in the role's meta row beside location and dates.
// Paid draws the note in the accent; anything else (UNPAID, legacy DEFERRED /
// BARTER) draws it muted with a strike, so the two read apart without colour
// too. Stroke-only, 1.8 weight — the same drawing language as
// TapeCameraGlyph.
// =============================================================================

export function PayIcon({
  paid,
  color,
  size = 16,
}: {
  paid: boolean;
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={2.5} y={6} width={19} height={12} rx={2.5} stroke={color} strokeWidth={1.8} />
      <Circle cx={12} cy={12} r={2.6} stroke={color} strokeWidth={1.8} />
      {paid ? null : (
        <Path d="M4 20 20 4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      )}
    </Svg>
  );
}

export interface PayBadgeProps {
  readonly payStatus: string;
  readonly payAmountEgp: number | null;
  readonly lang: 'en' | 'ar';
  /** caption for dense rows (cards), bodySm for the detail hero. */
  readonly size?: 'sm' | 'md';
}

/** The visible label: an amount, or the localised status — never 'PAID'. */
export function usePayLabel(payStatus: string, payAmountEgp: number | null, lang: 'en' | 'ar') {
  const { t } = useTranslation();
  const display = payDisplayOf(payStatus, payAmountEgp);
  const label =
    display.kind === 'amount'
      ? formatEgp(display.amountEgp, lang)
      : t(`projects.role.payStatus.${display.status}`);
  const a11y =
    display.kind === 'amount'
      ? t('roles.pay.a11yAmount', { amount: label })
      : t('roles.pay.a11yStatus', { status: label });
  return { label, a11y };
}

export function PayBadge({ payStatus, payAmountEgp, lang, size = 'sm' }: PayBadgeProps) {
  const theme = useTheme(lang);
  const paid = isPaidStatus(payStatus);
  const { label, a11y } = usePayLabel(payStatus, payAmountEgp, lang);
  return (
    <View
      accessible
      accessibilityLabel={a11y}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}
    >
      <PayIcon
        paid={paid}
        color={paid ? theme.accent : theme.text.tertiary}
        size={size === 'sm' ? 15 : 17}
      />
      <Text
        variant={size === 'sm' ? 'caption' : 'bodySm'}
        weight="600"
        tone={paid ? 'accent' : 'secondary'}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}
