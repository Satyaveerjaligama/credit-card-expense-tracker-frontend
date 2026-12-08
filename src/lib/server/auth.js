import { NextResponse } from 'next/server';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectDB } from './db';
import User from './models/User';
import { decrypt } from './security';
import {
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  enforceRateLimit,
  getClientIp,
  isRateLimitBlocked,
  rateLimitResponse,
} from './rateLimit';
import { isPlainObject } from './validation';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Configuration Error: JWT_SECRET is not defined in environment variables.');
  }
  return secret;
}

/**
 * Sign a JWT token for the given user ID.
 */
export function signToken(id) {
  return jwt.sign({ id: String(id) }, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

/**
 * Format user document for API responses.
 */
export function formatUserResponse(user, includeCreatedAt = false) {
  const formatted = {
    id: user._id,
    name: user.name,
    email: user.email,
    cardName: user.cardName,
    cardLast4: user.cardLast4,
    maskedCardNumber: user.maskedCardNumber,
    cardLimit: user.cardLimit,
    personalLimit: user.personalLimit,
    alertThreshold: user.alertThreshold,
    billingCycleDay: user.billingCycleDay,
    currency: user.currency,
    currencySymbol: user.currencySymbol,
    theme: user.theme === 'light' ? 'light' : 'dark',
    hasSyncToken: Boolean(user.syncTokenLast4),
    syncTokenLast4: user.syncTokenLast4 || null,
    hasAppsScriptUrl: Boolean(user.appsScriptUrlEncrypted),
    appsScriptUrl: user.appsScriptUrlEncrypted ? decrypt(user.appsScriptUrlEncrypted) : '',
    canTriggerEmailSync: Boolean(user.syncTokenEncrypted && user.appsScriptUrlEncrypted),
  };

  if (includeCreatedAt) {
    formatted.createdAt = user.createdAt;
  }

  return formatted;
}

/**
 * Format transaction document for API responses.
 */
export function formatTransactionResponse(t, includeCreatedAt = false) {
  const formatted = {
    _id: t._id,
    amount: t.amount,
    merchant: t.merchant,
    category: t.category,
    date: t.date,
    paymentMethod: t.paymentMethod,
    source: t.source,
    billingMonth: t.billingMonth,
    notes: t.notes,
  };

  if (includeCreatedAt) {
    formatted.createdAt = t.createdAt;
  }

  return formatted;
}

/**
 * Authenticate an incoming NextRequest via Bearer token or `token` cookie.
 * Enforces IP pre-auth rate limiting, failed-auth throttling, and per-user rate limiting.
 * Returns `{ user }` on success or `{ errorResponse }` on 401/429 failure.
 */
export async function authenticateRequest(request, options = {}) {
  const preAuthLimitResponse = enforceRateLimit(request, RATE_LIMIT_POLICIES.preAuthIp);
  if (preAuthLimitResponse) return { errorResponse: preAuthLimitResponse };

  const ip = getClientIp(request);
  const failedAuthKey = `${RATE_LIMIT_POLICIES.authFailedIp.policy}:ip:${ip}`;
  const blockedFailedAuth = isRateLimitBlocked(failedAuthKey);
  if (blockedFailedAuth && blockedFailedAuth.count >= RATE_LIMIT_POLICIES.authFailedIp.limit) {
    return {
      errorResponse: rateLimitResponse(
        {
          limit: RATE_LIMIT_POLICIES.authFailedIp.limit,
          retryAfterSeconds: Math.max(1, Math.ceil((blockedFailedAuth.resetAt - Date.now()) / 1000)),
          resetAt: blockedFailedAuth.resetAt,
        },
        'Too many failed authentication attempts. Please try again later.'
      ),
    };
  }

  let token = null;

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (request.cookies && typeof request.cookies.get === 'function') {
    token = request.cookies.get('token')?.value || null;
  }

  if (!token || token.length > 2048) {
    checkRateLimit({
      key: failedAuthKey,
      limit: RATE_LIMIT_POLICIES.authFailedIp.limit,
      windowMs: RATE_LIMIT_POLICIES.authFailedIp.windowMs,
    });
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Access denied. Please log in to continue.' },
        { status: 401 }
      ),
    };
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  } catch {
    const failedResult = checkRateLimit({
      key: failedAuthKey,
      limit: RATE_LIMIT_POLICIES.authFailedIp.limit,
      windowMs: RATE_LIMIT_POLICIES.authFailedIp.windowMs,
    });
    if (!failedResult.allowed) {
      return {
        errorResponse: rateLimitResponse(
          failedResult,
          'Too many invalid authentication attempts. Please try again later.'
        ),
      };
    }
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Invalid or expired session. Please log in again.' },
        { status: 401 }
      ),
    };
  }

  if (!decoded?.id || !mongoose.Types.ObjectId.isValid(String(decoded.id))) {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Invalid or expired session. Please log in again.' },
        { status: 401 }
      ),
    };
  }

  try {
    await connectDB();
    const user = await User.findById(decoded.id).select(
      '-password +syncTokenEncrypted +appsScriptUrlEncrypted'
    );

    if (!user) {
      return {
        errorResponse: NextResponse.json(
          { success: false, message: 'The user belonging to this token no longer exists.' },
          { status: 401 }
        ),
      };
    }

    if (!options.skipRateLimit) {
      const policy = options.rateLimit || RATE_LIMIT_POLICIES.apiStandard;
      const userLimitResponse = enforceRateLimit(request, policy, `user:${user._id}`);
      if (userLimitResponse) return { errorResponse: userLimitResponse };
    }

    return { user };
  } catch (error) {
    return {
      errorResponse: handleApiError(error),
    };
  }
}

/**
 * Hash a raw sync token using SHA-256 for safe storage & O(1) lookup.
 */
export function hashSyncToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

/**
 * Authenticate an automated webhook request via `x-sync-token` header.
 * Enforces IP rate limiting, token format checks, failed-token throttling, and user rate limiting.
 * Returns `{ user }` on success or `{ errorResponse }` on 401/429 failure.
 */
export async function authenticateSyncToken(request) {
  const ipLimitResponse = enforceRateLimit(request, RATE_LIMIT_POLICIES.emailWebhookIp);
  if (ipLimitResponse) return { errorResponse: ipLimitResponse };

  const ip = getClientIp(request);
  const failedKey = `${RATE_LIMIT_POLICIES.emailWebhookFailedIp.policy}:ip:${ip}`;
  const blockedFailed = isRateLimitBlocked(failedKey);
  if (blockedFailed && blockedFailed.count >= RATE_LIMIT_POLICIES.emailWebhookFailedIp.limit) {
    return {
      errorResponse: rateLimitResponse(
        {
          limit: RATE_LIMIT_POLICIES.emailWebhookFailedIp.limit,
          retryAfterSeconds: Math.max(1, Math.ceil((blockedFailed.resetAt - Date.now()) / 1000)),
          resetAt: blockedFailed.resetAt,
        },
        'Too many invalid sync token attempts. Please try again later.'
      ),
    };
  }

  const token = request.headers.get('x-sync-token')?.trim();

  if (!token || token.length < 16 || token.length > 128) {
    checkRateLimit({
      key: failedKey,
      limit: RATE_LIMIT_POLICIES.emailWebhookFailedIp.limit,
      windowMs: RATE_LIMIT_POLICIES.emailWebhookFailedIp.windowMs,
    });
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Missing or invalid x-sync-token header.' },
        { status: 401 }
      ),
    };
  }

  try {
    await connectDB();
    const tokenHash = hashSyncToken(token);
    const user = await User.findOne({ syncTokenHash: tokenHash }).select('-password');

    if (!user) {
      const failedResult = checkRateLimit({
        key: failedKey,
        limit: RATE_LIMIT_POLICIES.emailWebhookFailedIp.limit,
        windowMs: RATE_LIMIT_POLICIES.emailWebhookFailedIp.windowMs,
      });
      if (!failedResult.allowed) {
        return {
          errorResponse: rateLimitResponse(
            failedResult,
            'Too many invalid sync token attempts. Please try again later.'
          ),
        };
      }
      return {
        errorResponse: NextResponse.json(
          { success: false, message: 'Invalid sync token.' },
          { status: 401 }
        ),
      };
    }

    const userLimitResponse = enforceRateLimit(
      request,
      RATE_LIMIT_POLICIES.emailWebhookUser,
      `user:${user._id}`
    );
    if (userLimitResponse) return { errorResponse: userLimitResponse };

    return { user };
  } catch (error) {
    return {
      errorResponse: handleApiError(error),
    };
  }
}

/**
 * Safely parse a JSON object request body with size bounds (default 256 KB).
 */
export async function parseJsonBody(request, maxBytes = 262144) {
  try {
    const contentLengthHeader = request.headers.get('content-length');
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        return null;
      }
    }

    const rawText = await request.text();
    if (!rawText || Buffer.byteLength(rawText, 'utf8') > maxBytes) {
      return null;
    }

    const parsed = JSON.parse(rawText);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Centralized API error handler mirroring the original Express errorHandler.
 * Redacts internal details for 500 errors so stack/DB info is never leaked to clients.
 */
export function handleApiError(err) {
  console.error('Unhandled API Error:', err);

  let statusCode = 500;
  let message = 'Internal Server Error';

  if (err?.code === 11000) {
    statusCode = 400;
    const field = err.keyValue ? Object.keys(err.keyValue)[0] : 'field';
    message = `An account with this ${field} already exists.`;
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors || {})
      .map((val) => val.message)
      .join(', ');
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'identifier'}`;
  } else if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  }

  return NextResponse.json(
    {
      success: false,
      message,
      ...(process.env.NODE_ENV === 'development' && err?.stack ? { stack: err.stack } : {}),
    },
    { status: statusCode }
  );
}
