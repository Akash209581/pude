import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Award,
  Calendar,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  IndianRupee,
  MapPin,
  Upload,
  User,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../services/api.js'
import {
  STATUS_STYLES,
  apiOrigin,
  formatDocPath,
  formatShortDate,
  getEffectiveEventStatus,
  getLocalTodayStr,
  normalizeDateStr,
} from '../utils/calendarUtils.js'

function isImagePath(docPath) {
  if (!docPath) return false
  const lower = docPath.toLowerCase()
  return (
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.bmp')
  )
}

function EventReportModal({
  isOpen,
  onClose,
  events = [],
  initialEventId = null,
  isAdmin = false,
  onEventsUpdated,
}) {
  const todayStr = getLocalTodayStr()
  const [activeIndex, setActiveIndex] = useState(0)
  const [uploadingReport, setUploadingReport] = useState(false)

  useEffect(() => {
    if (!isOpen || !events.length) return
    if (initialEventId) {
      const idx = events.findIndex((e) => e.id === initialEventId)
      setActiveIndex(idx >= 0 ? idx : 0)
    } else {
      setActiveIndex(0)
    }
  }, [isOpen, events, initialEventId])

  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [isOpen, onClose])

  if (!isOpen || !events.length) return null

  const ev = events[activeIndex] || events[0]
  const effStatus = getEffectiveEventStatus(ev, todayStr)
  const st = STATUS_STYLES[effStatus]
  const start = normalizeDateStr(ev.from_date)
  const end = normalizeDateStr(ev.to_date)

  const reportPath = formatDocPath(ev.one_page_report)
  const posterPath = formatDocPath(ev.poster)
  const winnersPath = formatDocPath(ev.winners_list)
  const certPath = formatDocPath(ev.sample_certificate)
  const budgetPath = formatDocPath(ev.budget_report)

  const supportingDocs = [
    { label: 'Poster', path: posterPath, icon: FileText },
    { label: 'Winners List', path: winnersPath, icon: Award },
    { label: 'Sample Certificate', path: certPath, icon: FileText },
    { label: 'Budget Report', path: budgetPath, icon: FileSpreadsheet },
  ].filter((d) => d.path)

  const handleAttachReport = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('one_page_report', file)
    setUploadingReport(true)
    try {
      await api.post(`/calendar-events/${ev.id}/report`, fd)
      toast.success('Event report uploaded and attached!')
      await onEventsUpdated?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload event report.')
    } finally {
      setUploadingReport(false)
      e.target.value = ''
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm flex-shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                Event Report
              </p>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                {formatShortDate(start)}
                {end && end !== start ? ` — ${formatShortDate(end)}` : ''}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition cursor-pointer"
            aria-label="Close Event Report"
          >
            <X size={18} />
          </button>
        </div>

        {/* Multiple Events Switcher on the Same Date */}
        {events.length > 1 && (
          <div className="px-6 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex flex-wrap gap-2">
            {events.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer max-w-[260px] truncate ${
                  idx === activeIndex
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                }`}
                title={item.event_name}
              >
                {idx + 1}. {item.event_name}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-5">
          {/* Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${st.badge}`}>
              <CheckCircle2 size={13} />
              {st.label}
            </span>
            {ev.event_type && (
              <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 text-xs font-bold">
                {ev.event_type}
              </span>
            )}
            {ev.academic_year && (
              <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-xs font-bold">
                AY {ev.academic_year}
              </span>
            )}
          </div>

          {/* Full Event Title */}
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
            {ev.event_name}
          </h2>

          {/* Primary One Page Report CTA */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                One Page Report Document
              </p>
              <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80 mt-0.5">
                {reportPath
                  ? 'Click to open or download the official uploaded event report.'
                  : 'No report file attached to this calendar event yet.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
              {reportPath && (
                <a
                  href={`${apiOrigin}${reportPath}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition"
                >
                  <ExternalLink size={15} />
                  <span>Open Event Report</span>
                </a>
              )}

              {isAdmin && (
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 bg-white hover:bg-emerald-50 dark:bg-slate-900 dark:border-emerald-700 dark:hover:bg-slate-800 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 cursor-pointer transition">
                  <Upload size={14} />
                  <span>{uploadingReport ? 'Uploading...' : reportPath ? 'Replace Report' : 'Upload Report'}</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.docx"
                    className="hidden"
                    disabled={uploadingReport}
                    onChange={handleAttachReport}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Inline Image Preview if Report is an Image */}
          {reportPath && isImagePath(reportPath) && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
              <img
                src={`${apiOrigin}${reportPath}`}
                alt={`${ev.event_name} Report`}
                className="w-full max-h-[380px] object-contain mx-auto"
              />
            </div>
          )}

          {/* Event Metadata Grid */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Calendar size={12} /> Event Date(s)
              </p>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                {formatShortDate(start)}
                {end && end !== start ? ` — ${formatShortDate(end)}` : ''}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <MapPin size={12} /> Venue
              </p>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1 break-words">
                {ev.venue || 'Not specified'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <User size={12} /> Coordinator
              </p>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1 break-words">
                {ev.coordinator_name || 'Not specified'}
                {ev.employee_id ? ` (${ev.employee_id})` : ''}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <IndianRupee size={12} /> Budget
              </p>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-1">
                {ev.budget ? `₹${Number(ev.budget).toLocaleString()}` : 'Not specified'}
              </p>
            </div>
          </div>

          {/* Description */}
          {ev.description && (
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Event Description
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 rounded-xl p-4 border border-slate-200/70 dark:border-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                {ev.description}
              </p>
            </div>
          )}

          {/* Outcome / Impact */}
          {ev.outcome && (
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Outcome &amp; Impact
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-200 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl p-4 border border-emerald-200/80 dark:border-emerald-900/50 whitespace-pre-wrap break-words leading-relaxed">
                {ev.outcome}
              </p>
            </div>
          )}

          {/* Poster Preview if Image */}
          {posterPath && isImagePath(posterPath) && (
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Event Poster
              </p>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950">
                <img
                  src={`${apiOrigin}${posterPath}`}
                  alt={`${ev.event_name} Poster`}
                  className="w-full max-h-[300px] object-contain mx-auto"
                />
              </div>
            </div>
          )}

          {/* Other Supporting Documents */}
          {supportingDocs.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Additional Supporting Documents
              </p>
              <div className="flex flex-wrap gap-2">
                {supportingDocs.map((doc) => {
                  const Icon = doc.icon
                  return (
                    <a
                      key={doc.label}
                      href={`${apiOrigin}${doc.path}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 dark:hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
                    >
                      <Icon size={14} />
                      <span>{doc.label}</span>
                      <ExternalLink size={11} className="opacity-60" />
                    </a>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default EventReportModal
