import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/server/db';
import User from '@/lib/server/models/User';
import {
  signToken,
  formatUserResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { RATE_LIMIT_POLICIES, enforceRateLimit } from '@/lib/server/rateLimit';
import {
  EMAIL_REGEX,
  MAX_LIMIT_VALUE,
  MAX_PASSWORD_LENGTH,
  isFiniteNumber,
} from '@/lib/server/validation';

export async function POST(request) {
  try {
    const rateLimitError = enforceRateLimit(
      request,
      RATE_LIMIT_POLICIES.authRegister,
      null,
      'Too many registration attempts. Please try again later.'
    );
    if (rateLimitError) return rateLimitError;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const {
      name,
      email,
      password,
      cardName,
      cardLimit,
      personalLimit,
      alertThreshold,
      cardLast4,
    } = body;

    const errors = [];
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    if (!trimmedName || trimmedName.length > 60) {
      errors.push({ msg: 'Name is required (max 60 characters)', path: 'name' });
    }
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push({ msg: 'Valid email is required', path: 'email' });
    }
    if (
      !password ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      errors.push({
        msg: `Password must be between 8 and ${MAX_PASSWORD_LENGTH} characters long`,
        path: 'password',
      });
    }
    if (cardName !== undefined && (typeof cardName !== 'string' || cardName.trim().length > 60)) {
      errors.push({ msg: 'Card name must be 60 characters or fewer', path: 'cardName' });
    }
    if (cardLimit !== undefined) {
      const val = Number(cardLimit);
      if (!isFiniteNumber(cardLimit) || val < 0 || val > MAX_LIMIT_VALUE) {
        errors.push({ msg: 'Card limit must be a valid non-negative number', path: 'cardLimit' });
      }
    }
    if (personalLimit !== undefined) {
      const val = Number(personalLimit);
      if (!isFiniteNumber(personalLimit) || val < 0 || val > MAX_LIMIT_VALUE) {
        errors.push({
          msg: 'Personal limit must be a valid non-negative number',
          path: 'personalLimit',
        });
      }
    }
    if (alertThreshold !== undefined) {
      const val = Number(alertThreshold);
      if (!isFiniteNumber(alertThreshold) || val < 10 || val > 100) {
        errors.push({ msg: 'Alert threshold must be between 10 and 100', path: 'alertThreshold' });
      }
    }
    if (cardLast4 !== undefined && cardLast4 !== '') {
      const digits = String(cardLast4).replace(/\D/g, '');
      if (digits.length !== 4) {
        errors.push({ msg: 'Card last 4 digits must contain 4 numbers', path: 'cardLast4' });
      }
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    await connectDB();

    const existingUser = await User.findOne({ email: normalizedEmail }).select('_id');
    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          message: 'An account with this email address already exists.',
        },
        { status: 400 }
      );
    }

    const user = new User({
      name: trimmedName,
      email: normalizedEmail,
      password,
      cardName: cardName && cardName.trim() ? cardName.trim() : 'Primary Credit Card',
      cardLimit: cardLimit !== undefined ? Number(cardLimit) : 100000,
      personalLimit: personalLimit !== undefined ? Number(personalLimit) : 10000,
      alertThreshold: alertThreshold !== undefined ? Number(alertThreshold) : 80,
    });

    if (cardLast4) {
      user.setCardLast4(cardLast4);
    }

    await user.save();

    const token = signToken(user._id);

    return NextResponse.json(
      {
        success: true,
        message: 'Account created successfully',
        token,
        user: formatUserResponse(user),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
