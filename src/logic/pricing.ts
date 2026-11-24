// Services that are billed by time (first 60 min = $100, then $25 per 15 min after)
const TIME_BILLED_SERVICES = ['engineer assist', 'accuserve windows'];

export function isTimeBilled(name: string): boolean {
  const n = (name || '').toLowerCase();
  return TIME_BILLED_SERVICES.some(s => n === s || n.startsWith(s));
}

// First 60 min = $100 base, then $25 per 15-minute increment (rounded up)
export function priceByTime(hours: number, minutes: number): number {
  const totalMin = Math.max(0, (hours || 0) * 60 + (minutes || 0));
  if (totalMin <= 60) return 100;
  const over = totalMin - 60;
  const increments = Math.ceil(over / 15);
  return 100 + increments * 25;
}
