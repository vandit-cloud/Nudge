import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { createAi } from '../ai.js'
import { createOriginal } from '../original.js'

const OLD = Buffer.from('one\r\ntwo\r\nthree\r\n') // Windows line endings must survive
const NEW = Buffer.from('one\r\n2\r\nthree\r\n')
let root, source, kept, original

const file = (name) => path.join(source, name)
const git = (...args) => {
  const { status, stdout, stderr } = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], { cwd: source, encoding: 'utf8' })
  assert.equal(status, 0, stderr)
  return stdout.trim()
}
const open = () => createOriginal({ source, id: 'p', backups: path.join(root, 'backups'), ai: { kept: () => kept, difference: (a, b) => `${a} => ${b}` } })
const run = (action, on = original) => on.confirm(action, on.check(action).token)

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 've-original-'))
  source = path.join(root, 'project')
  fs.mkdirSync(source)
  fs.writeFileSync(file('a.txt'), OLD)
  kept = [{ file: 'a.txt', start: OLD, now: NEW }, { file: 'src/new.txt', start: null, now: Buffer.from('new') }]
  original = open()
})
afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

test('checking writes nothing; applying writes exact bytes; rolling back restores them and removes new files', () => {
  original.check('apply')
  assert.deepEqual(fs.readFileSync(file('a.txt')), OLD)
  run('apply')
  assert.deepEqual(fs.readFileSync(file('a.txt')), NEW)
  assert.equal(fs.readFileSync(file('src/new.txt'), 'utf8'), 'new')
  assert.deepEqual(original.summary().waiting, [])
  run('rollback')
  assert.deepEqual(fs.readFileSync(file('a.txt')), OLD)
  assert.equal(fs.existsSync(file('src/new.txt')), false)
  assert.equal(original.summary().waiting.length, 2)
  assert.throws(() => original.check('rollback'), /nothing to roll back/)
})

test("the owner's own later edits are never overwritten", () => {
  fs.writeFileSync(file('a.txt'), 'mine')
  assert.throws(() => original.check('apply'), /nothing was written. Changed there: a.txt/)
  fs.writeFileSync(file('a.txt'), OLD)
  run('apply')
  fs.writeFileSync(file('a.txt'), 'mine')
  assert.throws(() => run('rollback'), /changed since this was applied/)
  assert.equal(fs.readFileSync(file('a.txt'), 'utf8'), 'mine')
  assert.ok(fs.existsSync(file('src/new.txt')))
})

test('a change made after the user looked is refused', () => {
  const { token } = original.check('apply')
  kept[0].now = Buffer.from('something else')
  assert.throws(() => original.confirm('apply', token), /different from the ones you saw/)
  assert.deepEqual(fs.readFileSync(file('a.txt')), OLD)
})

test('rollback works after a restart, in steps, and after a crash halfway', () => {
  run('apply')
  const newer = Buffer.from('newer')
  kept = [{ file: 'a.txt', start: OLD, now: newer }]
  run('apply')
  kept = []
  const later = open()
  run('rollback', later)
  assert.deepEqual(fs.readFileSync(file('a.txt')), NEW)
  fs.writeFileSync(file('a.txt'), OLD) // as if only the second file had been written
  run('rollback', later)
  assert.equal(fs.existsSync(file('src/new.txt')), false)
  assert.equal(later.summary().last, null)
})

test('if one file cannot be written, the others are put back', () => {
  fs.writeFileSync(file('locked.txt'), 'x')
  fs.chmodSync(file('locked.txt'), 0o444)
  kept.push({ file: 'locked.txt', start: Buffer.from('x'), now: Buffer.from('y') })
  assert.throws(() => run('apply'), /put back as it was/)
  assert.deepEqual(fs.readFileSync(file('a.txt')), OLD)
  assert.equal(fs.existsSync(file('src/new.txt')), false)
  assert.equal(original.summary().last, null)
  fs.chmodSync(file('locked.txt'), 0o666)
})

test('settings files, Git data and places outside the project are refused', () => {
  fs.mkdirSync(path.join(root, 'elsewhere'))
  fs.symlinkSync(path.join(root, 'elsewhere'), file('link'), 'junction')
  for (const name of ['.env', '.git/config', '../out.txt', 'link/x.txt']) {
    kept = [{ file: name, start: null, now: Buffer.from('x') }]
    assert.throws(() => original.check('apply'), /cannot be changed|link to another place/, name)
  }
})

test('nothing is committed or staged, and the user is told when a change was already committed', () => {
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'first')
  const head = git('rev-parse', 'HEAD')
  run('apply')
  assert.equal(git('rev-parse', 'HEAD'), head)
  assert.equal(git('diff', '--cached', '--name-only'), '')
  assert.equal(original.summary().last.committed, false)
  git('add', '-A'); git('commit', '-qm', 'second')
  assert.equal(original.summary().last.committed, true)
  assert.match(original.check('rollback').notes.join(' '), /already committed/)
  // The same change undone with Git: rolling back afterwards does no harm.
  git('revert', '--no-edit', 'HEAD')
  run('rollback')
  assert.equal(git('status', '--porcelain'), '')
})

test('the copy keeps exact bytes, even if the project has Git line-ending rules', async () => {
  const copy = path.join(root, 'copy')
  fs.mkdirSync(copy)
  fs.writeFileSync(path.join(copy, '.gitattributes'), '* text=auto eol=lf\n')
  fs.writeFileSync(path.join(copy, 'a.txt'), OLD)
  const script = "const fs=require('fs');fs.writeFileSync('a.txt',fs.readFileSync('a.txt','latin1').replace('two','2'));console.log(JSON.stringify({result:'ok'}))"
  const ai = createAi(copy, { settings: { current: () => ({ ai: { id: 'claude-code', name: 'C', models: [] }, model: 'm' }) }, claude: [process.execPath, '-e', script, '--'] })
  ai.send('x', ['a.txt'])
  while (ai.job.status === 'running') await new Promise((r) => setTimeout(r, 50))
  assert.equal(ai.job.status, 'review', ai.job.message)
  ai.keep()
  const [change] = ai.kept()
  assert.deepEqual([change.start, change.now], [OLD, NEW])
  assert.match(ai.difference(change.start, change.now), /^@@[^]*-two[^]*\+2/)
  const patches = new URL('../../patches/', import.meta.url)
  for (const f of fs.readdirSync(patches)) if (f.startsWith('copy-')) fs.rmSync(new URL(f, patches))
})
