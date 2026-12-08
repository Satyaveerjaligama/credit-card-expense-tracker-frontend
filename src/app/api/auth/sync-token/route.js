import crypto from 'crypto';
import { NextResponse } from 'next/server';
import User from '@/lib/server/models/User';
import {
  authenticateRequest,
  hashSyncToken,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { encrypt } from '@/lib/server/security';
import { RATE_LIMIT_POLICIES } from '@/lib/server/rateLimit';
import { isValidAppsScriptUrl } from '@/lib/server/validation';

/**
 * Generate or rotate a per-user sync token for automated email/webhook syncing.
 */
export async function POST(request) {
  try {
    const { user: authUser, errorResponse } = await authenticateRequest(request, {
      rateLimit: RATE_LIMIT_POLICIES.syncToken,
    });
    if (errorResponse) return errorResponse;

    const rawToken = `sws_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = hashSyncToken(rawToken);
    const tokenEncrypted = encrypt(rawToken);
    const tokenLast4 = rawToken.slice(-4);

    await User.findByIdAndUpdate(authUser._id, {
      syncTokenHash: tokenHash,
      syncTokenEncrypted: tokenEncrypted,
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
 * Save or clear the user's Google Apps Script Web App URL for on-demand UI syncing.
 */
export async function PUT(request) {
  try {
    const { user: authUser, errorResponse } = await authenticateRequest(request, {
      rateLimit: RATE_LIMIT_POLICIES.syncToken,
    });
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const rawUrl = typeof body.appsScriptUrl === 'string' ? body.appsScriptUrl.trim() : '';

    if (rawUrl && !isValidAppsScriptUrl(rawUrl)) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Please provide a valid Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).',
        },
        { status: 400 }
      );
    }

    await User.findByIdAndUpdate(authUser._id, {
      appsScriptUrlEncrypted: rawUrl ? encrypt(rawUrl) : null,
    });

    return NextResponse.json({
      success: true,
      message: rawUrl
        ? 'Apps Script Web App URL saved successfully.'
        : 'Apps Script Web App URL cleared.',
      hasAppsScriptUrl: Boolean(rawUrl),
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
    const { user: authUser, errorResponse } = await authenticateRequest(request, {
      rateLimit: RATE_LIMIT_POLICIES.syncToken,
    });
    if (errorResponse) return errorResponse;

    await User.findByIdAndUpdate(authUser._id, {
      syncTokenHash: null,
      syncTokenEncrypted: null,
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
