import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'reload-context-providers',
      handleHotUpdate({ file, server }) {
        if (file.includes('/src/context/')) {
          server.ws.send({ type: 'full-reload' });
          return [];
        }
      }
    }
  ]
});
