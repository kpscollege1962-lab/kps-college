import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // Uploaded files (/uploads/...) live on the backend of THIS computer: the frontend forwards them,
  // so pictures work from any computer of the network (npm run dev and npm run preview).
  server: {
    allowedHosts: true,
    proxy: {
      '/uploads': 'http://127.0.0.1:5001',
    },
  },
  preview: {
    allowedHosts: true,
    proxy: {
      '/uploads': 'http://127.0.0.1:5001',
    },
  },
})
