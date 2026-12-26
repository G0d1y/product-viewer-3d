import { defineConfig } from 'vite'

export default defineConfig({
  server: { host: '127.0.0.1', port: 5080, strictPort: true },
  build: { lib: { entry: 'src/element.ts', formats: ['es'], fileName: 'product-viewer' }, target: 'es2022', copyPublicDir: false, minify: true },
})
