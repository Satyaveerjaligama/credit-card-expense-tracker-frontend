import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { inferCategory } from '@/lib/server/billingCycle';
import { RATE_LIMIT_POLICIES } from '@/lib/server/rateLimit';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_PAYMENT_METHODS,
  MAX_BULK_IMPORT_ITEMS,
  MAX_MERCHANT_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_TRANSACTION_AMOUNT,
  isFiniteNumber,
  isPlainObject,
  isValidDateInput,
} from '@/lib/server/validation';

export async function POST(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request, {
      rateLimit: RATE_LIMIT_POLICIES.bulkImport,
    });
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request, 1024 * 1024);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { items } = body;
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Array of items required' },
        { status: 400 }
      );
    }

    if (items.length > MAX_BULK_IMPORT_ITEMS) {
      return NextResponse.json(
        {
          success: false,
          message: `Bulk import is limited to at most ${MAX_BULK_IMPORT_ITEMS} items per request.`,
        },
        { status: 400 }
      );
    }

    const docs = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!isPlainObject(item)) {
        return NextResponse.json(
          { success: false, message: `Item at index ${i} must be an object.` },
          { status: 400 }
        );
      }

      const amount = Number(item.amount);
      if (!isFiniteNumber(item.amount) || amount < 0.01 || amount > MAX_TRANSACTION_AMOUNT) {
        return NextResponse.json(
          { success: false, message: `Invalid amount at index ${i}.` },
          { status: 400 }
        );
      }

      const merchant =
        typeof item.merchant === 'string' && item.merchant.trim()
          ? item.merchant.trim().slice(0, MAX_MERCHANT_LENGTH)
          : 'Expense';

      if (item.date !== undefined && item.date !== null && item.date !== '' && !isValidDateInput(item.date)) {
        return NextResponse.json(
          { success: false, message: `Invalid date at index ${i}.` },
          { status: 400 }
        );
      }

      const txnDate = item.date ? new Date(item.date) : new Date();
      const yyyy = txnDate.getFullYear();
      const mm = String(txnDate.getMonth() + 1).padStart(2, '0');
      const billingMonth = `${yyyy}-${mm}`;

      const category = ALLOWED_CATEGORIES.includes(item.category)
        ? item.category
        : inferCategory(merchant);

      const paymentMethod = ALLOWED_PAYMENT_METHODS.includes(item.paymentMethod)
        ? item.paymentMethod
        : 'Credit Card';

      const txn = new Transaction({
        user: user._id,
        amount,
        merchant,
        category,
        date: txnDate,
        billingMonth,
        paymentMethod,
        source: 'statement_import',
      });
      if (typeof item.notes === 'string' && item.notes.trim()) {
        txn.setNotes(item.notes.slice(0, MAX_NOTES_LENGTH));
      }
      docs.push(txn);
    }

    const inserted = await Transaction.insertMany(docs);

    return NextResponse.json(
      {
        success: true,
        message: `Successfully imported ${inserted.length} transactions.`,
        count: inserted.length,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
