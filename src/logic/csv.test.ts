import { describe, expect, it } from 'vitest';
import { csvEscape } from './csv';

describe('csvEscape', () => {
  it('quotes plain values and doubles embedded quotes', () => {
    expect(csvEscape('Solo')).toBe('"Solo"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
  });

  it('flattens newlines so a note cannot break the row', () => {
    expect(csvEscape('line one\nline two')).toBe('"line one line two"');
  });

  it('prefixes spreadsheet formulas', () => {
    expect(csvEscape('=HYPERLINK("http://evil")')).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvEscape('+1')).toBe(`"'+1"`);
    expect(csvEscape('@cmd')).toBe(`"'@cmd"`);
  });
});
