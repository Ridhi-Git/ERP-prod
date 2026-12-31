import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { privateDataGuard } from './security/privateData.ts'

/*
 * `--mode erp` (npm run erp-build) builds only the pages the current ERP shows (Ravi, 30 Dec): erp2.html with one script and one
 * stylesheet, their names changing with their contents so no browser keeps an old one, and every address relative so it works in any
 * folder. envDir off: the private database settings on this PC are never built into what the ERP serves.
 */
const ERP_BUILD = {
  base: './',
  envDir: false as const,
  build: {
    outDir: 'dist-erp',
    rolldownOptions: { input: 'erp2.html', output: { codeSplitting: false } },
  },
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), privateDataGuard],
  publicDir: 'frontend/public',
  ...(mode === 'erp' ? ERP_BUILD : {}),
}))
