import process from 'node:process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

if (process.env.NODE_ENV === 'production' && process.env.VITE_E2E_TEST_AUTH_SECRET) {
  throw new Error('VITE_E2E_TEST_AUTH_SECRET must never be configured for a production build.')
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Firebase is stable across most Ballers releases. Keep its SDK in a
        // separately cacheable chunk without promoting lazy UI into startup.
        codeSplitting: {
          groups: [{ name: 'firebase-auth', test: /node_modules[\\/](?:firebase|@firebase)[\\/]/ }],
        },
      },
    },
  },
})
