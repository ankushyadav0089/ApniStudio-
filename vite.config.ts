import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Keep Vite's dev server focused on actual application source files.
// Patch backups and source archives are created inside the project root by
// maintenance scripts; watching them can exhaust or collide with Windows
// filesystem watchers (EBUSY / EPERM).
export default defineConfig({
  plugins: [react()],
  server: {
    watch: {
      ignored: [
        '**/node_modules/**',
        '**/.git/**',
        '**/.patch-backups/**',
        '**/patch-backups/**',
        '**/*.zip',
        '**/*.7z',
        '**/*.rar',
        '**/*.bak',
      ],
    },
  },
})
