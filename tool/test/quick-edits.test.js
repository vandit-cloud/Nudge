import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { start } from '../start.js'

const source = path.join(os.tmpdir(), 'nudge-quick-sample')
const histories = path.join(os.tmpdir(), 'nudge-quick-history')
const shot = (name) => page.screenshot({ path: fileURLToPath(new URL(`../../.copies/screenshot-${name}.png`, import.meta.url)) })
let app, browser, page
const errors = []

before(async () => {
  for (const dir of [source, histories]) fs.rmSync(dir, { recursive: true, force: true })
  fs.cpSync(fileURLToPath(new URL('../../sample-app', import.meta.url)), source, {
    recursive: true, filter: (f) => !/node_modules|dist/.test(path.relative(source, f).split(path.sep).pop()),
  })
  fs.writeFileSync(path.join(source, 'src/index.css'), '@import "tailwindcss";\n:root { --brand: oklch(0.6 0.2 250); --muted: rgb(1, 2, 3) }\n@theme inline { --color-brand: var(--brand); --color-muted: var(--muted); --color-unused: var(--nothing); --color-twin: var(--brand) }\n')
  fs.writeFileSync(path.join(source, 'src/Extra.tsx'), `export function Extra() {
  return (
    <section className="space-y-3">
      <h2 className="text-brand">Order form</h2>
      <label htmlFor="who">Customer</label>
      <input id="who" placeholder="Full name" className="rounded border p-2" />
      <button className="flex gap-2 rounded bg-slate-800 px-4 py-2 text-white"><svg width="16" height="16" /> Add order</button>
    </section>
  )
}
`)
  const file = path.join(source, 'src/App.tsx')
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace("import { Button }", "import { Extra } from './Extra'\nimport { Button }").replace('<p id="message">', '<Extra />\n      <p id="message">'))
  app = await start(source, { histories, claude: [process.execPath, fileURLToPath(new URL('../fixtures/fake-claude.js', import.meta.url))] })
  browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1200, height: 900 } })
  page = await context.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(app.url)
})
const patches = fileURLToPath(new URL('../../patches/', import.meta.url))
after(async () => {
  await browser?.close()
  await app?.stop()
  for (const f of fs.existsSync(patches) ? fs.readdirSync(patches) : []) if (f.startsWith('nudge-quick-sample')) fs.rmSync(path.join(patches, f))
})
beforeEach(async () => {
  await page.evaluate(() => sessionStorage.clear())
  await open()
  await page.getByText('Click something to change it').waitFor()
})

async function open() {
  const info = page.waitForResponse('**/project.json*')
  await page.goto(app.url)
  await info
}
const button = (name) => page.getByRole('button', { name, exact: true })
const pressAt = async (locator, options) => {
  const box = await locator.boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, options)
}
const menu = async (locator, name) => { await pressAt(locator, { button: 'right' }); await page.getByRole('menuitem', { name }).click() }
const css = (locator, name) => locator.evaluate((el, n) => getComputedStyle(el)[n], name)
const prompt = async () => {
  await button('Copy prompt').click()
  await page.getByText('Copied', { exact: true }).waitFor()
  return (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')
}
const title = () => page.locator('main h2')
const add = () => page.locator('main section button')

test('colours show at once, and project colours are sent by name', async () => {
  await menu(title(), 'Colours and style…')
  const names = await page.locator('.swatches button').evaluateAll((all) => all.map((b) => b.title))
  assert.deepEqual(names.slice(0, 2), ['None', 'brand'])
  assert.ok(names.includes('slate-800') && !names.includes('unused') && !names.includes('twin'), String(names))
  assert.equal(await css(page.locator('.swatches button[title="muted"]'), 'backgroundColor'), 'rgb(1, 2, 3)') // the app's colour, not Nudge's own
  await page.locator('.swatches button[title="slate-800"]').click()
  assert.notEqual(await css(title(), 'backgroundColor'), 'rgba(0, 0, 0, 0)')
  await button('Text').click()
  await page.getByLabel('Another colour').fill('#ff8800')
  assert.equal(await css(title(), 'color'), 'rgb(255, 136, 0)')
  await shot('style')
  await button('Done').click()
  const text = await prompt()
  assert.match(text, /Heading "Order form" -> background -> project colour "slate-800" \(was none\)\n {3}where: src\/Extra\.tsx:4 /)
  assert.match(text, /Heading "Order form" -> text colour -> #ff8800 \(was #[0-9a-f]{6}\)/)
  await button('Undo').click()
  await button('Undo').click()
  assert.equal(await css(title(), 'backgroundColor'), 'rgba(0, 0, 0, 0)')
})

test('text size, weight, border and spacing', async () => {
  await menu(add(), 'Colours and style…')
  await page.getByLabel('Text size').fill('20')
  await page.getByLabel('Text weight').selectOption('700')
  await page.getByLabel('Space inside ↔').fill('30')
  await page.getByLabel('Space between items').fill('14')
  await button('Border').click()
  await page.locator('.swatches button[title="brand"]').click()
  assert.equal(await page.getByLabel('Border thickness').inputValue(), '1')
  assert.deepEqual([await css(add(), 'fontSize'), await css(add(), 'fontWeight'), await css(add(), 'paddingRight'), await css(add(), 'gap'), await css(add(), 'borderTopWidth')], ['20px', '700', '30px', '14px', '1px'])
  await button('Done').click()
  const text = await prompt()
  for (const line of ['text size -> 20px (was 16px)', 'text weight -> bold (was normal)', 'space inside, left and right -> 30px (was 16px)', 'space between items -> 14px (was 8px)', 'border thickness -> 1px (was 0px)']) assert.ok(text.includes(line), `${line}\n${text}`)
})

test('hint, label, and text beside an icon', async () => {
  const input = page.locator('#who')
  await menu(input, 'Hint text…')
  await page.getByLabel('New hint').fill('Company name')
  await page.keyboard.press('Enter')
  assert.equal(await input.getAttribute('placeholder'), 'Company name')
  await menu(input, 'Label text…')
  await page.getByLabel('New label').fill('Client $& Co')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('main label').textContent(), 'Client $& Co')
  await menu(add(), 'Text…')
  await page.getByLabel('New text').fill('New order')
  await page.keyboard.press('Enter')
  assert.equal(await add().textContent(), ' New order')
  assert.equal(await add().locator('svg').count(), 1)
  const text = await prompt()
  assert.match(text, /hint -> "Company name" \(was "Full name"\)/)
  assert.match(text, /text -> "Client \$& Co" \(was "Customer"\)\n {3}where: src\/Extra\.tsx:5/)
  assert.match(text, /text -> "New order" \(was "Add order"\)/)
})

test('double-click types on the page; Escape cancels', async () => {
  await pressAt(title(), { clickCount: 2 })
  await page.keyboard.type('Bill')
  assert.equal(await title().textContent(), 'Bill')
  await shot('typing')
  await page.keyboard.press('Escape')
  assert.equal(await title().textContent(), 'Order form')
  await page.getByText('Click something to change it').waitFor()

  await pressAt(title(), { clickCount: 2 })
  await page.keyboard.type('Invoice form')
  await pressAt(page.locator('main #message')) // clicking away keeps it
  assert.match(await prompt(), /Heading "Order form" -> text -> "Invoice form" \(was "Order form"\)/)
  await pressAt(page.locator('td', { hasText: 'Notebook' }), { clickCount: 2 })
  await page.getByText('comes from the table’s data').waitFor()
})

test('changes survive a reload, on the right element, and are sent only once', async () => {
  await menu(title(), 'Text…')
  await page.getByLabel('New text').fill('Invoice form')
  await page.keyboard.press('Enter')
  await menu(page.locator('main button', { hasText: 'Export' }), 'Colours and style…')
  await page.getByLabel('Text size').fill('22')
  await button('Done').click()
  const before = await prompt()
  await open()
  await page.waitForFunction(() => document.querySelector('main h2').textContent === 'Invoice form')
  assert.equal(await css(page.locator('main button', { hasText: 'Export' }), 'fontSize'), '22px')
  assert.equal(await css(page.locator('main button', { hasText: 'Save' }), 'fontSize'), '16px')
  assert.equal(await prompt(), before)

  // An element that is gone keeps its line, and nothing else is changed in its place.
  await page.evaluate(() => {
    const kept = JSON.parse(sessionStorage.getItem('nudge-changes'))
    kept.changes[0].at.name = 'Heading "Something else"'
    kept.changes[1].path = '/other'
    sessionStorage.setItem('nudge-changes', JSON.stringify(kept))
  })
  await open()
  await page.getByText('Not on the page right now').waitFor()
  await page.getByText('On /other').waitFor()
  await page.waitForTimeout(1500)
  assert.equal(await title().textContent(), 'Order form')
  assert.equal(await prompt(), before)

  await button('Send to AI').click()
  await page.getByText('Check the result').waitFor()
  assert.equal(await page.locator('#list li').count(), 0)
  await button('Keep').click()
  await page.getByText('Click something to change it').waitFor()
})

test('the panel can be moved, stays in view, and goes back', async () => {
  const panel = page.locator('#panel')
  const from = await panel.boundingBox()
  const drag = async (dx, dy) => {
    const at = await page.locator('#panel header b').boundingBox()
    await page.mouse.move(at.x + 5, at.y + 5)
    await page.mouse.down()
    await page.mouse.move(at.x + 5 + dx, at.y + 5 + dy, { steps: 4 })
    await page.mouse.up()
  }
  await drag(-300, -200)
  const moved = await panel.boundingBox()
  assert.ok(Math.abs(moved.x - from.x + 300) <= 1 && Math.abs(moved.y - from.y + 200) <= 1)
  await open()
  assert.ok(Math.abs((await panel.boundingBox()).x - moved.x) <= 1)
  await drag(-3000, -3000)
  const edge = await panel.boundingBox()
  assert.ok(edge.x >= 0 && edge.y >= 0)
  await page.locator('#panel header b').dblclick()
  assert.ok(Math.abs((await panel.boundingBox()).x - from.x) <= 1)
})

test('history shows each prompt, the answer and the decision', async () => {
  await button('History').click()
  const log = page.frameLocator('#sheet iframe')
  await log.getByText('nudge-quick-sample, newest first').waitFor()
  await log.getByText('You copied this prompt').first().waitFor()
  const sent = log.locator('article', { has: log.getByText('Kept', { exact: true }) })
  assert.equal(await sent.count(), 1)
  assert.match(await sent.textContent(), /Invoice form[^]*Claude Code, Sonnet[^]*Changed the heading to Our items\./)
  await sent.locator('summary').click()
  assert.match(await sent.locator('.added').first().textContent(), /Our items/)
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-history.png', import.meta.url)) })
  await log.locator('#intro').click()
  await page.keyboard.press('Escape')
  await page.locator('#sheet').waitFor({ state: 'hidden' })
})

test('the panel folds, and an app that forbids frames gets a way out', async () => {
  await button('Fold the panel').click()
  assert.ok((await page.locator('#panel').boundingBox()).height < 50)
  await shot('folded')
  await button('Open the panel').click()
  const meta = `const m = document.createElement('meta'); m.httpEquiv = 'Content-Security-Policy'; m.content = "frame-src 'none'"; document.head.append(m)`
  await page.evaluate(meta)
  await button('History').click()
  const [own] = await Promise.all([page.context().waitForEvent('page'), button('Open in a new window').click()])
  await own.getByText('nudge-quick-sample, newest first').waitFor()
  await own.close()
})

test('no page errors', () => assert.deepEqual(errors, []))
