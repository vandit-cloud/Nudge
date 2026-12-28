import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { start } from '../start.js'

let app, browser, page
const errors = []

before(async () => {
  app = await start(fileURLToPath(new URL('../../sample-next', import.meta.url)), { histories: path.join(os.tmpdir(), 'nudge-test-history') })
  browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1300, height: 800 } })
  page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errors.push(m.text()))
})
after(async () => { await browser?.close(); await app?.stop() })

const open = async (path, fresh = true) => {
  if (fresh && page.url().startsWith('http')) await page.evaluate(() => sessionStorage.clear()) // unsent changes survive a reload
  const info = page.waitForResponse('**/project.json*')
  await page.goto(new URL(path, app.url).href)
  await info
  if (fresh) await page.getByText('Click something to change it').waitFor()
}
const rightClick = async (locator) => {
  const box = await locator.boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' })
}
const setSize = async (label, value) => {
  await page.getByRole('menuitem', { name: 'Width…' }).click()
  await page.getByLabel(label).fill(value)
  await page.keyboard.press('Enter')
}
const prompt = async () => {
  await page.getByRole('button', { name: 'Copy prompt' }).click()
  await page.getByText('Copied').waitFor()
  return (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')
}

test('server page: wrapped table column and shared button', async () => {
  await open('/')
  await rightClick(page.locator('td', { hasText: 'Store A' }))
  await setSize('Width in pixels', '200')
  await rightClick(page.locator('main button', { hasText: 'Save' }))
  assert.ok(await page.getByRole('menuitem', { name: /All 3 places that use Button/ }).isVisible())
  await setSize('Width in pixels', '150')
  const text = await prompt()
  assert.match(text, /Table "StockList" -> column 2 "Place" -> width -> 200px .*\n {3}where: app\/page\.tsx:10 \| apply to: this column/)
  assert.match(text, /Button "Save" -> width -> 150px .*\n {3}where: app\/page\.tsx:28 \(uses Button, written in components\/button\.tsx:4\) \| apply to: only this one/)
})

test('server page: a table and a button swap, and wrapped columns move', async () => {
  await open('/')
  const middle = async (locator) => { const b = await locator.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
  const drag = async (from, to) => {
    await page.mouse.move(...await middle(from))
    await page.mouse.down()
    await page.mouse.move(...await middle(to), { steps: 5 })
    await page.mouse.up()
  }
  await drag(page.locator('td', { hasText: 'Store A' }), page.locator('main button, body button', { hasText: 'Print' }).first())
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('table').compareDocumentPosition([...document.querySelectorAll('button')].find((b) => b.textContent === 'Print')) & Node.DOCUMENT_POSITION_PRECEDING)), true)
  await drag(page.locator('td', { hasText: 'Store A' }), page.locator('td', { hasText: 'Rice' }))
  assert.deepEqual(await page.locator('th').allTextContents(), ['Place', 'Item'])
  const text = await prompt()
  assert.match(text, /Table "StockList" -> swap places -> with Button "Print"\n {3}where: app\/page\.tsx:26 \(uses (StockList|Table), .*; Button "Print" is at app\/page\.tsx:27 \(uses Button/)
  assert.match(text, /column 2 "Place" -> swap places -> with column 1 "Item"\n {3}where: app\/page\.tsx:10; column 1 "Item" is at app\/page\.tsx:9 /)
})

test('column list, merged cells and percent widths', async () => {
  await open('/print')
  await rightClick(page.locator('td', { hasText: '32' }).first())
  await setSize('Width in pixels', '140')
  await rightClick(page.locator('th', { hasText: 'Unit' }))
  await setSize('Width in percent', '30')
  let text = await prompt()
  assert.match(text, /Table "LinesTable" -> column 3 "Qty" -> width -> 140px \(was 100px\)\n {3}where: app\/print\/page\.tsx:6 \(column list, drawn at line 15\)/)
  assert.match(text, /Table "TotalsTable" -> column 1 "Unit" -> width -> 30% \(was 20%\)\n {3}where: app\/print\/page\.tsx:38 \|/)

  await rightClick(page.locator('th', { hasText: 'Item' }))
  await page.getByRole('menuitem', { name: 'Delete column' }).click()
  assert.equal(await page.locator('td', { hasText: 'Subtotal' }).getAttribute('colspan'), '1')
  const qty = await page.locator('th', { hasText: 'Qty' }).boundingBox()
  assert.ok(Math.abs(qty.x - (await page.locator('td', { hasText: '20' }).first().boundingBox()).x) < 1)
})

test('changes return after a reload without upsetting server-made pages', async () => {
  await open('/print')
  await rightClick(page.locator('td', { hasText: '32' }).first())
  await setSize('Width in pixels', '140')
  const before = await prompt()
  await open('/', false)
  await page.getByText('On /print').waitFor()
  assert.equal(await prompt(), before)
  await open('/print', false)
  await page.waitForFunction(() => Math.round([...document.querySelectorAll('th')].find((th) => th.textContent === 'Qty').getBoundingClientRect().width) === 140)
  assert.equal(await prompt(), before)
})

test('no page errors', () => assert.deepEqual(errors, []))
