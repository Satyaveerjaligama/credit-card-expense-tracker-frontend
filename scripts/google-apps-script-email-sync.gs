/**
 * SwipeSense — Daily Gmail Credit Card Sync & Threshold Alert (Google Apps Script)
 *
 * Setup:
 * 1. Open https://script.google.com and create a new project.
 * 2. Paste this entire file into Code.gs.
 * 3. Go to Project Settings -> Script Properties and add:
 *      - SWIPESENSE_WEBHOOK_URL : https://<your-domain>/swipesense/api/transactions/email-webhook
 *      - SWIPESENSE_SYNC_TOKEN  : <your token generated in SwipeSense Account Settings>
 *      - BANK_SENDER_QUERY      : (optional) e.g. from:(alerts@hdfcbank.net OR credit_cards@icicibank.com)
 *      - ALERT_EMAIL            : (optional) email to receive limit alerts (defaults to your Gmail)
 * 4. Run `installDaily8pmTrigger()` once (or set a Time-driven Daily 8pm-9pm trigger in Triggers UI).
 */

var SYNCED_LABEL_NAME = 'SwipeSense/Synced';

/**
 * Main daily function (scheduled between 8:00 PM and 9:00 PM).
 * Scans unsynced bank emails from yesterday 8:00 PM up to now,
 * syncs them into SwipeSense DB, and sends a limit alert email if threshold is crossed.
 */
function syncDailyCardTransactions() {
  var props = PropertiesService.getScriptProperties();
  var webhookUrl = props.getProperty('SWIPESENSE_WEBHOOK_URL');
  var syncToken = props.getProperty('SWIPESENSE_SYNC_TOKEN');
  var bankSenderQuery = props.getProperty('BANK_SENDER_QUERY') || '';
  var alertEmail = props.getProperty('ALERT_EMAIL') || Session.getActiveUser().getEmail();

  if (!webhookUrl || !syncToken) {
    throw new Error('Missing SWIPESENSE_WEBHOOK_URL or SWIPESENSE_SYNC_TOKEN in Script Properties.');
  }

  var now = new Date();
  var prevDay8pm = getPreviousDay8pm_(now);
  var afterEpochSec = Math.floor(prevDay8pm.getTime() / 1000);

  // Build Gmail search query: unsynced emails since yesterday 8:00 PM
  var labelSearchToken = SYNCED_LABEL_NAME.replace(/\//g, '-');
  var queryParts = [
    'after:' + afterEpochSec,
    '-label:' + labelSearchToken,
    '(credit card OR card ending OR spent OR debited OR txn)',
  ];
  if (bankSenderQuery.trim()) {
    queryParts.unshift('(' + bankSenderQuery.trim() + ')');
  }

  var searchQuery = queryParts.join(' ');
  Logger.log('Gmail Search Query: ' + searchQuery);

  var threads = GmailApp.search(searchQuery, 0, 50);
  if (!threads || threads.length === 0) {
    Logger.log('No unsynced bank emails found since ' + prevDay8pm.toISOString() + '. Leaving it.');
    return;
  }

  var candidatePayloads = [];
  var processedThreads = [];

  for (var t = 0; t < threads.length; t++) {
    var thread = threads[t];
    var messages = thread.getMessages();
    var threadHadCandidate = false;

    for (var m = 0; m < messages.length; m++) {
      var msg = messages[m];
      var msgDate = msg.getDate();

      // Strictly enforce [previous day 8 PM .. now] window
      if (msgDate < prevDay8pm || msgDate > now) {
        continue;
      }

      var subject = msg.getSubject() || '';
      var plainBody = msg.getPlainBody() || '';
      var parsed = parseCardEmailLocally_(subject, plainBody, msgDate);

      if (parsed.skipped) {
        Logger.log('Skipped message ' + msg.getId() + ': ' + parsed.reason);
        continue;
      }

      candidatePayloads.push({
        messageId: msg.getId(),
        emailDate: msgDate.toISOString(),
        subject: subject,
        textBody: plainBody.slice(0, 2500),
        amount: parsed.amount,
        merchant: parsed.merchant,
        cardLast4: parsed.cardLast4,
        date: parsed.dateIso,
      });
      threadHadCandidate = true;
    }

    if (threadHadCandidate) {
      processedThreads.push(thread);
    }
  }

  // Step 2: If there are no transactions to sync, leave it.
  if (candidatePayloads.length === 0) {
    Logger.log('No valid card spend transactions extracted. Leaving it.');
    return;
  }

  // Push extracted transactions to SwipeSense backend DB
  var response = UrlFetchApp.fetch(webhookUrl, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      'x-sync-token': syncToken,
    },
    payload: JSON.stringify({ transactions: candidatePayloads }),
    muteHttpExceptions: true,
  });

  var statusCode = response.getResponseCode();
  var responseText = response.getContentText();

  if (statusCode < 200 || statusCode >= 300) {
    throw new Error('SwipeSense webhook failed (' + statusCode + '): ' + responseText);
  }

  var result = JSON.parse(responseText);
  Logger.log(
    'Sync complete -> syncedCount=' +
      result.syncedCount +
      ', skippedCount=' +
      result.skippedCount +
      ', ignoredCount=' +
      result.ignoredCount
  );

  // Label processed threads so they aren't re-processed in future triggers
  var syncedLabel = getOrCreateLabel_(SYNCED_LABEL_NAME);
  for (var i = 0; i < processedThreads.length; i++) {
    processedThreads[i].addLabel(syncedLabel);
  }

  // Step 2 check: Only check & alert if transactions were synced during THIS trigger
  if (!result.syncedCount || result.syncedCount === 0) {
    Logger.log('No new transactions synced in this trigger. Leaving it.');
    return;
  }

  var summary = result.cycleSummary;
  if (summary && summary.isThresholdExceeded && alertEmail) {
    sendThresholdAlertEmail_(alertEmail, summary, result.syncedTransactions || []);
    Logger.log('Threshold alert email sent to ' + alertEmail);
  } else {
    Logger.log('Cycle spend is within threshold (' + (summary ? summary.personalPercent : 0) + '%). No alert needed.');
  }
}

/**
 * Returns a Date representing yesterday at 20:00:00 (8:00 PM) in the script's timezone.
 */
function getPreviousDay8pm_(referenceDate) {
  var d = new Date(referenceDate.getTime());
  d.setDate(d.getDate() - 1);
  d.setHours(20, 0, 0, 0);
  return d;
}

/**
 * Extract amount, card ending (last 4), merchant, and transaction time from a bank email.
 */
function parseCardEmailLocally_(subject, body, emailDate) {
  var combined = (subject + '\n' + body)
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(^|[\s(])\*+([^*\n]+?)\*+(?=[\s).,;:]|$)/g, '$1$2')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!combined) {
    return { skipped: true, reason: 'Empty body' };
  }

  if (
    /\b(otp|one time password|verification code|declined|failed|unsuccessful|payment received|thank you for your payment|e-statement|statement is ready|refund|cashback credited)\b/i.test(
      combined
    )
  ) {
    return { skipped: true, reason: 'Non-spend alert email' };
  }

  if (!/\b(spent|debited|txn|transaction|purchase|charged|paid|used at)\b/i.test(combined)) {
    return { skipped: true, reason: 'No spend keyword found' };
  }

  // Strip available limit/balance text so regex doesn't pick up remaining limit
  var withoutLimits = combined.replace(
    /(?:avail(?:able)?|avl)\.?\s*(?:credit\s*)?(?:bal(?:ance)?|limit|lmt)\s*(?:is|:)?\s*(?:INR|Rs\.?|₹|USD|\$)?\s*[\d,]+(?:\.\d{1,2})?/gi,
    ' '
  );

  // 1. Amount
  var amountMatch =
    withoutLimits.match(
      /(?:spent|debited|txn|transaction|purchase|charged|paid)(?:\s+(?:of|for|amount))?\s*(?:INR|Rs\.?|₹|USD|\$)\s*([\d,]+(?:\.\d{1,2})?)/i
    ) || withoutLimits.match(/(?:INR|Rs\.?|₹|USD|\$)\s*([\d,]+(?:\.\d{1,2})?)/i);

  var amount = amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : null;
  if (!amount || isNaN(amount) || amount < 0.01) {
    return { skipped: true, reason: 'No valid amount found' };
  }

  // 2. Card Last 4
  var cardMatch = combined.match(
    /(?:card\s*(?:no\.?|number)?\s*(?:ending(?:\s+with)?|xx+|\*+)?|ending(?:\s+with)?|xx|\*{2,4})\s*[-:]?\s*(\d{4})\b/i
  );
  var cardLast4 = cardMatch ? cardMatch[1] : null;

  // 3. Merchant / Payee
  var merchant = extractMerchantLocally_(withoutLimits);

  // 4. Transaction Date & Time (fallback to email timestamp)
  var txnDate = emailDate;
  var dateTimeMatch = withoutLimits.match(
    /\b(\d{1,2})[-/\s](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-/\s,]+(\d{2,4})(?:[\s,at]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?/i
  );
  if (dateTimeMatch) {
    var yr = dateTimeMatch[3].length === 2 ? '20' + dateTimeMatch[3] : dateTimeMatch[3];
    var parsed = new Date(
      dateTimeMatch[1] + ' ' + dateTimeMatch[2] + ' ' + yr + (dateTimeMatch[4] ? ' ' + dateTimeMatch[4] : '')
    );
    if (!isNaN(parsed.getTime())) {
      txnDate = parsed;
    }
  }

  return {
    skipped: false,
    amount: amount,
    merchant: merchant,
    cardLast4: cardLast4,
    dateIso: txnDate.toISOString(),
  };
}

function cleanMerchantCandidate_(raw) {
  if (!raw) return '';
  return raw
    .replace(/^[\s*"'`_:-]+|[\s*"'`_:-]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isValidMerchantCandidate_(candidate) {
  if (!candidate || candidate.length < 2) return false;
  if (!/[A-Za-z]{2,}/.test(candidate)) return false;
  if (
    /^(?:\d{1,2}:\d{2}|(?:inr|rs\.?|usd)\b|\$|₹|\d+(?:[.,]\d+)?$|inform|notify|advise|confirm|alert|remind|update|request|avail|availing|know|view|check|click|report|block|call|contact|learn|your|the|this|that|you|our|us|any|card|credit\s+card|debit\s+card|account|bank)\b/i.test(
      candidate
    )
  ) {
    return false;
  }
  if (/^(card|credit card|your card|account|merchant|payee|unknown)$/i.test(candidate)) {
    return false;
  }
  return true;
}

function extractMerchantLocally_(text) {
  var stopBefore =
    '(?=\\s+(?:on|dated|date|ref|utr|avl|avail|available|for\\s+any|if\\s+not|not\\s+you|via|from|ending|card)\\b|[.,;\\n]|$)';
  var patterns = [
    new RegExp(
      '\\b(?:merchant(?:\\s+name)?|payee|beneficiary|vendor)\\s*[:\\-]\\s*([^\\n.,;]{2,60}?)' + stopBefore,
      'gi'
    ),
    new RegExp(
      '\\b(?:towards|info\\s*[:\\-]?|vpa\\s*[:\\-]?)\\s+\\*?([A-Za-z0-9][A-Za-z0-9\\s&\'.*/_-]{1,50}?)' + stopBefore,
      'gi'
    ),
    new RegExp(
      '\\b(?:spent|used|charged|purchase|purchased|transaction|txn|debited|paid)\\s+(?:at|to)\\s+\\*?([A-Za-z0-9][A-Za-z0-9\\s&\'.*/_-]{1,50}?)' + stopBefore,
      'gi'
    ),
    new RegExp(
      '\\b(?:at|to)\\s+\\*?([A-Za-z0-9][A-Za-z0-9\\s&\'.*/_-]{1,50}?)' + stopBefore,
      'gi'
    ),
  ];

  for (var i = 0; i < patterns.length; i++) {
    var re = patterns[i];
    var m;
    while ((m = re.exec(text)) !== null) {
      var candidate = cleanMerchantCandidate_(m[1]);
      if (isValidMerchantCandidate_(candidate)) {
        return candidate.slice(0, 100);
      }
    }
  }

  return 'Card Payment';
}

/**
 * Send threshold exceeded / warning summary email to the user.
 */
function sendThresholdAlertEmail_(recipientEmail, summary, syncedTransactions) {
  var currency = summary.currencySymbol || '₹';
  var isExceeded = summary.isLimitExceeded;
  var statusLabel = isExceeded ? 'PERSONAL LIMIT EXCEEDED' : 'THRESHOLD WARNING REACHED';
  var subjectPrefix = isExceeded ? '🚨 SwipeSense Alert' : '⚠️ SwipeSense Alert';

  var subject =
    subjectPrefix +
    ': ' +
    summary.personalPercent +
    '% of monthly budget spent (' +
    currency +
    formatNum_(summary.totalSpent) +
    ' / ' +
    currency +
    formatNum_(summary.personalLimit) +
    ')';

  var tz = Session.getScriptTimeZone();
  var cycleStartStr = Utilities.formatDate(new Date(summary.cycleStart), tz, 'dd MMM yyyy');
  var cycleEndStr = Utilities.formatDate(new Date(summary.cycleEnd), tz, 'dd MMM yyyy');

  var txnRowsHtml = '';
  var txnRowsText = '';
  for (var i = 0; i < syncedTransactions.length; i++) {
    var t = syncedTransactions[i];
    var timeStr = Utilities.formatDate(new Date(t.date), tz, 'dd MMM, hh:mm a');
    var cardStr = t.cardLast4 ? '•••• ' + t.cardLast4 : '•••• ' + summary.cardLast4;

    txnRowsHtml +=
      '<tr>' +
      '<td style="padding:8px;border-bottom:1px solid #e7ece8;">' + timeStr + '</td>' +
      '<td style="padding:8px;border-bottom:1px solid #e7ece8;font-weight:600;">' + escapeHtml_(t.merchant) + '</td>' +
      '<td style="padding:8px;border-bottom:1px solid #e7ece8;">' + escapeHtml_(t.category || 'Other') + '</td>' +
      '<td style="padding:8px;border-bottom:1px solid #e7ece8;">' + cardStr + '</td>' +
      '<td style="padding:8px;border-bottom:1px solid #e7ece8;text-align:right;font-weight:700;">' + currency + formatNum_(t.amount) + '</td>' +
      '</tr>';

    txnRowsText +=
      '- ' + timeStr + ' | ' + t.merchant + ' (' + (t.category || 'Other') + ') | Card ' + cardStr + ' | ' + currency + formatNum_(t.amount) + '\n';
  }

  var plainBody =
    statusLabel + '\n\n' +
    'Card: ' + summary.cardName + ' (ending ' + summary.cardLast4 + ')\n' +
    'Billing Cycle: ' + cycleStartStr + ' to ' + cycleEndStr + '\n' +
    'Total Spent This Cycle: ' + currency + formatNum_(summary.totalSpent) + ' (' + summary.personalPercent + '%)\n' +
    'Alert Threshold (' + summary.alertThreshold + '%): ' + currency + formatNum_(summary.thresholdAmount) + '\n' +
    'Personal Monthly Limit: ' + currency + formatNum_(summary.personalLimit) + '\n' +
    (isExceeded
      ? 'Exceeded Limit By: ' + currency + formatNum_(summary.exceededLimitBy) + '\n\n'
      : 'Remaining Before Limit: ' + currency + formatNum_(summary.remainingPersonal) + '\n\n') +
    'Transactions Synced in Today\'s Run (' + syncedTransactions.length + '):\n' +
    txnRowsText;

  var accentBg = isExceeded ? '#FCF4F3' : '#FEF9EE';
  var accentBorder = isExceeded ? '#F1C3BF' : '#FBE2AF';
  var accentText = isExceeded ? '#913632' : '#945F0F';

  var htmlBody =
    '<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#1C2520;">' +
    '<div style="background:' + accentBg + ';border:1px solid ' + accentBorder + ';border-radius:10px;padding:16px 20px;margin-bottom:16px;">' +
    '<div style="font-size:12px;font-weight:700;color:' + accentText + ';letter-spacing:0.04em;">' + statusLabel + '</div>' +
    '<h2 style="margin:6px 0 8px;font-size:20px;color:#1C2520;">You have ' + (isExceeded ? 'exceeded your monthly limit' : 'crossed your spending threshold') + '</h2>' +
    '<p style="margin:0;font-size:14px;color:#58655F;">Your latest daily Gmail sync added <strong>' + syncedTransactions.length + '</strong> transaction(s) on <strong>' + escapeHtml_(summary.cardName) + ' (ending ' + escapeHtml_(summary.cardLast4) + ')</strong>.</p>' +
    '</div>' +
    '<table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:14px;border:1px solid #e7ece8;">' +
    '<tr><td style="padding:10px;border-bottom:1px solid #e7ece8;color:#58655F;">Card Ending With</td><td style="padding:10px;border-bottom:1px solid #e7ece8;font-weight:700;text-align:right;">•••• ' + escapeHtml_(summary.cardLast4) + ' (' + escapeHtml_(summary.cardName) + ')</td></tr>' +
    '<tr><td style="padding:10px;border-bottom:1px solid #e7ece8;color:#58655F;">Billing Cycle</td><td style="padding:10px;border-bottom:1px solid #e7ece8;text-align:right;">' + cycleStartStr + ' – ' + cycleEndStr + '</td></tr>' +
    '<tr><td style="padding:10px;border-bottom:1px solid #e7ece8;color:#58655F;">Total Spent This Cycle</td><td style="padding:10px;border-bottom:1px solid #e7ece8;font-weight:700;color:' + accentText + ';text-align:right;">' + currency + formatNum_(summary.totalSpent) + ' (' + summary.personalPercent + '%)</td></tr>' +
    '<tr><td style="padding:10px;border-bottom:1px solid #e7ece8;color:#58655F;">Threshold Amount (' + summary.alertThreshold + '%)</td><td style="padding:10px;border-bottom:1px solid #e7ece8;font-weight:600;text-align:right;">' + currency + formatNum_(summary.thresholdAmount) + '</td></tr>' +
    '<tr><td style="padding:10px;border-bottom:1px solid #e7ece8;color:#58655F;">Personal Monthly Limit</td><td style="padding:10px;border-bottom:1px solid #e7ece8;font-weight:600;text-align:right;">' + currency + formatNum_(summary.personalLimit) + '</td></tr>' +
    '<tr><td style="padding:10px;color:#58655F;">' + (isExceeded ? 'Exceeded Limit By' : 'Remaining Before Limit') + '</td><td style="padding:10px;font-weight:700;text-align:right;">' + currency + formatNum_(isExceeded ? summary.exceededLimitBy : summary.remainingPersonal) + '</td></tr>' +
    '</table>' +
    '<h3 style="font-size:15px;margin:0 0 8px;">Transactions Synced in This Run</h3>' +
    '<table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e7ece8;">' +
    '<thead><tr style="background:#F4F8F5;text-align:left;">' +
    '<th style="padding:8px;border-bottom:1px solid #e7ece8;">Time</th>' +
    '<th style="padding:8px;border-bottom:1px solid #e7ece8;">Merchant</th>' +
    '<th style="padding:8px;border-bottom:1px solid #e7ece8;">Category</th>' +
    '<th style="padding:8px;border-bottom:1px solid #e7ece8;">Card</th>' +
    '<th style="padding:8px;border-bottom:1px solid #e7ece8;text-align:right;">Amount</th>' +
    '</tr></thead><tbody>' + txnRowsHtml + '</tbody></table>' +
    '</div>';

  MailApp.sendEmail({
    to: recipientEmail,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
  });
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function formatNum_(n) {
  return Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Run this once manually in Apps Script to schedule `syncDailyCardTransactions`
 * to run every day between 8:00 PM and 9:00 PM in the script's timezone.
 */
function installDaily8pmTrigger() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'syncDailyCardTransactions') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }

  ScriptApp.newTrigger('syncDailyCardTransactions')
    .timeBased()
    .everyDays(1)
    .atHour(20) // 8:00 PM - 9:00 PM window
    .create();

  Logger.log('Installed daily 8 PM - 9 PM trigger for syncDailyCardTransactions.');
}

/**
 * Separate manual / catch-up function (does not disturb `syncDailyCardTransactions`).
 * Fetches the user's current billing cycle range from SwipeSense, scans all unsynced
 * bank emails within `[cycleStart .. now]`, and updates the SwipeSense DB.
 */
function syncCurrentBillingCycleTransactions() {
  var props = PropertiesService.getScriptProperties();
  var webhookUrl = props.getProperty('SWIPESENSE_WEBHOOK_URL');
  var syncToken = props.getProperty('SWIPESENSE_SYNC_TOKEN');
  var bankSenderQuery = props.getProperty('BANK_SENDER_QUERY') || '';

  if (!webhookUrl || !syncToken) {
    throw new Error('Missing SWIPESENSE_WEBHOOK_URL or SWIPESENSE_SYNC_TOKEN in Script Properties.');
  }

  // 1. Fetch active billing cycle start/end from SwipeSense
  var statusResponse = UrlFetchApp.fetch(webhookUrl, {
    method: 'get',
    headers: {
      'x-sync-token': syncToken,
    },
    muteHttpExceptions: true,
  });

  var statusCode = statusResponse.getResponseCode();
  var statusText = statusResponse.getContentText();
  if (statusCode < 200 || statusCode >= 300) {
    throw new Error('Failed to fetch billing cycle from SwipeSense (' + statusCode + '): ' + statusText);
  }

  var statusJson = JSON.parse(statusText);
  var cycleSummary = statusJson.cycleSummary;
  if (!cycleSummary || !cycleSummary.cycleStart) {
    throw new Error('Invalid cycleSummary returned by SwipeSense.');
  }

  var now = new Date();
  var cycleStart = new Date(cycleSummary.cycleStart);
  var afterEpochSec = Math.floor(cycleStart.getTime() / 1000);

  // 2. Search all unsynced bank emails since billing cycle start
  var labelSearchToken = SYNCED_LABEL_NAME.replace(/\//g, '-');
  var queryParts = [
    'after:' + afterEpochSec,
    '-label:' + labelSearchToken,
    '(credit card OR card ending OR spent OR debited OR txn)',
  ];
  if (bankSenderQuery.trim()) {
    queryParts.unshift('(' + bankSenderQuery.trim() + ')');
  }

  var searchQuery = queryParts.join(' ');
  Logger.log('Billing Cycle Sync Window: ' + cycleStart.toISOString() + ' -> ' + now.toISOString());
  Logger.log('Gmail Search Query: ' + searchQuery);

  var candidatePayloads = [];
  var processedThreads = [];
  var pageSize = 50;
  var offset = 0;

  while (true) {
    var threads = GmailApp.search(searchQuery, offset, pageSize);
    if (!threads || threads.length === 0) {
      break;
    }

    for (var t = 0; t < threads.length; t++) {
      var thread = threads[t];
      var messages = thread.getMessages();
      var threadHadCandidate = false;

      for (var m = 0; m < messages.length; m++) {
        var msg = messages[m];
        var msgDate = msg.getDate();

        if (msgDate < cycleStart || msgDate > now) {
          continue;
        }

        var subject = msg.getSubject() || '';
        var plainBody = msg.getPlainBody() || '';
        var parsed = parseCardEmailLocally_(subject, plainBody, msgDate);

        if (parsed.skipped) {
          Logger.log('Skipped message ' + msg.getId() + ': ' + parsed.reason);
          continue;
        }

        candidatePayloads.push({
          messageId: msg.getId(),
          emailDate: msgDate.toISOString(),
          subject: subject,
          textBody: plainBody.slice(0, 2500),
          amount: parsed.amount,
          merchant: parsed.merchant,
          cardLast4: parsed.cardLast4,
          date: parsed.dateIso,
        });
        threadHadCandidate = true;
      }

      if (threadHadCandidate) {
        processedThreads.push(thread);
      }
    }

    if (threads.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  if (candidatePayloads.length === 0) {
    Logger.log('No unsynced card transactions found in the current billing cycle.');
    return {
      success: true,
      syncedCount: 0,
      skippedCount: 0,
      ignoredCount: 0,
      cycleSummary: cycleSummary,
    };
  }

  // 3. Push extracted transactions to SwipeSense DB in batches of 50
  var totalSynced = 0;
  var totalSkipped = 0;
  var totalIgnored = 0;
  var latestSummary = cycleSummary;
  var batchSize = 50;

  for (var start = 0; start < candidatePayloads.length; start += batchSize) {
    var batch = candidatePayloads.slice(start, start + batchSize);
    var postRes = UrlFetchApp.fetch(webhookUrl, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        'x-sync-token': syncToken,
      },
      payload: JSON.stringify({ transactions: batch }),
      muteHttpExceptions: true,
    });

    var postCode = postRes.getResponseCode();
    var postText = postRes.getContentText();
    if (postCode < 200 || postCode >= 300) {
      throw new Error('SwipeSense batch sync failed (' + postCode + '): ' + postText);
    }

    var postJson = JSON.parse(postText);
    totalSynced += postJson.syncedCount || 0;
    totalSkipped += postJson.skippedCount || 0;
    totalIgnored += postJson.ignoredCount || 0;
    if (postJson.cycleSummary) {
      latestSummary = postJson.cycleSummary;
    }
  }

  // 4. Label all processed threads so they aren't re-processed later
  var syncedLabel = getOrCreateLabel_(SYNCED_LABEL_NAME);
  for (var i = 0; i < processedThreads.length; i++) {
    processedThreads[i].addLabel(syncedLabel);
  }

  Logger.log(
    'Billing cycle sync complete -> synced=' +
      totalSynced +
      ', skipped(duplicates)=' +
      totalSkipped +
      ', ignored=' +
      totalIgnored +
      ', cycleTotalSpent=' +
      (latestSummary.currencySymbol || '₹') +
      latestSummary.totalSpent
  );

  return {
    success: true,
    syncedCount: totalSynced,
    skippedCount: totalSkipped,
    ignoredCount: totalIgnored,
    cycleSummary: latestSummary,
  };
}

/**
 * Web App endpoint so the SwipeSense UI "Sync Emails" button can trigger a sync anytime.
 * Deploy via: Deploy -> New deployment -> Web app -> Execute as: Me, Who has access: Anyone.
 */
function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var expectedToken = props.getProperty('SWIPESENSE_SYNC_TOKEN');
    var payload = {};

    if (e && e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    }

    if (!expectedToken || payload.syncToken !== expectedToken) {
      return ContentService.createTextOutput(
        JSON.stringify({ success: false, message: 'Unauthorized sync request.' })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var result = syncCurrentBillingCycleTransactions();
    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(
      ContentService.MimeType.JSON
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ success: false, message: err && err.message ? err.message : String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
