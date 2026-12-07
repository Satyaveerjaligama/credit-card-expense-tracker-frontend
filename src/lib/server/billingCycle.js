/**
 * Calculate active billing cycle start and end dates based on a user's billingCycleDay.
 * Credit card cycles often run e.g. from the 15th of one month to the 14th of next month.
 *
 * @param {number} billingCycleDay - Day of the month billing cycle starts (1-28)
 * @param {Date} [referenceDate] - Optional date to calculate cycle for (defaults to now)
 * @returns {{ cycleStart: Date, cycleEnd: Date }}
 */
export function getBillingCycleRange(billingCycleDay = 1, referenceDate = new Date()) {
  const day = Math.min(28, Math.max(1, parseInt(billingCycleDay, 10) || 1));
  const now = new Date(referenceDate);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const currentDate = now.getDate();

  let cycleStart;
  let cycleEnd;

  if (currentDate >= day) {
    cycleStart = new Date(currentYear, currentMonth, day, 0, 0, 0, 0);
    cycleEnd = new Date(currentYear, currentMonth + 1, day - 1, 23, 59, 59, 999);
  } else {
    cycleStart = new Date(currentYear, currentMonth - 1, day, 0, 0, 0, 0);
    cycleEnd = new Date(currentYear, currentMonth, day - 1, 23, 59, 59, 999);
  }

  return { cycleStart, cycleEnd };
}

function formatOrdinal(n) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Returns a human-readable cycle schedule label, e.g. "16th – 15th" or "1st – End of month".
 *
 * @param {number} billingCycleDay
 * @returns {string}
 */
export function getBillingCycleScheduleLabel(billingCycleDay = 1) {
  const day = Math.min(28, Math.max(1, parseInt(billingCycleDay, 10) || 1));
  if (day === 1) {
    return '1st – End of month';
  }
  return `${formatOrdinal(day)} – ${formatOrdinal(day - 1)}`;
}

/**
 * Generate the last `count` billing cycles (oldest to newest) anchored on `billingCycleDay`.
 *
 * @param {number} billingCycleDay - Day of month billing cycle starts (1-28)
 * @param {number} count - Number of billing cycles to generate
 * @param {Date} [referenceDate] - Reference date (defaults to now)
 * @returns {Array<{ cycleStart: Date, cycleEnd: Date, isCurrent: boolean }>}
 */
export function getRecentBillingCycles(billingCycleDay = 1, count = 6, referenceDate = new Date()) {
  const day = Math.min(28, Math.max(1, parseInt(billingCycleDay, 10) || 1));
  const totalCycles = Math.min(24, Math.max(1, parseInt(count, 10) || 6));
  const { cycleStart: currentStart } = getBillingCycleRange(day, referenceDate);

  const baseYear = currentStart.getFullYear();
  const baseMonth = currentStart.getMonth();

  const cycles = [];
  for (let i = totalCycles - 1; i >= 0; i--) {
    const cycleStart = new Date(baseYear, baseMonth - i, day, 0, 0, 0, 0);
    const cycleEnd = new Date(
      cycleStart.getFullYear(),
      cycleStart.getMonth() + 1,
      day - 1,
      23,
      59,
      59,
      999
    );
    cycles.push({
      cycleStart,
      cycleEnd,
      isCurrent: i === 0,
    });
  }

  return cycles;
}

/**
 * Category heuristic helper for auto-categorization
 */
export function inferCategory(merchantName = '') {
  const m = merchantName.toLowerCase();
  if (/swiggy|zomato|starbucks|mcdonald|kfc|cafe|restaurant|burger|pizza|diner|food/i.test(m)) {
    return 'Dining';
  }
  if (/amazon|flipkart|myntra|zara|h&m|clothing|store|retail|mall/i.test(m)) {
    return 'Shopping';
  }
  if (/blinkit|zepto|instamart|bigbasket|supermarket|grocery|mart|spencer|nature basket/i.test(m)) {
    return 'Groceries';
  }
  if (/uber|ola|rapido|indigo|air india|irctc|makemytrip|cleartrip|flight|train|metro/i.test(m)) {
    return 'Travel';
  }
  if (/netflix|spotify|prime|hotstar|disney|apple|youtube|hulu|playstation|steam/i.test(m)) {
    return 'Subscriptions';
  }
  if (/petrol|diesel|fuel|shell|hpcl|bpcl|iocl/i.test(m)) {
    return 'Fuel';
  }
  if (/cinema|pvr|inox|movie|theatre|ticket|concert/i.test(m)) {
    return 'Entertainment';
  }
  if (/electricity|water|gas|broadband|wifi|jio|airtel|vi|bescom|tneb/i.test(m)) {
    return 'Utilities';
  }
  if (/pharmacy|hospital|apollo|clinic|medplus|doctor|health/i.test(m)) {
    return 'Healthcare';
  }
  if (/udemy|coursera|school|college|tuition|book|university/i.test(m)) {
    return 'Education';
  }
  return 'Other';
}
