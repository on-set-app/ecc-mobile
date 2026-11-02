import { toAsciiDigits } from '../shared/dto/phone';

const CODE_LENGTH = 6;

/**
 * The code inside whatever was pasted or autofilled: a bare code, the whole
 * email subject, or Arabic-Indic digits from an Arabic mail client. Returns
 * at most six ASCII digits.
 */
export function extractOtpCode(raw: string): string {
  const digits = toAsciiDigits(raw).replace(/\D/g, '');
  const run = /\d{6}/.exec(toAsciiDigits(raw).replace(/\s/g, ''));
  return (run ? run[0] : digits).slice(0, CODE_LENGTH);
}

/** "james@demo.on-set.app" → "ja•••@demo.on-set.app" — enough to recognise. */
export function maskEmail(email: string | undefined): string {
  if (!email) return '';
  const at = email.lastIndexOf('@');
  if (at <= 0) return email;
  const keep = at > 2 ? 2 : 1;
  return `${email.slice(0, keep)}•••${email.slice(at)}`;
}
