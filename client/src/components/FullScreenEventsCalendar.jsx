import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import EventsCalendarWorkspace from './EventsCalendarWorkspace.jsx'

function FullScreenEventsCalendar({
  isOpen,
  onClose,
  events,
  onEventsUpdated,
  isAdmin = false,
  canAddEvent = false,
  isPublic = false,
  initialYear,
  initialMonth,
  initialSelectedDate,
  autoOpenReportId = null,
}) {
  if (!isOpen) return null

  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-xs flex flex-col"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
        className="w-full h-full flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950"
      >
        <EventsCalendarWorkspace
          events={events}
          onEventsUpdated={onEventsUpdated}
          isAdmin={isAdmin}
          canAddEvent={canAddEvent}
          isPublic={isPublic}
          initialYear={initialYear}
          initialMonth={initialMonth}
          initialSelectedDate={initialSelectedDate}
          autoOpenReportId={autoOpenReportId}
          isFullScreenModal={true}
          onClose={onClose}
        />
      </motion.div>
    </motion.div>,
    document.body,
  )
}

export default FullScreenEventsCalendar
