import { isValidCalendarDate } from '../dates';

describe('isValidCalendarDate', () => {
  test.each(['2026-01-01', '2024-02-29', '2000-02-29', '2026-04-30', '2026-12-31'])(
    'accepts valid calendar date %s', (date) => {
      expect(isValidCalendarDate(date)).toBe(true);
    }
  );

  test.each([
    '2023-02-29', '1900-02-29', '2026-04-31', '2026-02-30',
    '2026-00-10', '2026-13-10', '2026-01-00', '2026-01-32', '0000-01-01',
  ])('rejects impossible calendar date %s', (date) => {
    expect(isValidCalendarDate(date)).toBe(false);
  });

  test.each([
    '', ' 2026-01-01', '2026-01-01 ', '2026- 1-01', '2026-1-01',
    '2026/01/01', '01-01-2026', 'abcd-ef-gh', '2026-01-01T00:00:00Z',
  ])('rejects malformed date input %s', (date) => {
    expect(isValidCalendarDate(date)).toBe(false);
  });

  test.each([null, undefined, 20260101, {}, new Date('2026-01-01')])(
    'rejects non-string date input %p', (date) => {
      expect(isValidCalendarDate(date)).toBe(false);
    }
  );
});
