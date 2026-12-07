import { NextResponse } from 'next/server';
import { authenticateRequest, handleApiError } from '@/lib/server/auth';
import { decrypt } from '@/lib/server/security';

function isValidAppsScriptUrl(value) {
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/')
    );
  } catch {
    return false;
  }
}

/**
 * POST /api/transactions/trigger-email-sync
 * Triggers the user's deployed Google Apps Script Web App (`doPost`) on demand
 * so they can sync Gmail transactions anytime from the SwipeSense UI.
 */
export async function POST(request) {
  try {
    const { user, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;

    if (!user.syncTokenEncrypted) {
      return NextResponse.json(
        {
          success: false,
          code: 'SYNC_TOKEN_MISSING',
          message:
            'Please generate (or rotate) your Email Sync Token in Account Settings before using UI sync.',
        },
        { status: 400 }
      );
    }

    if (!user.appsScriptUrlEncrypted) {
      return NextResponse.json(
        {
          success: false,
          code: 'APPS_SCRIPT_URL_MISSING',
          message:
            'Please save your deployed Google Apps Script Web App URL in Account Settings first.',
        },
        { status: 400 }
      );
    }

    const syncToken = decrypt(user.syncTokenEncrypted);
    const appsScriptUrl = decrypt(user.appsScriptUrlEncrypted);

    if (!syncToken || syncToken === '[Decryption Failed]') {
      return NextResponse.json(
        {
          success: false,
          message: 'Stored sync token could not be decrypted. Please rotate your sync token in Account Settings.',
        },
        { status: 400 }
      );
    }

    if (!isValidAppsScriptUrl(appsScriptUrl)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Saved Apps Script Web App URL is invalid. Please re-save it in Account Settings.',
        },
        { status: 400 }
      );
    }

    const response = await fetch(appsScriptUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        syncToken,
        action: 'sync_billing_cycle',
      }),
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
    });

    const rawText = await response.text();
    let result;
    try {
      result = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message:
            'Apps Script returned an unexpected response (make sure Web App deployment has "Execute as: Me" and "Who has access: Anyone", and latest code is deployed).',
        },
        { status: 502 }
      );
    }

    if (!response.ok || !result.success) {
      return NextResponse.json(
        {
          success: false,
          message: result.message || 'Apps Script sync failed.',
        },
        { status: response.status >= 400 ? response.status : 502 }
      );
    }

    const syncedCount = result.syncedCount || 0;
    const summary = result.cycleSummary || null;
    let warningAlert = null;

    if (syncedCount > 0 && summary?.isThresholdExceeded) {
      warningAlert = {
        type: summary.isLimitExceeded ? 'EXCEEDED' : 'WARNING',
        message: summary.isLimitExceeded
          ? `🚨 Warning: You have exceeded your personal limit of ${summary.currencySymbol}${Number(summary.personalLimit).toLocaleString()}! Current spent: ${summary.currencySymbol}${Number(summary.totalSpent).toLocaleString()}`
          : `⚠️ Attention: You have reached ${summary.personalPercent}% of your personal limit. Remaining budget: ${summary.currencySymbol}${Number(summary.remainingPersonal).toLocaleString()}`,
      };
    }

    return NextResponse.json({
      success: true,
      message:
        syncedCount > 0
          ? `Synced ${syncedCount} new transaction(s) from Gmail.`
          : 'No new bank emails to sync in this billing cycle.',
      syncedCount,
      skippedCount: result.skippedCount || 0,
      ignoredCount: result.ignoredCount || 0,
      cycleSummary: summary,
      warningAlert,
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      return NextResponse.json(
        {
          success: false,
          message: 'Email sync timed out while waiting for Google Apps Script. Please try again.',
        },
        { status: 504 }
      );
    }
    return handleApiError(error);
  }
}
