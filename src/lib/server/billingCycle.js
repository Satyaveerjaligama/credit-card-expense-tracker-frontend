export {
  formatCycleDateKey,
  getBillingCycleRange,
  getBillingCycleScheduleLabel,
  getRecentBillingCycles,
  buildCycleLabels,
} from '../billingCycles.js';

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
