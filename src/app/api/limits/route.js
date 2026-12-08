import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import {
  authenticateRequest,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import {
  ALLOWED_CURRENCIES,
  MAX_LIMIT_VALUE,
  isFiniteNumber,
} from '@/lib/server/validation';

export async function PUT(request) {
  try {
    const { user: authUser, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { cardLimit, personalLimit, alertThreshold, billingCycleDay, currencySymbol, cardName } =
      body;

    const errors = [];
    if (cardLimit !== undefined) {
      const val = Number(cardLimit);
      if (!isFiniteNumber(cardLimit) || val < 0 || val > MAX_LIMIT_VALUE) {
        errors.push({ msg: 'Credit card limit must be a valid non-negative number', path: 'cardLimit' });
      }
    }
    if (personalLimit !== undefined) {
      const val = Number(personalLimit);
      if (!isFiniteNumber(personalLimit) || val < 0 || val > MAX_LIMIT_VALUE) {
        errors.push({ msg: 'Personal limit must be a valid non-negative number', path: 'personalLimit' });
      }
    }
    if (alertThreshold !== undefined) {
      const val = Number(alertThreshold);
      if (!isFiniteNumber(alertThreshold) || val < 10 || val > 100) {
        errors.push({
          msg: 'Alert threshold must be between 10% and 100%',
          path: 'alertThreshold',
        });
      }
    }
    if (billingCycleDay !== undefined) {
      const day = Number(billingCycleDay);
      if (!isFiniteNumber(billingCycleDay) || !Number.isInteger(day) || day < 1 || day > 28) {
        errors.push({
          msg: 'Billing cycle day must be between 1 and 28',
          path: 'billingCycleDay',
        });
      }
    }
    if (currencySymbol !== undefined) {
      const trimmedSymbol = typeof currencySymbol === 'string' ? currencySymbol.trim() : '';
      if (!ALLOWED_CURRENCIES.includes(trimmedSymbol)) {
        errors.push({
          msg: 'Unsupported currency symbol',
          path: 'currencySymbol',
        });
      }
    }
    if (cardName !== undefined) {
      if (typeof cardName !== 'string' || !cardName.trim() || cardName.trim().length > 60) {
        errors.push({
          msg: 'Card name must be between 1 and 60 characters',
          path: 'cardName',
        });
      }
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    const user = await User.findById(authUser._id);
    if (!user) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }

    if (cardLimit !== undefined) user.cardLimit = Math.max(0, Number(cardLimit));
    if (personalLimit !== undefined) user.personalLimit = Math.max(0, Number(personalLimit));
    if (alertThreshold !== undefined) user.alertThreshold = Number(alertThreshold);
    if (billingCycleDay !== undefined) user.billingCycleDay = Number(billingCycleDay);
    if (currencySymbol !== undefined) user.currencySymbol = currencySymbol.trim();
    if (cardName !== undefined) user.cardName = cardName.trim();

    await user.save();

    return NextResponse.json({
      success: true,
      message: 'Limits and budget settings updated successfully.',
      data: {
        cardLimit: user.cardLimit,
        personalLimit: user.personalLimit,
        alertThreshold: user.alertThreshold,
        billingCycleDay: user.billingCycleDay,
        currencySymbol: user.currencySymbol,
        cardName: user.cardName,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
