import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { parseBackendOrigin } from './src/utils/backendConfig';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendOrigin = parseBackendOrigin(env.BACKEND_SERVER_IP, env.PORT || 3001);

  return {
    plugins: [react()],
    envPrefix: ['VITE_', 'BACKEND_SERVER_'],
    build: {
      rollupOptions: {
        input: {
          main: resolve(__dirname, 'index.html'),
          sidepanel: resolve(__dirname, 'sidepanel.html')
        }
      }
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: backendOrigin,
          changeOrigin: true
        }
      }
    }
  };
});

