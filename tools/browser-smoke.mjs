import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright'

const server = await preview({
  configFile: false,
  preview: { host: '127.0.0.1', port: 0, strictPort: false },
  logLevel: 'error',
})
let browser
try {
  const address = server.httpServer.address()
  assert.ok(address && typeof address === 'object', 'Vite preview did not bind a TCP port')
  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--enable-webgl',
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const pageErrors = []
  const failedResponses = []
  const javascriptResponses = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('response', response => {
    const url = new URL(response.url())
    if (url.origin !== new URL(server.resolvedUrls.local[0]).origin) return
    if (response.status() >= 400) failedResponses.push(`${response.status()} ${url.pathname}`)
    if (url.pathname.endsWith('.js')) javascriptResponses.push({ status: response.status(), path: url.pathname })
  })

  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
  await page.locator('#loading').waitFor({ state: 'detached', timeout: 120_000 })
  await page.waitForTimeout(500)

  const renderer = await page.evaluate(() => {
    const canvas = [...document.querySelectorAll('canvas')].find(element => element.getContext('webgl2'))
    if (!canvas) return null
    const gl = canvas.getContext('webgl2')
    return {
      width: canvas.width,
      height: canvas.height,
      version: gl.getParameter(gl.VERSION),
      renderer: gl.getParameter(gl.RENDERER),
    }
  })
  assert.ok(renderer, 'Game did not create a WebGL 2 renderer')
  assert.ok(renderer.width > 0 && renderer.height > 0, 'Game canvas has no drawing resolution')
  assert.ok(renderer.version.includes('WebGL 2'), `Unexpected graphics context: ${renderer.version}`)
  assert.ok(javascriptResponses.length >= 2, 'Expected both the game and separated Three.js chunks')
  assert.ok(javascriptResponses.every(response => response.status === 200), 'A production JavaScript chunk failed to load')

  await page.locator('#pause').click()
  await page.locator('#settings').waitFor({ state: 'visible' })
  assert.equal(await page.locator('#settings').evaluate(dialog => dialog.open), true)
  await page.locator('#resume').click()
  await page.locator('#settings').waitFor({ state: 'hidden' })

  assert.deepEqual(failedResponses, [], `Production requests failed: ${failedResponses.join(', ')}`)
  assert.deepEqual(pageErrors, [], `Browser runtime errors: ${pageErrors.join('; ')}`)
  console.log(`Browser smoke passed: ${renderer.version}; ${renderer.width}×${renderer.height}; ${javascriptResponses.length} JS chunks loaded.`)
} finally {
  await browser?.close()
  await new Promise(resolve => server.httpServer.close(resolve))
}
