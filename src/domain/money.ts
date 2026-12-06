/**
 * Financial precision rules:
 * Monetary values are stored strictly as integer minor units (paise).
 * ₹1.00 = 100 paise.
 */

export function toPaise(rupees: number | string): number {
  if (typeof rupees === 'string') {
    const clean = rupees.replace(/[^0-9.-]+/g, '');
    const num = parseFloat(clean);
    if (isNaN(num) || !isFinite(num)) {
      throw new Error(`Invalid monetary input: "${rupees}"`);
    }
    return Math.round(num * 100);
  }
  if (!isFinite(rupees) || isNaN(rupees)) {
    throw new Error(`Invalid monetary amount: ${rupees}`);
  }
  return Math.round(rupees * 100);
}

export function toRupees(paise: number): number {
  if (!Number.isInteger(paise)) {
    paise = Math.round(paise);
  }
  return paise / 100;
}

export function formatCurrency(
  paise: number,
  currencySymbol: string = '₹',
  showFraction: boolean = true
): string {
  if (isNaN(paise) || !isFinite(paise)) {
    paise = 0;
  }
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const rupees = Math.floor(absPaise / 100);
  const cents = absPaise % 100;

  // Format integer portion in Indian numbering system (e.g. 25,00,000)
  const rupeesStr = rupees.toLocaleString('en-IN');
  const centsStr = cents.toString().padStart(2, '0');

  const formattedAmount = showFraction
    ? `${rupeesStr}.${centsStr}`
    : rupeesStr;

  return isNegative
    ? `-${currencySymbol}${formattedAmount}`
    : `${currencySymbol}${formattedAmount}`;
}

export function parseCurrencyInput(input: string): number {
  if (!input || input.trim() === '') {
    return 0;
  }
  const clean = input.replace(/[^0-9.]/g, '');
  if (!clean || clean === '.') {
    return 0;
  }
  const parts = clean.split('.');
  if (parts.length > 2) {
    throw new Error('Invalid number format: multiple decimal points');
  }

  const integerPart = parseInt(parts[0] || '0', 10);
  let fractionPart = 0;
  if (parts.length === 2 && parts[1]) {
    const rawFraction = parts[1].slice(0, 2).padEnd(2, '0');
    fractionPart = parseInt(rawFraction, 10);
  }

  const paise = integerPart * 100 + fractionPart;
  if (!isFinite(paise) || isNaN(paise)) {
    throw new Error('Invalid monetary calculation result');
  }
  return paise;
}

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY';

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  symbol: string;
  rateFromINR: number;
  locale: 'en-IN' | 'en-US';
  fractionDigits: 0 | 2;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyConfig[] = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', rateFromINR: 1, locale: 'en-IN', fractionDigits: 2 },
  { code: 'USD', name: 'US Dollar', symbol: '$', rateFromINR: 0.012, locale: 'en-US', fractionDigits: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', rateFromINR: 0.011, locale: 'en-US', fractionDigits: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', rateFromINR: 0.0095, locale: 'en-US', fractionDigits: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', rateFromINR: 1.8, locale: 'en-US', fractionDigits: 0 },
] as const;

/** Returns currency configuration for a code, falling back safely to INR. */
export function getCurrencyConfig(code?: string | null): CurrencyConfig {
  return SUPPORTED_CURRENCIES.find((c) => c.code === code) ?? SUPPORTED_CURRENCIES[0];
}

/** Formats stored base INR paise in the active display currency. */
export function formatCurrencyFromBase(
  basePaise: number,
  currencyCode: string = 'INR',
  showFraction: boolean = true
): string {
  const cfg = getCurrencyConfig(currencyCode);
  if (cfg.code === 'INR') {
    return formatCurrency(basePaise, cfg.symbol, showFraction);
  }
  if (isNaN(basePaise) || !isFinite(basePaise)) {
    basePaise = 0;
  }

  const isNegative = basePaise < 0;
  const converted = (Math.abs(basePaise) / 100) * cfg.rateFromINR;
  const decimals = showFraction ? cfg.fractionDigits : 0;
  const factor = Math.pow(10, decimals);
  const scaled = Math.round(converted * factor + Number.EPSILON);
  const intPart = Math.floor(scaled / factor);
  const fracPart = scaled % factor;

  const intStr = intPart.toLocaleString(cfg.locale);
  const formattedAmount =
    decimals > 0 ? `${intStr}.${fracPart.toString().padStart(decimals, '0')}` : intStr;

  return isNegative && scaled > 0
    ? `-${cfg.symbol}${formattedAmount}`
    : `${cfg.symbol}${formattedAmount}`;
}

/** Converts a user-entered monetary string in the active currency into base INR paise. */
export function parseCurrencyInputToBasePaise(
  input: string,
  currencyCode: string = 'INR'
): number {
  const cfg = getCurrencyConfig(currencyCode);
  if (cfg.code === 'INR') {
    return parseCurrencyInput(input);
  }
  if (!input || input.trim() === '') {
    return 0;
  }
  const clean = input.replace(/[^0-9.]/g, '');
  if (!clean || clean === '.') {
    return 0;
  }
  const parts = clean.split('.');
  if (parts.length > 2) {
    throw new Error('Invalid number format: multiple decimal points');
  }

  const numericValue = parseFloat(clean);
  if (isNaN(numericValue) || !isFinite(numericValue)) {
    throw new Error('Invalid monetary calculation result');
  }

  const basePaise = Math.round((numericValue / cfg.rateFromINR) * 100);
  if (!isFinite(basePaise) || isNaN(basePaise)) {
    throw new Error('Invalid monetary calculation result');
  }
  return basePaise;
}

/** Converts stored base INR paise to a numeric input string in the active currency. */
export function basePaiseToInputAmount(
  basePaise: number,
  currencyCode: string = 'INR'
): string {
  if (isNaN(basePaise) || !isFinite(basePaise)) {
    return '0';
  }
  const cfg = getCurrencyConfig(currencyCode);
  if (cfg.code === 'INR') {
    return toRupees(basePaise).toString();
  }
  const converted = (basePaise / 100) * cfg.rateFromINR;
  const rounded = Number(converted.toFixed(cfg.fractionDigits));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export function validateAmount(paise: number): void {
  if (!Number.isInteger(paise)) {
    throw new Error(`Amount must be an integer in minor units (paise), received: ${paise}`);
  }
  if (paise <= 0) {
    throw new Error(`Amount must be greater than zero, received: ${paise}`);
  }
  if (!isFinite(paise)) {
    throw new Error(`Amount must be finite, received: ${paise}`);
  }
}
