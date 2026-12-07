import { NextResponse } from 'next/server';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { connectDB } from './db';
import User from './models/User';
import { decrypt } from './security';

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
 * Returns `{ user }` on success or `{ errorResponse }` on 401 failure.
 */
export async function authenticateRequest(request) {
  let token = null;

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (request.cookies && typeof request.cookies.get === 'function') {
    token = request.cookies.get('token')?.value || null;
  }

  if (!token) {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Access denied. Please log in to continue.' },
        { status: 401 }
      ),
    };
  }

  try {
    await connectDB();
    const decoded = jwt.verify(token, getJwtSecret());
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

    return { user };
  } catch {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Invalid or expired session. Please log in again.' },
        { status: 401 }
      ),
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
 * Returns `{ user }` on success or `{ errorResponse }` on 401 failure.
 */
export async function authenticateSyncToken(request) {
  const token = request.headers.get('x-sync-token')?.trim();

  if (!token) {
    return {
      errorResponse: NextResponse.json(
        { success: false, message: 'Missing x-sync-token header.' },
        { status: 401 }
      ),
    };
  }

  try {
    await connectDB();
    const tokenHash = hashSyncToken(token);
    const user = await User.findOne({ syncTokenHash: tokenHash }).select('-password');

    if (!user) {
      return {
        errorResponse: NextResponse.json(
          { success: false, message: 'Invalid sync token.' },
          { status: 401 }
        ),
      };
    }

    return { user };
  } catch (error) {
    return {
      errorResponse: handleApiError(error),
    };
  }
}

/**
 * Safely parse JSON request body.
 */
export async function parseJsonBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/**
 * Centralized API error handler mirroring the original Express errorHandler.
 */
export function handleApiError(err) {
  console.error('Unhandled API Error:', err);

  let statusCode = 500;
  let message = err?.message || 'Internal Server Error';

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
