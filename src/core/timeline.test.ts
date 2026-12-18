import { describe, expect, it } from 'vitest';
import { formatYears } from './timeline';

describe('formato del tempo', () => {
  it('anni, migliaia e milioni, in italiano', () => {
    expect(formatYears(0)).toBe('0 anni');
    expect(formatYears(640)).toBe('640 anni');
    expect(formatYears(100_000)).toMatch(/^100\.000 anni$/);
    expect(formatYears(2_500_000)).toBe('2,5 milioni di anni');
    expect(formatYears(30_000_000)).toBe('30 milioni di anni');
  });
});
