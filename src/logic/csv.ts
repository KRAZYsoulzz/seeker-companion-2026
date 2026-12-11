const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Quote a CSV cell and neutralize spreadsheet formula injection. */
export function csvEscape(val: string | number): string {
  let str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (FORMULA_PREFIX.test(str)) str = `'${str}`;
  return `"${str.replace(/"/g, '""')}"`;
}
