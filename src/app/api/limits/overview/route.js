import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import { authenticateRequest, handleApiError } from '@/lib/server/auth';
import { getBillingCycleRange } from '@/lib/server/billingCycle';

export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { cycleStart, cycleEnd } = getBillingCycleRange(user.billingCycleDay);

    const [currentExpenses, earliestTxn] = await Promise.all([
      Transaction.aggregate([
        {
          $match: {
            user: user._id,
            date: { $gte: cycleStart, $lte: cycleEnd },
          },
        },
        {
          $group: {
            _id: null,
            totalSpent: { $sum: '$amount' },
            transactionCount: { $sum: 1 },
          },
        },
      ]),
      Transaction.findOne({ user: user._id }).sort({ date: 1 }).select('date').lean(),
    ]);

    const totalSpent = currentExpenses.length > 0 ? currentExpenses[0].totalSpent : 0;
    const transactionCount = currentExpenses.length > 0 ? currentExpenses[0].transactionCount : 0;

    const cardLimit = Number(user.cardLimit) || 100000;
    const personalLimit = Number(user.personalLimit) || 10000;
    const alertThreshold = Number(user.alertThreshold) || 80;

    const remainingPersonal = Math.max(0, personalLimit - totalSpent);
    const remainingCard = Math.max(0, cardLimit - totalSpent);

    const personalPercent = personalLimit > 0 ? (totalSpent / personalLimit) * 100 : 0;
    const cardPercent = cardLimit > 0 ? (totalSpent / cardLimit) * 100 : 0;

    let status = 'SAFE';
    let warningTitle = null;
    let warningMessage = null;

    if (totalSpent > personalLimit) {
      status = 'EXCEEDED';
      const exceededAmount = (totalSpent - personalLimit).toFixed(2);
      warningTitle = 'Personal Limit Exceeded!';
      warningMessage = `You have spent ${user.currencySymbol}${totalSpent.toLocaleString()} which exceeds your personal budget of ${user.currencySymbol}${personalLimit.toLocaleString()} by ${user.currencySymbol}${Number(exceededAmount).toLocaleString()}. Please review your expenses!`;
    } else if (personalPercent >= alertThreshold) {
      status = 'WARNING';
      const remainingAmount = (personalLimit - totalSpent).toFixed(2);
      warningTitle = 'Approaching Personal Limit!';
      warningMessage = `Caution: You have utilized ${personalPercent.toFixed(1)}% of your personal limit. You have spent ${user.currencySymbol}${totalSpent.toLocaleString()} of ${user.currencySymbol}${personalLimit.toLocaleString()}. Only ${user.currencySymbol}${Number(remainingAmount).toLocaleString()} remaining!`;
    }

    return NextResponse.json({
      success: true,
      data: {
        cardLimit,
        personalLimit,
        alertThreshold,
        totalSpent,
        transactionCount,
        remainingPersonal,
        remainingCard,
        personalPercent: Math.min(100, Math.round(personalPercent * 10) / 10),
        cardPercent: Math.min(100, Math.round(cardPercent * 10) / 10),
        rawPersonalPercent: personalPercent,
        status,
        warningTitle,
        warningMessage,
        cycleStart,
        cycleEnd,
        earliestTransactionDate: earliestTxn?.date ? new Date(earliestTxn.date).toISOString() : null,
        billingCycleDay: user.billingCycleDay,
        currencySymbol: user.currencySymbol,
        cardName: user.cardName,
        cardLast4: user.cardLast4,
        maskedCardNumber: user.maskedCardNumber,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
