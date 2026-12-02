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
  return user?.role === 'admin' ? children : <Navigate to="/" replace />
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
          <Route index element={<Dashboard />} />
          <Route path="publications" element={<Publications />} />
          <Route path="events" element={<Events />} />
          <Route path="event-calendar" element={<EventCalendar />} />
          <Route path="upload-publications" element={<UploadPublications />} />
          <Route path="users" element={<AdminRoute><UserManagement /></AdminRoute>} />
          <Route path="approvals" element={<AdminRoute><Approvals /></AdminRoute>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}

export default App
