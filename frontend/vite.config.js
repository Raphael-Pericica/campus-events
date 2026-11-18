import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    //while developing, the React app runs on port 5173 and the backend on 3000.
    //this forwards every request starting with /api to the backend so the
    //browser thinks theyre the same site, the login cookie just works and
    //we dont need any CORS setup
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
