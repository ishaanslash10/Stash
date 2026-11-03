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
