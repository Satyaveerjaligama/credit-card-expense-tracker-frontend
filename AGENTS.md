<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# SwipeSense — AI Assistant Codebase & Architecture Guide

> **Target Audience:** AI Coding Assistants (Claude Code, Cursor, Copilot, Antigravity, Windsurf, Aider).  
> **Purpose:** Provide instant, comprehensive context on the application's architecture, data contracts, design system, component hierarchy, and coding standards without needing to read the entire codebase.

---

## 1. Executive Summary & Purpose

- **Application Name:** SwipeSense (`credit-card-expense-tracker-frontend`)
- **Domain:** Credit Card Expense, Limit Tracking & Personal Financial Discipline.
- **Core Problem Solved:** Credit cards typically enforce high credit limits (e.g., ₹1,00,000) with delayed billing statements, encouraging overspending. SwipeSense provides a dual-limit safety layer:
  1. **Bank Card Limit (Hard Limit):** Total credit line granted by the bank.
  2. **Personal Spending Limit (Soft Limit):** Self-imposed monthly budget (e.g., ₹10,000).
  3. **Real-Time Threshold Warnings:** Visual alert triggers when spending crosses a customizable threshold (default: 80% of personal limit), plus an `EXCEEDED` alert when spending surpasses 100%.
  4. **Multi-Channel Expense Capture:** Manual entry, built-in **Bank SMS parsing**, and automated or on-demand **Gmail Email Sync** via Google Apps Script (`scripts/google-apps-script-email-sync.gs`) without sharing bank credentials.
  5. **Collapsible Multi-Criteria Filtering:** Dashboard transaction table supports collapsible filtering by category, source (`manual`, `sms_sync`, `email_sync`), merchant (900 ms debounced), single date, and timezone-aware date range.

---

## 2. Tech Stack & Environment

| Layer | Technology | Details |
|---|---|---|
| **Framework** | Next.js 16.3.8 | App Router (`src/app`), React 19.2.8, React DOM 19.2.8 |
| **Language** | Modern JavaScript (ES6+) | Path aliases configured via `jsconfig.json` (`@/*` -> `./src/*`) |
| **Styling** | Vanilla CSS + CSS Modules | Custom design system in `src/app/globals.css`. **STRICT RULE: NO Tailwind CSS.** |
| **Typography** | Google Fonts | `Plus Jakarta Sans` (UI / headings), `JetBrains Mono` (numbers / tokens) |
| **Icons** | `lucide-react` (`^1.50.0`) | Standard SVG icon set throughout the app |
| **State, Auth & Theme** | React Contexts (`AuthContext`, `ThemeContext`) | Auth synced with `localStorage` (`cc_token`, `cc_user`); dark/light theme persisted via `/api/auth/theme` |
| **HTTP Client** | Universal `fetch` wrapper | Implemented in `src/lib/api.js` with Bearer token injection |
| **Dev Port & Base Path** | `http://localhost:3000/swipesense` | `basePath: '/swipesense'` in `next.config.mjs` (`api.js` defaults `NEXT_PUBLIC_BASE_PATH` to `/swipesense`) |
| **Backend API & DB** | `/swipesense/api` + MongoDB/Mongoose (`^9.13.2`) | Integrated Route Handlers in `src/app/api/` with AES-256-GCM encryption, JWT (`jsonwebtoken`), `bcryptjs`, and rate limiting |

---

## 3. Directory Structure & File Map

```
frontend/
├── package.json              # Next.js 16, React 19, Mongoose, JWT, Bcrypt, Lucide React, ESLint 9
├── jsconfig.json             # Alias mapping: "@/*" -> ["./src/*"]
├── next.config.mjs           # Next.js configuration (basePath: '/swipesense', security headers)
├── eslint.config.mjs         # ESLint 9 flat configuration
├── AGENTS.md                 # Agent rules & context entry point
├── CLAUDE.md                 # Imports AGENTS.md for Claude Code
├── public/                   # Static SVG assets
├── scripts/
│   └── google-apps-script-email-sync.gs # Gmail sync & daily 8 PM trigger script
└── src/
    ├── app/
    │   ├── layout.js         # Root HTML shell, AuthProvider, ThemeProvider, Navbar, security footer
    │   ├── globals.css       # Custom Light Pastel Sage & Dark Matte Obsidian design system
    │   ├── page.js           # Dashboard ("/") - Metrics, alerts, Sync Emails, collapsible filters, table
    │   ├── page.module.css   # Scoped dashboard layout styles
    │   ├── account/
    │   │   └── page.js       # Profile management, password change, Sync Token & Apps Script URL ("/account")
    │   ├── history/
    │   │   └── page.js       # Cycle-wise spending analytics, SVG bar chart, category breakdown ("/history")
    │   ├── limits/
    │   │   └── page.js       # Hard/soft limit configuration & live preview simulation ("/limits")
    │   ├── login/
    │   │   └── page.js       # User login page ("/login")
    │   ├── register/
    │   │   └── page.js       # User registration & onboarding limit setup ("/register")
    │   └── api/
    │       ├── health/route.js           # Health check endpoint
    │       ├── auth/                     # login, register, me, update-profile, update-password, theme, sync-token
    │       ├── limits/                   # PUT limits, GET overview
    │       ├── transactions/             # CRUD, [id], parse-sms, bulk-import, email-webhook, trigger-email-sync
    │       └── analytics/                # monthly-history, categories
    ├── components/
    │   ├── Navbar.js                     # Sticky header with active routes, theme toggle, user menu, mobile nav
    │   ├── AddTransactionModal.js        # Expense modal: Manual entry tab + Parse Bank SMS tab
    │   ├── EditTransactionModal.js       # Expense modal for partial updates (PUT /transactions/:id)
    │   ├── DeleteConfirmationModal.js    # Confirmation modal before deleting transactions
    │   ├── TrackingGuideModal.js         # Guide modal for Gmail Apps Script sync, SMS parser & manual entry
    │   ├── TransactionFilters.js         # Collapsible filter panel (merchant, category, source, single date/range)
    │   ├── CategorySelect.js             # Searchable custom category dropdown with icons
    │   ├── CustomDropdown.js             # Accessible custom popover menu replacing native <select>
    │   ├── DatePickerInput.js            # Custom calendar date picker (modal & compact clearable modes)
    │   └── PageHeader.js                 # Standardized header with icon, title, description & actions slot
    ├── context/
    │   ├── AuthContext.js                # Auth state, login/register/logout/theme persistence, route protection
    │   └── ThemeContext.js               # Dark (default) / light theme state synced with AuthContext
    └── lib/
        ├── api.js                        # Unified API client mapping frontend endpoints
        ├── formatters.js                 # Indian numbering system formatters (en-IN)
        └── server/
            ├── auth.js                   # JWT signing, request & sync-token auth, response formatters
            ├── billingCycle.js           # Cycle range helpers & inferCategory() heuristic
            ├── db.js                     # Cached Mongoose connection singleton
            ├── emailParser.js            # Bank alert email parser & sanitizer
            ├── rateLimit.js              # Sliding-window in-memory rate limiters
            ├── security.js               # AES-256-GCM encryption/decryption & card masking
            ├── validation.js             # Validators, allowed enums & parseDateFilterBoundary()
            └── models/
                ├── User.js               # Mongoose User model
                └── Transaction.js        # Mongoose Transaction model
```

---

## 4. Key Entities & Data Models

### 4.1 User (`User` formatted response)
```typescript
interface User {
  id: string;
  name: string;
  email: string;
  cardName: string;         // e.g. "HDFC Millennia", "Primary Credit Card"
  cardLast4: string;        // Decrypted from cardLast4Encrypted (defaults to "1234")
  maskedCardNumber: string; // e.g. "•••• •••• •••• 4589"
  cardLimit: number;        // e.g. 100000 (Hard bank limit)
  personalLimit: number;    // e.g. 10000 (Soft monthly limit)
  alertThreshold: number;   // e.g. 80 (10-100; percentage at which warning triggers)
  billingCycleDay: number;  // e.g. 1 (1-28; day of month when billing cycle resets)
  currency: string;         // e.g. "INR"
  currencySymbol: string;   // '₹' | '$' | '€' | '£' | 'AED'
  theme: 'light' | 'dark';  // Defaults to 'dark'
  hasSyncToken: boolean;
  syncTokenLast4: string | null;
  hasAppsScriptUrl: boolean;
  appsScriptUrl: string;
  canTriggerEmailSync: boolean;
  createdAt?: string;
}
```

### 4.2 Transaction (`Transaction`)
```typescript
interface Transaction {
  _id: string;
  amount: number;
  merchant: string;
  category: TransactionCategory;
  date: string;             // ISO timestamp string
  paymentMethod: string;    // 'Credit Card' | 'Debit Card' | 'UPI' | 'Netbanking' | 'Cash' | 'Other'
  notes?: string;           // Encrypted at rest in notesEncrypted (AES-256-GCM)
  source?: 'manual' | 'sms_sync' | 'email_sync' | 'statement_import';
  billingMonth?: string;    // YYYY-MM (computed in pre-save hook)
  createdAt?: string;
}

type TransactionCategory =
  | 'Dining'
  | 'Shopping'
  | 'Groceries'
  | 'Utilities'
  | 'Travel'
  | 'Entertainment'
  | 'Healthcare'
  | 'Education'
  | 'Subscriptions'
  | 'Fuel'
  | 'Other';
```

### 4.3 Limits Overview (`LimitsOverview`)
Returned by `GET /api/limits/overview`:
```typescript
interface LimitsOverview {
  cardLimit: number;
  personalLimit: number;
  alertThreshold: number;
  totalSpent: number;           // Total spent within current billing cycle
  transactionCount: number;
  remainingPersonal: number;    // max(0, personalLimit - totalSpent)
  remainingCard: number;        // max(0, cardLimit - totalSpent)
  personalPercent: number;      // Clamped 0-100 rounded to 1 decimal
  cardPercent: number;          // Clamped 0-100 rounded to 1 decimal
  rawPersonalPercent: number;
  status: 'SAFE' | 'WARNING' | 'EXCEEDED';
  warningTitle: string | null;
  warningMessage: string | null;
  cycleStart: string;
  cycleEnd: string;
  billingCycleDay: number;
  currencySymbol: string;
  cardName: string;
  cardLast4: string;
  maskedCardNumber: string;
}
```

---

## 5. API Client Reference (`src/lib/api.js`)

All requests go through the unified `request(endpoint, options)` helper. It automatically:
- Injects `Authorization: Bearer <token>` from `localStorage.getItem('cc_token')`.
- Sets `Content-Type: application/json`.
- Normalizes API error responses into structured `Error` objects (`error.message`, `error.status`, `error.data`).

| Method | Endpoint | Description | Payload / Query Params |
|---|---|---|---|
| `POST` | `/auth/login` | Authenticate user | `{ email, password }` |
| `POST` | `/auth/register` | Register new user | `{ name, email, password, cardLimit, personalLimit, cardLast4, alertThreshold }` |
| `GET` | `/auth/me` | Fetch active user profile | None |
| `PUT` | `/auth/update-profile` | Update user metadata | `{ name, cardName, cardLast4 }` |
| `PUT` | `/auth/update-password` | Change user password | `{ currentPassword, newPassword }` |
| `PUT` | `/auth/theme` | Persist user theme preference | `{ theme: 'light' \| 'dark' }` |
| `POST` | `/auth/sync-token` | Generate or rotate `sws_...` sync token | None |
| `PUT` | `/auth/sync-token` | Save or clear Apps Script Web App URL | `{ appsScriptUrl }` |
| `DELETE` | `/auth/sync-token` | Revoke active sync token | None |
| `GET` | `/limits/overview` | Current cycle spend vs limits | None |
| `PUT` | `/limits` | Update user limits & cycle | `{ cardLimit, personalLimit, alertThreshold, billingCycleDay, currencySymbol, cardName }` |
| `GET` | `/transactions` | Filtered transaction list | `?category=&source=&merchant=&date=&startDate=&endDate=&tzOffset=&page=1&limit=15` |
| `POST` | `/transactions` | Record new transaction | `{ amount, merchant, category, date, paymentMethod, notes, source }` |
| `PUT` | `/transactions/:id` | Edit transaction | `{ amount, merchant, category, date, paymentMethod, notes }` |
| `DELETE` | `/transactions/:id` | Delete transaction | None |
| `POST` | `/transactions/parse-sms` | Parse raw bank SMS text | `{ smsText, autoSave? }` |
| `POST` | `/transactions/bulk-import` | Bulk insert transactions (API-only) | `{ items: Transaction[] }` |
| `POST` | `/transactions/trigger-email-sync` | Trigger user's Apps Script Web App | None |
| `GET` | `/analytics/monthly-history` | Historical cycle totals | `?months=6` (3, 6, or 12) |
| `GET` | `/analytics/categories` | Spend breakdown by category | `?months=N`, `?startDate=&endDate=`, or `?month=YYYY-MM` |

Additional server-only routes (not in `src/lib/api.js`):
- `GET /api/health` — Public health check (`{ status, timestamp, service }`).
- `GET /api/transactions/email-webhook` & `POST /api/transactions/email-webhook` — Token-authenticated (`x-sync-token`) endpoints called by Google Apps Script to fetch `cycleStart` and ingest deduplicated Gmail transactions.

---

## 6. Design System & Styling Architecture

The project supports a **Matte Obsidian Dark Theme** (`[data-theme="dark"]`, default) and a **Pastel Sage & Lavender Light Theme** (`:root`), switched via `ThemeContext` and `globals.css`.  
**DO NOT install or use Tailwind CSS.** Follow these rules:

### 6.1 Color Palette Tokens (`src/app/globals.css`)
```css
/* Core Sage Green (Primary Actions & Brand) */
--sage-50: #F4F8F5;   --sage-100: #E6F0E9;  --sage-200: #CDE2D4;
--sage-300: #A8CEB6;  --sage-400: #7BAF8E;  --sage-500: #578E6C;
--sage-600: #427054;  --sage-700: #335741;

/* Slate / Lavender (Secondary Highlights & Quick Actions) */
--lavender-50: #F7F7FA;  --lavender-100: #EEF0F7; --lavender-500: #787FA8;

/* Warning & Danger (Threshold Alerts) */
--amber-50: #FEF9EE;  --amber-200: #FBE2AF;  --amber-500: #BA7C1B; (WARNING >= 80%)
--rose-50: #FCF4F3;   --rose-200: #F1C3BF;   --rose-500: #B74E49;  (EXCEEDED > 100%)

/* Surfaces & Text */
--bg-page: #F9FAF8;       --bg-card: #FFFFFF;        --bg-card-subtle: #F4F6F4;
--border-light: #E7ECE8;  --border-subtle: #DEE4DF;  --border-strong: #B0BEB3;
--text-main: #1C2520;     --text-muted: #58655F;     --text-faint: #8A9891;
```

### 6.2 Predefined Utility Classes
- **Buttons:** `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-pastel-amber`, `.btn-icon-surface`, `.btn-table-edit`, `.btn-table-delete`, `.btn-sm`.
- **Containers:** `.container` (max-width: `1220px`, centered), `.card`, `.glass-panel`.
- **Badges:** `.badge`, `.badge-sage`, `.badge-amber`, `.badge-rose`, `.badge-slate`, `.badge-lavender`.
- **Forms & Filters:** `.form-group`, `.form-label`, `.form-input`, `.form-error-msg`, `.transactions-filter-panel` (`position: relative; z-index: 30` so popovers layer above the table), `.transactions-filter-grid`, `.transactions-date-row`.
- **Tables & Loading:** `.table-wrapper`, `.custom-table`, `.table-loading-overlay`, `.table-loading-pill`, `.spin-loader`.
- **Animations:** `.pulse-warning`, `@keyframes fadeIn`, `@keyframes slideUp`, `@keyframes dropdownFadeIn`.

---

## 7. Core Application Workflows

### 7.1 Authentication, Theme & Route Guarding
1. `AuthProvider` in `src/context/AuthContext.js` loads `cc_token` and `cc_user` from `localStorage` on initial mount.
2. Calls `api.getMe()` once to validate token freshness.
3. If unauthenticated and on a protected route (`/`, `/history`, `/limits`, `/account`), automatically redirects to `/login`.
4. Only clears `localStorage` and redirects to `/login` when the backend explicitly returns `401` or `403`.
5. `ThemeProvider` in `src/context/ThemeContext.js` keeps `<html data-theme="...">` synchronized (`dark` default; persisted per user via `PUT /api/auth/theme`).

### 7.2 Expense Recording Flow
Expenses can be recorded via three channels:
- **Manual Tab (`AddTransactionModal.js`):** User inputs amount, merchant name, category (from predefined 11 categories via `CategorySelect`), transaction date (`DatePickerInput`), and optional encrypted notes.
- **Parse Bank SMS Tab (`AddTransactionModal.js`):** User pastes bank notification text (or selects HDFC, ICICI, or Axis samples). Frontend sends `{ smsText }` to `api.parseSMS()`, then saves with `source: 'sms_sync'`.
- **Gmail Email Sync (`scripts/google-apps-script-email-sync.gs`):** Daily 8–9 PM trigger or on-demand **Sync Emails** dashboard button (`POST /api/transactions/trigger-email-sync`) pushes deduplicated bank alert emails to `POST /api/transactions/email-webhook` (`source: 'email_sync'`, `externalId: "gmail:<messageId>"`).
- On manual/SMS save, `onSuccess(warningAlert)` refreshes the dashboard and displays a top warning banner if the threshold was crossed.

### 7.3 Dashboard Collapsible Filtering (`TransactionFilters.js` & `page.js`)
- Collapsed by default behind the **Filters** toggle button (`#btn-toggle-filters`) in the Recent Transactions header; shows active filter count badge and quick **Clear** button when collapsed with active filters.
- Supports filtering by:
  - **Merchant:** Text search debounced at **900 ms** (`0 ms` when cleared).
  - **Category:** `CustomDropdown` (`All Categories` + 11 categories).
  - **Source:** `CustomDropdown` (`All Sources`, `manual`, `sms_sync`, `email_sync`). Note: `statement_import` is intentionally excluded from UI filters since there is no statement-import UI.
  - **Single Date / Date Range:** Segmented mode toggle (`Single Date` vs `Date Range`) using `DatePickerInput` (`compact`, `clearable`), sending client `tzOffset` so `YYYY-MM-DD` day boundaries align with the browser's rendered table dates.
- Changing any filter resets pagination to page `1`; active filters show removable chips, match count, and `filteredTotalAmount`.

### 7.4 Spending Limit & Threshold Calculation
- If `totalSpent > personalLimit`: Status is `EXCEEDED` (Rose alert banner, pulsating icon).
- Else if `(totalSpent / personalLimit) * 100 >= alertThreshold`: Status is `WARNING` (Amber alert banner).
- Else: Status is `SAFE`.

### 7.5 Historical Trend Charting (`src/app/history/page.js`)
- Uses a lightweight **native SVG bar chart** across **Last 3, 6, or 12 billing cycles** anchored to `billingCycleDay`:
  - Dynamically calculates bar height, y-axis grid lines, and interactive tooltips.
  - Draws a dashed reference line for the user's `personalLimit` across all cycles.
  - Highlights whether a cycle exceeded budget (rose bar) or stayed within limit (sage bar), and lets users click any bar or table row to filter the category distribution card.

---

## 8. Common Engineering Patterns & Guidelines

### 8.1 Adding a New Page or Route
1. Create folder in `src/app/<route-name>/page.js`.
2. Must include `'use client';` if it uses hooks, context, or browser APIs.
3. Use `<PageHeader title="..." subtitle="..." />` for visual consistency.
4. If it's a primary navigation destination, register it in `src/components/Navbar.js` under `navLinks`.

### 8.2 Adding a New API Endpoint
1. Add the method to the `api` object in `src/lib/api.js`.
2. Follow existing pattern: return the result of `request(endpoint, options)`.

### 8.3 Important Conventions & Gotchas
- **Next.js 16 App Router:** Client components must begin with `'use client';`.
- **Window & LocalStorage:** Always verify `typeof window !== 'undefined'` before accessing `localStorage` or `window`.
- **Form & Filter Controls:** Use `CustomDropdown.js` for selects, `CategorySelect.js` for categories, and `DatePickerInput.js` for dates rather than native unstyled `<select>` or `<input type="date">` elements.
- **Dates:** Filter inputs use `YYYY-MM-DD` (converted using `parseDateFilterBoundary` + client `tzOffset`). Display dates cleanly (`en-IN` locale, e.g., `02 Oct 2026`).
- **Currency & Number Formatting:** Never hardcode `₹`. Always reference `currencySymbol` from `overview?.currencySymbol || user?.currencySymbol || '₹'` and format numbers with `formatIndianNumber()` from `src/lib/formatters.js`.
- **Tailwind Prohibition:** Do not introduce `@tailwind`, utility classes like `p-4`, `flex-col`, or Tailwind dependencies. Keep all styles within `globals.css`, CSS Modules, or inline styles adhering to the CSS token system.
