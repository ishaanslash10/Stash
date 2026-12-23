# STASH — Privacy-First Offline Expense Intelligence

A local-first Android personal finance app built with **React Native (Expo)**, **TypeScript**, **Kotlin (`NotificationListenerService`)**, and **SQLite**—designed to automate Indian UPI & bank SMS tracking without uploading sensitive financial data to any external server.

---

## Downloads

- **STASH (Full — Auto-Capture):** [Download STASH.apk (v1.0.0-full)](https://github.com/ishaanslash10/Stash/releases/download/v1.0.0-full/STASH.apk)
  - Includes opt-in Android `NotificationListenerService` for automatic Indian UPI & bank SMS capture.
- **STASH Lite (Manual Only):** Available via the `v1.0.0-lite` release *(no notification listener permission required)*.

> **Note:** Since both builds use separate Android package IDs (`com.ishaanslash10.stash` and `com.ishaanslash10.stash.lite`), they can be installed side by side.

---

## Key Features

- **Offline-First & Zero Cloud:** All transactions, budgets, splits, and categories stay locally on-device in **SQLite (v4 schema)**.
- **Deterministic Indian SMS/UPI Parsing:** Handles DLT sender headers, dual `Dr.`/`Cr.` formats, `AvlBal:` stripping, aggregator VPAs, and source-agnostic deduplication.
- **Slice-Style Expense Splitting:** Tracks personal net share (`user_share_amount`) against monthly budgets while settling friend receivables in **FIFO** order without inflating income.
- **Persistent Custom Categories:** Reusable custom categories with case-insensitive deduplication and isolated budget keys.
- **6-Language Localization & Dark/Lime UI:** Styled in `#0B0B0F` / `#19191F` / `#C5F277` with smooth native-driver transitions.

---

## Tech Stack

- **Frontend:** React Native, Expo SDK, Expo Router, TypeScript
- **Native Android Layer:** Kotlin (`StashNotificationListenerService`), `SharedPreferences` staging, Android Share-Sheet intent ingestion
- **Database:** `expo-sqlite` (versioned migrations `v1 → v4`, integer-paise precision)
- **Testing & CI:** Jest (26 suites / 177 tests), TypeScript strict mode, ESLint, EAS Build

---

## Build Profiles (`eas.json`)

| Profile | Description | Auto-Capture | Dev Tools |
| :--- | :--- | :---: | :---: |
| `preview` | Clean client Full build | Enabled | Off |
| `preview-dev` | Full testing & diagnostic build | Enabled | On |
| `preview-lite` | Standalone manual-only client build | Disabled | Off |

---

## Local Development

```bash
# Install dependencies
npm install

# Run checks & tests
npx tsc --noEmit
npm run lint
npm test

# Start Metro bundler
npx expo start
