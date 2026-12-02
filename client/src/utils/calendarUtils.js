export const apiOrigin = import.meta.env.VITE_API_ORIGIN ?? 'http://localhost:5000'

export function formatDocPath(path) {
  if (!path) return ''
  if (path.startsWith('/publications/uploads/')) {
    return path.replace('/publications/uploads/', '/events/uploads/')
  }
  if (
    path.startsWith('/uploads/') &&
    (import.meta.env.VITE_API_ORIGIN === '' || import.meta.env.VITE_API_ORIGIN === undefined)
  ) {
    return path.replace('/uploads/', '/events/uploads/')
  }
  return path
}

export function getReportUrl(event) {
  const path = formatDocPath(event?.one_page_report)
  return path ? `${apiOrigin}${path}` : ''
}

export function pad2(n) {
  return String(n).padStart(2, '0')
}

export function toYMD(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function getLocalTodayStr() {
  return toYMD(new Date())
}

export function normalizeDateStr(val) {
  if (!val) return ''
  if (typeof val === 'string') {
    const match = val.match(/^(\d{4}-\d{2}-\d{2})/)
    if (match) return match[1]
    const d = new Date(val)
    if (!Number.isNaN(d.getTime())) return toYMD(d)
    return ''
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return toYMD(val)
  }
  return ''
}

export function formatReadableDate(dateStr) {
  const norm = normalizeDateStr(dateStr)
  if (!norm) return ''
  const [y, m, d] = norm.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatShortDate(dateStr) {
  const norm = normalizeDateStr(dateStr)
  if (!norm) return ''
  const [y, m, d] = norm.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Determines the effective display status of an event:
 * - 'not_conducted' -> RED (explicitly updated by admin)
 * - 'completed'     -> GREEN (explicitly marked completed OR current date has crossed the event end date)
 * - 'scheduled'     -> YELLOW (before/up to the event date)
 */
export function getEffectiveEventStatus(event, todayStr = getLocalTodayStr()) {
  if (!event) return 'scheduled'
  if (event.status === 'not_conducted') return 'not_conducted'
  if (event.status === 'completed') return 'completed'

  const start = normalizeDateStr(event.from_date)
  const end = normalizeDateStr(event.to_date) || start
  if (end && todayStr > end) {
    return 'completed'
  }
  return 'scheduled'
}

export function getEventsForDate(events, dateStr) {
  if (!Array.isArray(events) || !dateStr) return []
  return events.filter((ev) => {
    const start = normalizeDateStr(ev.from_date)
    const end = normalizeDateStr(ev.to_date) || start
    if (!start) return false
    return dateStr >= start && dateStr <= end
  })
}

/**
 * Determines the overall color status for a calendar date cell.
 * Priority when multiple events fall on the same date:
 * - If all are 'not_conducted' (or any 'not_conducted' with no active/completed): 'not_conducted' (Red)
 * - If any is 'scheduled' (upcoming): 'scheduled' (Yellow)
 * - If all are 'completed': 'completed' (Green)
 * - Otherwise if 'not_conducted' is present: 'not_conducted' (Red)
 */
export function getDateBoxStatus(dayEvents, todayStr = getLocalTodayStr()) {
  if (!dayEvents || dayEvents.length === 0) return null
  const statuses = dayEvents.map((ev) => getEffectiveEventStatus(ev, todayStr))
  if (statuses.every((s) => s === 'not_conducted')) return 'not_conducted'
  if (statuses.every((s) => s === 'completed')) return 'completed'
  if (statuses.includes('scheduled')) return 'scheduled'
  if (statuses.includes('not_conducted')) return 'not_conducted'
  return 'completed'
}

export const STATUS_STYLES = {
  scheduled: {
    label: 'Upcoming (Before Event)',
    shortLabel: 'Upcoming',
    box: 'bg-orange-100 border-orange-400 text-orange-950 hover:bg-orange-200/80 dark:bg-orange-500/20 dark:border-orange-500/70 dark:text-orange-100 dark:hover:bg-orange-500/30',
    miniBox: 'bg-orange-400/85 border-orange-500 text-orange-950 dark:bg-orange-500/40 dark:border-orange-400 dark:text-orange-100',
    pill: 'bg-orange-200/90 border border-orange-400/80 text-orange-950 dark:bg-orange-500/25 dark:border-orange-500/50 dark:text-orange-100',
    badge: 'bg-orange-100 text-orange-900 border border-orange-300 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-500/40',
    dot: 'bg-orange-500',
  },
  completed: {
    label: 'Completed (Date Crossed)',
    shortLabel: 'Completed',
    box: 'bg-emerald-100 border-emerald-400 text-emerald-950 hover:bg-emerald-200/80 dark:bg-emerald-500/20 dark:border-emerald-500/70 dark:text-emerald-100 dark:hover:bg-emerald-500/30',
    miniBox: 'bg-emerald-300/80 border-emerald-500 text-emerald-950 dark:bg-emerald-500/35 dark:border-emerald-400 dark:text-emerald-100',
    pill: 'bg-emerald-200/90 border border-emerald-400/80 text-emerald-950 dark:bg-emerald-500/25 dark:border-emerald-500/50 dark:text-emerald-100',
    badge: 'bg-emerald-100 text-emerald-900 border border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40',
    dot: 'bg-emerald-500',
  },
  not_conducted: {
    label: 'Not Conducted',
    shortLabel: 'Not Conducted',
    box: 'bg-rose-100 border-rose-400 text-rose-950 hover:bg-rose-200/80 dark:bg-rose-500/20 dark:border-rose-500/70 dark:text-rose-100 dark:hover:bg-rose-500/30',
    miniBox: 'bg-rose-300/80 border-rose-500 text-rose-950 dark:bg-rose-500/35 dark:border-rose-400 dark:text-rose-100',
    pill: 'bg-rose-200/90 border border-rose-400/80 text-rose-950 dark:bg-rose-500/25 dark:border-rose-500/50 dark:text-rose-100',
    badge: 'bg-rose-100 text-rose-900 border border-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-500/40',
    dot: 'bg-rose-500',
  },
}

export function buildMonthGrid(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1)
  const startDayOfWeek = firstDay.getDay() // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const daysInPrevMonth = new Date(year, monthIndex, 0).getDate()

  const cells = []

  // Leading days from previous month
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i
    const dt = new Date(year, monthIndex - 1, d)
    cells.push({
      dateStr: toYMD(dt),
      dayNumber: d,
      inCurrentMonth: false,
    })
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, monthIndex, d)
    cells.push({
      dateStr: toYMD(dt),
      dayNumber: d,
      inCurrentMonth: true,
    })
  }

  // Trailing days to complete weeks (35 or 42 cells)
  const totalCells = cells.length <= 35 ? 35 : 42
  const remaining = totalCells - cells.length
  for (let d = 1; d <= remaining; d++) {
    const dt = new Date(year, monthIndex + 1, d)
    cells.push({
      dateStr: toYMD(dt),
      dayNumber: d,
      inCurrentMonth: false,
    })
  }

  return cells
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const WEEKDAYS_MINI = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
