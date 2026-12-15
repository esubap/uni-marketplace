// Social-media standard username: 3-30 chars, accepts uppercase, lowercase, digits, underscore, and standard symbols (. @ ! # $ % & * + ~ ^), NO spaces and NO hyphens (-).
export const USERNAME_REGEX = /^[A-Za-z0-9_.@!#$%&*+~^]{3,30}$/;

export function validateUsername(
  raw: string
): { valid: boolean; reason?: 'length' | 'spaces' | 'hyphen' | 'chars' } {
  const value = raw.trim();
  if (/\s/.test(raw)) {
    return { valid: false, reason: 'spaces' };
  }
  if (raw.includes('-')) {
    return { valid: false, reason: 'hyphen' };
  }
  if (value.length < 3 || value.length > 30) {
    return { valid: false, reason: 'length' };
  }
  if (!USERNAME_REGEX.test(value)) {
    return { valid: false, reason: 'chars' };
  }
  return { valid: true };
}
