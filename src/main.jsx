import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import './index.css'
import App from './App'

const Contact = lazy(() => import('./Contact'))
const Admin = lazy(() => import('./Admin'))
const DiaryPage = lazy(() => import('./DiaryPage'))
const Chalkboard = lazy(() => import('./Chalkboard'))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/contact" element={<Contact />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/diary" element={<DiaryPage />} />
          <Route path="/chalkboard" element={<Chalkboard />} />
          <Route path="/*" element={<App />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>
)
