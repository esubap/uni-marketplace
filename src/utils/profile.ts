export function hasMeaningfulBio(bio?: string | null): boolean {
  const cleaned = bio?.trim();
  if (!cleaned) return false;
  return !/^(no|none|n\/a|null|nil|-+|\.+)$/i.test(cleaned);
}
