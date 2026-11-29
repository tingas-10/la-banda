import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { DataProvider } from './data/DataContext'
import { MembersProvider } from './data/hooks'
import './index.css'
import { applyTheme, savedTheme } from './ui/theme'
import { ToastProvider } from './ui/toast'

// Oscuro por defecto; claro sólo si la persona lo eligió con el botón de arriba.
applyTheme(savedTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <ToastProvider>
        <DataProvider>
          <MembersProvider>
            <App />
          </MembersProvider>
        </DataProvider>
      </ToastProvider>
    </HashRouter>
  </StrictMode>,
)
