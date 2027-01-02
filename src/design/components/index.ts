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
export { BookingOfferCard, OFFER_COMPLETE_ANCHOR, type BookingOfferCardProps } from './BookingOfferCard';
export { BottomBar, SCREEN_EDGES_ABOVE_BOTTOM_BAR } from './BottomBar';
export { BookingStatusBadge, type BookingStatusBadgeProps } from './BookingStatusBadge';
export { Button } from './Button';
export { Chip, ChipRow } from './Chip';
export { ComposerCapsule, type ComposerCapsuleProps } from './ComposerCapsule';
export {
  DateField,
  DateRangeField,
  type DateFieldHandle,
  type DateFieldProps,
  type DateRangeFieldProps,
} from './DateField';
export { TimeField, type TimeFieldProps } from './TimeField';
export { GlassGroup, useGlassAllowed } from '@/components/ui/chrome-material';
export { Disclosure, type DisclosureProps } from './Disclosure';
export { DrillInIcon, type DrillInIconProps } from './DrillInIcon';
export { EmptyState, type EmptyStateAction } from './EmptyState';
export { EnterView } from './EnterView';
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
export { FormCard, FormCardInput } from './FormCard';
export { FormSheet, SheetSectionLabel, type FormSheetProps, type FormSheetVerb } from './FormSheet';
export { HeaderTextButton } from './HeaderTextButton';
export { Hero, type HeroProps } from './Hero';
export { Input } from './Input';
export {
  DisclosureChevron,
  IconBox,
  ListGroup,
  ListGroupCell,
  ListRow,
  type ListGroupCellProps,
  type ListRowProps,
} from './ListGroup';
export { DriftView, MotionBackdrop, type MotionBackdropProps } from './MotionBackdrop';
export { MediaPanel } from './MediaPanel';
export { MEDIA_DISC_SIZE, MediaDisc, MediaRoundButton, type MediaRoundButtonProps } from './MediaRoundButton';
export { NativeHeader, type HeaderItem, type HeaderTitleMenu, type NativeHeaderProps } from './NativeHeader';
export { TabRootStack } from './TabRootStack';
export { useNativeHeaderStyle, type NativeHeaderLook } from './native-header-style';
export { NavBarInset, useClearNavBar, useClearNavBarHeight, useScrollUnderNavBar } from './nav-bar-inset';
export {
  KeyboardAvoider,
  KeyboardScrollView,
  type KeyboardScrollViewProps,
  useKeyboardVisible,
  useSheetBottomPadding,
} from './KeyboardAvoider';
export { useNotificationBell } from './NotificationBell';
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
export { usePressFeedback, type PressFeedback } from './Ripple';
export { RoundButton, type ChromeIconState, type RoundButtonProps } from './RoundButton';
/** zIndex and elevation for chrome floating above scroll content (top rows, StatusBarBackdrop). */
export { FLOATING_CHROME_LAYER } from '../../lib/floating-chrome';
export { ScreenShell, useNativeHeaderShown, useShellEdges } from './ScreenShell';
export { Section, type SectionProps } from './Section';
export { SheetHeader, type HeaderAction } from './SheetHeader';
export { SheetPanel } from './SheetPanel';
export { SearchField, type SearchFieldProps } from './SearchField';
export { SendButton } from './SendButton';
export { Segment } from './Segment';
export {
  SkillProficiencyChip,
  SkillProficiencyChipDisplay,
  type SkillProficiencyLevel,
} from './SkillProficiencyChip';
export { StatusBarBackdrop } from './StatusBarBackdrop';
export { QuietFadeIn } from './QuietFadeIn';
export { SuccessMark } from './SuccessMark';
export { Stack } from './Stack';
export { Notice, type NoticeAction } from './Notice';
export { Surface } from './Surface';
export { Tag, type TagProps, type TagSize, type TagTone } from './Tag';
export { Text } from './Text';
export { TICK_BOX_SIZE, TickBox, TickMark, useTickMotion, type TickBoxProps } from './TickBox';
export { ToggleSwitch, type ToggleSwitchProps } from './ToggleSwitch';
export { ActionMenu, menuActionsOf, type ActionMenuProps } from './ActionMenu';
export { Tile, type TileProps } from './Tile';
export { Toast, type ToastAction, type ToastSeverity } from './Toast';
export {
  ConfirmAnchor,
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
