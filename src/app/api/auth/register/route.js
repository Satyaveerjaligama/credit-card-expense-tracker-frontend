import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/server/db';
import User from '@/lib/server/models/User';
import {
  signToken,
  formatUserResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

function isNumeric(val) {
  return val !== '' && val !== null && val !== undefined && !Number.isNaN(Number(val));
}

export async function POST(request) {
  try {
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
    if (!name || typeof name !== 'string' || !name.trim()) {
      errors.push({ msg: 'Name is required', path: 'name' });
    }
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push({ msg: 'Valid email is required', path: 'email' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      errors.push({ msg: 'Password must be at least 8 characters long', path: 'password' });
    }
    if (cardLimit !== undefined && !isNumeric(cardLimit)) {
      errors.push({ msg: 'Card limit must be a number', path: 'cardLimit' });
    }
    if (personalLimit !== undefined && !isNumeric(personalLimit)) {
      errors.push({ msg: 'Personal limit must be a number', path: 'personalLimit' });
    }
    if (alertThreshold !== undefined && !isNumeric(alertThreshold)) {
      errors.push({ msg: 'Alert threshold must be a number', path: 'alertThreshold' });
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    await connectDB();

    const existingUser = await User.findOne({ email: normalizedEmail });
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
      name: name.trim(),
      email: normalizedEmail,
      password,
      cardName: cardName || 'Primary Credit Card',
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
