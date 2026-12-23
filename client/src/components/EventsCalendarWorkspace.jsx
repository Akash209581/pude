import { useEffect, useMemo, useState } from 'react'
import {
  Calendar,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  List,
  LayoutGrid,
  MapPin,
  Search,
  Trash2,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api.js'
import InlineReportViewerModal from './InlineReportViewerModal.jsx'
import {
  MONTH_NAMES,
  STATUS_STYLES,
  WEEKDAYS_SHORT,
  buildMonthGrid,
  formatReadableDate,
  formatShortDate,
  getDateBoxStatus,
  getEffectiveEventStatus,
  getEventsForDate,
  getLocalTodayStr,
  getReportUrl,
  normalizeDateStr,
} from '../utils/calendarUtils.js'

const emptyEventForm = {
  event_name: '',
  from_date: '',
  to_date: '',
  event_type: '',
  venue: '',
  coordinator_name: '',
  description: '',
  status: 'scheduled',
}

const EVENT_TYPE_OPTIONS = [
  'Workshop',
  'Seminar',
  'Conference',
  'Hackathon',
  'Guest Lecture',
  'Webinar',
  'Symposium',
  'FDP',
  'Student Activity',
  'Department Meeting',
]

function EventsCalendarWorkspace({
  events = [],
  onEventsUpdated,
  isAdmin = false,
  canAddEvent = false,
  isPublic = false,
  initialYear,
  initialMonth,
  initialSelectedDate = null,
  autoOpenReportId = null,
  isFullScreenModal = false,
  onClose,
}) {
  const todayStr = getLocalTodayStr()
  const now = new Date()

  const [viewYear, setViewYear] = useState(initialYear ?? now.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialMonth ?? now.getMonth())
  const [selectedDate, setSelectedDate] = useState(initialSelectedDate || todayStr)
  const [viewMode, setViewMode] = useState('calendar') // 'calendar' | 'list'
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [uploadingReportId, setUploadingReportId] = useState(null)
  const [viewerEvent, setViewerEvent] = useState(null)

  // Admin Modals
  const [showEventForm, setShowEventForm] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [form, setForm] = useState(emptyEventForm)
  const [saving, setSaving] = useState(false)

  const [showUploadModal, setShowUploadModal] = useState(false)
  const [uploadFile, setUploadFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadResult, setUploadResult] = useState(null)

  useEffect(() => {
    if (initialYear !== undefined && initialYear !== null) setViewYear(initialYear)
    if (initialMonth !== undefined && initialMonth !== null) setViewMonth(initialMonth)
    if (initialSelectedDate) setSelectedDate(initialSelectedDate)
  }, [initialYear, initialMonth, initialSelectedDate])

  useEffect(() => {
    if (!autoOpenReportId || !events.length) return
    const target = events.find((ev) => ev.id === autoOpenReportId)
    if (target && getReportUrl(target)) {
      setViewerEvent(target)
    }
  }, [autoOpenReportId, events])

  const openUploadedReport = (ev) => {
    const url = getReportUrl(ev)
    if (!url) {
      toast.error('No uploaded report found for this event yet.')
      return false
    }
    setViewerEvent(ev)
    return true
  }

  const handleAttachReport = async (evId, e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('one_page_report', file)
    setUploadingReportId(evId)
    try {
      await api.post(`/calendar-events/${evId}/report`, fd)
      toast.success('Event report uploaded!')
      await onEventsUpdated?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload report.')
    } finally {
      setUploadingReportId(null)
      e.target.value = ''
    }
  }

  useEffect(() => {
    if (!isFullScreenModal || !onClose) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (viewerEvent) {
          setViewerEvent(null)
        } else if (showEventForm) {
          setShowEventForm(false)
        } else if (showUploadModal) {
          setShowUploadModal(false)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isFullScreenModal, onClose, viewerEvent, showEventForm, showUploadModal])

  // Filter events by search term and status filter
  const filteredEvents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return events.filter((ev) => {
      const effective = getEffectiveEventStatus(ev, todayStr)
      if (statusFilter !== 'all' && effective !== statusFilter) return false
      if (!q) return true
      return (
        ev.event_name?.toLowerCase().includes(q) ||
        ev.event_type?.toLowerCase().includes(q) ||
        ev.venue?.toLowerCase().includes(q) ||
        ev.coordinator_name?.toLowerCase().includes(q) ||
        ev.description?.toLowerCase().includes(q)
      )
    })
  }, [events, searchTerm, statusFilter, todayStr])

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const selectedDateEvents = useMemo(
    () => getEventsForDate(filteredEvents, selectedDate),
    [filteredEvents, selectedDate],
  )

  // Summary counts for current month
  const monthSummary = useMemo(() => {
    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`
    const monthEvents = filteredEvents.filter((ev) => {
      const start = normalizeDateStr(ev.from_date)
      const end = normalizeDateStr(ev.to_date) || start
      const startMonth = start.slice(0, 7)
      const endMonth = end.slice(0, 7)
      return startMonth <= monthPrefix && endMonth >= monthPrefix
    })
    let scheduled = 0
    let completed = 0
    let notConducted = 0
    monthEvents.forEach((ev) => {
      const s = getEffectiveEventStatus(ev, todayStr)
      if (s === 'scheduled') scheduled++
      else if (s === 'completed') completed++
      else if (s === 'not_conducted') notConducted++
    })
    return {
      total: monthEvents.length,
      scheduled,
      completed,
      notConducted,
    }
  }, [filteredEvents, viewYear, viewMonth, todayStr])

  const yearOptions = useMemo(() => {
    const yrs = new Set()
    const baseYear = new Date().getFullYear()
    for (let y = baseYear - 3; y <= baseYear + 4; y++) yrs.add(y)
    events.forEach((ev) => {
      const y = Number(normalizeDateStr(ev.from_date).slice(0, 4))
      if (y) yrs.add(y)
    })
    return Array.from(yrs).sort((a, b) => a - b)
  }, [events])

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1)
      setViewMonth(11)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1)
      setViewMonth(0)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const goToday = () => {
    const d = new Date()
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
    setSelectedDate(getLocalTodayStr())
  }

  // Admin handlers
  const openAddForm = (prefillDate = '') => {
    setEditingEvent(null)
    setForm({
      ...emptyEventForm,
      from_date: prefillDate || selectedDate || todayStr,
    })
    setShowEventForm(true)
  }

  const openEditForm = (ev) => {
    setEditingEvent(ev)
    setForm({
      event_name: ev.event_name || '',
      from_date: normalizeDateStr(ev.from_date),
      to_date: normalizeDateStr(ev.to_date),
      event_type: ev.event_type || '',
      venue: ev.venue || '',
      coordinator_name: ev.coordinator_name || '',
      description: ev.description || '',
      status: ev.status || 'scheduled',
    })
    setShowEventForm(true)
  }

  const handleSaveEvent = async (e) => {
    e.preventDefault()
    if (!form.event_name.trim() || !form.from_date) {
      toast.error('Event Name and From Date are required.')
      return
    }
    if (form.to_date && form.to_date < form.from_date) {
      toast.error('To Date cannot be before From Date.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        ...form,
        to_date: form.to_date || null,
      }
      if (editingEvent) {
        await api.put(`/calendar-events/${editingEvent.id}`, payload)
        toast.success('Calendar event updated.')
      } else {
        await api.post('/calendar-events', payload)
        toast.success('Event date added to calendar.')
      }
      setShowEventForm(false)
      setSelectedDate(form.from_date)
      const [y, m] = form.from_date.split('-').map(Number)
      if (y && m) {
        setViewYear(y)
        setViewMonth(m - 1)
      }
      await onEventsUpdated?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save calendar event.')
    } finally {
      setSaving(false)
    }
  }

  const handleStatusChange = async (ev, nextStatus) => {
    try {
      await api.patch(`/calendar-events/${ev.id}/status`, { status: nextStatus })
      const label =
        nextStatus === 'not_conducted'
          ? 'Marked as Not Conducted (Red)'
          : nextStatus === 'completed'
            ? 'Marked as Completed (Green)'
            : 'Reset to Scheduled (Auto)'
      toast.success(label)
      await onEventsUpdated?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update status.')
    }
  }

  const handleDeleteEvent = async (ev) => {
    if (!window.confirm(`Delete "${ev.event_name}" from the calendar?`)) return
    try {
      await api.delete(`/calendar-events/${ev.id}`)
      toast.success('Calendar event deleted.')
      await onEventsUpdated?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete event.')
    }
  }

  const handleBulkUpload = async (e) => {
    e.preventDefault()
    if (!uploadFile) {
      toast.error('Please choose an Excel or CSV file first.')
      return
    }
    const fd = new FormData()
    fd.append('file', uploadFile)
    setUploading(true)
    try {
      const { data } = await api.post('/calendar-events/upload', fd)
      setUploadResult(data)
      toast.success(`Imported ${data.insertedCount} event date(s)!`)
      await onEventsUpdated?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload calendar file.')
    } finally {
      setUploading(false)
    }
  }

  const downloadSampleTemplate = () => {
    const csvRows = [
      ['Event Name', 'From Date', 'To Date', 'Event Type', 'Venue', 'Coordinator', 'Description', 'Status'],
      [
        '"Two-Day National Level Workshop on Generative AI, Large Language Models & Real-World Cloud Deployment"',
        `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-15`,
        `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-16`,
        'Workshop',
        'CSE Seminar Hall',
        'Dr. A. Sharma',
        'Hands-on workshop for III & IV B.Tech CSE students',
        'scheduled',
      ],
      [
        '"Department Technical Symposium & Project Expo on Next-Generation Intelligent Systems"',
        `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-22`,
        '',
        'Symposium',
        'Main Auditorium',
        'Prof. K. Rao',
        'Annual department event',
        'scheduled',
      ],
    ]
    const csvContent = '\uFEFF' + csvRows.map((r) => r.join(',')).join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'events_calendar_template.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col h-full w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-2xs flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20 flex-shrink-0">
            <CalendarDays size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
              Department Events Calendar
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>{MONTH_NAMES[viewMonth]} {viewYear}: {monthSummary.total} events</span>
              <span className="inline-flex items-center gap-1 text-orange-700 dark:text-orange-300">
                <span className="w-2 h-2 rounded-full bg-orange-500" /> {monthSummary.scheduled} Upcoming
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-500" /> {monthSummary.completed} Completed
              </span>
              <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
                <span className="w-2 h-2 rounded-full bg-rose-500" /> {monthSummary.notConducted} Not Conducted
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(isAdmin || canAddEvent) && (
            <button
              type="button"
              onClick={() => openAddForm(selectedDate)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm transition cursor-pointer"
            >
              <CalendarPlus size={15} />
              <span>Add Event Date</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setUploadFile(null)
                setUploadResult(null)
                setShowUploadModal(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 dark:text-emerald-200 px-3.5 py-2 text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              <FileSpreadsheet size={15} />
              <span>Upload Excel / CSV</span>
            </button>
          )}

          {isFullScreenModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              aria-label="Close Full Screen Calendar"
            >
              <X size={16} />
              <span className="hidden sm:inline">Close</span>
            </button>
          )}
        </div>
      </div>

      {/* Controls & Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-white/70 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 flex-shrink-0">
        {/* Month / Year Navigation */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={goPrevMonth}
              className="px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
              aria-label="Previous Month"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="px-3 py-1.5 text-xs font-bold border-x border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-800 text-blue-600 dark:text-blue-400 transition cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              className="px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
              aria-label="Next Month"
            >
              <ChevronRight size={17} />
            </button>
          </div>

          <select
            value={viewMonth}
            onChange={(e) => setViewMonth(Number(e.target.value))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx}>{m}</option>
            ))}
          </select>

          <select
            value={viewYear}
            onChange={(e) => setViewYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        {/* Search, Status Filter & View Mode */}
        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[260px]">
          <div className="relative flex-1 max-w-xs min-w-[180px]">
            <Search className="absolute left-3 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search event names, venue..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Orange - Upcoming</option>
            <option value="completed">Green - Completed</option>
            <option value="not_conducted">Red - Not Conducted</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <LayoutGrid size={13} />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <List size={13} />
              <span>All Events</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-hidden">
        {viewMode === 'calendar' ? (
          <div className="h-full grid grid-cols-1 lg:grid-cols-[1fr_370px] xl:grid-cols-[1fr_420px] overflow-y-auto lg:overflow-hidden">
            {/* Calendar Grid */}
            <div className="p-3 sm:p-5 overflow-y-auto custom-scrollbar flex flex-col">
              {/* Color Legend Banner */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 text-orange-800 dark:text-orange-300">
                    <span className="w-3.5 h-3.5 rounded bg-orange-400 border border-orange-500" />
                    Orange: Before Event (Upcoming)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                    <span className="w-3.5 h-3.5 rounded bg-emerald-300 border border-emerald-500" />
                    Green: Event Completed (Date Crossed)
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-rose-800 dark:text-rose-300">
                    <span className="w-3.5 h-3.5 rounded bg-rose-300 border border-rose-500" />
                    Red: Not Conducted (Updated by Admin)
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Click any green completed date box to open its event report
                </span>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-1.5">
                {WEEKDAYS_SHORT.map((day) => (
                  <div
                    key={day}
                    className="text-center text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 py-1.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200/70 dark:border-slate-800"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Date Boxes */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 flex-1 auto-rows-fr">
                {cells.map((cell) => {
                  const dayEvents = getEventsForDate(filteredEvents, cell.dateStr)
                  const boxStatus = getDateBoxStatus(dayEvents, todayStr)
                  const style = boxStatus ? STATUS_STYLES[boxStatus] : null
                  const isToday = cell.dateStr === todayStr
                  const isSelected = cell.dateStr === selectedDate

                  const handleDateSelect = () => {
                    setSelectedDate(cell.dateStr)
                    const completedOnDate = dayEvents.filter(
                      (ev) => getEffectiveEventStatus(ev, todayStr) === 'completed',
                    )
                    if (completedOnDate.length === 0) return
                    const completedWithReport = completedOnDate.filter((ev) => Boolean(getReportUrl(ev)))
                    if (completedWithReport.length === 1) {
                      openUploadedReport(completedWithReport[0])
                    } else if (completedWithReport.length > 1) {
                      toast('Multiple completed events on this date — click an event or Open Report on the right.')
                    } else {
                      toast('No uploaded report attached to this completed event yet.')
                    }
                  }

                  return (
                    <div
                      key={cell.dateStr}
                      onClick={handleDateSelect}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          handleDateSelect()
                        }
                      }}
                      className={`min-h-[105px] sm:min-h-[125px] rounded-xl border p-1.5 sm:p-2 flex flex-col transition-all cursor-pointer text-left ${
                        style
                          ? style.box
                          : cell.inCurrentMonth
                            ? 'bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50/30 dark:bg-slate-900 dark:border-slate-800 dark:hover:border-slate-700'
                            : 'bg-slate-100/60 border-slate-200/50 text-slate-400 dark:bg-slate-900/40 dark:border-slate-800/50 dark:text-slate-600'
                      } ${!cell.inCurrentMonth && style ? 'opacity-65' : ''} ${
                        isSelected
                          ? 'ring-2 ring-blue-600 ring-offset-2 dark:ring-offset-slate-950 shadow-md'
                          : ''
                      }`}
                    >
                      {/* Date Number Row */}
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span
                          className={`inline-flex items-center justify-center text-xs sm:text-sm font-extrabold ${
                            isToday
                              ? 'px-2 py-0.5 rounded-full bg-blue-600 text-white shadow-xs'
                              : ''
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-white/75 dark:bg-slate-950/60 text-slate-700 dark:text-slate-200">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>

                      {/* Event Names (Multi-line wrapping for long names!) */}
                      <div className="space-y-1 flex-1 overflow-y-auto custom-scrollbar pr-0.5">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const effStatus = getEffectiveEventStatus(ev, todayStr)
                          const evStyle = STATUS_STYLES[effStatus]
                          const isCompleted = effStatus === 'completed'
                          return (
                            <div
                              key={ev.id}
                              onClick={(e) => {
                                if (isCompleted) {
                                  e.stopPropagation()
                                  setSelectedDate(cell.dateStr)
                                  openUploadedReport(ev)
                                }
                              }}
                              title={isCompleted ? `${ev.event_name} (Click to open report)` : ev.event_name}
                              className={`rounded-md px-1.5 py-1 text-[10px] sm:text-[11px] font-bold leading-snug whitespace-normal break-words line-clamp-3 shadow-2xs ${evStyle.pill} ${
                                isCompleted ? 'hover:ring-1 hover:ring-emerald-600' : ''
                              }`}
                            >
                              {ev.event_name}
                            </div>
                          )
                        })}
                        {dayEvents.length > 3 && (
                          <div className="text-[10px] font-extrabold text-center py-0.5 rounded bg-white/70 dark:bg-slate-950/60">
                            +{dayEvents.length - 3} more event(s)
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Right Selected Date Details Panel */}
            <aside className="border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col lg:overflow-y-auto custom-scrollbar">
              <div className="flex items-start justify-between gap-2 pb-3 mb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-600 dark:text-blue-400">
                    Selected Date
                  </p>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {formatReadableDate(selectedDate)}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedDateEvents.length === 0
                      ? 'No events scheduled on this date'
                      : `${selectedDateEvents.length} event${selectedDateEvents.length === 1 ? '' : 's'} on this date`}
                  </p>
                </div>

                {(isAdmin || canAddEvent) && (
                  <button
                    type="button"
                    onClick={() => openAddForm(selectedDate)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:hover:bg-blue-900/70 dark:text-blue-300 px-2.5 py-1.5 text-xs font-bold transition cursor-pointer flex-shrink-0"
                  >
                    <CalendarPlus size={14} />
                    <span>Add Here</span>
                  </button>
                )}
              </div>

              {selectedDateEvents.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
                    <Calendar size={22} />
                  </div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    No Events on {formatShortDate(selectedDate)}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 max-w-xs">
                    Select any colored date box on the calendar to read full event details.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {selectedDateEvents.map((ev) => {
                    const effStatus = getEffectiveEventStatus(ev, todayStr)
                    const st = STATUS_STYLES[effStatus]
                    const start = normalizeDateStr(ev.from_date)
                    const end = normalizeDateStr(ev.to_date)

                    return (
                      <div
                        key={ev.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3 shadow-2xs"
                      >
                        {/* Status Badge & Type */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold ${st.badge}`}>
                            <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                            {st.label}
                          </span>
                          {ev.event_type && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-[11px] font-bold">
                              {ev.event_type}
                            </span>
                          )}
                        </div>

                        {/* Full Long Event Name (No Truncation!) */}
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                          {ev.event_name}
                        </h4>

                        {/* Metadata */}
                        <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <div className="flex items-center gap-2">
                            <Clock size={13} className="text-slate-400 flex-shrink-0" />
                            <span className="font-semibold">
                              {formatShortDate(start)}
                              {end && end !== start ? ` — ${formatShortDate(end)}` : ''}
                            </span>
                          </div>
                          {ev.venue && (
                            <div className="flex items-start gap-2">
                              <MapPin size={13} className="text-slate-400 flex-shrink-0 mt-0.5" />
                              <span className="break-words">{ev.venue}</span>
                            </div>
                          )}
                          {ev.coordinator_name && (
                            <div className="flex items-start gap-2">
                              <User size={13} className="text-slate-400 flex-shrink-0 mt-0.5" />
                              <span className="break-words">Coordinator: {ev.coordinator_name}</span>
                            </div>
                          )}
                        </div>

                        {ev.description && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-slate-200/70 dark:border-slate-800 whitespace-pre-wrap break-words">
                            {ev.description}
                          </p>
                        )}

                        {(effStatus === 'completed' || getReportUrl(ev)) && (
                          <div className="flex flex-wrap gap-2">
                            {getReportUrl(ev) ? (
                              <button
                                type="button"
                                onClick={() => openUploadedReport(ev)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-sm transition cursor-pointer"
                              >
                                <FileText size={14} />
                                <span>View Uploaded Report</span>
                              </button>
                            ) : (
                              <span className="text-[11px] font-semibold text-slate-400 italic py-1">
                                No report uploaded yet
                              </span>
                            )}
                            {isAdmin && (
                              <label className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 px-2.5 py-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer transition">
                                <Upload size={12} />
                                <span>{uploadingReportId === ev.id ? 'Uploading...' : getReportUrl(ev) ? 'Replace' : 'Upload Report'}</span>
                                <input
                                  type="file"
                                  accept=".pdf,.png,.jpg,.jpeg,.docx"
                                  className="hidden"
                                  disabled={uploadingReportId === ev.id}
                                  onChange={(e) => handleAttachReport(ev.id, e)}
                                />
                              </label>
                            )}
                          </div>
                        )}

                        {/* Admin Quick Controls */}
                        {isAdmin && (
                          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                              Admin Status Update
                            </p>
                            <div className="grid grid-cols-3 gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStatusChange(ev, 'scheduled')}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  ev.status === 'scheduled'
                                    ? 'bg-orange-400 text-orange-950 border-orange-500 shadow-xs'
                                    : 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100 dark:bg-orange-950/30 dark:text-orange-300 dark:border-orange-800'
                                }`}
                                title="Orange before event date, auto-turns Green once date is crossed"
                              >
                                Upcoming
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(ev, 'completed')}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  ev.status === 'completed'
                                    ? 'bg-emerald-500 text-white border-emerald-600 shadow-xs'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800'
                                }`}
                                title="Mark event completed (Green)"
                              >
                                Completed
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(ev, 'not_conducted')}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  ev.status === 'not_conducted'
                                    ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                                    : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800'
                                }`}
                                title="Mark event NOT conducted on this date (Red)"
                              >
                                Not Conducted
                              </button>
                            </div>

                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => openEditForm(ev)}
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                              >
                                <Edit3 size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEvent(ev)}
                                className="inline-flex items-center justify-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer"
                                title="Delete calendar event"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </aside>
          </div>
        ) : (
          /* All Events List / Agenda View (Optimized for Big Event Names) */
          <div className="h-full overflow-y-auto p-4 sm:p-6 custom-scrollbar">
            {filteredEvents.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center">
                <CalendarDays className="mx-auto text-slate-400 mb-3" size={36} />
                <p className="text-base font-bold text-slate-700 dark:text-slate-200">No calendar events match your filter.</p>
                <p className="text-xs text-slate-400 mt-1">Try clearing the search box or switching status filter.</p>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3.5 px-4 w-[18%]">Date(s)</th>
                        <th className="py-3.5 px-4 w-[38%]">Event Name</th>
                        <th className="py-3.5 px-4 w-[14%]">Type &amp; Venue</th>
                        <th className="py-3.5 px-4 w-[14%]">Status</th>
                        {isAdmin && <th className="py-3.5 px-4 w-[16%] text-right">Admin Actions</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {filteredEvents.map((ev) => {
                        const effStatus = getEffectiveEventStatus(ev, todayStr)
                        const st = STATUS_STYLES[effStatus]
                        const start = normalizeDateStr(ev.from_date)
                        const end = normalizeDateStr(ev.to_date)

                        return (
                          <tr key={ev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors align-top">
                            <td className="py-3.5 px-4 whitespace-nowrap font-bold text-slate-800 dark:text-slate-200">
                              <div>{formatShortDate(start)}</div>
                              {end && end !== start && (
                                <div className="text-xs text-slate-500 font-semibold">to {formatShortDate(end)}</div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                {ev.event_name}
                              </div>
                              {ev.description && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 whitespace-pre-wrap break-words">
                                  {ev.description}
                                </p>
                              )}
                              {ev.coordinator_name && (
                                <p className="text-[11px] text-slate-400 mt-1">
                                  Coordinator: {ev.coordinator_name}
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-xs">
                              {ev.event_type && (
                                <span className="inline-block px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 font-bold mb-1">
                                  {ev.event_type}
                                </span>
                              )}
                              <div className="text-slate-600 dark:text-slate-300 break-words">{ev.venue || '-'}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex flex-col items-start gap-2">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold whitespace-nowrap ${st.badge}`}>
                                  <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                                  {st.shortLabel}
                                </span>
                                {getReportUrl(ev) && (
                                  <button
                                    type="button"
                                    onClick={() => openUploadedReport(ev)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition cursor-pointer"
                                  >
                                    <FileText size={12} />
                                    <span>View Report</span>
                                  </button>
                                )}
                              </div>
                            </td>
                            {isAdmin && (
                              <td className="py-3.5 px-4 text-right">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(ev, 'completed')}
                                    className="p-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer"
                                    title="Mark Completed (Green)"
                                  >
                                    <CheckCircle2 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(ev, 'not_conducted')}
                                    className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300 cursor-pointer"
                                    title="Mark Not Conducted (Red)"
                                  >
                                    <XCircle size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditForm(ev)}
                                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                                    title="Edit Event"
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEvent(ev)}
                                    className="p-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                                    title="Delete Event"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Admin Add / Edit Event Date Modal */}
      {(isAdmin || canAddEvent) && showEventForm && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarPlus size={18} className="text-blue-600" />
                {editingEvent ? 'Update Calendar Event' : 'Add Event Date to Calendar'}
              </h3>
              <button
                type="button"
                onClick={() => setShowEventForm(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="p-5 space-y-4 overflow-y-auto custom-scrollbar">
              <div>
                <label className="label">
                  Event Name * <span className="text-xs font-normal text-slate-400">(Long event names are fully supported)</span>
                </label>
                <textarea
                  rows={3}
                  className="input resize-y"
                  placeholder="Enter full event name (even very long titles)..."
                  value={form.event_name}
                  onChange={(e) => setForm({ ...form, event_name: e.target.value })}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">From Date *</span>
                  <input
                    type="date"
                    className="input"
                    value={form.from_date}
                    onChange={(e) => setForm({ ...form, from_date: e.target.value })}
                    required
                  />
                </label>
                <label className="block">
                  <span className="label">To Date (Optional)</span>
                  <input
                    type="date"
                    className="input"
                    value={form.to_date}
                    onChange={(e) => setForm({ ...form, to_date: e.target.value })}
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Event Type</span>
                  <input
                    list="calendar-event-types"
                    className="input"
                    placeholder="e.g. Workshop, Hackathon, Seminar"
                    value={form.event_type}
                    onChange={(e) => setForm({ ...form, event_type: e.target.value })}
                  />
                  <datalist id="calendar-event-types">
                    {EVENT_TYPE_OPTIONS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </label>
                <label className="block">
                  <span className="label">Status</span>
                  <select
                    className="input cursor-pointer"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="scheduled">Scheduled (Orange before date, Green after)</option>
                    <option value="completed">Completed (Green)</option>
                    <option value="not_conducted">Not Conducted (Red)</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Venue (Optional)</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Seminar Hall, Block A"
                    value={form.venue}
                    onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="label">Coordinator Name (Optional)</span>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Dr. K. Srinivas"
                    value={form.coordinator_name}
                    onChange={(e) => setForm({ ...form, coordinator_name: e.target.value })}
                  />
                </label>
              </div>

              <label className="block">
                <span className="label">Description / Notes (Optional)</span>
                <textarea
                  rows={2}
                  className="input"
                  placeholder="Optional details about the scheduled event..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowEventForm(false)}
                  className="btn-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary cursor-pointer">
                  {saving ? 'Saving...' : editingEvent ? 'Update Event' : 'Save Event Date'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Bulk Excel/CSV Upload Modal */}
      {isAdmin && showUploadModal && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileSpreadsheet size={18} className="text-emerald-600" />
                Upload Event Dates (Excel / CSV)
              </h3>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleBulkUpload} className="p-5 space-y-4 overflow-y-auto custom-scrollbar">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-2">
                <p className="font-bold text-slate-700 dark:text-slate-200">
                  Required Columns: <span className="text-blue-600 dark:text-blue-400">Event Name</span>, <span className="text-blue-600 dark:text-blue-400">From Date</span> (or <span className="text-blue-600 dark:text-blue-400">Date</span>)
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Optional Columns: To Date, Event Type, Venue, Coordinator, Description, Status
                </p>
                <button
                  type="button"
                  onClick={downloadSampleTemplate}
                  className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold hover:underline cursor-pointer"
                >
                  <Download size={13} /> Download Sample CSV Template
                </button>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 p-8 text-center transition hover:border-emerald-500 dark:border-emerald-800 dark:bg-emerald-950/20">
                <Upload className="mb-2 text-emerald-600 dark:text-emerald-400" size={32} />
                <span className="font-bold text-sm text-slate-800 dark:text-slate-100">
                  {uploadFile ? uploadFile.name : 'Choose Excel (.xlsx, .xls) or CSV file'}
                </span>
                <span className="mt-1 text-xs text-slate-500">Up to 8 MB</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const selected = e.target.files?.[0] || null
                    setUploadFile(selected)
                    setUploadResult(null)
                  }}
                />
              </label>

              {uploadResult && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-2">
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">
                    Successfully imported {uploadResult.insertedCount} event(s).
                  </p>
                  {uploadResult.failedRows?.length > 0 && (
                    <div>
                      <p className="font-bold text-rose-600 dark:text-rose-400 mb-1">
                        Skipped {uploadResult.failedRows.length} invalid row(s):
                      </p>
                      <div className="max-h-32 overflow-y-auto space-y-1">
                        {uploadResult.failedRows.map((fr, i) => (
                          <div key={i} className="text-rose-700 dark:text-rose-300">
                            Row {fr.rowNumber}: {fr.reason}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="btn-secondary cursor-pointer"
                >
                  Close
                </button>
                <button type="submit" disabled={uploading} className="btn-primary cursor-pointer">
                  <Upload size={14} /> {uploading ? 'Importing...' : 'Upload & Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Document Report Viewer */}
      <InlineReportViewerModal
        event={viewerEvent}
        isPublic={isPublic}
        onClose={() => setViewerEvent(null)}
      />
    </div>
  )
}

export default EventsCalendarWorkspace
