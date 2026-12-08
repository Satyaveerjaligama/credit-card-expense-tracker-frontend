import { inferCategory } from './billingCycle.js';

const IGNORE_PATTERNS = [
  /\b(otp|one time password|verification code)\b/i,
  /\b(declined|failed|unsuccessful|reversed|cancelled)\b/i,
  /\b(payment received|thank you for your payment|credit card bill|statement is ready|e-statement)\b/i,
  /\b(credited to your|refund|cashback credited)\b/i,
];

const DEBIT_HINT_PATTERNS = [
  /\b(spent|debited|txn|transaction|purchase|charged|paid|used at)\b/i,
];

/**
 * Clean email plain text before regex matching to avoid matching headers, footers, or available limit numbers.
 */
function normalizeEmailText(subject = '', textBody = '') {
  const combined = `${subject}\n${textBody}`
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(^|[\s(])\*+([^*\n]+?)\*+(?=[\s).,;:]|$)/g, '$1$2')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();

  // Strip trailing available-limit / balance clauses so amount extraction doesn't grab available credit
  const withoutLimits = combined.replace(
    /(?:avail(?:able)?|avl)\.?\s*(?:credit\s*)?(?:bal(?:ance)?|limit|lmt)\s*(?:is|:)?\s*(?:INR|Rs\.?|₹|USD|\$)?\s*[\d,]+(?:\.\d{1,2})?/gi,
    ' '
  );

  return { combined, withoutLimits };
}

/**
 * Parse transaction date/time from bank email body, falling back to the email's received timestamp.
 */
function extractTransactionDate(text, fallbackDate) {
  // Match formats like: 06-Dec-26 20:15:30, 05 Dec, 2026 at 12:10:59, 06/12/2026 08:15 PM
  const dmyMonthName = text.match(
    /\b(\d{1,2})[-/\s](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/\s,]+(\d{2,4})(?:[\s,at]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?/i
  );
  if (dmyMonthName) {
    const [, day, mon, rawYear, timePart] = dmyMonthName;
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    const candidate = new Date(`${day} ${mon} ${year}${timePart ? ` ${timePart}` : ''}`);
    if (!Number.isNaN(candidate.getTime())) {
      return candidate;
    }
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmyNumeric = text.match(
    /\b(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})(?:[\s,at]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?/i
  );
  if (dmyNumeric) {
    const [, dd, mm, rawYear, timePart] = dmyNumeric;
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    const isoDate = `${year}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
    const candidate = timePart ? new Date(`${isoDate} ${timePart}`) : new Date(`${isoDate}T12:00:00`);
    if (!Number.isNaN(candidate.getTime())) {
      return candidate;
    }
  }

  // Match YYYY-MM-DD
  const ymd = text.match(
    /\b(\d{4})-(\d{2})-(\d{2})(?:[\sT,at]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?/i
  );
  if (ymd) {
    const [, yyyy, mm, dd, timePart] = ymd;
    const candidate = timePart
      ? new Date(`${yyyy}-${mm}-${dd} ${timePart}`)
      : new Date(`${yyyy}-${mm}-${dd}T12:00:00`);
    if (!Number.isNaN(candidate.getTime())) {
      return candidate;
    }
  }

  if (fallbackDate) {
    const parsedFallback = new Date(fallbackDate);
    if (!Number.isNaN(parsedFallback.getTime())) {
      return parsedFallback;
    }
  }

  return new Date();
}

const MERCHANT_STOP_BEFORE =
  '(?=\\s+(?:on|dated|date|ref|utr|avl|avail|available|for\\s+any|if\\s+not|not\\s+you|via|from|ending|card)\\b|[.,;\\n]|$)';

const INVALID_MERCHANT_PREFIX =
  /^(?:\d{1,2}:\d{2}|(?:inr|rs\.?|usd)\b|\$|₹|\d+(?:[.,]\d+)?$|inform|notify|advise|confirm|alert|remind|update|request|avail|availing|know|view|check|click|report|block|call|contact|learn|your|the|this|that|you|our|us|any|card|credit\s+card|debit\s+card|account|bank)\b/i;

export function cleanMerchantCandidate(raw) {
  if (!raw) return '';
  return raw
    .replace(/^[\s*"'`_:-]+|[\s*"'`_:-]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function isValidMerchantCandidate(candidate) {
  if (!candidate || candidate.length < 2) return false;
  if (!/[A-Za-z]{2,}/.test(candidate)) return false;
  if (INVALID_MERCHANT_PREFIX.test(candidate)) return false;
  if (/^(card|credit card|your card|account|merchant|payee|unknown)$/i.test(candidate)) {
    return false;
  }
  return true;
}

/**
 * Extract merchant / payee name from normalized bank alert text using prioritized patterns.
 */
export function extractMerchant(text = '') {
  const patterns = [
    new RegExp(
      `\\b(?:merchant(?:\\s+name)?|payee|beneficiary|vendor)\\s*[:\\-]\\s*([^\\n.,;]{2,60}?)${MERCHANT_STOP_BEFORE}`,
      'gi'
    ),
    new RegExp(
      `\\b(?:towards|info\\s*[:\\-]?|vpa\\s*[:\\-]?)\\s+\\*?([A-Za-z0-9][A-Za-z0-9\\s&'.*/_-]{1,50}?)${MERCHANT_STOP_BEFORE}`,
      'gi'
    ),
    new RegExp(
      `\\b(?:spent|used|charged|purchase|purchased|transaction|txn|debited|paid)\\s+(?:at|to)\\s+\\*?([A-Za-z0-9][A-Za-z0-9\\s&'.*/_-]{1,50}?)${MERCHANT_STOP_BEFORE}`,
      'gi'
    ),
    new RegExp(
      `\\b(?:at|to)\\s+\\*?([A-Za-z0-9][A-Za-z0-9\\s&'.*/_-]{1,50}?)${MERCHANT_STOP_BEFORE}`,
      'gi'
    ),
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const candidate = cleanMerchantCandidate(match[1]);
      if (isValidMerchantCandidate(candidate)) {
        return candidate.slice(0, 100);
      }
    }
  }

  return 'Card Payment';
}

/**
 * Parse a bank credit card transaction alert email into structured transaction fields.
 */
export function parseBankEmail({ subject = '', textBody = '', emailDate = null }) {
  const { combined, withoutLimits } = normalizeEmailText(subject, textBody);

  if (!combined) {
    return { skipped: true, reason: 'Empty email content' };
  }

  if (IGNORE_PATTERNS.some((pattern) => pattern.test(combined))) {
    return { skipped: true, reason: 'Non-debit alert (OTP, statement, refund, or failed txn)' };
  }

  if (!DEBIT_HINT_PATTERNS.some((pattern) => pattern.test(combined))) {
    return { skipped: true, reason: 'No card spend indicator found' };
  }

  // 1. Extract Amount (prioritize spent/debited/transaction amount clauses)
  let amount = null;
  const spentAmountMatch = withoutLimits.match(
    /(?:spent|debited|txn|transaction|purchase|charged|paid)(?:\s+(?:of|for|amount))?\s*(?:INR|Rs\.?|₹|USD|\$)\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  const genericCurrencyMatch = withoutLimits.match(
    /(?:INR|Rs\.?|₹|USD|\$)\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  const matchedAmount = spentAmountMatch?.[1] || genericCurrencyMatch?.[1];

  if (matchedAmount) {
    const numeric = parseFloat(matchedAmount.replace(/,/g, ''));
    if (!Number.isNaN(numeric) && numeric >= 0.01) {
      amount = numeric;
    }
  }

  if (!amount) {
    return { skipped: true, reason: 'Could not extract transaction amount' };
  }

  // 2. Extract Card Last 4 Digits
  let cardLast4 = null;
  const cardMatch = combined.match(
    /(?:card\s*(?:no\.?|number)?\s*(?:ending(?:\s+with)?|xx+|\*+)?|ending(?:\s+with)?|xx|\*{2,4})\s*[-:]?\s*(\d{4})\b/i
  );
  if (cardMatch?.[1]) {
    cardLast4 = cardMatch[1];
  }

  // 3. Extract Merchant / Payee
  const merchant = extractMerchant(withoutLimits);

  // 4. Extract Date/Time & Category
  const date = extractTransactionDate(withoutLimits, emailDate);
  const category = inferCategory(merchant);

  return {
    skipped: false,
    amount,
    merchant,
    cardLast4,
    date,
    category,
    subject: String(subject).trim().slice(0, 120),
  };
}
