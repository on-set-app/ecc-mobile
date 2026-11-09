import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { formatEgp, payDisplayOf } from '../../lib/pay-display';
import { Text } from './Text';

// =============================================================================
// PayIcon / PayBadge (production round 1) — a role's pay at a glance.
// -----------------------------------------------------------------------------
// ON-SET 2: the fee is plain text in the role's meta line ("EGP 4,000 · 12–16
// Dec"). No icon and no colour: fees are not a status (DESIGN.md noise
// budget, "no green fees"). Unpaid roles say so in words. PayIcon stays
// exported for the few places that still draw the note mark.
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
  /** footnote for dense rows (cards), subhead for the detail hero. */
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
  const { label, a11y } = usePayLabel(payStatus, payAmountEgp, lang);
  return (
    <View accessible accessibilityLabel={a11y} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text variant={size === 'sm' ? 'footnote' : 'subhead'} tone="secondary" tabular numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
