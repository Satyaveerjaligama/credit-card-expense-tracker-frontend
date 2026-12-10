import mongoose from 'mongoose';

export const ALLOWED_CATEGORIES = [
  'Dining',
  'Shopping',
  'Groceries',
  'Utilities',
  'Travel',
  'Entertainment',
  'Healthcare',
  'Education',
  'Subscriptions',
  'Fuel',
  'Other',
];

export const ALLOWED_CURRENCIES = ['₹', '$', '€', '£', 'AED'];

export const ALLOWED_PAYMENT_METHODS = [
  'Credit Card',
  'Debit Card',
  'UPI',
  'Netbanking',
  'Cash',
  'Other',
];

export const ALLOWED_TRANSACTION_SOURCES = ['manual', 'sms_sync', 'statement_import'];

export const ALLOWED_TRANSACTION_FILTER_SOURCES = ['manual', 'sms_sync', 'email_sync'];

export const ALLOWED_TRANSACTION_SORTS = [
  '-date',
  'date',
  '-amount',
  'amount',
  '-createdAt',
  'createdAt',
];

export const EMAIL_REGEX = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,63}$/;
export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_TRANSACTION_AMOUNT = 100_000_000;
export const MAX_LIMIT_VALUE = 1_000_000_000;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_NOTES_LENGTH = 1000;
export const MAX_MERCHANT_LENGTH = 100;
export const MAX_SEARCH_LENGTH = 100;
export const MAX_SMS_LENGTH = 2000;
export const MAX_BULK_IMPORT_ITEMS = 200;
export const MAX_BULK_DELETE_ITEMS = 100;
export const MAX_EMAIL_WEBHOOK_ITEMS = 100;

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isFiniteNumber(value) {
  return (
    value !== '' &&
    value !== null &&
    value !== undefined &&
    typeof value !== 'boolean' &&
    typeof value !== 'object' &&
    Number.isFinite(Number(value))
  );
}

export function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export function isValidDateInput(value) {
  if (value === undefined || value === null || value === '') return false;
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return false;
  const year = new Date(timestamp).getUTCFullYear();
  return year >= 2000 && year <= 2100;
}

/**
 * Parse a YYYY-MM-DD (or valid ISO date) filter string into a UTC Date boundary.
 * Rejects impossible calendar dates like 2026-02-31.
 */
export function parseDateFilterBoundary(value, boundary = 'start', tzOffsetMinutes = 0) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (DATE_ONLY_REGEX.test(trimmed)) {
    const [year, month, day] = trimmed.split('-').map(Number);
    if (year < 2000 || year > 2100) return null;

    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() !== month - 1 ||
      probe.getUTCDate() !== day
    ) {
      return null;
    }

    const baseUtc =
      boundary === 'end'
        ? Date.UTC(year, month - 1, day, 23, 59, 59, 999)
        : Date.UTC(year, month - 1, day, 0, 0, 0, 0);

    return new Date(baseUtc + tzOffsetMinutes * 60_000);
  }

  if (!isValidDateInput(trimmed)) return null;
  return new Date(trimmed);
}

export function isValidAppsScriptUrl(value) {
  if (typeof value !== 'string' || value.length > 512) return false;
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/') &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}
