import { differenceInCalendarDays, format, parseISO } from 'date-fns'

/** A due date the way you'd say it: "Today", "3 days late", "Fri", "Dec 18". */
export function dueText(due: string, now: Date = new Date()): string {
  const date = parseISO(due)
  const days = differenceInCalendarDays(date, now)
  if (Number.isNaN(days)) return due
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (days < 0) return `${-days} days late`
  if (days < 7) return format(date, 'EEEE')
  return format(date, date.getFullYear() === now.getFullYear() ? 'MMM d' : 'MMM d, yyyy')
}
