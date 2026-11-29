import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import LandingApp from './landing/App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/notes" element={<App />} />
        <Route path="/*" element={<LandingApp />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>
)