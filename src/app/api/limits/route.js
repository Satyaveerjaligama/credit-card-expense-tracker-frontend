import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import {
  authenticateRequest,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';

function isNumeric(val) {
  return val !== '' && val !== null && val !== undefined && !Number.isNaN(Number(val));
}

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
    if (cardLimit !== undefined && !isNumeric(cardLimit)) {
      errors.push({ msg: 'Credit card limit must be a valid number', path: 'cardLimit' });
    }
    if (personalLimit !== undefined && !isNumeric(personalLimit)) {
      errors.push({ msg: 'Personal limit must be a valid number', path: 'personalLimit' });
    }
    if (alertThreshold !== undefined) {
      const val = Number(alertThreshold);
      if (!isNumeric(alertThreshold) || val < 10 || val > 100) {
        errors.push({
          msg: 'Alert threshold must be between 10% and 100%',
          path: 'alertThreshold',
        });
      }
    }
    if (billingCycleDay !== undefined) {
      const day = Number(billingCycleDay);
      if (!Number.isInteger(day) || day < 1 || day > 28) {
        errors.push({
          msg: 'Billing cycle day must be between 1 and 28',
          path: 'billingCycleDay',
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
    if (currencySymbol !== undefined && String(currencySymbol).trim()) {
      user.currencySymbol = String(currencySymbol).trim();
    }
    if (cardName !== undefined && String(cardName).trim()) {
      user.cardName = String(cardName).trim();
    }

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
