import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { connectDB } from '@/lib/server/db';
import User from '@/lib/server/models/User';
import {
  signToken,
  formatUserResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import {
  RATE_LIMIT_POLICIES,
  enforceRateLimit,
  getClientIp,
} from '@/lib/server/rateLimit';
import { EMAIL_REGEX, MAX_PASSWORD_LENGTH } from '@/lib/server/validation';

// Precomputed dummy bcrypt hash to equalize timing when account is not found
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKxGhu5f5y9r3cU8oW9gV6w9S7V5n3jW8K4eS';

export async function POST(request) {
  try {
    const ipLimitResponse = enforceRateLimit(
      request,
      RATE_LIMIT_POLICIES.authLoginIp,
      null,
      'Too many login attempts from your IP. Please try again in a few minutes.'
    );
    if (ipLimitResponse) return ipLimitResponse;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { email, password } = body;
    const errors = [];

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!normalizedEmail || normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push({ msg: 'Valid email is required', path: 'email' });
    }
    if (!password || typeof password !== 'string' || password.length > MAX_PASSWORD_LENGTH) {
      errors.push({ msg: 'Valid password is required', path: 'password' });
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    const ip = getClientIp(request);
    const accountLimitResponse = enforceRateLimit(
      request,
      RATE_LIMIT_POLICIES.authLoginAccount,
      `ip:${ip}:email:${normalizedEmail}`,
      'Too many login attempts for this account. Please wait and try again.'
    );
    if (accountLimitResponse) return accountLimitResponse;

    await connectDB();

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+password +syncTokenEncrypted +appsScriptUrlEncrypted'
    );
    if (!user) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      return NextResponse.json(
        { success: false, message: 'Invalid email or password credentials.' },
        { status: 401 }
      );
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return NextResponse.json(
        { success: false, message: 'Invalid email or password credentials.' },
        { status: 401 }
      );
    }

    const token = signToken(user._id);

    return NextResponse.json({
      success: true,
      message: 'Logged in successfully',
      token,
      user: formatUserResponse(user, true),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
