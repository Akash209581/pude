import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, FileText, Loader2, X } from 'lucide-react'
import { renderAsync } from 'docx-preview'
import api from '../services/api.js'
import { apiOrigin, formatDocPath } from '../utils/calendarUtils.js'

function InlineReportViewerModal({ event, isPublic = false, onClose }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [blobUrl, setBlobUrl] = useState('')
  const [docxBlob, setDocxBlob] = useState(null)
  const docxContainerRef = useRef(null)

  useEffect(() => {
    if (!event?.id) return undefined
    let active = true
    let createdUrl = ''

    setLoading(true)
    setError('')
    setPreview(null)
    setBlobUrl('')
    setDocxBlob(null)

    const prefix = isPublic ? '/public' : ''

    ;(async () => {
      try {
        const [metaRes, fileRes] = await Promise.all([
          api.get(`${prefix}/calendar-events/${event.id}/report-preview`),
          api.get(`${prefix}/calendar-events/${event.id}/report-file`, {
            responseType: 'blob',
          }),
        ])
        if (!active) return

        const meta = metaRes.data
        setPreview(meta)

        if (meta.kind === 'docx') {
          const typedBlob = new Blob([fileRes.data], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          })
          createdUrl = URL.createObjectURL(typedBlob)
          setBlobUrl(createdUrl)
          setDocxBlob(typedBlob)
        } else if (meta.kind === 'pdf') {
          const typedBlob = new Blob([fileRes.data], { type: 'application/pdf' })
          createdUrl = URL.createObjectURL(typedBlob)
          setBlobUrl(createdUrl)
        } else if (meta.kind === 'image') {
          const typedBlob = new Blob([fileRes.data], {
            type: fileRes.data?.type || 'image/png',
          })
          createdUrl = URL.createObjectURL(typedBlob)
          setBlobUrl(createdUrl)
        } else {
          createdUrl = URL.createObjectURL(fileRes.data)
          setBlobUrl(createdUrl)
        }
      } catch (err) {
        if (!active) return
        setError(err.response?.data?.message || 'Unable to load report preview.')
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [event?.id, isPublic])

  useEffect(() => {
    if (!docxBlob || !docxContainerRef.current) return undefined
    let cancelled = false
    const container = docxContainerRef.current
    container.innerHTML = ''

    renderAsync(docxBlob, container, null, {
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
      useBase64URL: true,
    }).catch((err) => {
      if (!cancelled) {
        console.error('DOCX render failed:', err)
        setError('Could not render DOCX document preview.')
      }
    })

    return () => {
      cancelled = true
      container.innerHTML = ''
    }
  }, [docxBlob])

  useEffect(() => {
    if (!event) return undefined
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKey, true)
    return () => window.removeEventListener('keydown', handleKey, true)
  }, [event, onClose])

  if (!event) return null

  const fallbackPath = formatDocPath(event.one_page_report)
  const downloadHref = blobUrl || (fallbackPath ? `${apiOrigin}${fallbackPath}?download=1` : '')

  return createPortal(
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-6xl h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate" title={event.event_name}>
                {event.event_name}
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {preview?.filename || 'Uploaded One Page Report'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {downloadHref && (
              <a
                href={downloadHref}
                download={preview?.filename || 'one-page-report'}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
              >
                <Download size={14} />
                <span className="hidden sm:inline">Download</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 transition cursor-pointer"
              aria-label="Close Report Viewer"
            >
              <X size={16} />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 overflow-hidden bg-slate-200/80 dark:bg-slate-950 p-2 sm:p-4 flex flex-col">
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 size={28} className="animate-spin text-emerald-600" />
              <p className="text-sm font-semibold">Loading uploaded report...</p>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
              <p className="text-base font-bold text-rose-600 dark:text-rose-400">{error}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Make sure the One Page Report file has been uploaded for this event.
              </p>
            </div>
          ) : preview?.kind === 'pdf' && blobUrl ? (
            <iframe
              src={blobUrl}
              title={event.event_name}
              className="w-full h-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : preview?.kind === 'image' && blobUrl ? (
            <div className="flex-1 overflow-auto flex items-center justify-center p-2">
              <img
                src={blobUrl}
                alt={event.event_name}
                className="max-w-full max-h-full object-contain rounded-xl shadow-md"
              />
            </div>
          ) : preview?.kind === 'docx' ? (
            <div className="flex-1 overflow-auto custom-scrollbar rounded-xl">
              <div ref={docxContainerRef} className="min-h-full" />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-3">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Inline preview is not available for this file format ({preview?.filename}).
              </p>
              {downloadHref && (
                <a
                  href={downloadHref}
                  download={preview?.filename || 'one-page-report'}
                  className="btn-primary"
                >
                  <Download size={15} /> Download File
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default InlineReportViewerModal
