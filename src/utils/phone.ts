const FAKE_TAILS = new Set([
  '01234567',
  '12345678',
  '23456789',
  '87654321',
  '98765432',
  '01010101',
  '10101010',
]);

/**
 * Normalizes valid Ethiopian phone formats (+2519..., 2519..., 09..., +2517..., 2517..., 07...)
 * into standard 10-digit local format (09xxxxxxxx or 07xxxxxxxx).
 */
export function normalizeEthiopianPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+251')) {
    return `0${cleaned.slice(4)}`;
  }
  if (cleaned.startsWith('251') && cleaned.length === 12) {
    return `0${cleaned.slice(3)}`;
  }
  return cleaned;
}

/**
 * Extracts the 9 subscriber digits (starting with 9 or 7) for UI inputs with a fixed +251 prefix.
 * Handles pasted formats like "+251912345678", "251912345678", or "0912345678".
 */
export function extractEthiopianSubscriberDigits(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('251')) {
    digits = digits.slice(3);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 9);
}

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string;
  carrier?: 'Ethio Telecom' | 'Safaricom';
  reason?: 'empty' | 'format' | 'fake';
}

/**
 * Validates Ethiopian mobile numbers:
 * - Ethio Telecom: 09xxxxxxxx (10 digits) or +2519xxxxxxxx
 * - Safaricom Ethiopia: 07xxxxxxxx (10 digits) or +2517xxxxxxxx
 * - Rejects incomplete lengths and obvious dummy/repeated digit patterns.
 */
export function validateEthiopianPhone(raw: string): PhoneValidationResult {
  const normalized = normalizeEthiopianPhone(raw);
  if (!normalized) {
    return { valid: false, normalized, reason: 'empty' };
  }

  if (!/^0[79]\d{8}$/.test(normalized)) {
    return { valid: false, normalized, reason: 'format' };
  }

  const afterZero = normalized.slice(1);
  const tail = normalized.slice(2);
  if (/^(\d)\1{8}$/.test(afterZero) || /^(\d)\1{7}$/.test(tail) || FAKE_TAILS.has(tail)) {
    return { valid: false, normalized, reason: 'fake' };
  }

  return {
    valid: true,
    normalized,
    carrier: normalized.startsWith('07') ? 'Safaricom' : 'Ethio Telecom',
  };
}
