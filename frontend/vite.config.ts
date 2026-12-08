import { defineConfig } from 'vite'

function localPort(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback)
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} must be a TCP port between 1 and 65535.`)
  }
  return value
}

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: {
    host: '127.0.0.1',
    port: localPort('COMMUNITY_WEB_PORT', 15173),
    strictPort: true,
    cors: false,
    proxy: {
      '/api/': { target: `http://127.0.0.1:${localPort('COMMUNITY_API_PORT', 18081)}` },
    },
  },
})
