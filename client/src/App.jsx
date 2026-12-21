import { Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useAuth } from './contexts/useAuth.js'
import Layout from './components/Layout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Events from './pages/Events.jsx'
import EventCalendar from './pages/EventCalendar.jsx'
import Login from './pages/Login.jsx'
import Publications from './pages/Publications.jsx'
import UploadPublications from './pages/UploadPublications.jsx'
import UserManagement from './pages/UserManagement.jsx'
import Approvals from './pages/Approvals.jsx'

function ProtectedRoute({ children }) {
  const { token } = useAuth()
  return token ? children : <Navigate to="/login" replace />
}

function AdminRoute({ children }) {
  const { user } = useAuth()
  return user?.role === 'admin' ? children : <Navigate to={user?.role === 'event_user' ? '/user' : '/'} replace />
}

function HomeRoute() {
  const { user } = useAuth()
  return user?.role === 'event_user' ? <Navigate to="/user" replace /> : <Dashboard />
}

function EventUserRoute({ children }) {
  const { user } = useAuth()
  return user?.role === 'event_user' ? children : <Navigate to="/" replace />
}

function DefaultFallback() {
  const { user } = useAuth()
  return <Navigate to={user?.role === 'event_user' ? '/user' : '/'} replace />
}

function App() {
  return (
    <>
      <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/events_dashboard" element={<Dashboard isPublic={true} />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<HomeRoute />} />
          <Route path="publications" element={<Publications />} />
          <Route path="events" element={<Events />} />
          <Route path="event-calendar" element={<EventCalendar />} />
          <Route path="upload-publications" element={<UploadPublications />} />
          <Route path="user" element={<EventUserRoute><Dashboard /></EventUserRoute>} />
          <Route path="users" element={<AdminRoute><UserManagement /></AdminRoute>} />
          <Route path="approvals" element={<AdminRoute><Approvals /></AdminRoute>} />
        </Route>
        <Route path="*" element={<DefaultFallback />} />
      </Routes>
    </>
  )
}

export default App
