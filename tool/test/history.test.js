import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { createHistory } from '../history.js'

test('history survives a restart, an unfinished run and a damaged file', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nudge-history-'))
  const file = path.join(folder, 'deep/p.json')
  const first = createHistory(file)
  first.add({ kind: 'sent', prompt: 'a', status: 'running' })({ status: 'kept', message: 'Done.' })
  first.add({ kind: 'sent', prompt: 'b', status: 'running' })
  first.add({ kind: 'sent', prompt: 'c', status: 'review' })
  assert.deepEqual(createHistory(file).list().map((e) => [e.prompt, e.status]), [['a', 'kept'], ['b', 'interrupted'], ['c', 'undecided']])
  fs.writeFileSync(file, '[{"half')
  assert.deepEqual(createHistory(file).list(), [])
  assert.equal(fs.readdirSync(path.dirname(file)).filter((f) => f.endsWith('.damaged')).length, 1)
  fs.rmSync(folder, { recursive: true })
})
