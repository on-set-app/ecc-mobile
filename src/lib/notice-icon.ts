import { NotificationTypes } from '../shared/enums';

// =============================================================================
// Notice icon — the symbol in a notification row's icon box, by what the
// notice is about: offers, bookings and shoots a calendar; applicants and
// invitations people; messages a bubble; checks and decisions a seal;
// moderation a warning, hidden content a struck eye and restored content an
// eye; reviews a star. A type this build does not know gets the bell, so a
// notice added on the server later still has an icon.
// =============================================================================

/** SF Symbol names, each mapped for Android in components/ui/icon-symbol.tsx. */
export type NoticeIcon =
  | 'calendar'
  | 'person.2'
  | 'film'
  | 'bubble.left'
  | 'checkmark.seal.fill'
  | 'exclamationmark.triangle'
  | 'eye.slash'
  | 'eye'
  | 'star'
  | 'sparkles'
  | 'bell';

const ICONS: Record<string, NoticeIcon> = {
  [NotificationTypes.BookingIssued]: 'calendar',
  [NotificationTypes.BookingAccepted]: 'calendar',
  [NotificationTypes.BookingDeclined]: 'calendar',
  [NotificationTypes.BookingCancelled]: 'calendar',
  [NotificationTypes.BookingCompleted]: 'calendar',
  [NotificationTypes.ProducerBookingCancelled]: 'calendar',
  [NotificationTypes.ShootReminder]: 'calendar',
  [NotificationTypes.ShootToday]: 'calendar',
  [NotificationTypes.TalentUnavailable]: 'calendar',
  [NotificationTypes.ApplicationShortlisted]: 'person.2',
  [NotificationTypes.ApplicationRejected]: 'person.2',
  [NotificationTypes.ApplicationWithdrawn]: 'person.2',
  [NotificationTypes.InviteReceived]: 'person.2',
  [NotificationTypes.ClientPicksReceived]: 'person.2',
  // UX phase B6: a project team invitation, and someone joining the team.
  PROJECT_TEAM_INVITE: 'person.2',
  PROJECT_TEAM_JOINED: 'person.2',
  [NotificationTypes.RoleMatched]: 'film',
  [NotificationTypes.SavedRoleDeadline]: 'film',
  [NotificationTypes.SavedSearchMatch]: 'film',
  [NotificationTypes.MessageReceived]: 'bubble.left',
  [NotificationTypes.VerificationApproved]: 'checkmark.seal.fill',
  [NotificationTypes.VerificationRejected]: 'checkmark.seal.fill',
  [NotificationTypes.ProducerVerificationExpiring]: 'checkmark.seal.fill',
  [NotificationTypes.ProducerVerificationExpired]: 'checkmark.seal.fill',
  [NotificationTypes.ProjectApproved]: 'checkmark.seal.fill',
  [NotificationTypes.ProjectRejected]: 'checkmark.seal.fill',
  [NotificationTypes.ModerationWarning]: 'exclamationmark.triangle',
  [NotificationTypes.ContentHidden]: 'eye.slash',
  [NotificationTypes.ContentRestored]: 'eye',
  [NotificationTypes.ReportResolved]: 'checkmark.seal.fill',
  [NotificationTypes.ReviewReceived]: 'star',
  [NotificationTypes.RatingReminder]: 'star',
  [NotificationTypes.ReferralSeatEarned]: 'sparkles',
};

export function noticeIcon(type: string): NoticeIcon {
  return ICONS[type] ?? 'bell';
}
