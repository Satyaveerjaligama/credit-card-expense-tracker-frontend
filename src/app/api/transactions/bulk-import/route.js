import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { inferCategory } from '@/lib/server/billingCycle';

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

    const { items } = body;
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Array of items required' },
        { status: 400 }
      );
    }

    const docs = items.map((item) => {
      const merchant = (item.merchant || 'Expense').trim();
      const txnDate = item.date ? new Date(item.date) : new Date();
      const yyyy = txnDate.getFullYear();
      const mm = String(txnDate.getMonth() + 1).padStart(2, '0');
      const billingMonth = `${yyyy}-${mm}`;

      const txn = new Transaction({
        user: user._id,
        amount: Number(item.amount) || 0,
        merchant,
        category: item.category || inferCategory(merchant),
        date: txnDate,
        billingMonth,
        paymentMethod: item.paymentMethod || 'Credit Card',
        source: 'statement_import',
      });
      if (item.notes) txn.setNotes(item.notes);
      return txn;
    });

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
