import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../services/api.js'
import Spinner from '../components/Spinner.jsx'
import EventsCalendarWorkspace from '../components/EventsCalendarWorkspace.jsx'
import { useAuth } from '../contexts/useAuth.js'

function EventCalendar() {
  const { user } = useAuth()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)

  const loadCalendarEvents = useCallback(async () => {
    try {
      const { data } = await api.get('/calendar-events')
      setEvents(data || [])
    } catch {
      toast.error('Could not load calendar events')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCalendarEvents()
  }, [loadCalendarEvents])

  if (loading) return <Spinner />

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm bg-white dark:bg-slate-900 min-h-[calc(100vh-9rem)] flex flex-col">
      <EventsCalendarWorkspace
        events={events}
        onEventsUpdated={loadCalendarEvents}
        isAdmin={user?.role === 'admin'}
        canAddEvent={user?.role === 'event_user'}
        isFullScreenModal={false}
      />
    </div>
  )
}

export default EventCalendar
