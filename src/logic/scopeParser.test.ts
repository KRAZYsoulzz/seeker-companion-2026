import { describe, expect, it } from 'vitest';
import { formatDamageUtterance, parseDamageSpeech } from './scopeParser';

describe('parseDamageSpeech', () => {
  it('returns nothing for blank input', () => {
    expect(parseDamageSpeech('   ')).toEqual([]);
  });

  it('formats a counted item and a measured item', () => {
    expect(parseDamageSpeech('3 downspouts')).toEqual(['Downspout x3']);
    expect(parseDamageSpeech('50 sqft vinyl siding')).toEqual(['50 SQFT Vinyl Siding']);
  });

  it('splits a spoken list into separate lines', () => {
    expect(parseDamageSpeech('3 downspouts and 2 window screens')).toEqual([
      'Downspout x3',
      'Window Screen x2',
    ]);
  });
});

describe('formatDamageUtterance', () => {
  it('keeps manual line breaks and formats each line', () => {
    expect(formatDamageUtterance('3 downspouts\n50 sqft drip edge')).toBe(
      'Downspout x3\n50 SQFT Drip Edge'
    );
  });
});
