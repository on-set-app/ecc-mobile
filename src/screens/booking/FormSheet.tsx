import type { ReactNode } from 'react';

import {
  FormSheet as DSFormSheet,
  type FormSheetAction,
  type FormSheetVerb,
} from '@/src/design/components/FormSheet';

// The chat and booking sheets' props, mapped onto the one design-system
// FormSheet (tighter 16 pt gap for their single field + hint).
interface FormSheetProps {
  visible: boolean;
  title: string;
  cancelLabel: string;
  onCancel: () => void;
  verb?: FormSheetVerb;
  action?: FormSheetAction;
  busy?: boolean;
  children: ReactNode;
}

export function FormSheet(props: FormSheetProps) {
  return <DSFormSheet {...props} gap={4} />;
}
