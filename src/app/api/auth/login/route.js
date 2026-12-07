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

export async function POST(request) {
  try {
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
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      errors.push({ msg: 'Valid email is required', path: 'email' });
    }
    if (!password || typeof password !== 'string') {
      errors.push({ msg: 'Password is required', path: 'password' });
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    await connectDB();

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+password +syncTokenEncrypted +appsScriptUrlEncrypted'
    );
    if (!user) {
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
