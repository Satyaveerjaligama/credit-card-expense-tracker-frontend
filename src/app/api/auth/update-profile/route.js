import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import {
  authenticateRequest,
  formatUserResponse,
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

    const { name, cardName, cardLast4 } = body;

    const user = await User.findById(authUser._id);
    if (!user) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }

    if (name) user.name = String(name).trim();
    if (cardName) user.cardName = String(cardName).trim();
    if (cardLast4) user.setCardLast4(cardLast4);

    await user.save();

    return NextResponse.json({
      success: true,
      message: 'Profile updated successfully',
      user: formatUserResponse(user),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
