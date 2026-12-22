// Username rules: 3-20 chars, must start with a letter, allows A-Z, a-z, 0-9, and underscore (_), no spaces or other symbols.
export const USERNAME_REGEX = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;

export type UsernameValidationReason = 'spaces' | 'startLetter' | 'length' | 'chars';

export function validateUsername(
  raw: string
): { valid: boolean; reason?: UsernameValidationReason } {
  const value = raw.trim();
  if (/\s/.test(raw)) {
    return { valid: false, reason: 'spaces' };
  }
  if (!/^[A-Za-z0-9_]*$/.test(value)) {
    return { valid: false, reason: 'chars' };
  }
  if (value.length > 0 && !/^[A-Za-z]/.test(value)) {
    return { valid: false, reason: 'startLetter' };
  }
  if (value.length < 3 || value.length > 20) {
    return { valid: false, reason: 'length' };
  }
  if (!USERNAME_REGEX.test(value)) {
    return { valid: false, reason: 'chars' };
  }
  return { valid: true };
}
