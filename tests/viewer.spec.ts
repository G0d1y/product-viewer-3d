import { expect, type Locator, type Page, test } from '@playwright/test'

const PAGE = '/tests/empty.html'
const MUG = '/demo/mug.glb', STOOL = '/demo/stool.glb', POSTER = '/demo/mug.png'

/** Puts HTML on an empty page that knows the tag. */
async function show(page: Page, html: string) {
  await page.goto(PAGE)
  await page.evaluate(html => { document.body.innerHTML = html }, html)
}
const viewer = (page: Page) => page.locator('product-viewer').first()
const ready = (item: Locator) => expect(item.locator('.ready')).toBeAttached()
const memory = (page: Page) => page.evaluate(async () => (await import('/src/scene.ts' as string)).memory())

/** A short text that changes when the picture changes, and the part of the canvas that is not empty. */
const picture = (item: Locator) => item.evaluate(element => {
  const canvas = element.shadowRoot!.querySelector('canvas')!
  const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  let hash = 0, left = width, right = -1, top = height, bottom = -1
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue
    const x = (i / 4) % width, y = Math.floor(i / 4 / width)
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    hash = (hash * 31 + data[i] + data[i + 1] * 7 + x) | 0
  }
  return { hash, left: left / width, right: right / width, top: top / height, bottom: bottom / height }
})

for (const [name, src, size] of [['small', MUG, '300px;aspect-ratio:1'], ['tall', STOOL, '200px;aspect-ratio:1/2'], ['wide', STOOL, '600px;aspect-ratio:3']])
  test(`the whole product is in a ${name} frame`, async ({ page }) => {
    await show(page, `<product-viewer src="${src}" style="width:${size}"></product-viewer>`)
    await ready(viewer(page))

    const { left, right, top, bottom } = await picture(viewer(page))

    expect(Math.min(left, top, 1 - right, 1 - bottom)).toBeGreaterThan(0)
    expect(Math.max(right - left, bottom - top)).toBeGreaterThan(0.5)
  })

test('mouse and keyboard turn the product @phone', async ({ page }) => {
  await show(page, `<product-viewer src="${MUG}" alt="Mug" style="width:300px"></product-viewer>`)
  await ready(viewer(page))
  const canvas = page.getByRole('img', { name: /^Mug/ })
  const first = (await picture(viewer(page))).hash

  await canvas.press('ArrowRight')
  const second = (await picture(viewer(page))).hash
  expect(second).not.toBe(first)

  await canvas.hover()
  await page.mouse.down()
  await page.mouse.move(60, 150)
  await page.mouse.up()
  expect((await picture(viewer(page))).hash).not.toBe(second)
})

test('the wheel scrolls the page, and only Ctrl + wheel comes closer', async ({ page }) => {
  await show(page, `<product-viewer src="${MUG}" style="width:300px"></product-viewer><div style="height:3000px"></div>`)
  await ready(viewer(page))
  const before = await picture(viewer(page))
  await page.mouse.move(150, 150)

  await page.mouse.wheel(0, 40)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
  expect((await picture(viewer(page))).hash).toBe(before.hash)

  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -40)
  await expect.poll(async () => (await picture(viewer(page))).left).toBeLessThan(before.left)
})

test('a wrong address keeps the poster and says what happened', async ({ page }) => {
  await show(page, `<div lang="fa"><product-viewer src="/missing.glb" poster="${POSTER}" alt="ماگ" style="width:300px"></product-viewer></div>`)

  await expect(page.getByRole('status')).toHaveText('مدل سه‌بعدی باز نشد')
  await expect(page.getByRole('img', { name: 'ماگ', exact: true })).toBeVisible()
  expect((await memory(page)).renderer).toBe(false)
})

test('without WebGL the poster stays, without an error', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : (original as Function).call(this, kind, ...rest)
    } as typeof original
  })
  await show(page, `<product-viewer src="${MUG}" poster="${POSTER}" alt="Mug" style="width:300px"></product-viewer>`)
  await page.waitForTimeout(1000)

  await expect(page.getByRole('img', { name: 'Mug', exact: true })).toBeVisible()
  await expect(viewer(page).locator('p')).toBeEmpty()
})

test('twenty viewers work together', async ({ page }) => {
  await show(page, `<div style="display:flex;flex-wrap:wrap">${`<product-viewer src="${MUG}" style="width:120px"></product-viewer>`.repeat(20)}</div>`)

  await expect(page.locator('product-viewer .ready')).toHaveCount(20)
  for (const i of [0, 10, 19]) expect((await picture(page.locator('product-viewer').nth(i))).right).toBeGreaterThan(0.5)
})

test('adding and removing again and again leaves nothing behind', async ({ page }) => {
  await show(page, '')
  for (let i = 0; i < 12; i++) {
    await page.evaluate(src => { document.body.innerHTML = `<product-viewer src="${src}" style="width:200px"></product-viewer>` }, i % 2 ? MUG : STOOL)
    if (i % 3) { // sometimes it is removed while it still loads
      await ready(viewer(page))
      expect(await memory(page)).toMatchObject({ views: 1, renderer: true })
    }
    await page.evaluate(() => { document.body.innerHTML = '' })
  }

  await expect.poll(() => memory(page)).toEqual({ views: 0, renderer: false, geometries: 0 })
})

test('nothing heavy is downloaded before the viewer is near the screen', async ({ page }) => {
  const heavy: string[] = []
  page.on('request', request => { if (/three|scene\.ts|\.glb/.test(request.url())) heavy.push(request.url()) })
  await show(page, `<div style="height:3000px"></div><product-viewer src="${MUG}" style="width:300px"></product-viewer>`)
  await page.waitForTimeout(500)
  expect(heavy).toEqual([])

  await viewer(page).scrollIntoViewIfNeeded()
  await ready(viewer(page))
})

test('it turns by itself only while somebody can see it and wants it', async ({ page }) => {
  await show(page, `<product-viewer src="${MUG}" auto-rotate style="width:300px"></product-viewer><div style="height:3000px"></div>`)
  await ready(viewer(page))
  const moves = async () => {
    const before = (await picture(viewer(page))).hash
    await page.waitForTimeout(400)
    return (await picture(viewer(page))).hash !== before
  }
  expect(await moves()).toBe(true)

  await page.evaluate(() => scrollTo(0, 2500))
  await page.waitForTimeout(200)
  expect(await moves()).toBe(false)

  await page.evaluate(() => scrollTo(0, 0))
  await expect.poll(moves).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await moves()).toBe(false)
})

test('a new address replaces the model', async ({ page }) => {
  await show(page, `<product-viewer src="${MUG}" style="width:300px"></product-viewer>`)
  await ready(viewer(page))
  const mug = (await picture(viewer(page))).hash

  await viewer(page).evaluate((element, src) => { element.setAttribute('src', src) }, STOOL)

  await ready(viewer(page))
  expect((await picture(viewer(page))).hash).not.toBe(mug)
  expect((await memory(page)).views).toBe(1)
})
