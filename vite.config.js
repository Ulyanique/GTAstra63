import { defineConfig } from 'vite'
import { offlineBuild } from './build/offline.js'

const port = 5173

// Allow the sandbox's proxied preview URL without opening Vite to arbitrary hosts.
// Keep the explicit Niteshift overrides for deployments that use a different proxy.
export function allowedPreviewHosts(env = process.env) {
  const hosts = new Set()
  const explicit = env[`NITESHIFT_PORT_${port}_URL`]
  const template = env.NITESHIFT_PREVIEW_URL_TEMPLATE
  const urls = [explicit, template].filter(Boolean)

  for (const value of urls) {
    try {
      hosts.add(new URL(value.replaceAll('{port}', String(port))).hostname)
    } catch {
      // Ignore malformed optional overrides; a valid sandbox host may still exist.
    }
  }

  if (env.E2B_SANDBOX_ID) hosts.add(`${port}-${env.E2B_SANDBOX_ID}.e2b.app`)
  return [...hosts]
}

export default defineConfig({
  base: './',
  plugins: [offlineBuild()],
  build: {
    modulePreload: { polyfill: false },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{
            name: 'three',
            test: /node_modules[\\/]three[\\/]/,
            priority: 10,
          }],
        },
      },
    },
  },
  server: {
    port,
    // Trust only this task's preview host and keep Vite's defaults everywhere else.
    allowedHosts: allowedPreviewHosts(),
  },
})
