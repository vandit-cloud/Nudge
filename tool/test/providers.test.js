import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { createSettings } from '../ai-settings.js'
import { createFileTools } from '../file-tools.js'
import { startFakeService } from '../fixtures/fake-ai-service.js'
import { listModels, PROVIDERS, runProvider } from '../providers.js'

let service, folder
before(async () => {
  service = await startFakeService()
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 've-providers-'))
  fs.mkdirSync(path.join(folder, 'copy/src'), { recursive: true })
  fs.writeFileSync(path.join(folder, 'outside.txt'), 'private')
})
after(() => { service.close(); fs.rmSync(folder, { recursive: true, force: true }) })

for (const [style, base] of [['anthropic', ''], ['responses', '/v1'], ['chat', '/v1']]) {
  test(`${style}: lists models, edits a file and is kept inside the folder`, async () => {
    const file = path.join(folder, 'copy/src/App.tsx')
    fs.writeFileSync(file, '<h1>Shop items</h1>')
    const ai = { name: 'Fake', style, baseUrl: service.url + base, key: service.key }
    assert.ok((await listModels(ai)).some((m) => m.id === 'new-coder'))
    service.seen.length = 0
    const task = { rules: 'Rules', prompt: 'Change it', tool: createFileTools(path.join(folder, 'copy')), signal: new AbortController().signal }
    assert.equal(await runProvider(ai, { ...task, model: 'new-coder' }), 'Changed the heading.')
    assert.equal(fs.readFileSync(file, 'utf8'), '<h1>Edited by API</h1>')
    const sent = JSON.stringify(service.seen)
    assert.match(sent, /outside the project folder/)
    assert.doesNotMatch(sent, /private/)
    if (style === 'responses') assert.ok(service.seen.every((body) => body.store === false))
    await assert.rejects(runProvider(ai, { ...task, model: 'old-coder' }), /Fake answered with an error \(400\)\. This model cannot use tools/)
    await assert.rejects(runProvider({ ...ai, key: 'wrong' }, { ...task, model: 'new-coder' }), /did not accept the API key/)
  })
}

test('speech, picture and search models are left out, newest first', async () => {
  const models = await listModels({ name: 'Fake', style: 'chat', baseUrl: `${service.url}/v1`, key: service.key })
  assert.deepEqual(models.map((m) => m.id), ['new-coder', 'old-coder'])
})

test('company is recognised from the start of a key', () => {
  const find = (key) => Object.keys(PROVIDERS).filter((id) => PROVIDERS[id].key?.test(key))
  assert.deepEqual(['sk-ant-x', 'sk-proj-x', 'sk-or-v1-x', 'AIzaX', 'gsk_x', 'sk-unknown'].map(find), [['anthropic'], ['openai'], ['openrouter'], ['google'], ['groq'], []])
})

test('settings: bad keys and unsafe addresses are not saved, keys are never listed', async () => {
  const file = path.join(folder, 'ais.json')
  const settings = createSettings({ file })
  const other = { provider: 'other', baseUrl: `${service.url}/v1`, name: 'Mine' }
  await assert.rejects(settings.add({ ...other, key: 'wrong' }), /did not accept/)
  await assert.rejects(settings.add({ ...other, baseUrl: 'http://example.com/v1' }), /https/)
  await assert.rejects(settings.add({ provider: 'constructor', key: 'x' }), /Choose which company/)
  assert.equal(fs.existsSync(file), false)
  await settings.add({ ...other, key: service.key })
  assert.doesNotMatch(JSON.stringify(settings.list()), new RegExp(service.key))
  const again = createSettings({ file })
  assert.equal(again.current().model, 'new-coder')
  again.remove({ id: again.current().ai.id })
  assert.equal(again.current().ai.id, 'claude-code')
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), new RegExp(service.key))
})
