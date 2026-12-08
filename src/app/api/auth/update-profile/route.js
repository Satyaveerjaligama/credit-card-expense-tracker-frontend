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

    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 60)) {
      return NextResponse.json(
        { success: false, message: 'Name must be between 1 and 60 characters.' },
        { status: 400 }
      );
    }
    if (
      cardName !== undefined &&
      (typeof cardName !== 'string' || !cardName.trim() || cardName.trim().length > 60)
    ) {
      return NextResponse.json(
        { success: false, message: 'Card name must be between 1 and 60 characters.' },
        { status: 400 }
      );
    }
    if (cardLast4 !== undefined && cardLast4 !== '') {
      const digits = String(cardLast4).replace(/\D/g, '');
      if (digits.length !== 4) {
        return NextResponse.json(
          { success: false, message: 'Card last 4 digits must contain 4 numbers.' },
          { status: 400 }
        );
      }
    }

    const user = await User.findById(authUser._id);
    if (!user) {
      return NextResponse.json({ success: false, message: 'User not found' }, { status: 404 });
    }

    if (name !== undefined) user.name = name.trim();
    if (cardName !== undefined) user.cardName = cardName.trim();
    if (cardLast4 !== undefined && cardLast4 !== '') user.setCardLast4(cardLast4);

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
