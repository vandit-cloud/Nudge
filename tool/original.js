// The only code that writes to the user's real project. It writes when the user confirms a list of
// exact changes, and never commits or pushes.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isProtected } from './secrets.js'

export const BACKUPS = fileURLToPath(new URL('../backups/', import.meta.url))

const hash = (bytes) => (bytes ? createHash('sha256').update(bytes).digest('hex') : null)
const same = (a, b) => hash(a) === hash(b)
const count = (n) => `${n} file${n === 1 ? '' : 's'}`

/**
 * ai supplies the kept changes and a way to show differences.
 * File contents are compared and copied as exact bytes, so line endings never change by accident.
 */
export function createOriginal({ source, id, ai, backups = BACKUPS }) {
  const folder = path.join(backups, id)
  // What the project's files should hold now, where that differs from the copy's starting point.
  const expected = new Map()

  function locate(file) {
    const full = path.resolve(source, file)
    const inside = path.relative(source, full)
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside) || isProtected(inside)) {
      throw new Error(`This file cannot be changed: ${file}`)
    }
    // The nearest folder that exists must really be in the project, not a link to somewhere else.
    let parent = path.dirname(full)
    while (!fs.existsSync(parent)) parent = path.dirname(parent)
    const real = path.relative(fs.realpathSync(source), fs.realpathSync(parent))
    if (real.startsWith('..') || path.isAbsolute(real) || fs.lstatSync(full, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error(`This file is a link to another place, so it was left alone: ${file}`)
    }
    return full
  }
  const read = (file) => { const full = locate(file); return fs.existsSync(full) ? fs.readFileSync(full) : null }
  const write = (file, bytes) => {
    const full = locate(file)
    if (!bytes) return fs.rmSync(full, { force: true })
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, bytes)
  }

  /** Changes several files. If one fails, the others are put back. */
  function writeAll(changes) {
    const done = []
    try {
      for (const change of changes) { done.push(change); write(change.file, change.to) }
    } catch (error) {
      const stuck = done.filter(({ file, from }) => {
        try { if (!same(read(file), from)) write(file, from); return false } catch { return true }
      }).map(({ file }) => file)
      throw new Error(stuck.length
        ? `The project was only partly changed. Not put back: ${stuck.join(', ')}. Copies are in ${folder}. ${error.message}`
        : `The project could not be changed, so it was put back as it was. ${error.message}`)
    }
  }

  const waiting = () => ai.kept()
    .map(({ file, start, now }) => ({ file, from: expected.has(file) ? expected.get(file) : start, to: now }))
    .filter(({ from, to }) => !same(from, to))

  // ---------- Backups: one folder per apply, kept after the tool closes ----------

  const recordFile = (name) => path.join(folder, name, 'record.json')
  function lastApplied() {
    if (!fs.existsSync(folder)) return null
    for (const name of fs.readdirSync(folder).sort().reverse()) {
      if (!fs.existsSync(recordFile(name))) continue // an apply that never finished preparing
      const record = JSON.parse(fs.readFileSync(recordFile(name), 'utf8'))
      if (record.status === 'applied') return { ...record, name }
    }
    return null
  }
  /** Every apply, newest first, for the Recover page. */
  const applies = () => (fs.existsSync(folder) ? fs.readdirSync(folder).sort().reverse() : [])
    .filter((name) => fs.existsSync(recordFile(name)))
    .map((name) => { const { time, files, status } = JSON.parse(fs.readFileSync(recordFile(name), 'utf8')); return { time, files, status } })
  const saveRecord = (name, record) => fs.writeFileSync(recordFile(name), JSON.stringify(record, null, 2))
  const stored = (name, i, side) => {
    const file = path.join(folder, name, `${i}.${side}`)
    return fs.existsSync(file) ? fs.readFileSync(file) : null
  }

  function git(...args) {
    const result = spawnSync('git', ['--literal-pathspecs', ...args], {
      cwd: source, encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    })
    return result.status === 0 ? result.stdout.trim() : null
  }
  /** True if every one of these files is the same as in the last commit. */
  const committed = (files) => git('rev-parse', '--git-dir') !== null && git('status', '--porcelain', '--', ...files) === ''

  // ---------- Plans: what would change, shown to the user before anything is written ----------

  function planApply() {
    const changes = waiting()
    if (!changes.length) throw new Error('There are no kept changes waiting.')
    return { action: 'apply', changes, moved: 'Your project has changed since this copy was made' }
  }
  function planRollback() {
    const last = lastApplied()
    if (!last) throw new Error('There is nothing to roll back.')
    const changes = last.files.map((file, i) => ({ file, from: stored(last.name, i, 'after'), to: stored(last.name, i, 'before') }))
    return { action: 'rollback', last, changes, moved: 'Your project has changed since this was applied' }
  }
  const plans = { apply: planApply, rollback: planRollback }

  function checked(action) {
    if (!Object.hasOwn(plans, action)) throw new Error('Unknown action.')
    const plan = plans[action]()
    const moved = plan.changes.filter(({ file, from, to }) => {
      const now = read(file)
      // A file that is already back to its old contents is no reason to refuse a rollback.
      return !same(now, from) && !(action === 'rollback' && same(now, to))
    }).map(({ file }) => file)
    if (moved.length) throw new Error(`${plan.moved}, so nothing was written. Changed there: ${moved.join(', ')}`)
    const token = hash(JSON.stringify([action, plan.last?.name, plan.changes.map(({ file, from, to }) => [file, hash(from), hash(to)])]))
    return { ...plan, token }
  }

  return {
    applies,

    /** For the panel: what can be applied or rolled back now. */
    summary() {
      const last = lastApplied()
      return {
        waiting: waiting().map(({ file }) => file),
        last: last && { time: last.time, files: last.files, committed: committed(last.files) },
      }
    },

    /** The exact changes, and a token that confirm() needs. */
    check(action) {
      const { changes, last, token } = checked(action)
      const branch = git('branch', '--show-current')
      const notes = [`Folder: ${source}${branch ? ` (branch ${branch})` : ''}`]
      if (action === 'apply') notes.push('Nothing is committed or pushed. You can roll this back afterwards.')
      else if (committed(last.files)) notes.push('This change is already committed. Rolling back changes only your local files, so commit and push afterwards to undo it on GitHub too.')
      return {
        action, token, notes,
        files: changes.map(({ file }) => file),
        diff: changes.map(({ file, from, to }) => `${file}\n${ai.difference(from, to)}`).join('\n'),
      }
    },

    /** Writes what check() showed. If anything is different by now, it writes nothing. */
    confirm(action, token) {
      const plan = checked(action)
      if (plan.token !== token) throw new Error('The changes are different from the ones you saw. Nothing was written. Look at them again.')
      if (action === 'apply') {
        const time = new Date().toISOString()
        const name = time.replace(/[:.]/g, '-')
        fs.mkdirSync(path.join(folder, name), { recursive: true })
        plan.changes.forEach(({ from, to }, i) => {
          if (from) fs.writeFileSync(path.join(folder, name, `${i}.before`), from)
          if (to) fs.writeFileSync(path.join(folder, name, `${i}.after`), to)
        })
        const record = { source, time, files: plan.changes.map(({ file }) => file), status: 'applied' }
        // Saved before writing, so a crash halfway still leaves everything needed to go back.
        saveRecord(name, record)
        try { writeAll(plan.changes) } catch (error) {
          saveRecord(name, { ...record, status: 'failed' })
          throw error
        }
      } else {
        writeAll(plan.changes)
        const { name, ...record } = plan.last
        saveRecord(name, { ...record, status: 'rolled back' })
      }
      for (const { file, to } of plan.changes) expected.set(file, to)
      return {
        message: action === 'apply'
          ? `Applied ${count(plan.changes.length)} to your project. Nothing was committed or pushed.`
          : 'Rolled back. Those files in your project are as they were before. This copy still shows the change.',
      }
    },
  }
}
