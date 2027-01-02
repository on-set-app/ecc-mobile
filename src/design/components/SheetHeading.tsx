import { Text } from './Text';

// =============================================================================
// SheetHeading — the one section heading inside a sheet (DESIGN.md, Sheets):
// "Talent type", "Pay", "Reason" — the row title's 15 bold in ink, a header
// for screen readers. Every sheet names its groups with it, so they all read
// the same.
// =============================================================================

export function SheetHeading({ label }: { label: string }) {
  return (
    <Text variant="rowTitle" accessibilityRole="header">
      {label}
    </Text>
  );
}
