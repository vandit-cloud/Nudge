import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { createFileTools } from '../file-tools.js'

let base, run
before(() => {
  base = fs.mkdtempSync(path.join(os.tmpdir(), 've-tools-'))
  fs.mkdirSync(path.join(base, 'copy/src'), { recursive: true })
  fs.mkdirSync(path.join(base, 'copy/.git'))
  fs.mkdirSync(path.join(base, 'original'))
  fs.writeFileSync(path.join(base, 'copy/src/a.tsx'), 'one\r\ntwo two\r\nthree\r\n')
  fs.writeFileSync(path.join(base, 'copy/.env'), 'PASSWORD=x')
  fs.writeFileSync(path.join(base, 'copy/.git/config'), 'x')
  fs.writeFileSync(path.join(base, 'original/b.tsx'), 'live')
  fs.symlinkSync(path.join(base, 'original'), path.join(base, 'copy/link'), 'junction')
  run = createFileTools(path.join(base, 'copy'))
})
after(() => fs.rmSync(base, { recursive: true, force: true }))

test('files outside the copy, secrets and links out of it are refused', async () => {
  for (const file of ['../original/b.tsx', path.join(base, 'original/b.tsx'), 'link/b.tsx', '.env', '.git/config', 'src/../../original/b.tsx', '.', '']) {
    for (const tool of ['read_file', 'edit_file']) {
      const { failed } = await run(tool, { path: file, old_text: 'live', new_text: 'gone' })
      assert.equal(failed, true, `${tool} ${file}`)
    }
  }
  assert.equal(fs.readFileSync(path.join(base, 'original/b.tsx'), 'utf8'), 'live')
  assert.equal((await run('search', { text: 'live' })).text, 'No matches.')
  assert.equal((await run('search', { text: 'PASSWORD' })).text, 'No matches.')
})

test('reads, searches and edits, keeping Windows line endings', async () => {
  assert.equal((await run('read_file', { path: 'src/a.tsx', start_line: 2, end_line: 2 })).text, '2\ttwo two')
  assert.equal((await run('search', { text: 'three' })).text, 'src/a.tsx:3: three')
  assert.match((await run('edit_file', { path: 'src/a.tsx', old_text: 'two', new_text: '2' })).text, /appears 2 times/)
  assert.equal((await run('edit_file', { path: 'src/a.tsx', old_text: 'one\ntwo two', new_text: '1\n$& 2' })).failed, false)
  assert.equal(fs.readFileSync(path.join(base, 'copy/src/a.tsx'), 'utf8'), '1\r\n$& 2\r\nthree\r\n')
})

test('unknown tools and broken input are answered, not thrown', async () => {
  assert.equal((await run('constructor', {})).failed, true)
  assert.equal((await run('read_file', null)).failed, true)
})
