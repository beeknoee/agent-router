export function parseSubscriptionDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' || !value.trim()) return
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return

  // Check the calendar day before applying any timezone offset. Date normalizes Feb 30 to March.
  const day = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0]
  if (day && new Date(day).getUTCDate() !== Number(day.slice(8))) return
  return date
}
