import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import {
  authenticateRequest,
  signToken,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { RATE_LIMIT_POLICIES } from '@/lib/server/rateLimit';
import { MAX_PASSWORD_LENGTH } from '@/lib/server/validation';

export async function PUT(request) {
  try {
    const { user: authUser, errorResponse } = await authenticateRequest(request, {
      rateLimit: RATE_LIMIT_POLICIES.authPassword,
    });
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const { currentPassword, newPassword } = body;
    const errors = [];

    if (
      !currentPassword ||
      typeof currentPassword !== 'string' ||
      currentPassword.length > MAX_PASSWORD_LENGTH
    ) {
      errors.push({ msg: 'Current password is required', path: 'currentPassword' });
    }
    if (
      !newPassword ||
      typeof newPassword !== 'string' ||
      newPassword.length < 8 ||
      newPassword.length > MAX_PASSWORD_LENGTH
    ) {
      errors.push({
        msg: `New password must be between 8 and ${MAX_PASSWORD_LENGTH} characters long`,
        path: 'newPassword',
      });
    }

    if (errors.length > 0) {
      return NextResponse.json({ success: false, errors }, { status: 400 });
    }

    const user = await User.findById(authUser._id).select('+password');
    if (!user) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return NextResponse.json(
        {
          success: false,
          message: 'The current password you provided is incorrect.',
        },
        { status: 400 }
      );
    }

    user.password = newPassword;
    await user.save();

    const token = signToken(user._id);

    return NextResponse.json({
      success: true,
      message: 'Password updated successfully.',
      token,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
