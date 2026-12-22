import { pdfAssets } from './tools/pdf-assets.mjs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  define: { 'import.meta.env.VITE_GOREF_WEB': 'false' },
  plugins: [react(), pdfAssets()],
  clearScreen: false,
  build: { target: 'es2022' },
})
