import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import { authenticateRequest, handleApiError } from '@/lib/server/auth';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const monthsBack = parseInt(searchParams.get('months') || '6', 10) || 6;
    const now = new Date();

    const monthKeys = [];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const key = `${yyyy}-${mm}`;
      monthKeys.push({
        key,
        label: `${MONTH_NAMES[d.getMonth()]} ${yyyy.toString().slice(-2)}`,
        fullLabel: `${MONTH_NAMES[d.getMonth()]} ${yyyy}`,
        year: yyyy,
        month: d.getMonth() + 1,
      });
    }

    const startDate = new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1);

    const monthlyStats = await Transaction.aggregate([
      {
        $match: {
          user: user._id,
          date: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$billingMonth',
          totalSpent: { $sum: '$amount' },
          transactionCount: { $sum: 1 },
          maxExpense: { $max: '$amount' },
          avgExpense: { $avg: '$amount' },
        },
      },
    ]);

    const statsMap = {};
    monthlyStats.forEach((stat) => {
      statsMap[stat._id] = stat;
    });

    const userPersonalLimit = user.personalLimit;
    const userCardLimit = user.cardLimit;

    const history = monthKeys.map((m) => {
      const stat = statsMap[m.key] || {
        totalSpent: 0,
        transactionCount: 0,
        maxExpense: 0,
        avgExpense: 0,
      };

      const total = Math.round(stat.totalSpent * 100) / 100;
      const isOverLimit = total > userPersonalLimit;
      const percentOfLimit =
        userPersonalLimit > 0 ? Math.round((total / userPersonalLimit) * 100) : 0;

      return {
        monthKey: m.key,
        label: m.label,
        fullLabel: m.fullLabel,
        totalSpent: total,
        transactionCount: stat.transactionCount,
        maxExpense: Math.round((stat.maxExpense || 0) * 100) / 100,
        avgExpense: Math.round((stat.avgExpense || 0) * 100) / 100,
        personalLimit: userPersonalLimit,
        cardLimit: userCardLimit,
        isOverLimit,
        percentOfLimit,
      };
    });

    const totalSpentPeriod = history.reduce((sum, h) => sum + h.totalSpent, 0);
    const avgMonthly = history.length > 0 ? Math.round(totalSpentPeriod / history.length) : 0;
    const peakMonth = history.reduce(
      (max, h) => (h.totalSpent > max.totalSpent ? h : max),
      history[0] || {}
    );

    return NextResponse.json({
      success: true,
      data: {
        history,
        summary: {
          totalSpentPeriod,
          avgMonthly,
          peakMonth: peakMonth.fullLabel || 'N/A',
          peakAmount: peakMonth.totalSpent || 0,
          personalLimit: userPersonalLimit,
          cardLimit: userCardLimit,
          currencySymbol: user.currencySymbol,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
