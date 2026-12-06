import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  formatTransactionResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { getBillingCycleRange, inferCategory } from '@/lib/server/billingCycle';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const search = searchParams.get('search');
    const month = searchParams.get('month');
    const page = searchParams.get('page') || '1';
    const limit = searchParams.get('limit') || '20';
    const sort = searchParams.get('sort') || '-date';

    const query = { user: user._id };

    if (category && category !== 'All') {
      query.category = category;
    }

    if (search && search.trim()) {
      query.merchant = { $regex: escapeRegex(search.trim()), $options: 'i' };
    }

    if (month && month.trim()) {
      query.billingMonth = month.trim();
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 20);
    const skip = (pageNum - 1) * limitNum;

    const [transactions, totalCount, totalAmountAgg] = await Promise.all([
      Transaction.find(query).sort(sort).skip(skip).limit(limitNum),
      Transaction.countDocuments(query),
      Transaction.aggregate([
        { $match: query },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    const formattedTransactions = transactions.map((t) => formatTransactionResponse(t, true));
    const filteredTotalAmount = totalAmountAgg.length > 0 ? totalAmountAgg[0].total : 0;

    return NextResponse.json({
      success: true,
      data: formattedTransactions,
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalCount,
        totalPages: Math.ceil(totalCount / limitNum),
      },
      filteredTotalAmount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { amount, merchant, category, date, notes, paymentMethod, source } = body;

    const errors = [];
    const numericAmount = Number(amount);
    if (amount === undefined || amount === null || amount === '' || Number.isNaN(numericAmount) || numericAmount < 0.01) {
      errors.push({ msg: 'Valid transaction amount is required', path: 'amount' });
    }
    if (!merchant || typeof merchant !== 'string' || !merchant.trim()) {
      errors.push({ msg: 'Merchant name is required', path: 'merchant' });
    }
    if (date !== undefined && date !== null && date !== '' && Number.isNaN(Date.parse(date))) {
      errors.push({ msg: 'Valid date required', path: 'date' });
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    const finalCategory = category || inferCategory(merchant);

    const transaction = new Transaction({
      user: user._id,
      amount: numericAmount,
      merchant: merchant.trim(),
      category: finalCategory,
      date: date ? new Date(date) : new Date(),
      paymentMethod: paymentMethod || 'Credit Card',
      source: source || 'manual',
    });

    if (notes) {
      transaction.setNotes(notes);
    }

    await transaction.save();

    const { cycleStart, cycleEnd } = getBillingCycleRange(user.billingCycleDay);

    const totalSpentAgg = await Transaction.aggregate([
      {
        $match: {
          user: user._id,
          date: { $gte: cycleStart, $lte: cycleEnd },
        },
      },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]);

    const currentCycleSpent = totalSpentAgg.length > 0 ? totalSpentAgg[0].total : transaction.amount;
    const personalLimit = user.personalLimit;
    const alertThreshold = user.alertThreshold || 80;
    const thresholdAmount = (personalLimit * alertThreshold) / 100;

    let warningAlert = null;
    if (currentCycleSpent > personalLimit) {
      warningAlert = {
        type: 'EXCEEDED',
        message: `🚨 Warning: You have exceeded your personal limit of ${user.currencySymbol}${personalLimit.toLocaleString()}! Current spent: ${user.currencySymbol}${currentCycleSpent.toLocaleString()}`,
      };
    } else if (currentCycleSpent >= thresholdAmount) {
      const remaining = (personalLimit - currentCycleSpent).toFixed(2);
      warningAlert = {
        type: 'WARNING',
        message: `⚠️ Attention: You have reached ${((currentCycleSpent / personalLimit) * 100).toFixed(1)}% of your personal limit. Remaining budget: ${user.currencySymbol}${Number(remaining).toLocaleString()}`,
      };
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Expense added successfully',
        data: formatTransactionResponse(transaction),
        warningAlert,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
