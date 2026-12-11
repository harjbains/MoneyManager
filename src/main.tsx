import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

function showError(msg: string) {
  const el = document.getElementById('root')
  if (el && !el.hasChildNodes()) el.innerHTML = '<pre style="white-space:pre-wrap;padding:16px;color:#b3261e;font:14px system-ui">MoneyManager could not start:\n' + msg.replace(/</g, '&lt;') + '</pre>'
}
window.addEventListener('error', e => showError(e.message))
window.addEventListener('unhandledrejection', e => showError(String(e.reason)))

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
