import { describe, expect, it } from 'vitest';
import { isTimeBilled, priceByTime } from './pricing';

describe('priceByTime', () => {
  it('charges the first hour as a flat $100', () => {
    expect(priceByTime(0, 0)).toBe(100);
    expect(priceByTime(1, 0)).toBe(100);
    expect(priceByTime(0, 60)).toBe(100);
  });

  it('rounds time past the first hour up to 15-minute blocks at $25', () => {
    expect(priceByTime(1, 1)).toBe(125);
    expect(priceByTime(1, 15)).toBe(125);
    expect(priceByTime(2, 0)).toBe(200);
  });

  it('ignores negative time', () => {
    expect(priceByTime(-2, -15)).toBe(100);
  });
});

describe('isTimeBilled', () => {
  it('matches engineer time services regardless of case', () => {
    expect(isTimeBilled('Engineer Assist')).toBe(true);
    expect(isTimeBilled('Accuserve Windows extra')).toBe(true);
    expect(isTimeBilled('Solo Inspection')).toBe(false);
    expect(isTimeBilled('')).toBe(false);
  });
});
