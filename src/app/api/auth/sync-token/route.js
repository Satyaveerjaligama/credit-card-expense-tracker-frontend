import crypto from 'crypto';
import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import { authenticateRequest, hashSyncToken, handleApiError } from '@/lib/server/auth';

/**
 * Generate or rotate a per-user sync token for automated email/webhook syncing.
 */
export async function POST(request) {
  try {
    const { user: authUser, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    const rawToken = `sws_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = hashSyncToken(rawToken);
    const tokenLast4 = rawToken.slice(-4);

    await User.findByIdAndUpdate(authUser._id, {
      syncTokenHash: tokenHash,
      syncTokenLast4: tokenLast4,
    });

    return NextResponse.json({
      success: true,
      message: 'Sync token generated. Copy it now—it will not be shown again.',
      syncToken: rawToken,
      syncTokenLast4: tokenLast4,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Revoke the active sync token.
 */
export async function DELETE(request) {
  try {
    const { user: authUser, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    await User.findByIdAndUpdate(authUser._id, {
      syncTokenHash: null,
      syncTokenLast4: null,
    });

    return NextResponse.json({
      success: true,
      message: 'Sync token revoked successfully.',
    });
  } catch (error) {
    return handleApiError(error);
  }
}
