import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { start } from '../start.js'

const source = path.join(os.tmpdir(), 'nudge-moving-sample')
const histories = path.join(os.tmpdir(), 'nudge-moving-history')
let app, browser, page
const errors = []

const APP = `import { useEffect, useState } from 'react'
function Stock() {
  return <table aria-label="Stock"><thead><tr><th>Item</th><th>Place</th><th>Qty</th></tr></thead>
    <tbody><tr><td>Rice</td><td>Shop</td><td>5</td></tr><tr><td colSpan={2}>Total</td><td>50</td></tr></tbody></table>
}
function Orders() {
  return <table aria-label="Orders"><tbody><tr><td>Order 1</td></tr><tr><td>Order 2</td></tr></tbody></table>
}
function Card({ title, value, href }: { title: string; value: number; href?: string }) {
  const box = <div className="border p-4"><p>{title}</p><b>{value}</b></div>
  return href ? <a href={href}>{box}</a> : box
}
export function App() {
  const [gone, setGone] = useState(false)
  useEffect(() => { (window as any).setGone = setGone }, [])
  return (
    <main className="space-y-6 p-8">
      <h1>Overview</h1>
      <Stock />
      <Orders />
      <div id="left" className="border p-4"><h2>Left</h2>{!gone && <p id="note">Left note</p>}</div>
      <div id="right" className="border p-4"><h2>Right</h2><p id="other">Right note</p></div>
      <div id="bar" className="flex gap-3"><button>One</button><button>Two</button><button>Three</button></div>
      <div id="cards" className="grid max-w-md grid-cols-3 gap-3"><Card title="Returned" value={4} href="/a" /><Card title="Wasted" value={0} href="/b" /><Card title="Plain" value={7} /></div>
      <ul>{['a', 'b'].map((x) => <li key={x}>Row {x}</li>)}</ul>
    </main>
  )
}
`

before(async () => {
  for (const dir of [source, histories]) fs.rmSync(dir, { recursive: true, force: true })
  fs.cpSync(fileURLToPath(new URL('../../sample-app', import.meta.url)), source, {
    recursive: true, filter: (f) => !/^(node_modules|dist)$/.test(path.basename(f)),
  })
  fs.writeFileSync(path.join(source, 'src/App.tsx'), APP)
  app = await start(source, { histories })
  browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'], viewport: { width: 1200, height: 900 } })
  page = await context.newPage()
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(app.url)
})
after(async () => { await browser?.close(); await app?.stop() })
beforeEach(async () => { await page.evaluate(() => sessionStorage.clear()); await open() })

async function open() {
  const info = page.waitForResponse('**/project.json*')
  await page.goto(app.url)
  await info
  await page.locator('main h1').waitFor()
}
const button = (name) => page.getByRole('button', { name, exact: true })
const table = (name) => page.locator(`main table[aria-label=${name}]`)
const cell = (text) => page.locator('main td, main th').getByText(text, { exact: true })
const appButton = (name) => page.locator('#bar button', { hasText: name })
const at = async (locator, x = 0.5, y = 0.5) => { const b = await locator.boundingBox(); return [b.x + b.width * x, b.y + b.height * y] }
const press = async (locator, { shift, ...options } = {}) => {
  if (shift) await page.keyboard.down('Shift')
  await page.mouse.click(...await at(locator), options)
  if (shift) await page.keyboard.up('Shift')
}
const pick = (name) => page.getByRole('menuitem', { name }).click()
const drag = async (from, to, x, y, drop = true, grab = 0.5) => {
  await page.mouse.move(...await at(from, 0.5, grab))
  await page.mouse.down()
  await page.mouse.move(...await at(to, x, y), { steps: 6 })
  if (drop) await page.mouse.up()
}
const prompt = async () => {
  await button('Copy prompt').click()
  await page.getByText('Copied', { exact: true }).waitFor()
  return (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n')
}
const texts = (selector) => page.locator(selector).evaluateAll((all) => all.map((el) => el.textContent))
const tables = () => page.locator('main table').evaluateAll((all) => all.map((t) => t.getAttribute('aria-label')))
const listed = () => page.locator('#list li').count()

test('two tables swap by dragging one onto the other, and Undo puts them back', async () => {
  await drag(cell('Rice'), table('Orders'), 0.5, 0.5, false)
  await page.getByText('Swap Table "Stock" with Table "Orders"').waitFor()
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-moving.png', import.meta.url)) })
  await page.mouse.up()
  assert.deepEqual(await tables(), ['Orders', 'Stock'])
  assert.equal(await prompt(), `Make only these changes. Leave everything else as it is.

1. Table "Stock" -> swap places -> with Table "Orders"
   where: src/App.tsx:19 (uses Stock, written in src/App.tsx:3); Table "Orders" is at src/App.tsx:20 (uses Orders, written in src/App.tsx:7) | apply to: only here

After a move or delete, also remove a wrapper it left empty, and correct comments it made untrue.
`)
  await button('Undo').click()
  assert.deepEqual(await tables(), ['Stock', 'Orders'])
})

test('two tables swap with Shift and the menu', async () => {
  await press(cell('Rice'))
  await press(cell('Order 1'), { shift: true })
  await page.getByText('2 selected').waitFor()
  await press(cell('Order 1'), { button: 'right' })
  await pick('Swap the two tables')
  assert.deepEqual(await tables(), ['Orders', 'Stock'])
  assert.equal(await listed(), 1)
})

test('dropping on an edge moves before or after; dropping in place changes nothing', async () => {
  await drag(table('Orders').locator('td').first(), page.locator('main h1'), 0.5, 0.1)
  assert.deepEqual(await tables(), ['Orders', 'Stock'])
  assert.match(await prompt(), /Table "Orders" -> move -> before Heading "Overview"\n/)
  await drag(cell('Order 1'), table('Stock'), 0.9, 0.95) // back to where it started
  assert.deepEqual(await tables(), ['Stock', 'Orders'])
  assert.equal(await listed(), 0)
  await drag(cell('Rice'), table('Orders'), 0.5, 0.5, false)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await listed(), 0)
})

test('columns move inside their table, around merged cells', async () => {
  await drag(cell('Qty'), cell('Item'), 0.1, 0.5)
  assert.deepEqual(await texts('main th'), ['Qty', 'Item', 'Place'])
  assert.deepEqual(await texts('main table[aria-label=Stock] td'), ['5', 'Rice', 'Shop', '50', 'Total'])
  assert.match(await prompt(), /Table "Stock" -> column 3 "Qty" -> move -> before column 1 "Item"\n {3}where: src\/App\.tsx:3; column 1 "Item" is at src\/App\.tsx:3 /)
  // Other changes still find the right column.
  await press(cell('Rice'), { button: 'right' })
  await pick('Width…')
  await page.getByLabel('Width in pixels').fill('300')
  await page.keyboard.press('Enter')
  assert.equal(Math.round((await cell('Rice').boundingBox()).width), 300)
  assert.match(await prompt(), /column 1 "Item" -> width -> 300px/)
})

test('several at once: style, move, delete', async () => {
  await press(appButton('One'))
  await press(appButton('Three'), { shift: true })
  await press(appButton('Two'), { shift: true })
  await press(appButton('Two'), { shift: true }) // out again
  await press(appButton('One'), { button: 'right' })
  await pick('Colours and style…')
  await page.getByLabel('Text size').fill('24')
  await button('Done').click()
  const sizes = await page.locator('#bar button').evaluateAll((all) => all.map((b) => getComputedStyle(b).fontSize))
  assert.deepEqual(sizes, ['24px', '16px', '24px'])
  await button('Undo').click() // one step for all of them
  assert.equal(await listed(), 0)
  await drag(appButton('Three'), page.locator('#right h2'), 0.5, 0.05)
  assert.deepEqual(await texts('#bar button'), ['Two'])
  assert.equal(await listed(), 2)
  await button('Undo').click()
  assert.deepEqual(await texts('#bar button'), ['One', 'Two', 'Three'])
  await page.keyboard.press('Delete')
  assert.equal(await listed(), 2)
  assert.equal(await appButton('One').isVisible(), false)
  assert.equal(await appButton('Two').isVisible(), true)
})

test('the menu moves one place at a time', async () => {
  await press(appButton('One'), { button: 'right' })
  await pick('Move right')
  await press(appButton('One'), { button: 'right' })
  await pick('Move right')
  assert.deepEqual(await texts('#bar button'), ['Two', 'Three', 'One'])
  assert.equal(await listed(), 1) // the second move replaced the first
  await press(cell('Order 1'), { button: 'right' })
  await pick('Select Table "Orders"')
  await press(cell('Order 1'), { button: 'right' }) // selects the column again
  assert.equal(await page.getByRole('menuitem', { name: /^Move/ }).count(), 0)
})

test('several drags become the fewest moves with the same result', async () => {
  // The table below one box, then the next box above the table: really one move of the table.
  await drag(cell('Rice'), page.locator('main #left'), 0.5, 0.95)
  await drag(page.locator('main #right'), table('Stock'), 0.5, 0.1, true, 0.08) // its edge, not the text in it
  const ids = await page.locator('main > *').evaluateAll((all) => all.map((el) => el.id || el.getAttribute('aria-label') || el.tagName))
  assert.deepEqual(ids, ['H1', 'Orders', 'left', 'right', 'Stock', 'bar', 'cards', 'UL'])
  const text = await prompt()
  assert.equal(await listed(), 1, text)
  assert.match(text, /1\. Table "Stock" -> move -> after <div> with "Right"\n/)
  await button('Undo').click()
  await button('Undo').click()
  assert.deepEqual(await tables(), ['Stock', 'Orders'])
  // Swapping twice is no change; two unrelated moves stay two.
  await drag(cell('Rice'), table('Orders'))
  await drag(cell('Rice'), table('Orders'))
  assert.equal(await listed(), 0)
  await drag(cell('Rice'), table('Orders'))
  await drag(appButton('One'), appButton('Three'), 0.95, 0.5)
  assert.equal(await listed(), 2)
  assert.deepEqual(await texts('#bar button'), ['Two', 'Three', 'One'])
  assert.deepEqual(await tables(), ['Orders', 'Stock'])
})

test('cards that are links move as a whole, only on this page', async () => {
  const titles = () => texts('#cards p')
  // Grabbed by the box inside the link, as people do.
  await drag(page.locator('#cards a').first(), page.locator('#cards a').nth(1), 0.5, 0.5, true, 0.08)
  assert.deepEqual(await titles(), ['Wasted', 'Returned', 'Plain'])
  assert.equal(await page.locator('#cards > *').count(), 3)
  assert.match(await prompt(), /Link "Returned" -> swap places -> with Link "Wasted"\n {3}where: src\/App\.tsx:24 \(uses Card, .*; Link "Wasted" is at src\/App\.tsx:24 \(uses Card, .* \| apply to: only here\n/)
  await button('Undo').click()
  await drag(page.locator('#cards a').first(), page.locator('#cards > div'), 0.5, 0.96, true, 0.08)
  assert.equal(await page.locator('#cards > *').count(), 3) // a linked card and a plain one
  assert.equal((await titles()).length, 3)
  assert.match(await prompt(), /apply to: only here\n/)
})

test('React can change the page while something is moved to another place', async () => {
  await drag(page.locator('#note'), page.locator('#other'), 0.5, 0.95)
  assert.deepEqual(await texts('#right p'), ['Right note', 'Left note'])
  await page.evaluate(() => window.setGone(true))
  await page.getByText('Not on the page right now').waitFor()
  assert.equal(await page.locator('#note').count(), 0)
  await page.evaluate(() => window.setGone(false))
  await page.waitForFunction(() => document.querySelectorAll('#right p').length === 2)
  assert.deepEqual(errors, [])
})

test('moves survive a reload, and list rows say they come from a list', async () => {
  await drag(cell('Rice'), table('Orders'), 0.5, 0.5)
  await drag(page.locator('li', { hasText: 'Row b' }), page.locator('li', { hasText: 'Row a' }), 0.5, 0.1)
  const before = await prompt()
  assert.match(before, /2\. .*\n {3}where: src\/App\.tsx:25 \(this line draws both from a list, so change the order in the list\)/)
  await open()
  await page.waitForFunction(() => document.querySelector('main table').getAttribute('aria-label') === 'Orders' && document.querySelector('main li').textContent === 'Row b')
  assert.equal(await prompt(), before)
})

test('no page errors', () => assert.deepEqual(errors, []))
