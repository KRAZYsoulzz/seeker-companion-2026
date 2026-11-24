export type TarpBracket = [number, number, number];

export const TARP_LIST_A: TarpBracket[] = [
  [0, 150, 200], [151, 250, 350], [251, 400, 475], [401, 600, 600], 
  [601, 800, 750], [801, 1000, 900], [1001, 1500, 1200], [1501, 2000, 1500], 
  [2001, 2500, 1800], [2501, 3000, 2100], [3001, 3500, 2400], [3501, 4000, 2700], 
  [4001, 4500, 3000], [4501, 5000, 3300]
];

export const TARP_LIST_B: TarpBracket[] = [
  [0, 100, 200], [101, 300, 400], [301, 600, 650], [601, 900, 900], 
  [901, 1200, 1100], [1201, 1500, 1250], [1501, 2000, 1650], [2001, 2500, 2050], 
  [2501, 3000, 2450], [3001, 3500, 2850], [3501, 4000, 3250], [4001, 4500, 3650], 
  [4501, 5000, 4050]
];

export const TARP_LIST_C: TarpBracket[] = [
  [0, 100, 250], [101, 300, 500], [301, 600, 812], [601, 900, 1125],
  [901, 1200, 1375], [1201, 1500, 1562], [1501, 2000, 2062], [2001, 2500, 2562],
  [2501, 3000, 3062], [3001, 3500, 3562], [3501, 4000, 4062], [4001, 4500, 4462],
  [4501, 5000, 5062]
];

export const TARP_LIST_D: TarpBracket[] = [
  [0, 150, 200], [151, 250, 400], [251, 400, 650], [401, 600, 900],
  [601, 800, 1100], [801, 1000, 1250], [1001, 1500, 1650], [1501, 2000, 2050],
  [2001, 2500, 2250], [2501, 3000, 2450], [3001, 3500, 2850], [3501, 4000, 3250],
  [4001, 4500, 3650], [4501, 5000, 4050]
];

export function invoiceForSqftList(table: TarpBracket[], sqft: number): number {
  for (const [min, max, amt] of table) { 
    if (sqft >= min && sqft <= max) return amt; 
  } 
  return table.length ? table[table.length - 1][2] : 0; 
}

export type TarpAction = 'Install' | 'Detach & Reset' | 'Detach & Replace';

export interface TarpResult {
  invoice: number;
  pay: number;
  needsCustomAmount?: boolean;
}

export function computeTarp(action: TarpAction, selection: string, sqft: number): TarpResult {
  // --- INSTALL ---
  if (action === 'Install') {
    let invoice = 0;
    if (selection === 'A') invoice = invoiceForSqftList(TARP_LIST_A, sqft);
    else if (selection === 'B') invoice = invoiceForSqftList(TARP_LIST_B, sqft);
    else if (selection === 'C') invoice = invoiceForSqftList(TARP_LIST_C, sqft);
    else if (selection === 'D') invoice = invoiceForSqftList(TARP_LIST_D, sqft);
    return { invoice, pay: invoice / 2 };
  }

  // --- DETACH & REPLACE ---
  if (action === 'Detach & Replace') {
    if (selection === 'StateFarm') {
      if (sqft >= 1501 && sqft <= 2000) return { invoice: 1600, pay: 800 };
      if (sqft >= 2001 && sqft <= 2500) return { invoice: 2000, pay: 1000 };
      if (sqft >= 2501 && sqft <= 3000) return { invoice: 2500, pay: 1250 };
      // Otherwise follows Schedule A
      const invoice = invoiceForSqftList(TARP_LIST_A, sqft);
      return { invoice, pay: invoice / 2 };
    }
    // Normal Detach & Replace is just Install pricing
    let invoice = 0;
    if (selection === 'A') invoice = invoiceForSqftList(TARP_LIST_A, sqft);
    else if (selection === 'B') invoice = invoiceForSqftList(TARP_LIST_B, sqft);
    else if (selection === 'C') invoice = invoiceForSqftList(TARP_LIST_C, sqft);
    else if (selection === 'D') invoice = invoiceForSqftList(TARP_LIST_D, sqft);
    return { invoice, pay: invoice / 2 };
  }

  // --- DETACH & RESET ---
  if (action === 'Detach & Reset') {
    if (selection === 'Travelers') {
      return { invoice: 100, pay: 50 };
    }
    
    if (selection === 'StateFarm') {
      if (sqft <= 500) return { invoice: 100, pay: 50 };
      if (sqft <= 1000) return { invoice: 200, pay: 100 };
      if (sqft <= 1500) return { invoice: 300, pay: 150 };
      if (sqft <= 2000) return { invoice: 400, pay: 200 };
      return { invoice: 0, pay: 0, needsCustomAmount: true };
    }

    if (selection === 'FWN') {
      // Farmers, Westfield, Nationwide
      // Billed at Tarp Install pricing starting at 301 sq ft.
      if (sqft < 301) return { invoice: 100, pay: 50 };
      // Nationwide uses Schedule A, Farmers/Westfield uses Schedule B.
      // We grouped them in UI, so let's check which is which. 
      // Actually, since we grouped them, we need to know the specific carrier or assume a blended rate? 
      // Wait, Farmers/Westfield are Schedule B, Nationwide is Schedule A. Grouping them might be bad if they go over 301.
      // It's safer to break out Nationwide into its own option or use Schedule B as a safe default.
      // Let's use Schedule B for FWN over 300 for now, or just have them separate. 
      // I will separate Nationwide out in the UI under the hood to ensure exact pricing.
      return { invoice: invoiceForSqftList(TARP_LIST_B, sqft), pay: invoiceForSqftList(TARP_LIST_B, sqft) / 2 };
    }
    
    if (selection === 'Nationwide') {
      if (sqft < 301) return { invoice: 100, pay: 50 };
      return { invoice: invoiceForSqftList(TARP_LIST_A, sqft), pay: invoiceForSqftList(TARP_LIST_A, sqft) / 2 };
    }

    if (selection === 'Other') {
      // All Other Carriers: tarp install pricing applies starting at 401 sq ft.
      if (sqft < 401) return { invoice: 100, pay: 50 };
      return { invoice: invoiceForSqftList(TARP_LIST_B, sqft), pay: invoiceForSqftList(TARP_LIST_B, sqft) / 2 };
    }
  }

  return { invoice: 0, pay: 0 };
}
