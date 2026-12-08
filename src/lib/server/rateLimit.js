import { NextResponse } from 'next/server';

const globalForRateLimit = globalThis;

if (!globalForRateLimit._swipesenseRateLimitStore) {
  globalForRateLimit._swipesenseRateLimitStore = {
    buckets: new Map(),
    lastCleanup: Date.now(),
  };
}

const store = globalForRateLimit._swipesenseRateLimitStore;
const MAX_STORE_ENTRIES = 20000;
const CLEANUP_INTERVAL_MS = 60 * 1000;

export const RATE_LIMIT_POLICIES = {
  authLoginIp: { policy: 'auth-login-ip', limit: 15, windowMs: 15 * 60 * 1000 },
  authLoginAccount: { policy: 'auth-login-account', limit: 10, windowMs: 15 * 60 * 1000 },
  authRegister: { policy: 'auth-register', limit: 5, windowMs: 15 * 60 * 1000 },
  authPassword: { policy: 'auth-password', limit: 5, windowMs: 15 * 60 * 1000 },
  authFailedIp: { policy: 'auth-failed-ip', limit: 40, windowMs: 5 * 60 * 1000 },
  preAuthIp: { policy: 'pre-auth-ip', limit: 240, windowMs: 60 * 1000 },
  syncToken: { policy: 'sync-token', limit: 20, windowMs: 15 * 60 * 1000 },
  emailSyncTrigger: { policy: 'email-sync-trigger', limit: 6, windowMs: 60 * 1000 },
  emailWebhookIp: { policy: 'email-webhook-ip', limit: 60, windowMs: 60 * 1000 },
  emailWebhookUser: { policy: 'email-webhook-user', limit: 60, windowMs: 60 * 1000 },
  emailWebhookFailedIp: { policy: 'email-webhook-failed-ip', limit: 20, windowMs: 5 * 60 * 1000 },
  bulkImport: { policy: 'bulk-import', limit: 10, windowMs: 60 * 1000 },
  smsParse: { policy: 'sms-parse', limit: 30, windowMs: 60 * 1000 },
  apiStandard: { policy: 'api-standard', limit: 120, windowMs: 60 * 1000 },
  health: { policy: 'health', limit: 60, windowMs: 60 * 1000 },
};

/**
 * Extract a normalized client IP address from request headers.
 */
export function getClientIp(request) {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) {
    return cfIp.trim().slice(0, 64);
  }

  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim().slice(0, 64);
  }

  return 'unknown';
}

function cleanupExpiredBuckets(now) {
  if (now - store.lastCleanup < CLEANUP_INTERVAL_MS && store.buckets.size < MAX_STORE_ENTRIES) {
    return;
  }

  store.lastCleanup = now;
  for (const [key, entry] of store.buckets.entries()) {
    if (entry.resetAt <= now) {
      store.buckets.delete(key);
    }
  }

  // Evict oldest entries if store still exceeds max size
  while (store.buckets.size >= MAX_STORE_ENTRIES) {
    const oldestKey = store.buckets.keys().next().value;
    if (!oldestKey) break;
    store.buckets.delete(oldestKey);
  }
}

/**
 * Check rate limit without automatically throwing or returning a NextResponse.
 */
export function checkRateLimit({ key, limit, windowMs }) {
  const now = Date.now();
  cleanupExpiredBuckets(now);

  const existing = store.buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    store.buckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
      resetAt,
    };
  }

  existing.count += 1;
  const remaining = Math.max(0, limit - existing.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

  return {
    allowed: existing.count <= limit,
    limit,
    remaining,
    retryAfterSeconds,
    resetAt: existing.resetAt,
  };
}

/**
 * Peek whether an existing bucket has already exceeded its limit without incrementing it.
 */
export function isRateLimitBlocked(key) {
  const now = Date.now();
  const existing = store.buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    return null;
  }
  return existing;
}

/**
 * Build a standardized 429 Too Many Requests response with rate-limit headers.
 */
export function rateLimitResponse(result, message = 'Too many requests. Please try again later.') {
  return NextResponse.json(
    {
      success: false,
      message,
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(result.retryAfterSeconds),
        'X-RateLimit-Limit': String(result.limit),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
      },
    }
  );
}

/**
 * Enforce a rate limit policy for a given request and optional subject identifier.
 * Returns a NextResponse (429) if blocked, or null if allowed.
 */
export function enforceRateLimit(request, policyConfig, subjectKey = null, message = null) {
  const ip = getClientIp(request);
  const key = subjectKey
    ? `${policyConfig.policy}:${subjectKey}`
    : `${policyConfig.policy}:ip:${ip}`;

  const result = checkRateLimit({
    key,
    limit: policyConfig.limit,
    windowMs: policyConfig.windowMs,
  });

  if (!result.allowed) {
    return rateLimitResponse(
      result,
      message || `Too many requests. Please wait ${result.retryAfterSeconds}s and try again.`
    );
  }

  return null;
}
