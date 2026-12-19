import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// The manual E2E job selects `--project=electron-headless`; these cases only need a browser.
export default defineConfig({
  ...base,
  testMatch: 'waiting-note.spec.ts',
  timeout: 180_000,
  retries: 0,
  projects: [{ name: 'electron-headless' }],
  use: {
    ...base.use,
    viewport: { width: 1210, height: 740 },
    reducedMotion: 'no-preference',
    permissions: ['microphone'],
    launchOptions: {
      channel: 'chrome',
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required'
      ]
    }
  }
})
