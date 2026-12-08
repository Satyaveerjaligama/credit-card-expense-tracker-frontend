import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  formatTransactionResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_PAYMENT_METHODS,
  MAX_MERCHANT_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_TRANSACTION_AMOUNT,
  isFiniteNumber,
  isValidDateInput,
  isValidObjectId,
} from '@/lib/server/validation';

export async function PUT(request, context) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid transaction identifier' },
        { status: 400 }
      );
    }

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { amount, merchant, category, date, notes, paymentMethod } = body;
    const errors = [];

    if (amount !== undefined) {
      const num = Number(amount);
      if (!isFiniteNumber(amount) || num < 0.01 || num > MAX_TRANSACTION_AMOUNT) {
        errors.push({
          msg: `Amount must be between 0.01 and ${MAX_TRANSACTION_AMOUNT}`,
          path: 'amount',
        });
      }
    }
    if (merchant !== undefined) {
      const trimmed = typeof merchant === 'string' ? merchant.trim() : '';
      if (!trimmed || trimmed.length > MAX_MERCHANT_LENGTH) {
        errors.push({
          msg: `Merchant must be between 1 and ${MAX_MERCHANT_LENGTH} characters`,
          path: 'merchant',
        });
      }
    }
    if (category !== undefined && !ALLOWED_CATEGORIES.includes(category)) {
      errors.push({ msg: 'Invalid transaction category', path: 'category' });
    }
    if (date !== undefined && !isValidDateInput(date)) {
      errors.push({ msg: 'Valid date required', path: 'date' });
    }
    if (paymentMethod !== undefined && !ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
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

    const transaction = await Transaction.findOne({
      _id: id,
      user: user._id,
    });

    if (!transaction) {
      return NextResponse.json(
        { success: false, message: 'Transaction not found' },
        { status: 404 }
      );
    }

    if (amount !== undefined) transaction.amount = Number(amount);
    if (merchant !== undefined) transaction.merchant = merchant.trim();
    if (category !== undefined) transaction.category = category;
    if (date !== undefined) transaction.date = new Date(date);
    if (paymentMethod !== undefined) transaction.paymentMethod = paymentMethod;
    if (notes !== undefined) transaction.setNotes(notes);

    await transaction.save();

    return NextResponse.json({
      success: true,
      message: 'Transaction updated successfully',
      data: formatTransactionResponse(transaction),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request, context) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid transaction identifier' },
        { status: 400 }
      );
    }

    const transaction = await Transaction.findOneAndDelete({
      _id: id,
      user: user._id,
    });

    if (!transaction) {
      return NextResponse.json(
        { success: false, message: 'Transaction not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Transaction deleted successfully',
      id,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
