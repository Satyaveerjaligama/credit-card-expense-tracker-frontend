import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  formatTransactionResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';

export async function PUT(request, context) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { amount, merchant, category, date, notes, paymentMethod } = body;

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
    if (merchant !== undefined) transaction.merchant = String(merchant).trim();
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
