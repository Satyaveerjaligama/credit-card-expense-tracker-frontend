import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import {
  authenticateRequest,
  formatUserResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';

const ALLOWED_THEMES = ['light', 'dark'];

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

    const theme = typeof body.theme === 'string' ? body.theme.trim().toLowerCase() : '';
    if (!ALLOWED_THEMES.includes(theme)) {
      return NextResponse.json(
        { success: false, message: 'Theme must be either "light" or "dark".' },
        { status: 400 }
      );
    }

    const updateResult = await User.updateOne(
      { _id: authUser._id },
      { $set: { theme } },
      { strict: false }
    );

    if (updateResult.matchedCount === 0) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }

    authUser.theme = theme;

    return NextResponse.json({
      success: true,
      message: 'Theme preference saved.',
      theme,
      user: formatUserResponse(authUser, true),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
