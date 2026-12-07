import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import { authenticateRequest, handleApiError } from '@/lib/server/auth';
import {
  getBillingCycleScheduleLabel,
  getRecentBillingCycles,
} from '@/lib/server/billingCycle';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatDateKey(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildCycleLabels(cycleStart, cycleEnd, billingCycleDay) {
  const startMon = MONTH_NAMES[cycleStart.getMonth()];
  const endMon = MONTH_NAMES[cycleEnd.getMonth()];
  const startYr = cycleStart.getFullYear();
  const endYr = cycleEnd.getFullYear();

  if (billingCycleDay === 1) {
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

export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const cyclesCount = Math.min(24, Math.max(1, parseInt(searchParams.get('months') || '6', 10) || 6));
    const billingCycleDay = Math.min(28, Math.max(1, parseInt(user.billingCycleDay, 10) || 1));

    const cycles = getRecentBillingCycles(billingCycleDay, cyclesCount);
    const rangeStart = cycles[0].cycleStart;
    const rangeEnd = cycles[cycles.length - 1].cycleEnd;

    const txns = await Transaction.find({
      user: user._id,
      date: { $gte: rangeStart, $lte: rangeEnd },
    })
      .select('amount date')
      .lean();

    const cycleStats = cycles.map(() => ({
      totalSpent: 0,
      transactionCount: 0,
      maxExpense: 0,
    }));

    for (const txn of txns) {
      const txnTime = new Date(txn.date).getTime();
      for (let i = 0; i < cycles.length; i++) {
        if (
          txnTime >= cycles[i].cycleStart.getTime() &&
          txnTime <= cycles[i].cycleEnd.getTime()
        ) {
          const stat = cycleStats[i];
          const amt = Number(txn.amount) || 0;
          stat.totalSpent += amt;
          stat.transactionCount += 1;
          if (amt > stat.maxExpense) {
            stat.maxExpense = amt;
          }
          break;
        }
      }
    }

    const userPersonalLimit = user.personalLimit;
    const userCardLimit = user.cardLimit;

    const history = cycles.map((cycle, idx) => {
      const stat = cycleStats[idx];
      const total = Math.round(stat.totalSpent * 100) / 100;
      const avg =
        stat.transactionCount > 0 ? Math.round((stat.totalSpent / stat.transactionCount) * 100) / 100 : 0;
      const isOverLimit = total > userPersonalLimit;
      const percentOfLimit =
        userPersonalLimit > 0 ? Math.round((total / userPersonalLimit) * 100) : 0;

      const { label, fullLabel } = buildCycleLabels(
        cycle.cycleStart,
        cycle.cycleEnd,
        billingCycleDay
      );
      const cycleKey = `${formatDateKey(cycle.cycleStart)}_${formatDateKey(cycle.cycleEnd)}`;

      return {
        cycleKey,
        monthKey: cycleKey,
        label,
        fullLabel,
        cycleStart: cycle.cycleStart.toISOString(),
        cycleEnd: cycle.cycleEnd.toISOString(),
        isCurrentCycle: cycle.isCurrent,
        totalSpent: total,
        transactionCount: stat.transactionCount,
        maxExpense: Math.round(stat.maxExpense * 100) / 100,
        avgExpense: avg,
        personalLimit: userPersonalLimit,
        cardLimit: userCardLimit,
        isOverLimit,
        percentOfLimit,
      };
    });

    const totalSpentPeriod = Math.round(history.reduce((sum, h) => sum + h.totalSpent, 0) * 100) / 100;
    const avgCycleSpend = history.length > 0 ? Math.round(totalSpentPeriod / history.length) : 0;
    const peakCycleItem = history.reduce(
      (max, h) => (h.totalSpent > max.totalSpent ? h : max),
      history[0] || {}
    );
    const cycleScheduleLabel = getBillingCycleScheduleLabel(billingCycleDay);

    return NextResponse.json({
      success: true,
      data: {
        history,
        summary: {
          totalSpentPeriod,
          avgCycleSpend,
          avgMonthly: avgCycleSpend,
          peakCycle: peakCycleItem.fullLabel || 'N/A',
          peakMonth: peakCycleItem.fullLabel || 'N/A',
          peakAmount: peakCycleItem.totalSpent || 0,
          personalLimit: userPersonalLimit,
          cardLimit: userCardLimit,
          currencySymbol: user.currencySymbol,
          billingCycleDay,
          cycleScheduleLabel,
          rangeStart: rangeStart.toISOString(),
          rangeEnd: rangeEnd.toISOString(),
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
