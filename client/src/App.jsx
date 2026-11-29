import { Navigate, Routes, Route } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout.jsx'
import Chat from './pages/Chat.jsx'
import PdfWorkspace from './pages/PdfWorkspace.jsx'
import Notes from './pages/Notes.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to="/chat" replace /> } />
        <Route path="/chat" element={<Chat />} />
        <Route path="/chat/:chatId" element={<Chat />} />
        <Route path="/pdf" element={<PdfWorkspace />} />
        <Route path="/notes" element={<Notes />} />
      </Route>
    </Routes>
  )
}