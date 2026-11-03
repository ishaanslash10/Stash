import { isCategoryCompatibleWithTransaction } from '../categoryCompatibility';

describe('category and transaction compatibility', () => {
  test.each([
    ['INCOME', 'INCOME', true],
    ['BOTH', 'INCOME', true],
    ['EXPENSE', 'EXPENSE', true],
    ['BOTH', 'EXPENSE', true],
    ['EXPENSE', 'INCOME', false],
    ['INCOME', 'EXPENSE', false],
  ] as const)('%s category with %s transaction is compatible: %s', (category, transaction, expected) => {
    expect(isCategoryCompatibleWithTransaction(category, transaction)).toBe(expected);
  });

  test.each(['EXPENSE', 'INCOME', 'BOTH'] as const)(
    'transfer remains compatible with %s category',
    (category) => expect(isCategoryCompatibleWithTransaction(category, 'TRANSFER')).toBe(true)
  );
});
