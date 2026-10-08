// Mobile numbers are stored in international format (+91XXXXXXXXXX) so the
// same number works for WhatsApp, SMS and display. Indian numbers are the
// default; any number already starting with + is kept as long as it looks real.
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const digits = trimmed.replace(/\D/g, '');
  if (trimmed.startsWith('+')) {
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  // 98765 43210 → +919876543210 (Indian mobile numbers start with 6–9)
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  // 09876543210 or 919876543210
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return `+${digits}`;
  return null;
}
