import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { setupNativeApp } from './native/capacitor'
import { applyPageIdentity } from './platform/identity'

// iOS ignora user-scalable=no in Safari: nella web app blocchiamo comunque il pizzico per ingrandire
for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false })

void setupNativeApp()
applyPageIdentity()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
