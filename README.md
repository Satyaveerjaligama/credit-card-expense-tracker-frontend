# SwipeSense — Credit Card Expense, Limit & Email Sync Tracker

**SwipeSense** is a full-stack personal finance and credit card discipline web application built with **Next.js (App Router)**, **React**, **MongoDB/Mongoose**, and **Google Apps Script**.

Credit cards typically grant high credit lines (e.g., ₹1,00,000+) while billing statements arrive only once a month, making it easy to overspend. SwipeSense adds a **dual-limit safety layer** on top of your credit card—tracking real-time spend against a self-imposed **Personal Spending Limit** within your custom billing cycle, firing visual & email alerts when thresholds are crossed, and syncing card alert emails directly from Gmail without ever sharing bank login credentials.

---

## Table of Contents

- [Features](#features)
- [Technologies Used](#technologies-used)
- [Application Code Structure](#application-code-structure)
- [Getting Started (Local Setup)](#getting-started-local-setup)
- [Email Sync & Daily Trigger Setup (Step-by-Step)](#email-sync--daily-trigger-setup-step-by-step)
  - [How Email Sync Works](#how-email-sync-works)
  - [Step 1: Generate Webhook Credentials in SwipeSense](#step-1-generate-webhook-credentials-in-swipesense)
  - [Step 2: Create & Configure the Google Apps Script](#step-2-create--configure-the-google-apps-script)
  - [Step 3: Authorize Permissions & Install the Daily Trigger](#step-3-authorize-permissions--install-the-daily-trigger)
  - [Step 4: Deploy as Web App (Enable Dashboard "Sync Emails" Button)](#step-4-deploy-as-web-app-enable-dashboard-sync-emails-button)
  - [Step 5: Verify, Deduplication & Filtering Rules](#step-5-verify-deduplication--filtering-rules)
  - [Troubleshooting Email Sync](#troubleshooting-email-sync)
- [API Reference](#api-reference)
- [Data Models & Security Architecture](#data-models--security-architecture)
- [Design System & Conventions](#design-system--conventions)

---

## Features

### 1. Dual-Limit Budget Guard & Real-Time Alerts
- **Bank Credit Limit (Hard Limit):** Tracks total available credit line with a **privacy mask toggle** (show/hide eye button) on the dashboard.
- **Personal Spending Limit (Soft Limit):** Self-imposed monthly budget ceiling (e.g., ₹10,000) tracked within your exact billing cycle.
- **Three-Tier Status Engine:**
  - `SAFE`: Spend is below your alert threshold.
  - `WARNING`: Spend meets or exceeds your customizable threshold (e.g., `80%`), displaying an amber caution banner.
  - `EXCEEDED`: Spend surpasses `100%` of your personal limit, triggering a pulsing rose alert banner.
- **Custom Billing Cycle Support:** Set any billing cycle start day (`1`–`28`) so cycle totals align with your statement cycle (e.g., 15th of one month to 14th of the next).

### 2. Multi-Channel Expense Tracking
- **Manual Entry:** Record expenses with amount, merchant, 11 predefined categories (`Dining`, `Shopping`, `Groceries`, `Utilities`, `Travel`, `Entertainment`, `Healthcare`, `Education`, `Subscriptions`, `Fuel`, `Other`), date picker, and encrypted description/notes (defaults `paymentMethod` to `Credit Card`).
- **Built-in Bank SMS Parser:** Paste raw transaction SMS messages (includes 1-click sample presets for HDFC, ICICI, and Axis Bank) to automatically extract amount, merchant, card last-4 digits, and category before saving.
- **Automated Gmail Sync (Google Apps Script):**
  - **Scheduled Daily Trigger:** Automatically scans Gmail every day between **8:00 PM – 9:00 PM**, parses credit card debit emails since the previous day at 8:00 PM, pushes them to SwipeSense, and emails you an HTML + plain-text threshold alert if your budget threshold or limit is crossed.
  - **On-Demand UI Sync:** Click **Sync Emails** on the dashboard anytime to scan all unsynced emails for the active billing cycle via your deployed Apps Script Web App.
- **In-App Tracking Guide (`Tracking Options`):** Modal summarizing SwipeSense's active tracking workflows (Gmail Apps Script sync, Bank SMS parser, and manual entry).
- **Bulk Statement Import API:** Backend endpoint (`POST /swipesense/api/transactions/bulk-import`) for programmatic batch insertion (API-only; no file upload UI).
- **Collapsible Multi-Criteria Filtering, Refresh, Edit & Delete:** Expand the **Filters** panel in the Recent Transactions header to filter by **Merchant** (900 ms debounced search), **Category**, **Source** (`Manual`, `Bank SMS`, `Email Sync`), **Single Date**, or **Date Range** (`From` / `To`, timezone-aware). Active filters display removable chips, matching count, and filtered total even when collapsed. Click **Refresh Data** to reload latest MongoDB totals and transactions, paginate results (`15` per page), edit existing entries, or delete with a confirmation modal.

### 3. Analytics & Cycle-wise Spending History (`/history`)
- **Cycle-Anchored Timeframe Selector:** Switch between **Last 3, 6, or 12 billing cycles** aligned to your configured `billingCycleDay` (e.g., `16th – 15th` when `billingCycleDay = 16`, or `1st – End of month` when `1`).
- **Native SVG Bar Chart:** Zero-dependency interactive bar chart displaying cycle-by-cycle spending against a dashed **Personal Limit Cap** reference line, color-coded sage (within limit) vs. rose (over limit), with hover tooltips. Click any bar or table row to filter the category breakdown to that specific billing cycle.
- **KPI Summary & Breakdown:** Average cycle spend, peak spending cycle, active budget cap & cycle schedule, total period spend, billing cycles performance table, and cycle-scoped category distribution bars.

### 4. Interactive Limit Simulator (`/limits`)
- Configure bank limit, personal limit, alert threshold slider (`50%`–`95%` in UI; `10%`–`100%` supported by API), billing cycle day (`1`–`28`), currency symbol (`₹`, `$`, `€`, `£`, `AED`), and card name.
- **Live Limit Warning Preview:** Drag a simulation slider or click quick presets (`50% Safe`, `Approaching Alert`, `Exceeded Limit`) to preview dashboard warning banners and progress bars before saving.

### 5. Security, Privacy & Theming
- **Field-Level AES-256-GCM Encryption:** Transaction notes, card last-4 digits, stored sync tokens, and Apps Script Web App URLs are encrypted using unique 16-byte random IVs and authentication tags (`iv:authTag:ciphertext`).
- **Password & Session Security:** Passwords hashed with `bcryptjs` (12 salt rounds); sessions authenticated via signed JWTs (`Authorization: Bearer` header or `token` cookie).
- **Zero-Credential Webhook Sync:** Automated Gmail sync uses a revocable, per-user `sws_...` sync token (`x-sync-token` header) stored as a SHA-256 hash (`syncTokenHash`) for O(1) verification—your account password is never exposed to scripts.
- **Rate Limiting & HTTP Security Headers:** Sliding-window in-memory rate limiting (`src/lib/server/rateLimit.js`) across auth, webhook, SMS parsing, sync trigger, and API routes, paired with strict security headers and `no-store` API caching in `next.config.mjs`.
- **Dark & Light Theme Persistence:** Defaults to a matte obsidian dark palette with a light pastel sage toggle in the navbar, persisted per authenticated user via `PUT /swipesense/api/auth/theme`.

---

## Technologies Used

| Layer | Technology | Version / Details |
|---|---|---|
| **Framework** | Next.js (App Router) | `16.3.8` (`basePath: '/swipesense'`) |
| **UI Library** | React & React DOM | `19.2.8` |
| **Language** | JavaScript (ES6+) | Path alias `@/*` → `./src/*` via `jsconfig.json` |
| **Styling** | Vanilla CSS & CSS Modules | Custom Pastel Sage & Lavender design system (`globals.css`, **no Tailwind CSS**) |
| **Typography** | Google Fonts | `Plus Jakarta Sans` (UI) & `JetBrains Mono` (numbers/tokens) |
| **Icons** | `lucide-react` | `^1.50.0` |
| **Backend API** | Next.js Route Handlers | Integrated REST API under `/swipesense/api/*` |
| **Database & ODM** | MongoDB + Mongoose | `^9.13.2` with cached global connection (`src/lib/server/db.js`) |
| **Authentication** | `jsonwebtoken` + `bcryptjs` | `^9.0.3` (JWT) and `^3.0.3` (12-round password hashing) |
| **Encryption** | Node.js `crypto` | `aes-256-gcm` field encryption + `sha256` sync token hashing |
| **Email Automation** | Google Apps Script | `GmailApp`, `UrlFetchApp`, `MailApp`, `PropertiesService`, `ScriptApp` |
| **Linting** | ESLint | `^9` with `eslint-config-next` (`16.3.8`) |

---

## Application Code Structure

```text
frontend/
├── .env.example                          # Environment variable template
├── .env.local                            # Local secrets (gitignored)
├── eslint.config.mjs                     # ESLint 9 flat config
├── jsconfig.json                         # "@/*" -> "./src/*" import alias
├── next.config.mjs                       # Next.js config (sets basePath: '/swipesense')
├── package.json                          # Dependencies & npm scripts
├── AGENTS.md                             # AI codebase & architecture reference
├── CLAUDE.md                             # Imports AGENTS.md
├── public/                               # Static SVG assets
├── scripts/
│   └── google-apps-script-email-sync.gs  # Complete Google Apps Script for Gmail sync & daily trigger
└── src/
    ├── app/
    │   ├── layout.js                     # Root shell, AuthProvider, Navbar, security footer
    │   ├── globals.css                   # Pastel Sage & Lavender CSS tokens, utilities, modals, tables
    │   ├── page.js                       # Dashboard ("/") — metrics, alerts, Sync Emails, transactions
    │   ├── page.module.css               # Scoped dashboard styles
    │   ├── account/
    │   │   └── page.js                   # Profile, password update, Sync Token & Apps Script URL UI
    │   ├── history/
    │   │   └── page.js                   # Cycle-wise spending analytics, SVG chart, category breakdown
    │   ├── limits/
    │   │   └── page.js                   # Limits, threshold, cycle day, currency & live simulator
    │   ├── login/
    │   │   └── page.js                   # Sign-in page
    │   ├── register/
    │   │   └── page.js                   # Registration & initial card/personal limit onboarding
    │   └── api/
    │       ├── health/route.js           # GET health & security metadata check
    │       ├── auth/
    │       │   ├── login/route.js        # POST authenticate user & return JWT
    │       │   ├── register/route.js     # POST create user account & return JWT
    │       │   ├── me/route.js           # GET current authenticated user profile
    │       │   ├── update-profile/route.js   # PUT update name, cardName, cardLast4
    │       │   ├── update-password/route.js  # PUT verify current password & update hash
    │       │   ├── theme/route.js            # PUT persist user theme ('light' | 'dark')
    │       │   └── sync-token/route.js   # POST generate/rotate, PUT Apps Script URL, DELETE revoke
    │       ├── limits/
    │       │   ├── route.js              # PUT update limits, threshold, billing cycle, currency
    │       │   └── overview/route.js     # GET active cycle spend, percentages & status
    │       ├── transactions/
    │       │   ├── route.js              # GET filtered/paginated list, POST create transaction
    │       │   ├── [id]/route.js         # PUT edit transaction, DELETE remove transaction
    │       │   ├── parse-sms/route.js    # POST parse bank SMS text (optional autoSave)
    │       │   ├── bulk-import/route.js  # POST batch insert statement transactions
    │       │   ├── email-webhook/route.js       # GET cycle status / POST ingest emails via x-sync-token
    │       │   └── trigger-email-sync/route.js  # POST invoke user's Apps Script Web App on demand
    │       └── analytics/
    │           ├── monthly-history/route.js     # GET 3/6/12-cycle spending aggregates
    │           └── categories/route.js          # GET category totals by cycle range or month
    ├── components/
    │   ├── AddTransactionModal.js        # Modal with Manual Entry & Parse Bank SMS tabs
    │   ├── EditTransactionModal.js       # Modal to update existing transaction details
    │   ├── DeleteConfirmationModal.js    # Confirmation dialog before deleting a transaction
    │   ├── TrackingGuideModal.js         # Modal detailing active tracking methods (Gmail sync, SMS, manual)
    │   ├── TransactionFilters.js         # Collapsible filter panel (merchant, category, source, single date/range)
    │   ├── CategorySelect.js             # Searchable custom category dropdown with icons
    │   ├── CustomDropdown.js             # Accessible popover dropdown (currency, timeframe, filters)
    │   ├── DatePickerInput.js            # Custom calendar date picker (full modal & compact clearable modes)
    │   ├── Navbar.js                     # Sticky responsive header, theme toggle, nav pills & mobile drawer
    │   └── PageHeader.js                 # Consistent page header with icon, title & action slot
    ├── context/
    │   ├── AuthContext.js                # Auth state, localStorage persistence, route protection
    │   └── ThemeContext.js               # Dark/light theme state & DB sync for signed-in users
    └── lib/
        ├── api.js                        # Frontend fetch wrapper with Bearer token injection
        ├── formatters.js                 # Indian numbering system formatters (en-IN)
        └── server/
            ├── auth.js                   # JWT signing, request & sync-token auth, error handler
            ├── billingCycle.js           # Billing cycle date range & merchant category inference
            ├── db.js                     # Cached Mongoose MongoDB connection singleton
            ├── emailParser.js            # Server-side bank alert email parser & sanitizer
            ├── rateLimit.js              # In-memory sliding-window rate limiter policies
            ├── security.js               # AES-256-GCM encrypt/decrypt & card masking helpers
            ├── validation.js             # Request validators, allowed enums & date filter boundaries
            └── models/
                ├── User.js               # User schema (limits, encrypted fields, sync tokens)
                └── Transaction.js        # Transaction schema (encrypted notes, externalId index)
```

---

## Getting Started (Local Setup)

### Prerequisites
- **Node.js** `20.x` or later (uses `AbortSignal.timeout`, optional `process.loadEnvFile`)
- **MongoDB** database (MongoDB Atlas URI or local MongoDB instance)
- **npm** (included with Node.js)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Update `.env.local` with your configuration:

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string (e.g., `mongodb+srv://...`) |
| `JWT_SECRET` | Yes | Secret string used to sign JWT session tokens |
| `JWT_EXPIRES_IN` | No | JWT lifetime (defaults to `7d`) |
| `ENCRYPTION_KEY` | Yes | **Exact 64-character hex string** (32 bytes) for AES-256-GCM |
| `NEXT_PUBLIC_BASE_PATH` | No | Overrides `/swipesense` base path for client API calls (note `next.config.mjs` sets `basePath: '/swipesense'`) |
| `NEXT_PUBLIC_API_URL` | No | Overrides API base URL (defaults to `/swipesense/api`) |

Generate a valid 32-byte `ENCRYPTION_KEY`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Run the Application
```bash
# Development server
npm run dev

# Production build & start
npm run build
npm run start

# Run ESLint
npm run lint
```

Open **`http://localhost:3000/swipesense`** in your browser.

---

## Email Sync & Daily Trigger Setup (Step-by-Step)

SwipeSense integrates with **Gmail** using a personal **Google Apps Script** (`scripts/google-apps-script-email-sync.gs`) running inside your own Google account. Your Gmail credentials never leave Google's infrastructure.

### How Email Sync Works

There are **two sync modes** powered by the same script:

1. **Automated Daily Trigger (8:00 PM – 9:00 PM):**
   - `syncDailyCardTransactions()` runs on a daily time-driven trigger.
   - It searches Gmail for unsynced bank alert emails received from **yesterday at 8:00 PM up to now** (`getPreviousDay8pm_`).
   - It parses each email locally, pushes matching transactions to `POST /swipesense/api/transactions/email-webhook` with your `x-sync-token` header, and labels processed Gmail threads as `SwipeSense/Synced`.
   - If **new** transactions were synced during that run **and** your current cycle spend is at or above your alert threshold (`isThresholdExceeded`), Apps Script sends a formatted **HTML + plain-text alert email** via `MailApp.sendEmail()` listing every synced transaction and your remaining/exceeded budget.

2. **On-Demand UI Sync ("Sync Emails" Button on Dashboard):**
   - Clicking **Sync Emails** on the Dashboard calls `POST /swipesense/api/transactions/trigger-email-sync`.
   - The SwipeSense backend decrypts your stored `syncToken` and `appsScriptUrl` and sends a `POST` request to your deployed Google Apps Script Web App (`doPost(e)`).
   - `doPost(e)` verifies `syncToken` and runs `syncCurrentBillingCycleTransactions()`, which fetches your active `cycleStart` from `GET /swipesense/api/transactions/email-webhook`, scans all unsynced bank emails across `[cycleStart .. now]` in batches of 50, pushes them to SwipeSense, labels threads `SwipeSense/Synced`, and returns the updated `cycleSummary` to the UI.

> **Important Network Requirement:** Because Google Apps Script runs on Google's cloud servers, `SWIPESENSE_WEBHOOK_URL` **must be a publicly reachable HTTPS URL** (for example, your deployed Vercel/Render/domain URL or a tunnel URL like ngrok/Cloudflare Tunnel during local testing). Google's servers cannot reach `http://localhost:3000`.

---

### Step 1: Generate Webhook Credentials in SwipeSense

1. Log into SwipeSense and open **Account Settings** (`/swipesense/account`) by clicking your avatar in the top-right navbar.
2. Locate the **Email Sync Webhook (Apps Script)** card.
3. Click **Copy** next to **Webhook Endpoint URL**. It will look like:
   ```text
   https://<your-domain>/swipesense/api/transactions/email-webhook
   ```
4. Click **Generate Sync Token** (or **Rotate Sync Token** if replacing an older one).
5. **Copy the generated `sws_...` token immediately**—for security, the raw token is displayed only once in the UI (the backend stores a SHA-256 hash for incoming webhook verification and an AES-256-GCM encrypted copy for UI-triggered sync).

---

### Step 2: Create & Configure the Google Apps Script

1. Go to [https://script.google.com](https://script.google.com) while signed into the Gmail account that receives your credit card alert emails.
2. Click **New project** and give it a name (e.g., `SwipeSense Email Sync`).
3. Open `Code.gs`, delete any placeholder code, and paste the **entire contents** of [`scripts/google-apps-script-email-sync.gs`](scripts/google-apps-script-email-sync.gs).
4. Save the project (**Ctrl + S** / **Cmd + S**).
5. In the left sidebar, click **Project Settings** (gear icon), scroll to **Script Properties**, and click **Add script property** for each of the following:

| Property Name | Required | Example Value | Purpose |
|---|---|---|---|
| `SWIPESENSE_WEBHOOK_URL` | **Yes** | `https://yourdomain.com/swipesense/api/transactions/email-webhook` | SwipeSense webhook endpoint |
| `SWIPESENSE_SYNC_TOKEN` | **Yes** | `sws_4f9a...` | Secret token generated in Step 1 |
| `BANK_SENDER_QUERY` | Optional | `from:(alerts@hdfcbank.net OR credit_cards@icicibank.com OR alerts@axisbank.com)` | Narrows Gmail search to specific bank senders to avoid false positives |
| `ALERT_EMAIL` | Optional | `you@gmail.com` | Recipient for threshold/limit exceeded alerts (defaults to `Session.getActiveUser().getEmail()`) |

> **Tip:** Also verify **Project Settings → Time zone** matches your local timezone so the `8:00 PM – 9:00 PM` daily window and email date formatting align with your region.

---

### Step 3: Authorize Permissions & Install the Daily Trigger

You can install the daily trigger either **programmatically (recommended)** or **via the Triggers UI**:

#### Option A: One-Click Function Setup (Recommended)
1. In the Apps Script editor toolbar, select `installDaily8pmTrigger` from the function dropdown.
2. Click **Run**.
3. Google will prompt **Authorization required**:
   - Click **Review permissions** → choose your Google account.
   - If you see *"Google hasn't verified this app"*, click **Advanced** → **Go to SwipeSense Email Sync (unsafe)** → **Allow**.
   - Granted scopes allow the script to read/label Gmail threads (`GmailApp`), call your SwipeSense webhook (`UrlFetchApp`), send alert emails (`MailApp`), and manage its own trigger (`ScriptApp`).
4. Check the **Execution log**—you should see:
   `Installed daily 8 PM - 9 PM trigger for syncDailyCardTransactions.`
   *(Running `installDaily8pmTrigger()` again safely deletes any existing trigger for `syncDailyCardTransactions` before creating a fresh one, so duplicates are avoided.)*

#### Option B: Manual Triggers UI Setup
1. Click **Triggers** (alarm clock icon) in the left sidebar of Apps Script.
2. Click **+ Add Trigger** (bottom right).
3. Configure:
   - **Choose which function to run:** `syncDailyCardTransactions`
   - **Choose which deployment should run:** `Head`
   - **Select event source:** `Time-driven`
   - **Select type of time based trigger:** `Day timer`
   - **Select time of day:** `8pm to 9pm`
4. Click **Save**.

---

### Step 4: Deploy as Web App (Enable Dashboard "Sync Emails" Button)

This step is optional if you only want the daily 8 PM background trigger, and **required** if you want the one-click **Sync Emails** button on the SwipeSense Dashboard to work.

1. In the Google Apps Script editor, click **Deploy → New deployment** (top right).
2. Click the gear icon next to *Select type* and choose **Web app**.
3. Configure deployment settings:
   - **Description:** `SwipeSense On-Demand Sync`
   - **Execute as:** `Me` *(your Gmail account)*
   - **Who has access:** `Anyone` *(safe because `doPost(e)` rejects any request without your matching `SWIPESENSE_SYNC_TOKEN`)*
4. Click **Deploy** (authorize if prompted) and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
5. Return to SwipeSense **Account Settings** (`/swipesense/account`).
6. Paste the URL into **Apps Script Web App URL** and click **Save URL**.
7. You can now click **Sync Emails** anytime from the SwipeSense Dashboard to pull all unsynced bank emails for your current billing cycle.

> **Important:** Whenever you edit `Code.gs` in Apps Script later, go to **Deploy → Manage deployments → Edit (pencil icon) → Version: New version → Deploy** so the live Web App URL runs your updated code.

---

### Step 5: Verify, Deduplication & Filtering Rules

#### Manual Verification Test
1. In Apps Script, select `syncCurrentBillingCycleTransactions` (or `syncDailyCardTransactions`) and click **Run** to test immediately.
2. Inspect the **Execution log** to see the Gmail search query, any skipped emails, and the `syncedCount` / `skippedCount` / `ignoredCount` returned by SwipeSense.
3. Check Gmail—processed threads will now have the **`SwipeSense/Synced`** label.

#### How Deduplication Works (Two Layers)
1. **Gmail Layer:** Once a thread is processed, Apps Script applies the `SwipeSense/Synced` label and excludes `-label:SwipeSense-Synced` from future searches.
2. **Database Layer:** Every email sends `messageId`, which the backend prefixes as `externalId: "gmail:<messageId>"`. `Transaction` enforces a partial unique index `{ user: 1, externalId: 1 }` and checks for existing records before inserting—so even if you remove the Gmail label and re-run sync, duplicates are safely skipped (`skippedCount`).

#### What Emails Are Parsed vs. Ignored
Both `scripts/google-apps-script-email-sync.gs` and `src/lib/server/emailParser.js` apply strict filtering:
- **Ignored automatically:**
  - OTP / verification codes (`otp`, `one time password`, `verification code`)
  - Failed / declined / reversed / cancelled transactions
  - Bill payments & statements (`payment received`, `thank you for your payment`, `credit card bill`, `statement is ready`, `e-statement`)
  - Credits / refunds (`credited to your`, `refund`, `cashback credited`)
  - Emails without debit indicators (`spent`, `debited`, `txn`, `transaction`, `purchase`, `charged`, `paid`, `used at`)
- **Extracted fields:**
  - **Amount:** Strips trailing `"Available credit limit / balance"` clauses first so remaining credit limit numbers are never mistaken for the transaction amount. Supports `INR`, `Rs.`, `₹`, `USD`, `$`.
  - **Card Last 4:** Matches patterns like `card ending 4589`, `XX4589`, `**4589`.
  - **Merchant & Category:** Extracts merchant after `at`, `to`, `towards`, `merchant:`, or `info:` and auto-maps to one of the 11 categories via `inferCategory()`.
  - **Date & Time:** Parses `DD-Mon-YY`, `DD/MM/YYYY`, or `YYYY-MM-DD` (with optional time) from the email body, falling back to the email's received timestamp.

---

### Troubleshooting Email Sync

| Symptom / Error | Cause & Fix |
|---|---|
| `Missing SWIPESENSE_WEBHOOK_URL or SWIPESENSE_SYNC_TOKEN` | Add both keys under Apps Script **Project Settings → Script Properties**. |
| `SwipeSense webhook failed (401): Invalid sync token` | Token in Script Properties doesn't match SwipeSense. Generate/Rotate token in `/account` and update `SWIPESENSE_SYNC_TOKEN`. |
| `Apps Script returned an unexpected response` on Dashboard | Ensure Web App deployment has **Execute as: Me** and **Who has access: Anyone**, and that the URL ends in `/exec`. |
| `Click Rotate Sync Token once...` banner in `/account` | Legacy token lacked an encrypted copy for UI triggers. Click **Rotate Sync Token** once and update `SWIPESENSE_SYNC_TOKEN` in Apps Script. |
| `Email sync timed out` (`504`) | `trigger-email-sync` has a 25-second timeout. If you have hundreds of unsynced emails in your first cycle, run `syncCurrentBillingCycleTransactions` once directly inside the Apps Script editor first. |
| Sync fails when running SwipeSense on `localhost` | Google Apps Script runs in Google's cloud and cannot reach `http://localhost:3000`. Use a deployed URL or expose local dev over HTTPS (e.g., ngrok / Cloudflare Tunnel) for `SWIPESENSE_WEBHOOK_URL`. |

---

## API Reference

All routes are served under the Next.js `basePath` (`/swipesense/api` by default). Authenticated routes accept `Authorization: Bearer <jwt>` (or `token` cookie). Webhook routes accept `x-sync-token: <sws_token>`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Health check (`status`, `timestamp`, `service`) |
| `POST` | `/api/auth/register` | Public | Register account, set initial limits & encrypted `cardLast4` |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT + profile |
| `GET` | `/api/auth/me` | JWT | Fetch authenticated user profile & sync config status |
| `PUT` | `/api/auth/update-profile` | JWT | Update `name`, `cardName`, `cardLast4` |
| `PUT` | `/api/auth/update-password` | JWT | Verify current password and update password hash |
| `PUT` | `/api/auth/theme` | JWT | Persist UI theme preference (`light` \| `dark`) |
| `POST` | `/api/auth/sync-token` | JWT | Generate or rotate `sws_...` sync token (returned once) |
| `PUT` | `/api/auth/sync-token` | JWT | Save or clear encrypted Google Apps Script Web App URL |
| `DELETE` | `/api/auth/sync-token` | JWT | Revoke active sync token |
| `GET` | `/api/limits/overview` | JWT | Current billing cycle spend, percentages, and alert status |
| `PUT` | `/api/limits` | JWT | Update `cardLimit`, `personalLimit`, `alertThreshold`, `billingCycleDay`, `currencySymbol`, `cardName` |
| `GET` | `/api/transactions` | JWT | List transactions (`?category=&source=&merchant=&date=&startDate=&endDate=&tzOffset=&page=&limit=&sort=`) |
| `POST` | `/api/transactions` | JWT | Create transaction & return `warningAlert` if threshold crossed |
| `PUT` | `/api/transactions/:id` | JWT | Update an existing transaction |
| `DELETE` | `/api/transactions/:id` | JWT | Delete a transaction |
| `POST` | `/api/transactions/parse-sms` | JWT | Parse bank SMS text (`{ smsText, autoSave? }`) |
| `POST` | `/api/transactions/bulk-import` | JWT | Bulk insert statement transactions (`{ items: [...] }`) |
| `GET` | `/api/transactions/email-webhook` | `x-sync-token` | Verify connectivity & get active `cycleSummary` + `cycleStart` |
| `POST` | `/api/transactions/email-webhook` | `x-sync-token` | Ingest single or batch `{ transactions: [...] }` with deduplication |
| `POST` | `/api/transactions/trigger-email-sync` | JWT | Trigger user's saved Apps Script Web App `doPost` from UI |
| `GET` | `/api/analytics/monthly-history` | JWT | Billing cycle totals & summary (`?months=3\|6\|12`) |
| `GET` | `/api/analytics/categories` | JWT | Category spend breakdown (`?months=N`, `?startDate=&endDate=`, or `?month=YYYY-MM`) |

---

## Data Models & Security Architecture

### `User` (`src/lib/server/models/User.js`)
- **Core fields:** `name`, `email` (unique, lowercase), `password` (`bcrypt` 12 rounds, `select: false`).
- **Card & Budget fields:** `cardName`, `cardLimit` (default `100000`), `personalLimit` (default `10000`), `alertThreshold` (`10`–`100`, default `80`), `billingCycleDay` (`1`–`28`, default `1`), `currency` (`INR`), `currencySymbol` (`₹`), `theme` (`light` \| `dark`, default `dark`).
- **Encrypted / Sensitive fields:**
  - `cardLast4Encrypted` (AES-256-GCM; exposed via `cardLast4` and `maskedCardNumber` virtuals)
  - `syncTokenHash` (SHA-256 hash, `select: false`)
  - `syncTokenEncrypted` (AES-256-GCM, `select: false`, used only when server triggers Apps Script Web App)
  - `syncTokenLast4` (display suffix in `/account`)
  - `appsScriptUrlEncrypted` (AES-256-GCM, `select: false`)

### `Transaction` (`src/lib/server/models/Transaction.js`)
- **Fields:** `user` (ObjectId ref), `amount` (`>= 0.01`), `merchant`, `category` (11-value enum), `date`, `paymentMethod`, `source` (`manual` | `sms_sync` | `statement_import` | `email_sync`), `externalId`, `billingMonth` (`YYYY-MM`, auto-computed in pre-save hook).
- **Encrypted fields:** `notesEncrypted` (AES-256-GCM; exposed via `notes` virtual and `setNotes()` method).
- **Indexes:** `{ user: 1, date: -1 }`, `{ user: 1, billingMonth: 1 }`, and unique partial index `{ user: 1, externalId: 1 }` (`externalId: { $type: 'string' }`).

---

## Design System & Conventions

- **Base Path:** Configured in `next.config.mjs` as `basePath: '/swipesense'`. All UI routes live under `/swipesense/*` and API routes under `/swipesense/api/*`.
- **Styling:** Built strictly with **Vanilla CSS & CSS Modules** in `src/app/globals.css` using a **Matte Obsidian (Dark Default) & Pastel Sage/Lavender (Light)** token palette (`--sage-*`, `--lavender-*`, `--amber-*`, `--rose-*`, `--slate-blue-*`). **Tailwind CSS is intentionally not used.**
- **Custom Controls:** Native `<select>` and `<input type="date">` controls are replaced with `CustomDropdown.js`, `CategorySelect.js`, and `DatePickerInput.js` for consistent accessible popovers.
- **Number Formatting:** Uses `formatIndianNumber()` (`en-IN` locale) with dynamic `currencySymbol` from user settings.
