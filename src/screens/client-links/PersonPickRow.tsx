import { useTranslation } from 'react-i18next';
import {
  Pressable,
  Switch,
  View,
  type AccessibilityActionEvent,
} from 'react-native';

import { AnimatedIcon, Text, useSelectIconTrigger } from '@/src/design/components';
import { CheckGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, size, space } from '@/src/design/tokens';

import { ArrowGlyph } from './glyphs';
import { isolate } from '@/src/lib/bidi';

// =============================================================================
// Rows of the R-18-new sheet.
//   PersonPickRow — a checkbox row ("1. Sara Mansour", "Shortlisted"). A
//                   checked row (only those have an order) also gets visible
//                   Move up / Move down buttons beside it, and the same moves
//                   as accessibility actions, so VoiceOver and TalkBack users
//                   reorder from the row itself. Drag is not needed.
//   SwitchRow     — a label, an optional hint and the platform switch.
// =============================================================================

const CHECK_SIZE = 22;
const ACTION_MOVE_UP = 'moveUp';
const ACTION_MOVE_DOWN = 'moveDown';
const ACTION_ACTIVATE = 'activate';

interface PersonPickRowProps {
  name: string;
  hint: string;
  checked: boolean;
  /** 1-based place among the checked people; null when unchecked. */
  position: number | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}

export function PersonPickRow({
  name,
  hint,
  checked,
  position,
  canMoveUp,
  canMoveDown,
  disabled = false,
  onToggle,
  onMoveUp,
  onMoveDown,
}: PersonPickRowProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  // Isolated so an Arabic name can't pull the number to the wrong side.
  const title = position !== null ? `${position}. ${isolate(name)}` : name;
  // The circle springs once when a press (or VoiceOver activate) ticks the
  // person (docs/design/motion-guideline.md).
  const selectMotion = useSelectIconTrigger(checked);
  const toggle = () => {
    selectMotion.arm();
    onToggle();
  };

  const a11yActions = [
    { name: ACTION_ACTIVATE },
    ...(checked && canMoveUp ? [{ name: ACTION_MOVE_UP, label: t('clientLinks.new.moveUp') }] : []),
    ...(checked && canMoveDown ? [{ name: ACTION_MOVE_DOWN, label: t('clientLinks.new.moveDown') }] : []),
  ];
  const onA11yAction = (event: AccessibilityActionEvent) => {
    switch (event.nativeEvent.actionName) {
      case ACTION_MOVE_UP:
        if (checked && canMoveUp) onMoveUp();
        break;
      case ACTION_MOVE_DOWN:
        if (checked && canMoveDown) onMoveDown();
        break;
      case ACTION_ACTIVATE:
        toggle();
        break;
    }
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable
        onPress={toggle}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled }}
        accessibilityLabel={`${title}, ${hint}`}
        accessibilityActions={a11yActions}
        onAccessibilityAction={onA11yAction}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: size.row,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          paddingStart: space[4],
          paddingEnd: space[1],
          paddingVertical: space[3],
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
        })}
      >
        <AnimatedIcon
          trigger={selectMotion.trigger}
          style={{
            width: CHECK_SIZE,
            height: CHECK_SIZE,
            borderRadius: radius.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: checked ? theme.text.primary : 'transparent',
            borderWidth: checked ? 0 : 1.5,
            borderColor: theme.borderControl,
          }}
        >
          {checked ? <CheckGlyph size={12} color={theme.bg} /> : null}
        </AnimatedIcon>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="rowTitle" tone={disabled ? 'tertiary' : 'primary'} numberOfLines={2}>
            {title}
          </Text>
          <Text variant="subhead" tone="secondary">
            {hint}
          </Text>
        </View>
      </Pressable>
      {checked ? (
        <View style={{ flexDirection: 'row', paddingEnd: space[1] }}>
          <MoveButton
            direction="up"
            label={t('clientLinks.new.moveUpA11y', { name })}
            disabled={disabled || !canMoveUp}
            onPress={onMoveUp}
          />
          <MoveButton
            direction="down"
            label={t('clientLinks.new.moveDownA11y', { name })}
            disabled={disabled || !canMoveDown}
            onPress={onMoveDown}
          />
        </View>
      ) : null}
    </View>
  );
}

function MoveButton({
  direction,
  label,
  disabled,
  onPress,
}: {
  direction: 'up' | 'down';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        width: MIN_TOUCH_TARGET,
        height: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: MIN_TOUCH_TARGET / 2,
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <ArrowGlyph direction={direction} color={disabled ? theme.text.tertiary : theme.text.secondary} />
    </Pressable>
  );
}

interface SwitchRowProps {
  title: string;
  hint?: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (next: boolean) => void;
}

export function SwitchRow({ title, hint, value, disabled = false, onValueChange }: SwitchRowProps) {
  const theme = useTheme();
  return (
    <View
      style={{
        minHeight: size.row,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
      }}
    >
      <View style={{ flex: 1, gap: 2 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="rowTitle">{title}</Text>
        {hint ? (
          <Text variant="subhead" tone="secondary">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: theme.chip, true: theme.text.primary }}
        thumbColor={theme.surface}
        ios_backgroundColor={theme.chip}
        accessibilityLabel={title}
        accessibilityHint={hint}
      />
    </View>
  );
}
