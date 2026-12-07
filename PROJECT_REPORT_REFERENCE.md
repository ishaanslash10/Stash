# STASH — Comprehensive Technical Reference

> **Application:** STASH (Offline-First Personal Finance & On-Device Transaction Auto-Capture)  
> **Android Package:** `com.ishaanslash10.stash` · **Version:** `1.0.0`  
> **Stack:** Expo SDK `^58.0.0` · React `19.3.0` · React Native `0.88.1` · Expo Router `~58.0.29` · `expo-sqlite` `~58.0.15` · TypeScript `~6.0.3` (`strict: true`) · Kotlin (Android Expo Module)

---

## 1. System Architecture & Folder Structure

STASH follows a **4-layer offline-first clean architecture** (`src/app` UI routes → `src/context` state & lifecycle → `src/application` service orchestration → `src/data` SQLite persistence, anchored by pure business logic in `src/domain`), paired with an out-of-band native Android `NotificationListenerService` module (`modules/stash-notification-listener`) and Expo Continuous Native Generation (CNG) manifest plugin (`plugins/withStashNotificationListener.js`).

### Build & Runtime Configuration
- **`package.json`**: Configures Expo (`^58.0.0`), React (`19.3.0`), React Native (`0.88.1`), `expo-sqlite`, `expo-router`, `react-native-reanimated` (`4.7.1`), `typescript` (`~6.0.3`), `eslint` (`^9.0.0` + `eslint-config-expo`), `jest` (`~30.5.2`), and `ts-jest` (`^29.4.15`).
- **`app.json`**: Configures portrait orientation, `scheme: "stash"`, `experiments.typedRoutes: true`, `experiments.reactCompiler: true`, plugins (`expo-router`, `expo-splash-screen`, `expo-sqlite`, `./plugins/withStashNotificationListener`), and COEP/COOP headers (`credentialless` / `same-origin`) for web SQLite WASM support.
- **`metro.config.js`**: Registers `.wasm` in `resolver.assetExts` and sets `Cross-Origin-Embedder-Policy: credentialless` and `Cross-Origin-Opener-Policy: same-origin` headers on Metro dev server responses.
- **`eas.json`**: Defines EAS cloud build profiles (`preview` builds Android `apk`; `production` profile configured).
- **`tsconfig.json`**: Extends `expo/tsconfig.base` with `strict: true` and path aliases `@/* -> ./src/*`, `@/assets/* -> ./assets/*`.

### Directory & Module Map

```text
Stash/
├── app.json                                  # Expo app manifest & CNG plugin registry
├── eas.json                                  # EAS build profiles (preview APK, production)
├── eslint.config.js                          # ESLint 9 flat config (eslint-config-expo)
├── jest.config.js                            # Jest + ts-jest node test config
├── metro.config.js                           # Metro bundler WASM & COOP/COEP config
├── tsconfig.json                             # TypeScript strict compiler & path aliases
├── plugins/
│   └── withStashNotificationListener.js      # CNG AndroidManifest config plugin
├── modules/
│   └── stash-notification-listener/          # Local Expo Android Native Module
│       ├── expo-module.config.json           # Registers StashNotificationModule for Android
│       └── android/
│           ├── build.gradle                  # expo-module-gradle-plugin library build
│           └── src/main/
│               ├── AndroidManifest.xml       # BIND_NOTIFICATION_LISTENER_SERVICE declaration
│               └── java/expo/modules/stashnotification/
│                   ├── StashNotificationListenerService.kt
│                   ├── StashNotificationStorage.kt
│                   └── StashNotificationModule.kt
└── src/
    ├── app/                                  # Expo Router screens (file-based navigation)
    │   ├── _layout.tsx                       # RootLayout: Inter fonts, FinancialProvider, Stack, Global Modals
    │   ├── index.tsx                         # HomeScreen (balance, quick actions, pending badge, budgets)
    │   ├── activity.tsx                      # ActivityScreen (filterable ledger & search)
    │   ├── budgets.tsx                       # BudgetsScreen (monthly budget list & rollover toggle)
    │   ├── settings.tsx                      # SettingsScreen (auto-capture, diagnostics, dev simulator)
    │   ├── income.tsx                        # OverviewScreen (type="income")
    │   ├── expense.tsx                       # OverviewScreen (type="expenses")
    │   ├── transfer.tsx                      # AddTransactionScreen (mode="transfer")
    │   ├── language.tsx                      # LanguageScreen (6-language selector)
    │   ├── currency.tsx                      # CurrencyScreen (5-currency selector)
    │   ├── accounts/
    │   │   ├── index.tsx                     # AccountsScreen (active & archived accounts)
    │   │   ├── add.tsx                       # Add account screen
    │   │   └── edit.tsx                      # Edit / archive account screen
    │   ├── budgets/
    │   │   ├── add.tsx                       # Add budget screen
    │   │   └── edit.tsx                      # Edit / delete budget screen
    │   ├── categories/
    │   │   └── index.tsx                     # Category management & safe reassignment screen
    │   ├── refund/
    │   │   └── add.tsx                       # Record refund against an expense
    │   └── transaction/
    │       ├── add.tsx                       # TransactionRoute (Income / Expense / Transfer)
    │       └── edit.tsx                      # Edit existing transaction
    ├── application/                          # Application services, DI container & native bridge
    │   ├── container.ts                      # AppContainer singleton & dependency wiring
    │   ├── accountService.ts                 # Account CRUD, derived balances, archive guards
    │   ├── budgetService.ts                  # Budget CRUD, rollover toggle, monthly progress
    │   ├── categoryService.ts                # Category CRUD, type-change & delete reassignment guards
    │   ├── dashboardService.ts               # HomeDashboardSummary aggregation
    │   ├── transactionService.ts             # Income/Expense/Transfer/IncomeAllocation orchestration
    │   ├── refundService.ts                  # Refund creation & refundable cap checks
    │   ├── settingsService.ts                # Currency, language, auto-capture settings persistence
    │   ├── pendingTransactionService.ts      # Notification ingest, default resolution, approve/dismiss
    │   ├── nativeNotificationBridge.ts       # Expo module JS wrapper, 2-phase flush & diagnostic merge
    │   └── __tests__/                        # Application & bridge unit/integration tests
    ├── context/                              # React state & lifecycle management
    │   ├── FinancialContext.tsx              # FinancialProvider, AppState & native capture listeners
    │   ├── financialDataLoader.ts            # Serialized async reloader (FinancialDataLoader)
    │   └── __tests__/                        # Context loader & integration tests
    ├── data/                                 # SQLite connection, migrations & repositories
    │   ├── database.ts                       # Schema migrations (v1, v2), seeding, reset/clear
    │   ├── mockHomeData.ts                   # Static mock data helper
    │   ├── repositories/
    │   │   ├── accountRepository.ts          # SQLite persistence & active lookup
    │   │   ├── budgetRepository.ts           # Upsert/delete budgets
    │   │   ├── categoryRepository.ts         # Atomic type-change guard & transactional delete/reassign
    │   │   ├── pendingTransactionRepository.ts # Dedup enqueueIfNew, atomic approve, dismiss
    │   │   ├── refundRepository.ts           # Atomic cap-checked SQL INSERT for refunds
    │   │   ├── settingsRepository.ts         # Key-value settings upsert/query
    │   │   ├── transactionRepository.ts      # Filtered reads, CTE batch inserts, SQL write guards
    │   │   └── __tests__/                    # SQLite repository & concurrency tests
    │   └── __tests__/                        # Migration & dev/prod seeding tests
    ├── domain/                               # Pure TypeScript models, math & parsers (framework-free)
    │   ├── models.ts                         # Domain interfaces & union types
    │   ├── money.ts                          # Minor-unit paise math, multi-currency conversion/format
    │   ├── calculations.ts                   # Balances, net expenses, monthly totals, rollover engine
    │   ├── notificationParser.ts             # Indian UPI & Bank SMS regex parser & fingerprint engine
    │   ├── accountAvailability.ts            # Non-archived account filtering
    │   ├── categoryCompatibility.ts          # CategoryType <-> TransactionType rules
    │   ├── dates.ts                          # Strict Gregorian YYYY-MM-DD validator
    │   └── __tests__/                        # Pure domain unit tests
    ├── components/                           # Reusable UI & screen compositions
    │   ├── StashNativeScreens.tsx            # Core native screens (Activity, Budgets, Settings, etc.)
    │   ├── QuickCategorizeModal.tsx          # Animated bottom-sheet modal for pending captures
    │   ├── FinancialRefreshBanner.tsx        # Stale-data / refresh error alert banner with retry
    │   ├── ScalePressable.tsx                # Spring-animated pressable wrapper
    │   ├── TablerIcon.tsx                    # Custom SVG Tabler icon renderer
    │   ├── AccountSelectGrid.tsx             # Account selector grid component
    │   ├── AmountInputCard.tsx               # Monetary input card component
    │   ├── CategoryChipGroup.tsx             # Category selection chip group
    │   ├── FigmaIcon.tsx                     # SVG icon wrapper
    │   ├── FloatingActionButton.tsx          # Floating action button
    │   ├── FloatingBottomNav.tsx             # Floating pill navigation bar
    │   ├── Header.tsx                        # Brand header component
    │   ├── LearningCard.tsx                  # Educational/learning card component
    │   ├── MonthlyBudgetCard.tsx             # Budget progress card component
    │   ├── QuickActions.tsx                  # Quick actions strip
    │   ├── ScreenHeader.tsx                  # Pill screen header
    │   └── TotalBalanceCard.tsx              # Total balance summary card
    ├── constants/
    │   ├── colors.ts                         # Dark/lime palette tokens (`#0B0B0F`, `#19191F`, `#C5F277`)
    │   ├── fonts.ts                          # Inter font weights (400–800)
    │   ├── theme.ts                          # Spacing, radii, typography, `MaxContentWidth = 560`
    │   ├── notificationSources.ts            # Default UPI/SMS allowlist & package normalization
    │   ├── i18n.ts                           # 257-key dictionary across 6 languages + translator
    │   └── __tests__/                        # i18n key & placeholder parity tests
    └── utils/
        └── animations.ts                     # Android LayoutAnimation enablement & helper
```

### Runtime Wiring (`FinancialContext` & `AppContainer`)
1. `getDatabase()` opens `stash_local.db`, runs `PRAGMA foreign_keys = ON;`, executes versioned migrations (`runMigrations`), and seeds starter accounts/categories (`seedDefaultDataIfEmpty`).
2. `getAppContainer()` instantiates the 7 SQLite repositories and wires the 8 services into a singleton `AppContainer`.
3. `FinancialProvider` manages serialized loading/mutation refreshes via `FinancialDataLoader.reload(...)` and `mutateAndRefresh(...)`, preventing overlapping stale snapshots.
4. When `nativeCaptureSupported` is `true` (Android native build), `FinancialProvider` syncs config to Android `SharedPreferences`, drains staged notifications on initialization, `AppState` `'active'`, and live `onNotificationCaptured` events, and refreshes permission & diagnostics state.

---

## 2. Complete SQLite Database Schema (`stash_local.db`)

Managed in `src/data/database.ts` with `PRAGMA foreign_keys = ON;` enforced at database open.

### Table Summary & Relationships

| Table | Migration | Primary Key | Foreign Keys & Referential Actions | Purpose |
| :--- | :---: | :--- | :--- | :--- |
| `schema_migrations` | Bootstrap | `version` | — | Tracks applied schema versions (`1`, `2`) |
| `accounts` | v1 | `id` | — | Bank, cash, savings, credit, and other wallets |
| `categories` | v1 | `id` | — | Expense, income, or dual-purpose (`BOTH`) categories |
| `transactions` | v1 | `id` | `account_id -> accounts(id)`<br>`to_account_id -> accounts(id)`<br>`category_id -> categories(id)` | Core ledger (`INCOME`, `EXPENSE`, `TRANSFER`) |
| `refunds` | v1 | `id` | `original_expense_id -> transactions(id) ON DELETE CASCADE`<br>`destination_account_id -> accounts(id)` | Partial/full refunds linked to expenses |
| `budgets` | v1 | `id` | `category_id -> categories(id)` (`UNIQUE`) | Per-category monthly spending limits & rollover flag |
| `settings` | v1 | `key` | — | App configuration (`currency`, `language`, capture prefs) |
| `pending_transactions` | v2 | `id` | `suggested_category_id -> categories(id) ON DELETE SET NULL`<br>`suggested_account_id -> accounts(id) ON DELETE SET NULL`<br>`approved_transaction_id -> transactions(id) ON DELETE SET NULL` | Staging & permanent deduplication log for captured notifications |

### Exact DDL Definitions

#### 1. `schema_migrations`
```sql
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);
```

#### 2. `accounts`
```sql
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,                  -- 'CASH' | 'BANK' | 'SAVINGS' | 'CREDIT' | 'OTHER'
  opening_balance_paise INTEGER NOT NULL DEFAULT 0,
  description TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

#### 3. `categories`
```sql
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,                  -- 'EXPENSE' | 'INCOME' | 'BOTH'
  icon_name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

#### 4. `transactions`
```sql
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,                  -- 'INCOME' | 'EXPENSE' | 'TRANSFER'
  amount_paise INTEGER NOT NULL,
  date TEXT NOT NULL,                  -- YYYY-MM-DD
  description TEXT NOT NULL,
  note TEXT,
  account_id TEXT NOT NULL,
  to_account_id TEXT,
  category_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts (id),
  FOREIGN KEY (to_account_id) REFERENCES accounts (id),
  FOREIGN KEY (category_id) REFERENCES categories (id)
);
```

#### 5. `refunds`
```sql
CREATE TABLE IF NOT EXISTS refunds (
  id TEXT PRIMARY KEY,
  original_expense_id TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  destination_account_id TEXT NOT NULL,
  date TEXT NOT NULL,                  -- YYYY-MM-DD
  note TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (original_expense_id) REFERENCES transactions (id) ON DELETE CASCADE,
  FOREIGN KEY (destination_account_id) REFERENCES accounts (id)
);
```

#### 6. `budgets`
```sql
CREATE TABLE IF NOT EXISTS budgets (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL UNIQUE,
  monthly_limit_paise INTEGER NOT NULL,
  rollover_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories (id)
);
```

#### 7. `settings`
```sql
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```
Stored keys:
- `'currency'` (defaults to `'INR'`)
- `'language'` (defaults to `'English'`)
- `'auto_capture_enabled'` (`'1'` or `'0'`, defaults to `'1'`)
- `'auto_capture_allowed_packages'` (JSON array of Android package IDs, defaults to `DEFAULT_ALLOWED_CAPTURE_PACKAGES`)

#### 8. `pending_transactions` (Migration 2)
```sql
CREATE TABLE IF NOT EXISTS pending_transactions (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'dismissed')),
  source_app TEXT NOT NULL,
  source_package TEXT NOT NULL,
  raw_title TEXT,
  raw_text TEXT NOT NULL,
  parsed_amount_paise INTEGER NOT NULL CHECK (parsed_amount_paise > 0),
  parsed_type TEXT NOT NULL CHECK (parsed_type IN ('EXPENSE', 'INCOME')),
  parsed_merchant TEXT NOT NULL,
  detected_date TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  suggested_category_id TEXT,
  suggested_account_id TEXT,
  approved_transaction_id TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (suggested_category_id) REFERENCES categories (id) ON DELETE SET NULL,
  FOREIGN KEY (suggested_account_id) REFERENCES accounts (id) ON DELETE SET NULL,
  FOREIGN KEY (approved_transaction_id) REFERENCES transactions (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_pending_transactions_status_detected
  ON pending_transactions (status, detected_at DESC);
```

### Repository-Level SQL Integrity & Atomicity Guarantees
- **Transactional Write Guards (`TransactionRepository`)**: Conditional SQL `INSERT`/`UPDATE` statements atomically verify non-archived accounts (allowing edits to retain already-linked archived accounts), `account_id <> to_account_id` for `TRANSFER`, category compatibility (`EXPENSE`/`INCOME`/`BOTH`), and prevent shrinking an expense below its `SUM(refunds.amount_paise)` or deleting an expense with linked refunds. `createAtomically()` uses a single SQLite CTE (`WITH incoming (...) AS (VALUES ...) INSERT INTO transactions ...`) so multi-row batches (e.g., income + allocation transfer) are all-or-nothing.
- **Atomic Refund Cap (`RefundRepository.create`)**: Executes a single conditional `INSERT INTO refunds ... SELECT ... WHERE EXISTS (...)` asserting `refund.amountPaise <= expense.amount_paise - COALESCE(SUM(existing.amount_paise), 0)` and `destinationAccount.is_archived = 0`, preventing race conditions under concurrent requests.
- **Category Guard & Reassignment (`CategoryRepository`)**: Conditional `UPDATE` prevents changing a category's `type` if incompatible transactions exist; `delete(id, reassignToCategoryId)` runs inside `db.withTransactionAsync` to reassign transactions, delete any linked `budgets` row, and delete the category atomically.
- **Dev vs. Production Seeding (`seedDefaultDataIfEmpty`)**: Always seeds 8 starter categories (`cat-food`, `cat-travel`, `cat-shopping`, `cat-bills`, `cat-health`, `cat-ent`, `cat-salary`, `cat-other`) and 2 starter accounts (`acc-bank`, `acc-cash`). Opening balances are ₹0 in production builds (`__DEV__ === false`), while `__DEV__` and `resetDatabaseToDemo()` populate sample balances (`₹25,000` bank, `₹5,000` cash), 2 starter budgets (`b-food`, `b-travel`), and 2 sample expenses (`tx-food-1`, `tx-travel-1`).

---

## 3. Detailed Breakdown of Key Algorithms & Subsystems

### 3.1 Layer A: On-Device Notification Parsing & Deduplication Engine
Implemented purely in TypeScript in `src/domain/notificationParser.ts` and orchestrated by `src/application/pendingTransactionService.ts` and `src/data/repositories/pendingTransactionRepository.ts`.

#### Step-by-Step Parsing Pipeline (`parseIndianTransactionNotification`)
Given `NotificationCapturePayload` (`{ sourcePackage, sourceApp?, title?, text, timestampMs? }`):

1. **Combined Input Preparation**: Trims `rawTitle` and `rawText` (aborts with `null` if `rawText` is empty) and builds `combined = rawTitle ? "${rawTitle} ${rawText}" : rawText`.
2. **5-Stage Noise Filtering (False-Positive Suppression)**:
   - `IGNORE_OTP_PATTERN`: `/\b(?:otp|one[\s-]*time[\s-]*password|verification\s+code|auth(?:entication)?\s+code|security\s+code|cvv|mpin)\b/i`
   - `IGNORE_PROMO_PATTERN`: `/\b(?:cashback\s+up\s*to|up\s*to\s*(?:₹|rs\.?|inr)?\s*\d+|win\b|offer\b|discount|voucher|scratch\s+card|flat\s+\d+%\s+off|get\s+flat|earn\s+up\s*to|pre-?approved|loan\s+offer|apply\s+now|limited\s+time)\b/i`
   - `IGNORE_MANDATE_PATTERN`: `/\b(?:upcoming|will\s+be\s+debited|auto[\s-]*pay\s+(?:reminder|scheduled|created|registered|mandate)|e-?mandate|standing\s+instruction|due\s+(?:on|soon)|reminder\s+to\s+pay|has\s+requested|requested\s+(?:₹|rs\.?|inr|money)|collect\s+request|pay\s+request)\b/i`
   - `IGNORE_FAILED_PATTERN`: `/\b(?:failed|declined|unsuccessful|rejected|bounced|could\s+not\s+be\s+completed|insufficient\s+(?:funds|balance))\b/i`
   - `IGNORE_REVERSED_PATTERN` + `REFUND_PATTERN`: Ignores `/\breversed\b/i` **unless** `/\brefund(?:ed)?\b/i` is also present (preserving genuine refund credit notifications such as `"Refund of Rs. 499.00 credited ... (reversed charge)"`).
3. **Debit / Credit Classification (`detectTransactionType`)**:
   - `EXPENSE_VERB_PATTERN`: `/\b(?:paid|sent|debited|spent|withdrawn|deducted|charged|transferred\s+to|purchase(?:d)?\s+(?:at|of)|payment\s+of)\b/i`
   - `INCOME_VERB_PATTERN`: `/\b(?:received|credited|deposited|refunded|salary\s+credit(?:ed)?)\b/i`
   - When both patterns match in a single bank SMS (e.g., `"Rs. 320.50 debited from A/c **4421 and credited to uberindia@ybl"`), the earliest primary verb wins (`expenseMatch.index <= incomeMatch.index ? 'EXPENSE' : 'INCOME'`).
4. **Currency & Monetary Extraction**:
   - Searches in priority order: `CURRENCY_AMOUNT_PATTERN` (`/(?:₹|INR|Rs\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i`) on `rawText`, then `combined`, followed by fallback `VERB_AMOUNT_PATTERN` (`/\b(?:debited|credited|paid|sent|received)\s+(?:with|for|by|of)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/i`) on `rawText` then `combined`.
   - `parseAmountToPaise` strips commas, validates `/^\d+(?:\.\d{1,2})?$/`, and computes integer `rupees * 100 + paise` (rejects `<= 0`).
5. **Merchant Extraction, VPA Cleaning & Normalization**:
   - `extractMerchant` scans direction-specific regexes (`to vpa`, `to merchant`, `paid to`, `sent to`, `trf to`, `spent at`, `info: upi/...` for expenses; `received from`, `credited from/by`, `refund from`, `salary from`, `from`, `info: ...` for income).
   - `cleanMerchantDisplay` strips prefixes (`vpa `, `merchant `, `info:`), truncates trailing SMS clauses (`via`, `using`, `from a/c`, `ref no`, `utr`, `rrn`, `avl bal`, `if not`, etc.), formats VPA handles (`zomato@okaxis` → `"Zomato"`), ignores user account tokens (`isUserAccountToken`), and falls back to `"Salary Credit"`, informative notification titles (excluding `APP_OR_GENERIC_TITLES`), `"Bank Credit"`, or `"UPI Payment"`.
   - `normalizeMerchantKey` strips `@vpa` domain suffixes, strips corporate suffixes (`pvt ltd`, `private limited`, `ltd`, `india`, `payment(s)`), and lowercases alphanumeric characters so `"Swiggy"`, `"swiggy@okaxis"`, and `"Zomato India Pvt Ltd"` normalize canonically (`"swiggy"`, `"zomato"`).
6. **Source Resolution & Category Hinting**:
   - `resolveNotificationSourceApp` maps known Android packages (`KNOWN_SOURCE_MAP`), strips Indian DLT SMS sender prefixes/suffixes (`AD-HDFCBK-S` → `HDFCBK`), or matches `BANK_SENDER_PATTERNS` (`HDFC`, `ICICI`, `SBI`, `AXIS`, `KOTAK`, `IDFC`, `YESB`, `INDUS`).
   - `suggestCategoryIdForNotification` returns `cat-salary` (when `\b(?:salary|payroll|wages|stipend)\b` matches) or `cat-other` for income, and matches `CATEGORY_KEYWORDS` for `cat-food`, `cat-travel`, `cat-shopping`, `cat-bills`, `cat-health`, and `cat-ent` (fallback `cat-other`) for expenses.
7. **Composite Deduplication Fingerprint & Persistent Suppression**:
   - Extracts optional 8–22 char alphanumeric reference via `UTR_PATTERN` (`/\b(?:utr|upi\s*ref(?:\s*no\.?)?|ref(?:\s*no\.?)?|rrn)\s*[:#-]?\s*([A-Z0-9]{8,22})\b/i`).
   - Buckets timestamp into 5-minute windows: `windowBucket = Math.floor(epochMs / 300_000)`.
   - Generates a deterministic pipe-delimited composite key (not a cryptographic SHA hash):
     ```text
     ${parsedType}|${parsedAmountPaise}|${normalizedMerchantKey}|${windowBucket}[|${utr}]
     ```
   - `PendingTransactionRepository.enqueueIfNew()` executes `INSERT OR IGNORE` against the `UNIQUE` `fingerprint` constraint. Because `approved` and `dismissed` rows are retained in `pending_transactions`, duplicate alerts across a UPI app + Bank SMS within 5 minutes, as well as redelivered OS notifications after device reboots, are suppressed at the SQLite boundary.
   - `PendingTransactionService.ingestNotification()` selects the first non-archived `BANK` account (or first active account) as `suggestedAccountId` and validates `suggestedCategoryId` compatibility before enqueuing. `approvePendingTransaction()` claims the pending item atomically via `approveAtomically()` and creates the final `Transaction`.

---

### 3.2 Layer B: Native Android `NotificationListenerService` Expo Module & CNG Plugin

#### Continuous Native Generation (`plugins/withStashNotificationListener.js`)
- Wraps `withAndroidManifest` from `expo/config-plugins` so `expo prebuild` / EAS Build idempotently injects:
  - `<uses-permission android:name="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE" />`
  - `<service android:name="expo.modules.stashnotification.StashNotificationListenerService" android:label="STASH Transaction Capture" android:exported="true" android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">` with intent-filter action `android.service.notification.NotificationListenerService`.
- Keeps `modules/stash-notification-listener/android/src/main/AndroidManifest.xml` aligned for library compilation and `expo-module.config.json` registering `expo.modules.stashnotification.StashNotificationModule` for `"android"`.

#### Background Listener (`StashNotificationListenerService.kt`)
- Extends Android's `NotificationListenerService`.
- Tracks OS service binding via `@Volatile serviceConnected`: sets `true` in `onListenerConnected()`, `false` in `onListenerDisconnected()`, and `true` whenever `onNotificationPosted()` fires.
- Filters notifications in `onNotificationPosted(sbn)`:
  1. Ignores `null`, empty package, or STASH's own package (`applicationContext.packageName`).
  2. Extracts `title` (`EXTRA_TITLE_BIG` ?: `EXTRA_TITLE`) and deduplicated body via `extractFullNotificationText()` (`EXTRA_BIG_TEXT`, `EXTRA_TEXT`, `EXTRA_TEXT_LINES`), plus a normalized 120-char `textSnippet` for diagnostics.
  3. Checks `FLAG_ONGOING_EVENT` / `FLAG_GROUP_SUMMARY` → records diagnostic `"ignored_ongoing_or_group"` and returns.
  4. Checks `StashNotificationStorage.isEnabled(ctx)` → records diagnostic `"ignored_disabled"` and returns.
  5. Checks `allowedPackages.contains(pkg)` (exact trimmed package match) → records diagnostic `"ignored_package_not_allowed"` and returns.
  6. Requires non-empty `combinedText`, calls `appendStagedNotification(...)` synchronously to `SharedPreferences`, records diagnostic `"staged"`, and posts `activeListener?.invoke(stagedEvent)` to `Looper.getMainLooper()` to notify an active React Native runtime.

#### Thread-Safe SharedPreferences Queue (`StashNotificationStorage.kt`)
- Synchronizes all reads/writes under `lock` in `stash_notification_capture_prefs` (`Context.MODE_PRIVATE`) using synchronous `.commit()` so background service writes are durable even if the app process is terminated:
  - `config_saved`, `auto_capture_enabled`, `allowed_packages_json` (defaults to 8 packages: Google Pay `com.google.android.apps.nbu.paisa.user`, PhonePe `com.phonepe.app`, Paytm `net.one97.paytm`, BHIM `in.org.npci.upiapp`, Amazon Pay `in.amazon.mShop.android.shopping`, Google Messages `com.google.android.apps.messaging`, AOSP/Xiaomi SMS `com.android.mms`, Samsung Messages `com.samsung.android.messaging`).
  - `staged_notifications_json`: bounded queue (max 100 items), each assigned `evt-${timestampMs}-${uuid8}`.
  - `recent_diagnostics_json`: bounded ring buffer of the last 5 notifications seen in `onNotificationPosted()` with `{ timestampMs, sourcePackage, title, textSnippet, decision }`.

#### Expo Module & Two-Phase JS Bridge (`StashNotificationModule.kt` & `nativeNotificationBridge.ts`)
- Module name `"StashNotificationListener"`, emitting event `"onNotificationCaptured"`.
- Exposes 6 `AsyncFunction` methods:
  - `isPermissionGranted()` (checks `Settings.Secure` `"enabled_notification_listeners"` for the app package)
  - `openNotificationListenerSettings()` (launches `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS`)
  - `syncCaptureConfig(enabled, allowedPackages)`
  - `peekStagedNotifications()`
  - `acknowledgeStagedNotifications(eventIds)`
  - `getCaptureDiagnostics()` (returns `{ serviceConnected, recentNotifications }`)
- **Two-Phase Non-Destructive Flush (`flushStagedNotifications`)**:
  1. **Peek**: Calls `peekStagedNotifications()` without mutating `SharedPreferences`.
  2. **Persist**: Iterates staged entries, parses and persists each into SQLite (`pending_transactions`) via `ingest(...)`, and records JS outcomes (`"queued"`, `"duplicate"`, `"ignored_unparsed"`).
  3. **Acknowledge**: In a `finally` block, calls `acknowledgeStagedNotifications(ackIds)` only for successfully processed `eventId`s. If ingestion throws mid-batch (e.g., SQLite busy), already-persisted entries are acknowledged while remaining entries stay safely staged for the next retry.
- **Cross-Platform Degradation**: `getNativeModule()` checks `Platform.OS === 'android'` and uses `requireOptionalNativeModule`, degrading cleanly to no-op defaults on Expo Go, iOS, and Web.
- **On-Device Capture Diagnostics UI**: `SettingsScreen` (`StashNativeScreens.tsx`) correlates native decisions with JS parser outcomes via `mergeCaptureDiagnostics()`, displays `Service Bound: Connected` vs `Not Bound (Toggle Notification Access OFF/ON)`, and renders a one-tap **"+ Allow App"** button whenever a notification was `ignored_package_not_allowed`.

---

### 3.3 Financial Accounting, Rollover, Transfers, Refunds, Multi-Currency & i18n

#### Minor-Unit Precision & Derived Balances (`src/domain/money.ts`, `src/domain/calculations.ts`)
- All monetary figures are stored in SQLite as integer base-INR paise (`₹1.00 = 100 paise`). `validateAmount(paise)` requires finite positive integers (`Number.isInteger(paise) && paise > 0`).
- `calculateAccountBalance(account, transactions, refunds)` computes balances deterministically from `openingBalancePaise`:
  - `INCOME` (`accountId === account.id`): `+amountPaise`
  - `EXPENSE` (`accountId === account.id`): `-amountPaise`
  - `TRANSFER` (`accountId === account.id`): `-amountPaise`; (`toAccountId === account.id`): `+amountPaise`
  - `Refund` (`destinationAccountId === account.id`): `+amountPaise`
- `calculateTotalBalance()` sums across **all** accounts including archived accounts (`isArchived: true`) so historical wealth stays intact, while `getSelectableAccounts()` and `AccountRepository.getSelectableById()` exclude archived accounts from new transactions and refunds.

#### Multi-Account Transfers & Income Allocation (`TransactionService`, `calculations.ts`)
- Transfers require distinct active `fromAccountId` and `toAccountId`.
- Transfers change source and destination balances by equal and opposite amounts, keeping `calculateTotalBalance()` invariant, and are strictly excluded from `calculateMonthlySpending()` and `calculateMonthlyIncome()`.
- `TransactionService.createIncomeWithAllocation()` uses a re-entrancy guard (`allocationInFlight`) and `txRepo.createAtomically([income, transfer])` to persist an income entry alongside a user-confirmed transfer to a `SAVINGS` account atomically.

#### Refunds (`RefundService`, `RefundRepository`, `calculations.ts`)
- Refunds must reference an existing `EXPENSE` transaction and an active `destinationAccountId`, with `amountPaise <= calculateMaxRefundAllowed(expense.amountPaise, existingRefunds)`.
- `calculateEffectiveExpense(expense, refunds) = Math.max(0, expense.amountPaise - sum(linkedRefunds))`.
- `calculateMonthlySpending(transactions, refunds, month)` attributes refund reductions to the **original expense's calendar month**, ensuring historical budgets and monthly totals reflect net cost without inflating monthly income.

#### Budgeting & Deterministic Monthly Rollover (`calculateCategoryBudgetProgress`, `BudgetService`)
- Budgets apply only to `EXPENSE` or `BOTH` categories (`category.type === 'INCOME'` is rejected) with one budget per category (`UNIQUE (category_id)`).
- **Without rollover (`rolloverEnabled = false`)**:
  - `carryForwardPaise = 0`, `effectiveLimitPaise = monthlyLimitPaise`, `remainingPaise = effectiveLimitPaise - spentPaise`.
- **With rollover (`rolloverEnabled = true`)**:
  - Determines `earliestMonth` as the minimum of `targetMonth`, `budget.createdAt.slice(0, 7)`, and the earliest expense month for that category.
  - Simulates every calendar month `m` from `earliestMonth` up to the month immediately preceding `targetMonth` (including intermediate gap months with zero spending):
    ```text
    available(m)    = monthlyLimitPaise + simCarryForward
    monthSpent(m)   = sum(calculateEffectiveExpense(exp, allRefunds) for exp in month m)
    simCarryForward = available(m) - monthSpent(m)   // surplus (+) or deficit (-)
    ```
  - In `targetMonth`:
    - `effectiveLimitPaise = Math.max(0, budget.monthlyLimitPaise + carryForwardPaise)`
    - `remainingPaise = effectiveLimitPaise - spentPaise`
    - `isOverspent = remainingPaise < 0`
    - `percentage = effectiveLimitPaise > 0 ? Math.round((spentPaise / effectiveLimitPaise) * 100) : (spentPaise > 0 ? 100 : 0)`

#### Multi-Currency & 6-Language i18n Architecture (`money.ts`, `i18n.ts`)
- **Multi-Currency (`SUPPORTED_CURRENCIES`)**: Canonical storage remains INR paise; display and input convert dynamically using fixed static rates from INR:
  - `INR` (`₹`, rate `1`, locale `en-IN`, 2 decimals — Indian numbering format e.g. `₹25,00,000.00`)
  - `USD` (`$`, rate `0.012`, locale `en-US`, 2 decimals)
  - `EUR` (`€`, rate `0.011`, locale `en-US`, 2 decimals)
  - `GBP` (`£`, rate `0.0095`, locale `en-US`, 2 decimals)
  - `JPY` (`¥`, rate `1.8`, locale `en-US`, 0 decimals)
  - Helper functions: `formatCurrencyFromBase()`, `parseCurrencyInputToBasePaise()`, `basePaiseToInputAmount()`, `getCurrencyConfig()` (falls back to `INR`).
- **6-Language Localization (`SUPPORTED_LANGUAGES`)**:
  - Supports `English`, `Hindi` (`हिन्दी`), `Spanish` (`Español`), `German` (`Deutsch`), `Russian` (`Русский`), and `French` (`Français`).
  - Contains **257** strongly-typed `TranslationKey` entries (`Record<TranslationKey, string>`) per language.
  - `translate(language, key, params)` resolves the active dictionary with English fallback and `{token}` interpolation, exposed as `t(key, params)` via `useFinancial()`.

---

## 4. Testing & Static Verification Summary

Verified after all implementation edits on this codebase:
- **TypeScript Typecheck (`npx tsc --noEmit`)**: Passed (`exit code 0`, `strict: true`).
- **ESLint (`npm run lint` → `expo lint`)**: Passed (`exit code 0`, `eslint-config-expo/flat`).
- **Jest Test Suite (`npm test` / `npx jest --verbose`)**: **23 / 23 test suites passed, 155 / 155 tests passed** (`ts-jest`, `testEnvironment: 'node'`, using Node's `node:sqlite` `DatabaseSync(':memory:')` for real SQLite integration and concurrency tests).

### Complete Breakdown of All 23 Test Suites (155 Tests)

| # | Test Suite File | Tests | Scope & Verified Behavior |
| :---: | :--- | :---: | :--- |
| 1 | `src/domain/__tests__/notificationParser.test.ts` | 10 | GPay/PhonePe/Paytm/HDFC/ICICI/SBI/Axis/Amazon Pay parsing; dual-verb `"debited ... credited to VPA"` direction; identical source-agnostic 5-min window fingerprints; UTR & window differentiation; OTP/failed/reversal/mandate/promo filtering; genuine refund wording; all starter category keyword hints; VPA/company suffix normalization. |
| 2 | `src/domain/__tests__/calculations.test.ts` | 13 | Paise conversion, Indian numbering formatting, currency input parsing; account balance derivation; zero-sum multi-account transfers; transaction deletion recalculation; partial/multiple refunds & net monthly spending; non-rollover budgets, overspending flags, multi-month & gap-month rollover accumulation; `getNextMonth` year-boundary step. |
| 3 | `src/domain/__tests__/currency.test.ts` | 4 | `SUPPORTED_CURRENCIES` metadata & `INR` fallback; base paise formatting across `INR`/`USD`/`EUR`/`GBP`/`JPY` (0-decimal); input parsing back to base paise; edit-input string formatting. |
| 4 | `src/domain/__tests__/dates.test.ts` | 28 | Strict `isValidCalendarDate` validation: leap years (`2024-02-29`, `2000-02-29`), non-leap years (`2023-02-29`, `1900-02-29`), month lengths, zero year, whitespace/format variations, and non-string inputs. |
| 5 | `src/domain/__tests__/categoryCompatibility.test.ts` | 9 | Matrix testing `INCOME`/`EXPENSE`/`BOTH` categories against `INCOME`, `EXPENSE`, and `TRANSFER` transactions. |
| 6 | `src/domain/__tests__/serviceIntegrity.test.ts` | 5 | Account deletion safeguard, historical integrity on category reassignment, refund cap enforcement, multi-partial refund exhaustion, and budget month shift on expense date edit. |
| 7 | `src/constants/__tests__/i18n.test.ts` | 5 | All 6 `SUPPORTED_LANGUAGES` labels, exact key parity & placeholder parity across all 257 keys in all 6 languages, fallback to English, parameter interpolation across Hindi/Spanish/German/Russian/French, and missing-param token preservation. |
| 8 | `src/data/__tests__/databaseSeeding.test.ts` | 3 | Schema migrations v1 & v2; clean ₹0 accounts & empty budgets/transactions when `__DEV__ = false`; demo balances/samples when `__DEV__ = true`; `resetDatabaseToDemo` & `clearAllUserData` behavior. |
| 9 | `src/data/repositories/__tests__/financialWriteGuards.test.ts` | 18 | Real SQLite write-boundary guards: category type change vs existing/concurrent transactions, expense reduction below refunds & concurrent refund/edit race, refund archival recheck, expense delete blocked by refunds & concurrent refund/delete race, archived account rejection on income/expense/transfer/atomic allocation, and preserving unchanged archived links on edits. |
| 10 | `src/data/repositories/__tests__/refundConcurrency.test.ts` | 6 | Real SQLite refund boundary checks: partial/full refunds, rejection over remaining cap, `Promise.allSettled` serialization preventing overspent refunds, trigger rollback on failed insert, and refund deletion + original-month accounting. |
| 11 | `src/data/repositories/__tests__/incomeAllocationSqlite.test.ts` | 3 | Real SQLite atomic CTE batch insert for `createIncomeWithAllocation`, trigger-induced rollback of income when transfer fails, and single-row normal income behavior. |
| 12 | `src/data/repositories/__tests__/pendingTransactionRepository.test.ts` | 3 | `enqueueIfNew` deduplication across `pending`, `approved`, and `dismissed` states; `approveAtomically` linking `approved_transaction_id` & reboot suppression; transaction rollback on invalid category. |
| 13 | `src/data/repositories/__tests__/transactionRepository.test.ts` | 1 | `TransactionRepository.createAtomically` CTE SQL statement structure and failure rejection without partial writes. |
| 14 | `src/application/__tests__/nativeNotificationBridge.test.ts` | 7 | Graceful degradation in Expo Go/iOS/Web; Android native forwarding (`isPermissionGranted`, `openNotificationListenerSettings`, `syncCaptureConfig`, `getCaptureDiagnostics`, event subscription); two-phase `flushStagedNotifications` ack-after-SQLite; failure retention; `formatDiagnosticTextSnippet` & `mergeCaptureDiagnostics`; `SettingsService` auto-capture persistence; `withStashNotificationListener` manifest idempotency. |
| 15 | `src/application/__tests__/pendingTransactionService.test.ts` | 4 | Full SQLite service pipeline: BANK default account selection, cross-app SMS deduplication, OTP ignoring, fallback when no BANK exists, approval balance update, and dismissal repeat suppression. |
| 16 | `src/application/__tests__/categoryService.test.ts` | 7 | Category type-change guards, `BOTH` widening, incompatible reassignment rejection, valid deletion+reassignment, un-reassigned delete rejection, and transfer compatibility during reassignment. |
| 17 | `src/application/__tests__/archivedAccountBehavior.test.ts` | 7 | Archived account balance inclusion, dashboard aggregate inclusion, selector exclusion & unarchive restoration, repository `getSelectableById` vs `getById`, service rejection on new ops, metadata-only archival, and edit retention. |
| 18 | `src/application/__tests__/incomeAllocation.test.ts` | 4 | Unconfirmed normal income, confirmed income + allocation balance verification, invalid allocation/destination rejection, and concurrent duplicate submission rejection (`allocationInFlight`). |
| 19 | `src/application/__tests__/transactionCategoryCompatibility.test.ts` | 4 | `TransactionService` validation accepting matching & `BOTH` categories and rejecting incompatible income/expense categories pre-write. |
| 20 | `src/application/__tests__/transactionService.test.ts` | 2 | `TransactionService.updateTransaction` rejection for missing accounts, income-only categories on expenses, and malformed dates. |
| 21 | `src/application/__tests__/dateValidation.test.ts` | 2 | End-to-end service calendar date validation across `createIncome`, `createExpense`, `createTransfer`, `createIncomeWithAllocation`, `updateTransaction`, and `createRefund`. |
| 22 | `src/context/__tests__/financialDataLoader.test.ts` | 7 | `FinancialDataLoader` initial load transitions, initial failure error state, refresh recovery, stale data preservation + `refreshError`, retry clearing error, `mutateAndRefresh` failure propagation, and overlapping reload serialization. |
| 23 | `src/context/__tests__/financialContextIntegration.test.ts` | 3 | Real SQLite integration with `FinancialDataLoader` and `TransactionRepository`: mutation+refresh snapshot publishing, failed refresh preservation + error banner state, and retry recovery. |
