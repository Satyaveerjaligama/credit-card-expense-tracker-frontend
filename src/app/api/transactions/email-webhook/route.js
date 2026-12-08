import { NextResponse } from 'next/server';
import Transaction from '@/lib/server/models/Transaction';
import {
  authenticateSyncToken,
  formatTransactionResponse,
  parseJsonBody,
  handleApiError,
} from '@/lib/server/auth';
import { getBillingCycleRange, inferCategory } from '@/lib/server/billingCycle';
import {
  cleanMerchantCandidate,
  isValidMerchantCandidate,
  parseBankEmail,
} from '@/lib/server/emailParser';
import {
  ALLOWED_CATEGORIES,
  MAX_EMAIL_WEBHOOK_ITEMS,
  MAX_TRANSACTION_AMOUNT,
  isFiniteNumber,
  isValidDateInput,
} from '@/lib/server/validation';

/**
 * Compute current billing cycle spend & threshold status for a user.
 */
async function buildCycleSummary(user) {
  const { cycleStart, cycleEnd } = getBillingCycleRange(user.billingCycleDay);

  const agg = await Transaction.aggregate([
    {
      $match: {
        user: user._id,
        date: { $gte: cycleStart, $lte: cycleEnd },
      },
    },
    {
      $group: {
        _id: null,
        totalSpent: { $sum: '$amount' },
        transactionCount: { $sum: 1 },
      },
    },
  ]);

  const totalSpent = agg.length > 0 ? Math.round(agg[0].totalSpent * 100) / 100 : 0;
  const transactionCount = agg.length > 0 ? agg[0].transactionCount : 0;

  const personalLimit = Number(user.personalLimit) || 10000;
  const cardLimit = Number(user.cardLimit) || 100000;
  const alertThreshold = Number(user.alertThreshold) || 80;
  const thresholdAmount = Math.round(((personalLimit * alertThreshold) / 100) * 100) / 100;
  const personalPercent = personalLimit > 0 ? Math.round((totalSpent / personalLimit) * 1000) / 10 : 0;

  let status = 'SAFE';
  if (totalSpent > personalLimit) {
    status = 'EXCEEDED';
  } else if (totalSpent >= thresholdAmount) {
    status = 'WARNING';
  }

  return {
    totalSpent,
    transactionCount,
    personalLimit,
    cardLimit,
    alertThreshold,
    thresholdAmount,
    remainingPersonal: Math.max(0, Math.round((personalLimit - totalSpent) * 100) / 100),
    exceededLimitBy: Math.max(0, Math.round((totalSpent - personalLimit) * 100) / 100),
    exceededThresholdBy: Math.max(0, Math.round((totalSpent - thresholdAmount) * 100) / 100),
    personalPercent,
    status,
    isThresholdExceeded: totalSpent >= thresholdAmount,
    isLimitExceeded: totalSpent > personalLimit,
    currencySymbol: user.currencySymbol || '₹',
    cardName: user.cardName || 'Primary Credit Card',
    cardLast4: user.cardLast4 || '••••',
    billingCycleDay: user.billingCycleDay || 1,
    cycleStart: cycleStart.toISOString(),
    cycleEnd: cycleEnd.toISOString(),
  };
}

/**
 * GET /api/transactions/email-webhook
 * Allows Apps Script to verify connectivity and inspect current cycle status.
 */
export async function GET(request) {
  try {
    const { user, errorResponse } = await authenticateSyncToken(request);
    if (errorResponse) return errorResponse;

    const cycleSummary = await buildCycleSummary(user);

    return NextResponse.json({
      success: true,
      user: {
        name: user.name,
        email: user.email,
      },
      cycleSummary,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/transactions/email-webhook
 * Accepts a batch (`{ transactions: [...] }`) or single email payload from Google Apps Script,
 * deduplicates via `externalId`, saves transactions, and returns the updated billing cycle summary.
 */
export async function POST(request) {
  try {
    const { user, errorResponse } = await authenticateSyncToken(request);
    if (errorResponse) return errorResponse;

    const body = await parseJsonBody(request, 1024 * 1024);
    if (!body) {
      return NextResponse.json(
        { success: false, message: 'Invalid JSON request body' },
        { status: 400 }
      );
    }

    const rawItems = Array.isArray(body.transactions) ? body.transactions : [body];

    if (rawItems.length > MAX_EMAIL_WEBHOOK_ITEMS) {
      return NextResponse.json(
        {
          success: false,
          message: `Email webhook batch size cannot exceed ${MAX_EMAIL_WEBHOOK_ITEMS} transactions.`,
        },
        { status: 400 }
      );
    }

    if (rawItems.length === 0) {
      const cycleSummary = await buildCycleSummary(user);
      return NextResponse.json({
        success: true,
        syncedCount: 0,
        skippedCount: 0,
        ignoredCount: 0,
        syncedTransactions: [],
        cycleSummary,
      });
    }

    const syncedTransactions = [];
    let skippedCount = 0;
    let ignoredCount = 0;
    const ignoredReasons = [];

    for (const item of rawItems) {
      if (!item || typeof item !== 'object') {
        ignoredCount += 1;
        continue;
      }

      const rawExternalId = item.messageId
        ? `gmail:${String(item.messageId).trim()}`
        : item.externalId
        ? String(item.externalId).trim()
        : undefined;
      const externalId = rawExternalId ? rawExternalId.slice(0, 200) : undefined;

      // Deduplicate before parsing/inserting
      if (externalId) {
        const existing = await Transaction.findOne({ user: user._id, externalId }).select('_id');
        if (existing) {
          skippedCount += 1;
          continue;
        }
      }

      // Use pre-parsed fields if provided, or parse from raw email text/subject (with bounded lengths)
      const parsedFromEmail =
        item.textBody || item.subject
          ? parseBankEmail({
              subject: typeof item.subject === 'string' ? item.subject.slice(0, 500) : '',
              textBody: typeof item.textBody === 'string' ? item.textBody.slice(0, 20000) : '',
              emailDate: item.emailDate || item.date,
            })
          : null;

      const numericAmount = Number(item.amount);
      const hasExplicitAmount =
        isFiniteNumber(item.amount) &&
        numericAmount >= 0.01 &&
        numericAmount <= MAX_TRANSACTION_AMOUNT;

      if (!hasExplicitAmount && parsedFromEmail?.skipped) {
        ignoredCount += 1;
        ignoredReasons.push({
          messageId: item.messageId || null,
          reason: parsedFromEmail.reason,
        });
        continue;
      }

      const finalAmount = hasExplicitAmount ? numericAmount : parsedFromEmail?.amount;
      if (
        !finalAmount ||
        !Number.isFinite(finalAmount) ||
        finalAmount < 0.01 ||
        finalAmount > MAX_TRANSACTION_AMOUNT
      ) {
        ignoredCount += 1;
        ignoredReasons.push({
          messageId: item.messageId || null,
          reason: 'Missing valid amount',
        });
        continue;
      }

      const explicitMerchant = cleanMerchantCandidate(
        typeof item.merchant === 'string' ? item.merchant : ''
      );
      const hasSpecificParsedMerchant =
        parsedFromEmail &&
        !parsedFromEmail.skipped &&
        parsedFromEmail.merchant &&
        parsedFromEmail.merchant !== 'Card Payment';

      const finalMerchant = hasSpecificParsedMerchant
        ? parsedFromEmail.merchant
        : isValidMerchantCandidate(explicitMerchant)
        ? explicitMerchant
        : parsedFromEmail?.merchant || 'Card Payment';

      const finalCardLast4 =
        (item.cardLast4 && String(item.cardLast4).replace(/\D/g, '').slice(-4)) ||
        parsedFromEmail?.cardLast4 ||
        null;

      const rawDate = item.date || parsedFromEmail?.date || item.emailDate;
      const finalDate = isValidDateInput(rawDate) ? new Date(rawDate) : new Date();

      const finalCategory = ALLOWED_CATEGORIES.includes(item.category)
        ? item.category
        : ALLOWED_CATEGORIES.includes(parsedFromEmail?.category)
        ? parsedFromEmail.category
        : inferCategory(finalMerchant);

      const noteParts = ['Synced via Gmail Apps Script'];
      if (finalCardLast4) noteParts.push(`Card ending ${finalCardLast4}`);
      if (item.subject) noteParts.push(String(item.subject).trim().slice(0, 80));

      const txn = new Transaction({
        user: user._id,
        amount: finalAmount,
        merchant: finalMerchant.slice(0, 100),
        category: finalCategory,
        date: finalDate,
        paymentMethod: 'Credit Card',
        source: 'email_sync',
        ...(externalId ? { externalId } : {}),
      });
      txn.setNotes(noteParts.join(' • '));

      try {
        await txn.save();
        syncedTransactions.push({
          ...formatTransactionResponse(txn),
          cardLast4: finalCardLast4 || user.cardLast4,
        });
      } catch (err) {
        if (err?.code === 11000) {
          skippedCount += 1;
        } else {
          throw err;
        }
      }
    }

    const cycleSummary = await buildCycleSummary(user);

    return NextResponse.json(
      {
        success: true,
        message:
          syncedTransactions.length > 0
            ? `Synced ${syncedTransactions.length} transaction(s).`
            : 'No new transactions to sync.',
        syncedCount: syncedTransactions.length,
        skippedCount,
        ignoredCount,
        ...(ignoredReasons.length > 0 ? { ignoredReasons } : {}),
        syncedTransactions,
        cycleSummary,
      },
      { status: syncedTransactions.length > 0 ? 201 : 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
