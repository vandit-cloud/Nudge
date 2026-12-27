import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { start } from '../start.js'

const sample = fileURLToPath(new URL('../../sample-app', import.meta.url))
let app, browser, page, original
const errors = []

const snapshot = async () => {
  const files = (await fs.readdir(path.join(sample, 'src'))).sort()
  return Promise.all(files.map(async (f) => [f, await fs.readFile(path.join(sample, 'src', f), 'utf8')]))
}

before(async () => {
  original = await snapshot()
  app = await start(sample, { histories: path.join(os.tmpdir(), 'nudge-test-history') })
  browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1200, height: 900 } })
  page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('favicon') && !m.text().includes('404') && errors.push(m.text()))
})
after(async () => { await browser?.close(); await app?.stop() })
beforeEach(async () => {
  if (page.url().startsWith('http')) await page.evaluate(() => sessionStorage.clear()) // unsent changes survive a reload
  const uses = page.waitForResponse('**/project.json*')
  await page.goto(app.url)
  await uses
  await page.getByText('Click something to change it').waitFor()
})

const pressAt = async (locator, button = 'left') => {
  const box = await locator.boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button })
}
const rightClick = (locator) => pressAt(locator, 'right')
const pick = (name) => page.getByRole('menuitem', { name }).click()
const prompt = async () => {
  await page.getByRole('button', { name: 'Copy prompt' }).click()
  await page.getByText('Copied').waitFor()
  return (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')
}
const appButton = (name) => page.locator('main button', { hasText: name })

test('selecting a button does not press it', async () => {
  await pressAt(appButton('Delete all'))
  assert.equal(await page.locator('main #message').textContent(), 'Nothing pressed')
})

test('"Use the app" lets clicks through again', async () => {
  await page.getByRole('button', { name: 'Use the app' }).click()
  await pressAt(appButton('Save'))
  assert.equal(await page.locator('main #message').textContent(), 'Saved')
})

test('dragging a column edge resizes it and writes the prompt', async () => {
  const price = page.locator('td', { hasText: '1,450' })
  await pressAt(price)
  const start = (await price.boundingBox()).width
  const handle = await page.locator('#right').boundingBox()
  const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 40, y, { steps: 5 })
  await page.mouse.up()
  const width = Math.round((await price.boundingBox()).width)
  assert.ok(Math.abs(width - (start - 40)) <= 1, `${start} -> ${width}`)
  const text = await prompt()
  assert.match(text, new RegExp(`Table "Items" -> column 3 "Price" -> width -> ${width}px \\(was ${Math.round(start)}px\\)`))
  assert.match(text, /where: src\/ItemsTable\.tsx:6 \(column list, drawn at line 15\) \| apply to: this column/)
})

test('a shared button can change once or everywhere', async () => {
  await rightClick(appButton('Export'))
  await pick('Text…')
  await page.getByLabel('New text').fill('Download')
  await page.keyboard.press('Enter')
  let text = await prompt()
  assert.match(text, /Button "Export" -> text -> "Download" \(was "Export"\)/)
  assert.match(text, /where: src\/App\.tsx:20 \(uses Button, written in src\/Button\.tsx:5\) \| apply to: only this one/)

  await rightClick(appButton('Save'))
  await pick('Width…')
  await page.getByLabel('Width in pixels').fill('150')
  await page.keyboard.press('Enter')
  await rightClick(appButton('Save'))
  await pick(/All 3 places that use Button/)
  for (const name of ['Save', 'Download', 'Delete all']) {
    assert.equal((await appButton(name).boundingBox()).width, 150)
  }
  text = await prompt()
  assert.match(text, /Button "Save" -> width -> 150px .*\n {3}where: src\/Button\.tsx:5 \| apply to: all 3 places that use Button/)
})

test('delete column, then undo', async () => {
  await rightClick(page.locator('th', { hasText: 'Description' }))
  await pick('Delete column')
  assert.equal(await page.locator('td', { hasText: 'Lined' }).isVisible(), false)
  assert.match(await prompt(), /column 2 "Description" -> delete/)
  await page.getByRole('button', { name: 'Undo' }).click()
  assert.equal(await page.locator('td', { hasText: 'Lined' }).isVisible(), true)
})

test('text box width, a look note, and a screenshot', async () => {
  const input = page.locator('main input')
  await rightClick(input)
  await pick('Width…')
  await page.getByLabel('Width in pixels').fill('400')
  await page.keyboard.press('Enter')
  assert.equal((await input.boundingBox()).width, 400)
  await rightClick(page.locator('td', { hasText: 'Notebook' }))
  await pick('Select Table "Items"')
  await rightClick(page.locator('td', { hasText: 'Notebook' }))
  await pick('Describe a look…')
  await page.getByLabel('What should it look like?').fill('bold')
  await page.keyboard.press('Enter')
  const text = await prompt()
  assert.match(text, /TextBox "Search items" -> width -> 400px \(was 256px\)/)
  assert.match(text, /column 1 "Item" -> looks -> bold/)
  await rightClick(appButton('Export'))
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-vite.png', import.meta.url)) })
})

test('no page errors, and the original project is untouched', async () => {
  assert.deepEqual(errors, [])
  assert.deepEqual(await snapshot(), original)
})
