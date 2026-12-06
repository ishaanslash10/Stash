import {
  SUPPORTED_CURRENCIES,
  basePaiseToInputAmount,
  formatCurrencyFromBase,
  getCurrencyConfig,
  parseCurrencyInputToBasePaise,
} from '../money';

describe('Currency utilities and conversion', () => {
  test('exposes supported currencies and defaults unknown codes to INR', () => {
    expect(SUPPORTED_CURRENCIES.map((c) => c.code)).toEqual(['INR', 'USD', 'EUR', 'GBP', 'JPY']);
    expect(getCurrencyConfig('USD').symbol).toBe('$');
    expect(getCurrencyConfig('UNKNOWN').code).toBe('INR');
    expect(getCurrencyConfig(null).code).toBe('INR');
  });

  test('formats base INR paise across INR, USD, EUR, GBP, and 0-decimal JPY', () => {
    expect(formatCurrencyFromBase(1000000, 'INR')).toBe('₹10,000.00');
    expect(formatCurrencyFromBase(1000000, 'USD')).toBe('$120.00');
    expect(formatCurrencyFromBase(1000000, 'USD', false)).toBe('$120');
    expect(formatCurrencyFromBase(1000000, 'EUR')).toBe('€110.00');
    expect(formatCurrencyFromBase(1000000, 'GBP')).toBe('£95.00');
    expect(formatCurrencyFromBase(1000000, 'JPY')).toBe('¥18,000');
    expect(formatCurrencyFromBase(1000000, 'JPY', false)).toBe('¥18,000');
    expect(formatCurrencyFromBase(-120050, 'USD')).toBe('-$14.41');
    expect(formatCurrencyFromBase(-1, 'USD')).toBe('$0.00');
  });

  test('parses user currency input back into base INR paise', () => {
    expect(parseCurrencyInputToBasePaise('1500.50', 'INR')).toBe(150050);
    expect(parseCurrencyInputToBasePaise('120', 'USD')).toBe(1000000);
    expect(parseCurrencyInputToBasePaise('$120.00', 'USD')).toBe(1000000);
    expect(parseCurrencyInputToBasePaise('18000', 'JPY')).toBe(1000000);
    expect(parseCurrencyInputToBasePaise('', 'USD')).toBe(0);
    expect(() => parseCurrencyInputToBasePaise('12.3.4', 'USD')).toThrow(/multiple decimal points/);
  });

  test('formats base INR paise for text inputs in active currency', () => {
    expect(basePaiseToInputAmount(2500000, 'INR')).toBe('25000');
    expect(basePaiseToInputAmount(1000000, 'USD')).toBe('120');
    expect(basePaiseToInputAmount(120050, 'USD')).toBe('14.41');
    expect(basePaiseToInputAmount(1000000, 'JPY')).toBe('18000');
  });
});
