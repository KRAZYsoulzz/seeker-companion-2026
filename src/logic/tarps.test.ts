import { describe, expect, it } from 'vitest';
import { computeTarp } from './tarps';

describe('computeTarp', () => {
  it('prices an install from the selected schedule and splits pay in half', () => {
    expect(computeTarp('Install', 'A', 100)).toEqual({ invoice: 200, pay: 100 });
    expect(computeTarp('Install', 'B', 200)).toEqual({ invoice: 400, pay: 200 });
  });

  it('uses the top bracket when square footage exceeds the table', () => {
    expect(computeTarp('Install', 'A', 9000)).toEqual({ invoice: 3300, pay: 1650 });
  });

  it('applies State Farm detach-and-replace overrides', () => {
    expect(computeTarp('Detach & Replace', 'StateFarm', 1800)).toEqual({ invoice: 1600, pay: 800 });
  });

  it('uses flat or custom detach-and-reset rules', () => {
    expect(computeTarp('Detach & Reset', 'Travelers', 4000)).toEqual({ invoice: 100, pay: 50 });
    expect(computeTarp('Detach & Reset', 'StateFarm', 400)).toEqual({ invoice: 100, pay: 50 });
    expect(computeTarp('Detach & Reset', 'StateFarm', 2500)).toEqual({
      invoice: 0,
      pay: 0,
      needsCustomAmount: true,
    });
  });
});
