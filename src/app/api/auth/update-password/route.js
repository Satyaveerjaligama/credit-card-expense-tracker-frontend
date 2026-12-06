import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import {
  authenticateRequest,
  signToken,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';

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

    const { currentPassword, newPassword } = body;
    const errors = [];

    if (!currentPassword || typeof currentPassword !== 'string') {
      errors.push({ msg: 'Current password is required', path: 'currentPassword' });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      errors.push({ msg: 'New password must be at least 8 characters long', path: 'newPassword' });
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
