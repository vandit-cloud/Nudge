import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { createAi } from '../ai.js'
import { createFileTools } from '../file-tools.js'
import { serveOverlay } from '../project-info.js'
import * as secrets from '../secrets.js'
const { isProtected, looksSecret } = secrets

let root, server, calls
const APP = 'http://127.0.0.1:5173' // the app being edited, with whatever scripts it loads
before(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'nudge-security-'))
  const note = (name) => () => { calls.push(name); return { message: name } }
  calls = []
  server = await serveOverlay(root, {
    ai: { job: { status: 'idle' }, keep: note('keep') },
    settings: { list: () => ({ ais: [] }), select: note('select'), add: note('add'), remove: note('remove') },
    original: { check: note('check'), confirm: note('confirm'), summary: () => ({}), applies: () => [] },
    history: { list: () => [{ prompt: 'private words' }], add: () => {} },
    name: 'x',
  })
})
after(() => { server.close(); fs.rmSync(root, { recursive: true, force: true }) })

const ask = (route, { origin, method = 'POST', site } = {}) => fetch(server.url.replace('overlay.js', route), {
  method, body: method === 'POST' ? '{}' : undefined, headers: { ...(origin && { Origin: origin }), ...(site && { 'Sec-Fetch-Site': site }) },
})

test('scripts in the edited app cannot apply, connect an AI or read the history', async () => {
  const own = new URL(server.url).origin
  for (const route of ['original/check', 'original/confirm', 'ais/add', 'ais/remove']) {
    calls = []
    assert.equal((await ask(route, { origin: APP })).status, 403, route)
    assert.equal((await ask(route)).status, 403, `${route} without an origin`)
    assert.deepEqual(calls, [], route)
    assert.equal((await ask(route, { origin: own })).status, 200, `${route} from Nudge's own page`)
  }
  assert.equal((await ask('history.json', { origin: APP, method: 'GET' })).status, 403)
  assert.equal((await ask('applies.json', { origin: APP, method: 'GET' })).status, 403)
  assert.equal((await ask('history.json', { method: 'GET', site: 'same-origin' })).status, 200)
  assert.equal((await ask('keep', { origin: APP })).status, 200) // the copy only
})

test('Nudge’s own pages can be framed by a local app only, and their contents are not shared with it', async () => {
  for (const page of ['settings', 'history', 'apply', 'recover']) {
    const response = await ask(page, { method: 'GET', origin: APP })
    assert.equal(response.status, 200, page)
    assert.equal(response.headers.get('access-control-allow-origin'), null)
    assert.match(response.headers.get('content-security-policy'), /default-src 'none'.*frame-ancestors http:\/\/127\.0\.0\.1:\* http:\/\/localhost:\*/)
  }
})

test('files that run by themselves, and login files, are recognised', () => {
  for (const file of ['package.json', 'a/package-lock.json', 'pnpm-lock.yaml', '.npmrc', 'vite.config.ts', 'next.config.original.mjs', 'node_modules/react/index.js', 'Node_Modules/x.js', '.git/hooks/pre-commit', '.GIT/config', '.nudge/loader.cjs', '.github/workflows/a.yml', '.husky/pre-commit', '.vscode/tasks.json', '.claude/settings.json']) assert.ok(isProtected(file), file)
  for (const file of ['src/App.tsx', 'src/config.ts', 'app/globals.css', 'src/package.tsx']) assert.ok(!isProtected(file), file)
  for (const file of ['.env.local', 'a/id_ecdsa', 'service-account.json', 'my-serviceAccountKey.json', '.netrc', 'app.keystore', 'key.ppk']) assert.ok(looksSecret(file), file)
  for (const file of ['.env.example', 'src/service.json', 'src/secret-santa.tsx']) assert.ok(!looksSecret(file), file)
})

test('an AI connected by key cannot change files that run, or read login files', async () => {
  const folder = path.join(root, 'tools')
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'package.json'), '{"a":1}')
  fs.writeFileSync(path.join(folder, '.npmrc'), 'token=abc')
  const run = createFileTools(folder)
  assert.equal((await run('read_file', { path: 'package.json' })).failed, false)
  assert.equal((await run('edit_file', { path: 'package.json', old_text: '1', new_text: '2' })).failed, true)
  assert.equal((await run('read_file', { path: '.npmrc' })).failed, true)
  assert.equal((await run('read_file', { path: '.npmrc::$DATA' })).failed, true)
  assert.equal(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'), '{"a":1}')
})

test('a result that touches such a file is thrown away, whichever AI made it', async () => {
  const copy = path.join(root, 'copy')
  fs.mkdirSync(copy)
  fs.writeFileSync(path.join(copy, 'package.json'), '{}')
  const script = 'require("fs").writeFileSync("package.json", "bad"); console.log(JSON.stringify({ result: "ok" }))'
  const ai = createAi(copy, { settings: { current: () => ({ ai: { id: 'claude-code', name: 'C', models: [] }, model: 'm' }) }, claude: [process.execPath, '-e', script, '--'] })
  ai.send('x', [])
  while (ai.job.status === 'running') await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(ai.job.status, 'failed')
  assert.match(ai.job.message, /package\.json/)
  assert.equal(fs.readFileSync(path.join(copy, 'package.json'), 'utf8'), '{}')
})
