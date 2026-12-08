import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import { authenticateRequest, handleApiError } from '@/lib/server/auth';
import { getRecentBillingCycles } from '@/lib/server/billingCycle';
import { MONTH_REGEX, isValidDateInput } from '@/lib/server/validation';

export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month');
    const monthsParam = searchParams.get('months');
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');

    const match = { user: user._id };
    let periodLabel = 'All Time';

    if (startDateParam && endDateParam) {
      if (!isValidDateInput(startDateParam) || !isValidDateInput(endDateParam)) {
        return NextResponse.json(
          { success: false, message: 'Invalid date range parameters' },
          { status: 400 }
        );
      }
      const start = new Date(startDateParam);
      const end = new Date(endDateParam);
      if (start > end) {
        return NextResponse.json(
          { success: false, message: 'startDate cannot be after endDate' },
          { status: 400 }
        );
      }
      match.date = { $gte: start, $lte: end };
      periodLabel = 'Selected Cycle';
    } else if (monthsParam) {
      const cyclesCount = Math.min(24, Math.max(1, parseInt(monthsParam, 10) || 6));
      const billingCycleDay = Math.min(28, Math.max(1, parseInt(user.billingCycleDay, 10) || 1));
      const cycles = getRecentBillingCycles(billingCycleDay, cyclesCount);
      match.date = {
        $gte: cycles[0].cycleStart,
        $lte: cycles[cycles.length - 1].cycleEnd,
      };
      periodLabel = `Last ${cyclesCount} Cycles`;
    } else if (month && month.trim()) {
      const trimmedMonth = month.trim();
      if (!MONTH_REGEX.test(trimmedMonth)) {
        return NextResponse.json(
          { success: false, message: 'Month must be formatted as YYYY-MM' },
          { status: 400 }
        );
      }
      match.billingMonth = trimmedMonth;
      periodLabel = trimmedMonth;
    }

    const categoryStats = await Transaction.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$category',
          totalSpent: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { totalSpent: -1 } },
    ]);

    const totalSpending = categoryStats.reduce((acc, curr) => acc + curr.totalSpent, 0);

    const categories = categoryStats.map((item) => ({
      category: item._id,
      totalSpent: Math.round(item.totalSpent * 100) / 100,
      count: item.count,
      percentage: totalSpending > 0 ? Math.round((item.totalSpent / totalSpending) * 1000) / 10 : 0,
    }));

    return NextResponse.json({
      success: true,
      data: {
        totalSpending: Math.round(totalSpending * 100) / 100,
        categories,
        month: periodLabel,
        currencySymbol: user.currencySymbol,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
