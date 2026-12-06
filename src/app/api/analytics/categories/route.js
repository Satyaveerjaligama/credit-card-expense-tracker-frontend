import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import { authenticateRequest, handleApiError } from '@/lib/server/auth';

export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month');

    const match = { user: user._id };
    if (month && month.trim()) {
      match.billingMonth = month.trim();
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
        totalSpending,
        categories,
        month: month || 'All Time',
        currencySymbol: user.currencySymbol,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
