/*
 * The start file of the pages the current ERP shows (Ravi, 30 Dec), built by `npm run erp-build`. The ERP loads erp2.html in a frame
 * of its own, so these styles never touch another ERP page, and hands the host over as window.ridhiErpHost on its own window.
 * The ERP moves between screens with window.ridhiErpPages.show (see the host contract).
 *
 * Errors: opened without the ERP it shows one sentence and reads nothing at all.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { erpHost } from '../database/erpHost.ts'
import { ErpPages } from '../frontend/frame/ErpPages.tsx'
import { ownAddressOf } from '../frontend/frame/erpScreens.ts'

declare global {
  interface Window { ridhiErpPages?: { show: (screen: string, find?: string) => void } }
}

/* replace, not push: the ERP's own menu already counts as the step Back returns to */
window.ridhiErpPages = { show: (screen, find) => window.location.replace(ownAddressOf(window.location.href, screen, find)) }

const root = createRoot(document.getElementById('root')!)
const host = erpHost()
root.render(host
  ? <StrictMode><ErpPages held={host.user.pages} /></StrictMode>
  : <p>Open this from the ERP's menu: Setup, then Master Database or Masters.</p>)
