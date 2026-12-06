import {
  ENGLISH_STRINGS,
  getLanguageConfig,
  SUPPORTED_LANGUAGES,
  translate,
  TranslationKey,
  TRANSLATIONS,
} from '../i18n';

describe('i18n dictionary and translation helper', () => {
  it('supports all 6 requested languages with native and English labels', () => {
    expect(SUPPORTED_LANGUAGES).toEqual([
      { code: 'English', nativeLabel: 'English', englishLabel: 'English' },
      { code: 'Hindi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi' },
      { code: 'Spanish', nativeLabel: 'Español', englishLabel: 'Spanish' },
      { code: 'German', nativeLabel: 'Deutsch', englishLabel: 'German' },
      { code: 'Russian', nativeLabel: 'Русский', englishLabel: 'Russian' },
      { code: 'French', nativeLabel: 'Français', englishLabel: 'French' },
    ]);
  });

  it('defines non-empty translations and preserves placeholders across every language', () => {
    const keys = Object.keys(ENGLISH_STRINGS) as TranslationKey[];
    expect(keys.length).toBeGreaterThan(100);

    for (const lang of SUPPORTED_LANGUAGES) {
      const dictionary = TRANSLATIONS[lang.code];
      expect(Object.keys(dictionary).sort()).toEqual([...keys].sort());

      for (const key of keys) {
        const value = dictionary[key];
        expect(typeof value).toBe('string');
        expect(value.trim().length).toBeGreaterThan(0);

        const englishPlaceholders = (ENGLISH_STRINGS[key].match(/\{\w+\}/g) || []).sort();
        const localizedPlaceholders = (value.match(/\{\w+\}/g) || []).sort();
        expect(localizedPlaceholders).toEqual(englishPlaceholders);
      }
    }
  });

  it('falls back to English for unknown or missing languages', () => {
    expect(getLanguageConfig('UnknownLanguage').code).toBe('English');
    expect(getLanguageConfig(null).code).toBe('English');
    expect(translate('UnknownLanguage', 'home.quickActions')).toBe('Quick Actions');
    expect(translate(undefined, 'settings.language')).toBe('Language');
  });

  it('interpolates template parameters cleanly across languages', () => {
    expect(
      translate('Spanish', 'home.budgetProgress', { spent: '€50', allocated: '€100' })
    ).toBe('€50 de €100');

    expect(
      translate('German', 'settings.accountsCount', { count: 3 })
    ).toBe('3 Konten');

    expect(
      translate('French', 'activity.deleteRefundMsg', { amount: '₹500' })
    ).toBe('₹500 sera retiré de cette dépense.');

    expect(
      translate('Russian', 'tx.suggestedAllocationMsg', { amount: '₽2 000', account: 'Сбережения' })
    ).toBe('Перевести ₽2 000 из этого дохода на Сбережения?');

    expect(
      translate('Hindi', 'refund.maxRefundMsg', { amount: '₹1,200' })
    ).toBe('अधिकतम रिफंड योग्य राशि ₹1,200 है।');
  });

  it('preserves unprovided placeholder tokens cleanly', () => {
    expect(translate('English', 'activity.itemsCount')).toBe('{count} ITEMS');
  });
});
