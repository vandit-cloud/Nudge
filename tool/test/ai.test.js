import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { startFakeService } from '../fixtures/fake-ai-service.js'
import { start } from '../start.js'

// Its own source folder, because the other browser tests use the sample's copy at the same time.
const source = path.join(os.tmpdir(), 'nudge-ai-sample')
const settingsFile = path.join(os.tmpdir(), 'nudge-ai-sample-settings.json')
const backups = path.join(os.tmpdir(), 'nudge-ai-sample-backups')
const histories = path.join(os.tmpdir(), 'nudge-ai-sample-history')
const patches = fileURLToPath(new URL('../../patches/', import.meta.url))
let app, browser, page
const read = (file) => fs.readFileSync(path.join(app.copy, file), 'utf8')
const heading = () => page.locator('main h1')
const sheet = () => page.frameLocator('#sheet iframe') // Nudge's own pages, over the app
const button = (name) => page.getByRole('button', { name, exact: true })

before(async () => {
  fs.rmSync(source, { recursive: true, force: true })
  fs.rmSync(settingsFile, { force: true })
  fs.rmSync(backups, { recursive: true, force: true })
  fs.cpSync(fileURLToPath(new URL('../../sample-app', import.meta.url)), source, {
    recursive: true, filter: (f) => !/node_modules|dist/.test(path.relative(source, f).split(path.sep).pop()),
  })
  fs.writeFileSync(path.join(source, 'src/old.ts'), "export const old: number = 'a problem from before'\n")
  app = await start(source, { quiet: 0, settingsFile, backups, histories, claude: [process.execPath, fileURLToPath(new URL('../fixtures/fake-claude.js', import.meta.url))] })
  browser = await chromium.launch({ channel: 'chrome' })
  page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
  page.setDefaultTimeout(10_000)
  await page.goto(app.url)
  await app.ready
})
after(async () => {
  await browser?.close()
  await app?.stop()
  for (const f of fs.existsSync(patches) ? fs.readdirSync(patches) : []) if (f.startsWith('nudge-ai-sample')) fs.rmSync(path.join(patches, f))
})

/** Unsent changes survive a reload, so a test that leaves some removes them. */
const discard = async () => { await button('Remove').click(); await page.getByText('Click something to change it').waitFor() }

async function sendHeading(text) {
  await page.getByText('Click something to change it').waitFor()
  await page.waitForTimeout(300)
  const box = await heading().boundingBox()
  await page.mouse.click(box.x + 20, box.y + 10, { button: 'right' })
  await page.getByRole('menuitem', { name: 'Text…' }).click()
  await page.getByLabel('New text').fill(text)
  await page.keyboard.press('Enter')
  await button('Send to AI').click()
}

test('a failed run puts the files back and keeps the change list', async () => {
  await sendHeading('Break')
  await page.getByText('Usage limit reached').waitFor()
  assert.match(read('src/App.tsx'), /Shop items/)
  assert.ok(await page.locator('#list', { hasText: 'Heading "Shop items"text "Shop items" → "Break"' }).isVisible())
  await discard()
})

test('stopping puts the files back', async () => {
  await sendHeading('Wait')
  await page.getByText('Please wait: the AI is working…').waitFor()
  while (!read('src/App.tsx').includes('Half done')) await page.waitForTimeout(50)
  await button('Stop').click()
  await page.getByText('Stopped. The files are back').waitFor()
  assert.match(read('src/App.tsx'), /Shop items/)
  await discard()
})

test('changes outside the selection are pointed out, and undo removes everything', async () => {
  await sendHeading('Stray')
  await page.getByText('Check the result').waitFor()
  assert.match(await page.locator('#outside').textContent(), /src\/Button\.tsx, src\/new\.ts/)
  assert.equal(await heading().textContent(), 'Stray')
  await button('Undo').click()
  await page.getByText('Click something to change it').waitFor()
  assert.equal(await heading().textContent(), 'Shop items')
  assert.match(read('src/Button.tsx'), /px-4/)
  assert.equal(fs.existsSync(path.join(app.copy, 'src/new.ts')), false)
})

test('code that a change breaks in another file is reported, and older problems are not', async () => {
  await sendHeading('Types')
  await page.getByText('Check the result').waitFor()
  await page.getByText(/^Type check: \d+ new problems/).waitFor()
  const text = await page.locator('#types').textContent()
  assert.match(text, /src\/App\.tsx:\d+ TS\d+: .*onClick/)
  assert.doesNotMatch(text, /old\.ts/)
  const keep = await button('Keep').boundingBox()
  const panel = await page.locator('#scroll').boundingBox()
  assert.ok(keep.y + keep.height <= panel.y + panel.height, 'Keep and Undo stay in view')
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-types.png', import.meta.url)) })
  await button('Undo').click()
  await page.getByText('Click something to change it').waitFor()
})

test('a moving bar shows that the check is still going, even when the panel is folded', async () => {
  let hold = true // the sample is checked too fast to look at
  await page.route(/\/job\?/, async (route) => {
    const response = await route.fetch()
    const job = await response.json()
    if (hold && job.types) job.types = { status: 'running', started: Date.now() - 5000, last: 7 }
    await route.fulfill({ response, json: job })
  })
  const bar = page.getByRole('progressbar')
  assert.equal(await bar.isVisible(), false)
  await sendHeading('Our items')
  await page.getByText('Please wait: checking the code…').waitFor()
  await page.getByText(/[5-9] seconds so far\. .*The last check took 7 seconds\./).waitFor()
  assert.ok(await bar.isVisible() && await button('Keep without waiting').isVisible())
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-working.png', import.meta.url)) })
  await button('Fold the panel').click()
  assert.ok(await bar.isVisible())
  await button('Open the panel').click()
  // Closing the message leaves the bar, and the result still comes.
  const cross = button('Close this message')
  await cross.click()
  assert.ok(!await page.getByText('Please wait: checking').isVisible() && await bar.isVisible())
  hold = false
  await page.getByText('✓ Type check: no new problems.').waitFor()
  assert.ok(!await bar.isVisible() && await button('Keep').isVisible())
  await cross.click()
  await page.reload()
  await page.getByText('Check the result').waitFor()
  await page.waitForTimeout(300)
  assert.equal(await page.locator('#types').textContent(), '')
  await button('Undo').click()
  await page.getByText('Click something to change it').waitFor()
  await page.unroute(/\/job\?/)
})

test('connecting an AI by key, choosing a model and sending a change', async () => {
  const service = await startFakeService()
  try {
    await page.getByText('Click something to change it').waitFor()
    await page.locator('#ai').waitFor() // hidden until the list has loaded
    assert.equal(await page.locator('#ai').inputValue(), 'claude-code')
    await button('Add AI').click()
    const settings = sheet()
    await settings.getByLabel('API key').fill('sk-or-something')
    assert.equal(await settings.getByLabel('Company').inputValue(), 'openrouter')
    await settings.getByLabel('Company').selectOption('other')
    await settings.getByLabel('Address').fill(`${service.url}/v1`)
    await settings.getByLabel('Name to show').fill('Test AI')
    await settings.getByRole('button', { name: 'Check and connect' }).click()
    await settings.getByText('did not accept the API key').waitFor()
    await settings.getByLabel('API key').fill(service.key)
    await settings.getByRole('button', { name: 'Check and connect' }).click()
    await settings.getByText('Connected to Test AI, with 2 models').waitFor()
    await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-settings.png', import.meta.url)) })
    assert.doesNotMatch(await settings.locator('body').innerHTML(), new RegExp(service.key))
    // The app's own scripts cannot look inside.
    assert.equal(await page.evaluate(() => document.querySelector('#nudge').shadowRoot.querySelector('iframe').contentDocument), null)
    await button('Close').click()
    await page.waitForFunction(() => document.querySelector('#nudge').shadowRoot.getElementById('ai').options.length === 2)
    await page.locator('#model').selectOption('old-coder')
    await sendHeading('Anything')
    await page.getByText('This model cannot use tools').waitFor()
    await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-picker.png', import.meta.url)) })
    // Even if the choice is slow to arrive, Send must use it.
    await page.route('**/ais/select*', async (route) => { await new Promise((r) => setTimeout(r, 800)); await route.continue() }, { times: 1 })
    await page.locator('#model').selectOption('new-coder')
    await button('Send to AI').click()
    await page.getByText('Check the result').waitFor()
    assert.equal(await heading().textContent(), 'Edited by API')
    await button('Undo').click()
    await page.locator('#ai').selectOption('claude-code')
    await page.waitForFunction(() => document.querySelector('#nudge').shadowRoot.getElementById('model').value === 'sonnet')
    assert.match(read('src/App.tsx'), /Shop items/)
  } finally { service.close() }
})

test('keeping a result saves a patch and leaves the original alone', async () => {
  await sendHeading('Our items')
  await page.getByText('Check the result').waitFor()
  assert.equal(await page.locator('#outside').isVisible(), false)
  assert.equal(await heading().textContent(), 'Our items')
  await page.getByText('✓ Type check: no new problems.').waitFor()
  await page.locator('#review summary').click()
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-review.png', import.meta.url)) })
  assert.match(await page.locator('.added').first().textContent(), /Our items/)
  await button('Keep').click()
  await page.getByText('Kept in the copy').waitFor()
  const saved = path.join(patches, fs.readdirSync(patches).find((f) => f.startsWith('nudge-ai-sample')))
  assert.match(fs.readFileSync(saved, 'utf8'), /\+.*Our items/)
  assert.doesNotMatch(fs.readFileSync(saved, 'utf8'), /Stray|Half done/)
  assert.match(fs.readFileSync(path.join(source, 'src/App.tsx'), 'utf8'), /Shop items/)
})

test('applying to the real project asks first, and can be rolled back', async () => {
  const real = path.join(source, 'src/App.tsx')
  const before = fs.readFileSync(real)
  const shots = (name) => page.screenshot({ path: fileURLToPath(new URL(`../../.copies/screenshot-${name}.png`, import.meta.url)) })
  await page.getByText('Kept changes in 1 file, not in your real project yet.').waitFor()

  await button('Apply to project…').click()
  await sheet().getByText('Apply to your real project?').waitFor()
  assert.match(await sheet().locator('.added').first().textContent(), /Our items/)
  assert.ok((await sheet().locator('#notes').textContent()).includes(source))
  await shots('apply')
  const [box, yes] = [await page.locator('#sheet').boundingBox(), await sheet().getByRole('button', { name: 'Apply' }).boundingBox()]
  assert.ok(yes.y + yes.height <= box.y + box.height, 'the Apply button is fully visible')
  await sheet().getByRole('button', { name: 'Cancel' }).click()
  await page.locator('#sheet').waitFor({ state: 'hidden' })
  assert.deepEqual(fs.readFileSync(real), before)

  await button('Apply to project…').click()
  await sheet().getByRole('button', { name: 'Apply' }).click()
  await page.getByText('Applied 1 file to your project').waitFor()
  assert.equal(await page.locator('#sheet').isVisible(), false)
  assert.deepEqual(fs.readFileSync(real), fs.readFileSync(path.join(app.copy, 'src/App.tsx')))
  assert.equal(await button('Apply to project…').isVisible(), false)

  await page.reload()
  await page.getByText('Applied to your real project').waitFor()
  await page.locator('#applied').getByRole('button', { name: 'Close this message' }).click()
  assert.equal(await page.getByText('Applied to your real project').isVisible(), false)
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-closed.png', import.meta.url)) })
  // The way back is always at the bottom of the panel, and in a window that does not need the app.
  await button('Recover').click()
  await sheet().getByText('In your project now.').waitFor()
  await page.screenshot({ path: fileURLToPath(new URL('../../.copies/screenshot-recover.png', import.meta.url)) })
  const alone = await browser.newPage()
  await alone.goto(app.recover)
  await alone.getByText('src/App.tsx').waitFor()
  await alone.getByRole('button', { name: 'Roll back…' }).click()
  await alone.getByRole('button', { name: 'Roll back', exact: true }).click()
  await alone.getByRole('heading', { name: 'Done' }).waitFor()
  assert.deepEqual(fs.readFileSync(real), before)
  await alone.goto(app.recover)
  await alone.getByText('Rolled back.').waitFor()
  assert.equal(await alone.getByRole('button').count(), 0)
  await alone.close()
  await button('Close').click()
  await page.reload()
  await button('Apply to project…').click()
  await sheet().getByRole('button', { name: 'Apply' }).click()
  await page.getByText('Applied 1 file to your project').waitFor()

  await button('Recover').click()
  await sheet().getByRole('button', { name: 'Roll back…' }).click()
  await sheet().getByText('Roll back your real project?').waitFor()
  await sheet().getByRole('button', { name: 'Roll back' }).click()
  await page.getByText('Rolled back.').waitFor()
  assert.deepEqual(fs.readFileSync(real), before)
  assert.ok(await button('Apply to project…').isVisible())
})

test('requests without the key, or from another site, are refused', async () => {
  const overlay = await page.locator('script[src*="overlay.js"]').getAttribute('src')
  const origin = new URL(app.url).origin
  const status = async (url, from) => (await fetch(url, { headers: { Origin: from } })).status
  assert.equal(await status(overlay, origin), 200)
  assert.equal(await status(overlay, 'https://example.com'), 403)
  assert.equal((await fetch(overlay.replace('overlay.js', 'settings').replace(/key=.*/, 'key=wrong'))).status, 403)
  assert.equal(await status(overlay.replace(/key=.*/, 'key=wrong'), origin), 403)
})

test('a second session for the same project is refused', async () => {
  await assert.rejects(start(source), /already open/)
  assert.equal(await heading().textContent(), 'Our items')
})
