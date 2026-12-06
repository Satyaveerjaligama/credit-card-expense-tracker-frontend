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
