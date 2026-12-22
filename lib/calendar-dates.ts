export const dayInMilliseconds = 86_400_000;

export function dateValue(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Number.NaN;
  const value = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(value) &&
    new Date(value).toISOString().slice(0, 10) === date
    ? value
    : Number.NaN;
}

export function addCalendarDays(date: string, days: number) {
  const value = dateValue(date);
  return Number.isFinite(value)
    ? new Date(value + days * dayInMilliseconds).toISOString().slice(0, 10)
    : "";
}

export function shiftCalendarMonth(value: number, amount: number) {
  const date = new Date(value);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount);
  const monthEnd = new Date(date);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(day, monthEnd.getUTCDate()));
  return date.getTime();
}
