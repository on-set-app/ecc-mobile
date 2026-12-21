// =============================================================================
// Pill-shaped primitives — which one to use:
//   Chip                 — interactive selectable (tap toggles it, e.g. filters)
//   Tag                  — static display badge (status, meta); never pressable
//   Segment              — exclusive toggle between a small set of options
//   SkillProficiencyChip — specialized stepper (tap cycles proficiency levels)
// =============================================================================

export { AnimatedIcon, useSelectIconTrigger } from './AnimatedIcon';
export { Avatar, CompletenessAvatar, pickInitials } from './Avatar';
export { AvatarPicker } from './AvatarPicker';
export { BackLink, type BackLinkProps } from './BackLink';
export { BookingOfferCard, type BookingOfferCardProps } from './BookingOfferCard';
export { BottomBar, SCREEN_EDGES_ABOVE_BOTTOM_BAR } from './BottomBar';
export { BookingStatusBadge, type BookingStatusBadgeProps } from './BookingStatusBadge';
export { Button } from './Button';
export { Chip } from './Chip';
export {
  DateField,
  DateRangeField,
  type DateFieldHandle,
  type DateFieldProps,
  type DateRangeFieldProps,
} from './DateField';
export { DrillInIcon, type DrillInIconProps } from './DrillInIcon';
export {
  FloatingActionBar,
  useFloatingActionBarInset,
  type FloatingActionBarInsetProps,
  type FloatingActionBarProps,
  type FloatingActionIconState,
  type FloatingActionPrimary,
  type FloatingActionSecondary,
} from './FloatingActionBar';
export { FieldError, FieldFootnote, FormMessage } from './FormErrors';
export { FormSheet, SheetSectionLabel, type FormSheetProps, type FormSheetVerb } from './FormSheet';
export { HeaderTextButton } from './HeaderTextButton';
export { Input } from './Input';
export { DisclosureChevron, ListGroup, ListRow, type ListRowProps } from './ListGroup';
export { NativeHeader, type HeaderAction } from './NativeHeader';
export {
  KeyboardAvoider,
  useKeyboardVisible,
  useSheetBottomPadding,
} from './KeyboardAvoider';
export { NotificationBell } from './NotificationBell';
export { OptionRow } from './OptionRow';
export {
  OverlayChip,
  OverlayPill,
  type OverlayChipProps,
  type OverlayPillProps,
} from './OverlayChip';
export { ProducerLine, type ProducerLineProps } from './ProducerLine';
export { ProgressBar } from './ProgressBar';
export {
  ProjectTypeGlyph,
  ProjectTypeTile,
  type ProjectTypeTileProps,
} from './ProjectTypeTile';
export { ProjectStatusBadge } from './ProjectStatusBadge';
export { RatingInput } from './RatingInput';
export { RatingStars } from './RatingStars';
export { RoundButton, type ChromeIconState, type RoundButtonProps } from './RoundButton';
/** zIndex and elevation for chrome floating above scroll content (top rows, StatusBarBackdrop). */
export { FLOATING_CHROME_LAYER } from '../../lib/floating-chrome';
export { ScreenShell } from './ScreenShell';
export { SheetHeader } from './SheetHeader';
export { SearchField, type SearchFieldProps } from './SearchField';
export { SendButton } from './SendButton';
export { Segment } from './Segment';
export {
  SkillProficiencyChip,
  SkillProficiencyChipDisplay,
  type SkillProficiencyLevel,
} from './SkillProficiencyChip';
export { StatusBarBackdrop } from './StatusBarBackdrop';
export { Stack } from './Stack';
export { Surface } from './Surface';
export { Tag, type TagProps, type TagSize, type TagTone } from './Tag';
export { Text } from './Text';
export { Toast, type ToastAction, type ToastSeverity } from './Toast';
export {
  ConfirmSheetProvider,
  useConfirmSheet,
  withScreenConfirmSheet,
  type ConfirmSheetAction,
  type ConfirmSheetApi,
  type ConfirmSheetOptions,
} from './ConfirmSheetProvider';
export {
  ToastProvider,
  useToast,
  useToastBottomBar,
  TOAST_ACTION_DURATION_MS,
  type ToastApi,
  type ShowOptions,
} from './ToastProvider';
export { VerifiedMark } from './VerifiedMark';
