import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react'
import {
  MONTH_NAMES,
  STATUS_STYLES,
  WEEKDAYS_MINI,
  buildMonthGrid,
  getDateBoxStatus,
  getEffectiveEventStatus,
  getEventsForDate,
  getLocalTodayStr,
  getReportUrl,
} from '../utils/calendarUtils.js'

function EventsCalendarWidget({ events = [], onOpenFullScreen }) {
  const todayStr = getLocalTodayStr()
  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const monthEventCount = useMemo(() => {
    return cells.reduce((acc, cell) => {
      if (!cell.inCurrentMonth) return acc
      return acc + (getEventsForDate(events, cell.dateStr).length > 0 ? 1 : 0)
    }, 0)
  }, [cells, events])

  const goPrevMonth = (e) => {
    e.stopPropagation()
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = (e) => {
    e.stopPropagation()
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  return (
    <div
      onClick={() => onOpenFullScreen?.({ year: viewYear, month: viewMonth, dateStr: null })}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpenFullScreen?.({ year: viewYear, month: viewMonth, dateStr: null })
        }
      }}
      className="h-full group bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-850 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-blue-200 dark:hover:border-blue-900/60 transition-all duration-200 cursor-pointer flex flex-col justify-between select-none"
      title="Click to open Full Screen Events Calendar"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
            <CalendarDays size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
              Events Calendar
            </h3>
            <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              {monthEventCount} event {monthEventCount === 1 ? 'day' : 'days'} this month
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onOpenFullScreen?.({ year: viewYear, month: viewMonth, dateStr: null })
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:hover:bg-blue-900/70 dark:text-blue-300 px-2.5 py-1.5 text-[11px] font-bold transition flex-shrink-0"
          aria-label="Open Full Screen Calendar"
        >
          <Maximize2 size={12} />
          <span>Full Screen</span>
        </button>
      </div>

      {/* Month Switcher */}
      <div className="flex items-center justify-between mb-2 px-1">
        <button
          type="button"
          onClick={goPrevMonth}
          className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition"
          aria-label="Previous month"
        >
          <ChevronLeft size={15} />
        </button>
        <span className="text-xs font-extrabold tracking-wide text-slate-700 dark:text-slate-200">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={goNextMonth}
          className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition"
          aria-label="Next month"
        >
          <ChevronRight size={15} />
        </button>
      </div>

      {/* Mini Calendar Grid */}
      <div>
        <div className="grid grid-cols-7 gap-1 mb-1">
          {WEEKDAYS_MINI.map((day, idx) => (
            <div
              key={idx}
              className="text-center text-[10px] font-bold text-slate-400 dark:text-slate-500 py-0.5"
            >
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell) => {
            const dayEvents = getEventsForDate(events, cell.dateStr)
            const boxStatus = getDateBoxStatus(dayEvents, todayStr)
            const isToday = cell.dateStr === todayStr
            const style = boxStatus ? STATUS_STYLES[boxStatus] : null
            const tooltipText =
              dayEvents.length > 0
                ? dayEvents.map((ev) => ev.event_name).join(' | ')
                : cell.dateStr

            return (
              <button
                key={cell.dateStr}
                type="button"
                title={tooltipText}
                onClick={(e) => {
                  e.stopPropagation()
                  const [y, m] = cell.dateStr.split('-').map(Number)
                  let autoOpenReportId = null
                  if (boxStatus === 'completed') {
                    const completedWithReport = dayEvents.filter(
                      (ev) => getEffectiveEventStatus(ev, todayStr) === 'completed' && getReportUrl(ev),
                    )
                    if (completedWithReport.length === 1) {
                      autoOpenReportId = completedWithReport[0].id
                    }
                  }
                  onOpenFullScreen?.({
                    year: y,
                    month: m - 1,
                    dateStr: cell.dateStr,
                    autoOpenReportId,
                  })
                }}
                className={`relative h-8 rounded-md border text-[11px] font-bold flex flex-col items-center justify-center transition ${
                  style
                    ? `${style.miniBox} shadow-2xs`
                    : cell.inCurrentMonth
                      ? 'bg-slate-50/80 border-slate-200/70 text-slate-700 hover:bg-slate-100 dark:bg-slate-800/40 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
                      : 'bg-transparent border-transparent text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/30'
                } ${isToday ? 'ring-2 ring-blue-600 ring-offset-1 dark:ring-offset-slate-900' : ''} ${
                  !cell.inCurrentMonth && style ? 'opacity-55' : ''
                }`}
              >
                <span className="leading-none">{cell.dayNumber}</span>
                {dayEvents.length > 1 && (
                  <span className="absolute bottom-0.5 right-0.5 text-[8px] font-black leading-none opacity-80">
                    +{dayEvents.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Color Legend */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-orange-400 border border-orange-500" />
            Upcoming
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 border border-emerald-500" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 border border-rose-500" />
            Not Conducted
          </span>
        </div>
        <span className="text-blue-600 dark:text-blue-400 group-hover:underline">
          Click to view
        </span>
      </div>
    </div>
  )
}

export default EventsCalendarWidget
