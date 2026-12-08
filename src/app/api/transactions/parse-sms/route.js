import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateRequest,
  formatTransactionResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { inferCategory } from '@/lib/server/billingCycle';
import { RATE_LIMIT_POLICIES } from '@/lib/server/rateLimit';
import { MAX_SMS_LENGTH, MAX_TRANSACTION_AMOUNT } from '@/lib/server/validation';

export async function POST(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request, {
      rateLimit: RATE_LIMIT_POLICIES.smsParse,
    });
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { smsText, autoSave = false } = body;

    if (!smsText || typeof smsText !== 'string' || smsText.trim().length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Please provide valid SMS or notification text to parse.',
        },
        { status: 400 }
      );
    }

    if (smsText.length > MAX_SMS_LENGTH) {
      return NextResponse.json(
        {
          success: false,
          message: `SMS text cannot exceed ${MAX_SMS_LENGTH} characters.`,
        },
        { status: 400 }
      );
    }

    const text = smsText.trim();

    // 1. Extract Amount
    let amount = null;
    const amountRegex =
      /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)|(?:spent|debited|txn of|paid)\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i;
    const amountMatch = text.match(amountRegex);

    if (amountMatch) {
      const rawNum = (amountMatch[1] || amountMatch[2] || '').replace(/,/g, '');
      if (rawNum && !Number.isNaN(Number(rawNum))) {
        amount = parseFloat(rawNum);
      }
    }

    // 2. Extract Merchant
    let merchant = 'Unknown Merchant';
    const merchantRegex =
      /(?:at|to|vpa|info)\s+([A-Za-z0-9\s&'.-]{2,30}?)(?:\s+on|\s+ref|\s+avl|\s+available|\.|\n|$)/i;
    const merchantMatch = text.match(merchantRegex);
    if (merchantMatch && merchantMatch[1]) {
      merchant = merchantMatch[1].trim().replace(/\s{2,}/g, ' ');
    }

    // 3. Extract Card Last 4
    let cardLast4 = null;
    const cardRegex = /(?:ending|card|xx)\s*(\d{4})/i;
    const cardMatch = text.match(cardRegex);
    if (cardMatch && cardMatch[1]) {
      cardLast4 = cardMatch[1];
    }

    // 4. Infer Category
    const category = inferCategory(merchant);

    const parsedResult = {
      amount: amount || 0,
      merchant: merchant !== 'Unknown Merchant' ? merchant : 'Card Payment',
      category,
      date: new Date(),
      cardLast4,
      originalText: text,
      confidence: amount ? 'HIGH' : 'LOW',
    };

    if (autoSave && amount && amount >= 0.01 && amount <= MAX_TRANSACTION_AMOUNT) {
      const newTxn = new Transaction({
        user: user._id,
        amount: parsedResult.amount,
        merchant: parsedResult.merchant,
        category: parsedResult.category,
        date: parsedResult.date,
        source: 'sms_sync',
      });
      newTxn.setNotes(`Auto-extracted from bank notification: "${text.slice(0, 100)}..."`);
      await newTxn.save();

      return NextResponse.json({
        success: true,
        message: 'Transaction successfully extracted from SMS and saved!',
        data: formatTransactionResponse(newTxn),
        parsed: parsedResult,
      });
    }

    return NextResponse.json({
      success: true,
      message: amount ? 'SMS parsed successfully' : 'Could not detect amount with certainty',
      parsed: parsedResult,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
