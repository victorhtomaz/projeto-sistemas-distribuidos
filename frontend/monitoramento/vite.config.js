import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.AUTH_SERVICE_URL || 'http://localhost:5077';
  const proxyEntry = {
    target,
    changeOrigin: false,
    secure: false,
  };

  const proxy = {
    '/auth/': proxyEntry,
    '/connect/': proxyEntry,
    '/.well-known/': proxyEntry,
    // Serviço de visão (fora do Docker): /api/photos -> VISION_SERVICE_URL/photos
    '/api/photos': {
      target: env.VISION_SERVICE_URL || 'http://localhost:8000',
      changeOrigin: false,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
    // Serviço de leituras (fora do Docker): /api/readings -> READINGS_SERVICE_URL/readings
    '/api/readings': {
      target: env.READINGS_SERVICE_URL || 'http://localhost:8001',
      changeOrigin: false,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  };

  return {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 3000,
      strictPort: true,
      proxy,
    },
    preview: {
      port: 3000,
      strictPort: true,
      proxy,
    },
  };
});
