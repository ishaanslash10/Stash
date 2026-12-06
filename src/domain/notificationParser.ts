import {
  NotificationCapturePayload,
  ParsedNotificationResult,
  PendingTransactionType,
} from './models';

const FIVE_MINUTES_MS = 5 * 60 * 1000;

const KNOWN_SOURCE_MAP: Record<string, string> = {
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'in.org.npci.upiapp': 'BHIM',
  'in.amazon.mShop.android.shopping': 'Amazon Pay',
  HDFCBK: 'HDFC Bank',
  ICICIB: 'ICICI Bank',
  SBIINB: 'SBI',
  AXISBK: 'Axis Bank',
  KOTAKB: 'Kotak Bank',
};

const BANK_SENDER_PATTERNS: [RegExp, string][] = [
  [/HDFC/i, 'HDFC Bank'],
  [/ICICI/i, 'ICICI Bank'],
  [/SBI|STATE\s+BANK/i, 'SBI'],
  [/AXIS/i, 'Axis Bank'],
  [/KOTAK/i, 'Kotak Bank'],
  [/IDFC/i, 'IDFC First Bank'],
  [/YESB|YES\s+BANK/i, 'Yes Bank'],
  [/INDUS/i, 'IndusInd Bank'],
];

const IGNORE_OTP_PATTERN =
  /\b(?:otp|one[\s-]*time[\s-]*password|verification\s+code|auth(?:entication)?\s+code|security\s+code|cvv|mpin)\b/i;

const IGNORE_FAILED_PATTERN =
  /\b(?:failed|declined|unsuccessful|rejected|bounced|could\s+not\s+be\s+completed|insufficient\s+(?:funds|balance))\b/i;

const IGNORE_REVERSED_PATTERN = /\breversed\b/i;
const REFUND_PATTERN = /\brefund(?:ed)?\b/i;

const IGNORE_MANDATE_PATTERN =
  /\b(?:upcoming|will\s+be\s+debited|auto[\s-]*pay\s+(?:reminder|scheduled|created|registered|mandate)|e-?mandate|standing\s+instruction|due\s+(?:on|soon)|reminder\s+to\s+pay|has\s+requested|requested\s+(?:₹|rs\.?|inr|money)|collect\s+request|pay\s+request)\b/i;

const IGNORE_PROMO_PATTERN =
  /\b(?:cashback\s+up\s*to|up\s*to\s*(?:₹|rs\.?|inr)?\s*\d+|win\b|offer\b|discount|voucher|scratch\s+card|flat\s+\d+%\s+off|get\s+flat|earn\s+up\s*to|pre-?approved|loan\s+offer|apply\s+now|limited\s+time)\b/i;

const CURRENCY_AMOUNT_PATTERN = /(?:₹|INR|Rs\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;
const VERB_AMOUNT_PATTERN =
  /\b(?:debited|credited|paid|sent|received)\s+(?:with|for|by|of)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\b/i;

const EXPENSE_VERB_PATTERN =
  /\b(?:paid|sent|debited|spent|withdrawn|deducted|charged|transferred\s+to|purchase(?:d)?\s+(?:at|of)|payment\s+of)\b/i;
const INCOME_VERB_PATTERN =
  /\b(?:received|credited|deposited|refunded|salary\s+credit(?:ed)?)\b/i;

const UTR_PATTERN =
  /\b(?:utr|upi\s*ref(?:\s*no\.?)?|ref(?:\s*no\.?)?|rrn)\s*[:#-]?\s*([A-Z0-9]{8,22})\b/i;

const CATEGORY_KEYWORDS: { categoryId: string; keywords: string[] }[] = [
  {
    categoryId: 'cat-food',
    keywords: ['swiggy', 'zomato', 'cafe', 'restaurant', 'food', 'starbucks', 'dominos', 'mcdonald', 'kfc', 'pizza', 'burger', 'bakery', 'chaayos', 'biryani'],
  },
  {
    categoryId: 'cat-travel',
    keywords: ['uber', 'ola', 'rapido', 'irctc', 'metro', 'fuel', 'petrol', 'diesel', 'hpcl', 'bpcl', 'iocl', 'shell', 'indigo', 'redbus', 'fastag'],
  },
  {
    categoryId: 'cat-shopping',
    keywords: ['amazon', 'flipkart', 'myntra', 'blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'ajio', 'nykaa', 'meesho'],
  },
  {
    categoryId: 'cat-bills',
    keywords: ['electricity', 'airtel', 'jio', 'vi', 'vodafone', 'broadband', 'recharge', 'bescom', 'tatapower', 'dth', 'postpaid', 'prepaid'],
  },
  {
    categoryId: 'cat-health',
    keywords: ['pharmacy', 'apollo', '1mg', 'hospital', 'clinic', 'pharmeasy', 'netmeds', 'practo', 'medplus', 'medical', 'thyrocare'],
  },
  {
    categoryId: 'cat-ent',
    keywords: ['bookmyshow', 'netflix', 'spotify', 'prime', 'hotstar', 'disney', 'pvr', 'inox', 'youtube', 'cinema'],
  },
];

const APP_OR_GENERIC_TITLES = new Set([
  'google pay',
  'gpay',
  'phonepe',
  'paytm',
  'bhim',
  'bhim upi',
  'amazon pay',
  'hdfc bank',
  'icici bank',
  'sbi',
  'axis bank',
  'kotak bank',
  'bank alert',
  'transaction alert',
  'sms',
]);

function toLocalDateString(epochMs: number): string {
  const d = new Date(epochMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseAmountToPaise(rawDigits: string): number {
  const clean = rawDigits.replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return 0;
  const [intPart, fracPart = ''] = clean.split('.');
  const rupees = parseInt(intPart, 10);
  const paise = parseInt(fracPart.padEnd(2, '0'), 10);
  if (!Number.isFinite(rupees) || !Number.isFinite(paise)) return 0;
  return rupees * 100 + paise;
}

/** Resolves a readable display app/bank label from package ID, DLT sender code, or message copy. */
export function resolveNotificationSourceApp(
  sourcePackage: string,
  explicitSourceApp?: string,
  combinedText: string = ''
): string {
  if (explicitSourceApp && explicitSourceApp.trim()) {
    return explicitSourceApp.trim();
  }
  const trimmedPkg = sourcePackage.trim();
  if (KNOWN_SOURCE_MAP[trimmedPkg]) {
    return KNOWN_SOURCE_MAP[trimmedPkg];
  }
  const upperPkg = trimmedPkg.toUpperCase();
  const dltCore = upperPkg.replace(/^[A-Z]{2}-/, '').replace(/-[A-Z]$/, '');
  if (KNOWN_SOURCE_MAP[dltCore]) {
    return KNOWN_SOURCE_MAP[dltCore];
  }
  for (const [pattern, label] of BANK_SENDER_PATTERNS) {
    if (pattern.test(upperPkg) || pattern.test(combinedText)) {
      return label;
    }
  }
  return trimmedPkg || 'Notification';
}

function isUserAccountToken(value: string): boolean {
  return /^(?:your\s+)?(?:a\/c|ac|acct|account)\b/i.test(value.trim());
}

function cleanMerchantDisplay(raw: string): string {
  let cleaned = raw
    .replace(/^vpa\s+/i, '')
    .replace(/^merchant\s+/i, '')
    .replace(/^info\s*:\s*/i, '')
    .trim();

  // Strip trailing SMS/UPI metadata and balance clauses cleanly without choking on "Mr." / "Pvt. Ltd."
  cleaned = cleaned
    .split(
      /(?:\s+(?:via|using|from\s+(?:a\/c|account)|on\s+\d|at\s+\d{1,2}:\d{2}|ref(?:\s*no\.?)?|utr|rrn|avl\s*bal|available\s+bal|if\s+not|not\s+you|trf)\b|\.\s+(?:avl|available|bal|balance|if\s+not|not\s+you|your|please|for\s+any|info|ref|utr|rrn|txn|upi)\b)/i
    )[0]
    .replace(/[.,;:|()[\]-]+$/g, '')
    .trim();

  // Convert VPA like "zomato@okaxis" to clean readable merchant ("Zomato")
  if (/^[a-z0-9._-]+@[a-z0-9.-]+$/i.test(cleaned)) {
    const localPart = cleaned.split('@')[0].replace(/[._-]+/g, ' ').trim();
    if (/[a-z]/i.test(localPart)) {
      cleaned = localPart
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    }
  } else if (/^[a-z0-9\s]+$/.test(cleaned) && cleaned === cleaned.toLowerCase()) {
    cleaned = cleaned
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  return cleaned;
}

/** Normalizes merchant/payee text so "Swiggy" and "swiggy@okaxis" produce an identical dedup key. */
export function normalizeMerchantKey(merchant: string): string {
  const withoutVpa = merchant.replace(/@[a-z0-9._-]+$/i, '');
  const withoutCorpSuffix = withoutVpa.replace(
    /\b(?:pvt\.?\s*ltd\.?|private\s+limited|ltd\.?|india|payments?)\b/gi,
    ''
  );
  const compact = withoutCorpSuffix.toLowerCase().replace(/[^a-z0-9]/g, '');
  return compact || 'unknown';
}

function detectTransactionType(text: string): PendingTransactionType | null {
  const expenseMatch = EXPENSE_VERB_PATTERN.exec(text);
  const incomeMatch = INCOME_VERB_PATTERN.exec(text);

  if (!expenseMatch && !incomeMatch) return null;
  if (expenseMatch && !incomeMatch) return 'EXPENSE';
  if (incomeMatch && !expenseMatch) return 'INCOME';

  // If both appear (e.g. "debited from A/c **1234 and credited to zomato@okaxis"),
  // prefer the earlier primary verb in the sentence.
  return expenseMatch!.index <= incomeMatch!.index ? 'EXPENSE' : 'INCOME';
}

function extractMerchant(
  text: string,
  title: string | undefined,
  txType: PendingTransactionType
): string {
  const patterns =
    txType === 'EXPENSE'
      ? [
          /\b(?:to\s+vpa|to\s+merchant|paid\s+to|sent\s+to|trf\s+to|transferred\s+to|spent\s+at|purchase(?:d)?\s+at)\s+([^\n;!?]+)/gi,
          /\b(?:paid|sent|debited|spent|transferred|trf)\b[^\n]*?\b(?:to\s+vpa|to\s+merchant|to|at)\s+([^\n;!?]+)/gi,
          /\binfo\s*:\s*(?:upi\/[0-9]+\/)?([^\n;!?/]+)/gi,
        ]
      : [
          /\b(?:received\s+from|credited\s+(?:from|by)|refund\s+from|salary\s+from|from)\s+([^\n;!?]+)/gi,
          /\binfo\s*:\s*(?:upi\/[0-9]+\/|neft\/[a-z0-9]+\/|imps\/[a-z0-9]+\/)?([^\n;!?/]+)/gi,
        ];

  for (const regex of patterns) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match[1]) {
        const candidate = cleanMerchantDisplay(match[1]);
        if (candidate && !isUserAccountToken(candidate) && candidate.length >= 2) {
          return candidate;
        }
      }
    }
  }

  // Fallback for bank credit alerts without counterparty details (e.g. "INR 15,000.00 credited to A/c XX5678")
  if (txType === 'INCOME' && /\bsalary|payroll\b/i.test(text)) {
    return 'Salary Credit';
  }

  // Check notification title if informative (not just app/bank name)
  if (title && title.trim()) {
    const cleanTitle = cleanMerchantDisplay(
      title.trim().replace(/^(?:paid(?:\s+to)?|sent(?:\s+to)?|received(?:\s+from)?)\s+/i, '')
    );
    if (
      cleanTitle &&
      !APP_OR_GENERIC_TITLES.has(cleanTitle.toLowerCase()) &&
      !CURRENCY_AMOUNT_PATTERN.test(cleanTitle) &&
      !isUserAccountToken(cleanTitle)
    ) {
      return cleanTitle;
    }
  }

  return txType === 'INCOME' ? 'Bank Credit' : 'UPI Payment';
}

/** Suggests a default starter category ID from parsed merchant, copy, and transaction type. */
export function suggestCategoryIdForNotification(
  merchant: string,
  rawText: string,
  txType: PendingTransactionType
): string {
  const haystack = `${merchant} ${rawText}`.toLowerCase();

  if (txType === 'INCOME') {
    if (/\b(?:salary|payroll|wages|stipend)\b/i.test(haystack)) {
      return 'cat-salary';
    }
    return 'cat-other';
  }

  for (const rule of CATEGORY_KEYWORDS) {
    for (const kw of rule.keywords) {
      // Match whole token or adjacent UPI/concatenated prefix cleanly
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?:^|[^a-z0-9])${escaped}`, 'i').test(haystack)) {
        return rule.categoryId;
      }
    }
  }

  return 'cat-other';
}

/**
 * Pure on-device Indian UPI & Bank notification parser.
 * Returns null when the notification is an OTP, promo, mandate reminder, failure alert, or lacks amount/direction.
 */
export function parseIndianTransactionNotification(
  payload: NotificationCapturePayload
): ParsedNotificationResult | null {
  const rawTitle = payload.title?.trim() || undefined;
  const rawText = payload.text.trim();
  if (!rawText) return null;

  const combined = rawTitle ? `${rawTitle} ${rawText}` : rawText;

  // 1. Filter out noise: OTPs, mandates, promotional offers, failed/declined transactions
  if (IGNORE_OTP_PATTERN.test(combined)) return null;
  if (IGNORE_PROMO_PATTERN.test(combined)) return null;
  if (IGNORE_MANDATE_PATTERN.test(combined)) return null;
  if (IGNORE_FAILED_PATTERN.test(combined)) return null;
  if (IGNORE_REVERSED_PATTERN.test(combined) && !REFUND_PATTERN.test(combined)) {
    return null;
  }

  // 2. Determine direction
  const parsedType = detectTransactionType(combined);
  if (!parsedType) return null;

  // 3. Extract monetary amount in base INR paise
  const amountMatch =
    CURRENCY_AMOUNT_PATTERN.exec(rawText) ??
    CURRENCY_AMOUNT_PATTERN.exec(combined) ??
    VERB_AMOUNT_PATTERN.exec(rawText) ??
    VERB_AMOUNT_PATTERN.exec(combined);
  if (!amountMatch?.[1]) return null;

  const parsedAmountPaise = parseAmountToPaise(amountMatch[1]);
  if (parsedAmountPaise <= 0) return null;

  // 4. Extract merchant/payee, source app, UTR, timestamp, and category suggestion
  const parsedMerchant = extractMerchant(rawText, rawTitle, parsedType);
  const normalizedMerchantKey = normalizeMerchantKey(parsedMerchant);
  const utrMatch = UTR_PATTERN.exec(combined);
  const utr = utrMatch?.[1]?.toUpperCase();

  const epochMs =
    typeof payload.timestampMs === 'number' && Number.isFinite(payload.timestampMs)
      ? payload.timestampMs
      : Date.now();
  const windowBucket = Math.floor(epochMs / FIVE_MINUTES_MS);

  // Source-agnostic canonical deduplication key across GPay/PhonePe/Bank SMS
  const fingerprint = `${parsedType}|${parsedAmountPaise}|${normalizedMerchantKey}|${windowBucket}${utr ? `|${utr}` : ''}`;

  const sourceApp = resolveNotificationSourceApp(payload.sourcePackage, payload.sourceApp, combined);

  return {
    fingerprint,
    sourceApp,
    sourcePackage: payload.sourcePackage.trim() || 'unknown',
    rawTitle,
    rawText,
    parsedAmountPaise,
    parsedType,
    parsedMerchant,
    normalizedMerchantKey,
    utr,
    detectedDate: toLocalDateString(epochMs),
    detectedAt: new Date(epochMs).toISOString(),
    suggestedCategoryId: suggestCategoryIdForNotification(parsedMerchant, combined, parsedType),
  };
}
