import { Routes, Route } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout.jsx'
import Landing from './pages/Landing.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import Chat from './pages/Chat.jsx'
import PdfWorkspace from './pages/PdfWorkspace.jsx'
import Notes from './pages/Notes.jsx'
import Dashboard from './pages/Dashboard.jsx'
import ExamMode from './pages/ExamMode.jsx'

export default function App() {
  return (
    <Routes>
      {/* Public pages: they have their own header, so they are outside AppLayout. */}
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      {/* The app pages share the top menu bar. */}
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/chat/:chatId" element={<Chat />} />
        <Route path="/pdf" element={<PdfWorkspace />} />
        <Route path="/notes" element={<Notes />} />
                <Route path="/exam" element={<ExamMode />} />
      </Route>
    </Routes>
  )
}
