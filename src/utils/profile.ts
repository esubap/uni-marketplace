export const SUPER_ADMIN_EMAIL = 'sesuba21@gmail.com';

export function isSuperAdminEmail(email?: string | null): boolean {
  return email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function hasMeaningfulBio(bio?: string | null): boolean {
  const cleaned = bio?.trim();
  if (!cleaned) return false;
  return !/^(no|none|n\/a|null|nil|-+|\.+)$/i.test(cleaned);
}
