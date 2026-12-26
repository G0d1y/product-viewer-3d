// Takes the poster pictures with the viewer itself. Start `npm run dev` first, then: npm run posters
import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 640, height: 640 } })
for (const name of ['mug', 'stool']) {
  await page.goto('http://127.0.0.1:5080/tests/empty.html')
  await page.evaluate(name => { document.body.innerHTML = `<product-viewer src="/demo/${name}.glb"></product-viewer>`; document.body.style.background = 'none' }, name)
  await page.locator('product-viewer .ready').waitFor({ state: 'attached' })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `demo/${name}.png`, omitBackground: true })
}
await page.setViewportSize({ width: 900, height: 640 })
await page.goto('http://127.0.0.1:5080/')
await page.locator('product-viewer .ready').nth(1).waitFor({ state: 'attached' })
await page.waitForTimeout(800)
await page.screenshot({ path: 'docs/demo.png' })
await browser.close()
