const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MAX_CYCLE_FILTER_OPTIONS = 60;
const MIN_CYCLE_FILTER_OPTIONS = 12;

/**
 * Format a Date as YYYY-MM-DD using local calendar fields.
 *
 * @param {Date} date
 * @returns {string}
 */
export function formatCycleDateKey(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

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
 * @param {number} [maxCount] - Upper bound on generated cycles
 * @returns {Array<{ cycleStart: Date, cycleEnd: Date, isCurrent: boolean }>}
 */
export function getRecentBillingCycles(
  billingCycleDay = 1,
  count = 6,
  referenceDate = new Date(),
  maxCount = 24
) {
  const day = Math.min(28, Math.max(1, parseInt(billingCycleDay, 10) || 1));
  const totalCycles = Math.min(maxCount, Math.max(1, parseInt(count, 10) || 6));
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
 * Build short and full labels for a billing cycle.
 *
 * @param {Date} cycleStart
 * @param {Date} cycleEnd
 * @param {number} billingCycleDay
 * @returns {{ label: string, fullLabel: string }}
 */
export function buildCycleLabels(cycleStart, cycleEnd, billingCycleDay = 1) {
  const day = Math.min(28, Math.max(1, parseInt(billingCycleDay, 10) || 1));
  const startMon = MONTH_NAMES[cycleStart.getMonth()];
  const endMon = MONTH_NAMES[cycleEnd.getMonth()];
  const startYr = cycleStart.getFullYear();
  const endYr = cycleEnd.getFullYear();

  if (day === 1) {
    return {
      label: `${startMon} ${String(startYr).slice(-2)}`,
      fullLabel: `${startMon} ${startYr}`,
    };
  }

  const startDay = String(cycleStart.getDate()).padStart(2, '0');
  const endDay = String(cycleEnd.getDate()).padStart(2, '0');

  const label = `${startMon}–${endMon}`;
  const fullLabel =
    startYr === endYr
      ? `${startDay} ${startMon} – ${endDay} ${endMon} ${endYr}`
      : `${startDay} ${startMon} ${startYr} – ${endDay} ${endMon} ${endYr}`;

  return { label, fullLabel };
}

/**
 * Format a cycleKey ("YYYY-MM-DD_YYYY-MM-DD") into a human-readable label.
 *
 * @param {string} cycleKey
 * @param {number} [billingCycleDay]
 * @returns {string}
 */
export function formatCycleKeyLabel(cycleKey, billingCycleDay = 1) {
  if (!cycleKey || cycleKey === 'All') return 'All Cycles';
  const parts = String(cycleKey).split('_');
  if (parts.length !== 2) return cycleKey;

  const [startStr, endStr] = parts;
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return cycleKey;

  const cycleStart = new Date(sy, sm - 1, sd);
  const cycleEnd = new Date(ey, em - 1, ed);
  return buildCycleLabels(cycleStart, cycleEnd, billingCycleDay).fullLabel;
}

/**
 * Build dropdown options for the dashboard cycle filter (All Cycles + newest to oldest).
 *
 * @param {number} [billingCycleDay]
 * @param {string|Date|null} [earliestTransactionDate]
 * @param {Date} [referenceDate]
 * @returns {Array<{ value: string, label: string, badge?: string }>}
 */
export function getBillingCycleFilterOptions(
  billingCycleDay = 1,
  earliestTransactionDate = null,
  referenceDate = new Date()
) {
  const day = Math.min(28, Math.max(1, parseInt(billingCycleDay, 10) || 1));
  let cycleCount = MIN_CYCLE_FILTER_OPTIONS;

  if (earliestTransactionDate) {
    const parsedEarliest = new Date(earliestTransactionDate);
    if (!Number.isNaN(parsedEarliest.getTime())) {
      const { cycleStart: currentStart } = getBillingCycleRange(day, referenceDate);
      const { cycleStart: earliestStart } = getBillingCycleRange(day, parsedEarliest);
      const monthsDiff =
        (currentStart.getFullYear() - earliestStart.getFullYear()) * 12 +
        (currentStart.getMonth() - earliestStart.getMonth());
      if (monthsDiff >= 0) {
        cycleCount = Math.min(
          MAX_CYCLE_FILTER_OPTIONS,
          Math.max(MIN_CYCLE_FILTER_OPTIONS, monthsDiff + 1)
        );
      }
    }
  }

  const cycles = getRecentBillingCycles(day, cycleCount, referenceDate, MAX_CYCLE_FILTER_OPTIONS);
  const options = [{ value: 'All', label: 'All Cycles' }];

  for (let i = cycles.length - 1; i >= 0; i--) {
    const cycle = cycles[i];
    const cycleKey = `${formatCycleDateKey(cycle.cycleStart)}_${formatCycleDateKey(cycle.cycleEnd)}`;
    const { fullLabel } = buildCycleLabels(cycle.cycleStart, cycle.cycleEnd, day);
    options.push({
      value: cycleKey,
      label: fullLabel,
      ...(cycle.isCurrent ? { badge: 'Current' } : {}),
    });
  }

  return options;
}

/**
 * Format a monthKey ("YYYY-MM") into a human-readable label (e.g. "December 2026").
 *
 * @param {string} monthKey
 * @returns {string}
 */
export function formatMonthKeyLabel(monthKey) {
  if (!monthKey || monthKey === 'All') return 'All Months';
  const parts = String(monthKey).split('-');
  if (parts.length !== 2) return monthKey;

  const year = Number(parts[0]);
  const monthNum = Number(parts[1]);
  if (!year || !monthNum || !FULL_MONTH_NAMES[monthNum - 1]) return monthKey;

  return `${FULL_MONTH_NAMES[monthNum - 1]} ${year}`;
}

/**
 * Build dropdown options for the dashboard month filter (All Months + newest to oldest).
 *
 * @param {string|Date|null} [earliestTransactionDate]
 * @param {Date} [referenceDate]
 * @returns {Array<{ value: string, label: string, badge?: string }>}
 */
export function getMonthFilterOptions(
  earliestTransactionDate = null,
  referenceDate = new Date()
) {
  const now = new Date(referenceDate);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  let monthCount = MIN_CYCLE_FILTER_OPTIONS;

  if (earliestTransactionDate) {
    const parsedEarliest = new Date(earliestTransactionDate);
    if (!Number.isNaN(parsedEarliest.getTime())) {
      const monthsDiff =
        (currentYear - parsedEarliest.getFullYear()) * 12 +
        (currentMonth - parsedEarliest.getMonth());
      if (monthsDiff >= 0) {
        monthCount = Math.min(
          MAX_CYCLE_FILTER_OPTIONS,
          Math.max(MIN_CYCLE_FILTER_OPTIONS, monthsDiff + 1)
        );
      }
    }
  }

  const options = [{ value: 'All', label: 'All Months' }];
  for (let i = 0; i < monthCount; i++) {
    const d = new Date(currentYear, currentMonth - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const monthKey = `${yyyy}-${mm}`;
    options.push({
      value: monthKey,
      label: `${FULL_MONTH_NAMES[d.getMonth()]} ${yyyy}`,
      ...(i === 0 ? { badge: 'Current' } : {}),
    });
  }

  return options;
}
