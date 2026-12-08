import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  formatTransactionResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { getBillingCycleRange, inferCategory } from '@/lib/server/billingCycle';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_PAYMENT_METHODS,
  ALLOWED_TRANSACTION_SOURCES,
  ALLOWED_TRANSACTION_SORTS,
  MAX_MERCHANT_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_SEARCH_LENGTH,
  MAX_TRANSACTION_AMOUNT,
  MONTH_REGEX,
  isFiniteNumber,
  isValidDateInput,
} from '@/lib/server/validation';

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
    const rawSort = searchParams.get('sort') || '-date';
    const sort = ALLOWED_TRANSACTION_SORTS.includes(rawSort) ? rawSort : '-date';

    const query = { user: user._id };

    if (category && category !== 'All') {
      if (!ALLOWED_CATEGORIES.includes(category)) {
        return NextResponse.json(
          { success: false, message: 'Invalid category filter' },
          { status: 400 }
        );
      }
      query.category = category;
    }

    if (search && search.trim()) {
      const trimmedSearch = search.trim().slice(0, MAX_SEARCH_LENGTH);
      query.merchant = { $regex: escapeRegex(trimmedSearch), $options: 'i' };
    }

    if (month && month.trim()) {
      const trimmedMonth = month.trim();
      if (!MONTH_REGEX.test(trimmedMonth)) {
        return NextResponse.json(
          { success: false, message: 'Month filter must be formatted as YYYY-MM' },
          { status: 400 }
        );
      }
      query.billingMonth = trimmedMonth;
    }

    const pageNum = Math.min(10000, Math.max(1, parseInt(page, 10) || 1));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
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
    if (!isFiniteNumber(amount) || numericAmount < 0.01 || numericAmount > MAX_TRANSACTION_AMOUNT) {
      errors.push({
        msg: `Valid transaction amount between 0.01 and ${MAX_TRANSACTION_AMOUNT} is required`,
        path: 'amount',
      });
    }
    const trimmedMerchant = typeof merchant === 'string' ? merchant.trim() : '';
    if (!trimmedMerchant || trimmedMerchant.length > MAX_MERCHANT_LENGTH) {
      errors.push({
        msg: `Merchant name is required (max ${MAX_MERCHANT_LENGTH} characters)`,
        path: 'merchant',
      });
    }
    if (category !== undefined && category !== '' && !ALLOWED_CATEGORIES.includes(category)) {
      errors.push({ msg: 'Invalid transaction category', path: 'category' });
    }
    if (date !== undefined && date !== null && date !== '' && !isValidDateInput(date)) {
      errors.push({ msg: 'Valid date required', path: 'date' });
    }
    if (
      paymentMethod !== undefined &&
      paymentMethod !== '' &&
      !ALLOWED_PAYMENT_METHODS.includes(paymentMethod)
    ) {
      errors.push({ msg: 'Invalid payment method', path: 'paymentMethod' });
    }
    if (notes !== undefined && notes !== null && (typeof notes !== 'string' || notes.length > MAX_NOTES_LENGTH)) {
      errors.push({
        msg: `Notes must be a string of at most ${MAX_NOTES_LENGTH} characters`,
        path: 'notes',
      });
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    const finalCategory = category || inferCategory(trimmedMerchant);
    const finalSource = ALLOWED_TRANSACTION_SOURCES.includes(source) ? source : 'manual';

    const transaction = new Transaction({
      user: user._id,
      amount: numericAmount,
      merchant: trimmedMerchant,
      category: finalCategory,
      date: date ? new Date(date) : new Date(),
      paymentMethod: paymentMethod || 'Credit Card',
      source: finalSource,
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
