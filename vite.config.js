import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: {
      output: { manualChunks: { engine: ['three'], network: ['socket.io-client'] } }
    }
  }
});
