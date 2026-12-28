import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const TIME_LIMIT = 3 * 60_000

/** The project's own TypeScript and settings, or null if it has none to check with. */
function findTypes(copy) {
  const command = path.join(copy, 'node_modules/typescript/bin/tsc')
  // Vite's template keeps the app's settings in a second file; the first one checks nothing by itself.
  const config = ['tsconfig.app.json', 'tsconfig.json'].find((name) => fs.existsSync(path.join(copy, name)))
  if (!config || !fs.existsSync(command)) return null
  if (/"files"\s*:\s*\[\s*\]/.test(fs.readFileSync(path.join(copy, config), 'utf8'))) return null
  return { command, config }
}

/**
 * Runs the project's type check in the copy. It writes only its own memory file, inside node_modules,
 * which makes later checks much faster. gentle: lets the app go first. done gives the problems found, or null if it could not run.
 */
export function startTypeCheck(copy, { gentle = false } = {}) {
  const types = findTypes(copy)
  if (!types) return { done: Promise.resolve(null), stop() {} }
  const child = spawn(process.execPath, [
    types.command, '--noEmit', '--pretty', 'false', '--incremental', '--tsBuildInfoFile', 'node_modules/.nudge-types.tsbuildinfo', '-p', types.config,
  ], { cwd: copy, windowsHide: true })
  if (gentle) try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL) } catch { /* it only takes longer */ }
  let output = ''
  let stopped = false
  const stop = () => { stopped = true; child.kill() }
  const timer = setTimeout(stop, TIME_LIMIT)
  child.stdout.setEncoding('utf8').on('data', (text) => { output += text })
  child.stderr.resume()
  const done = new Promise((resolve) => {
    child.on('error', () => resolve(null))
    child.on('close', (code) => {
      const problems = [...output.matchAll(/^(.+?)\((\d+),\d+\): error (TS\d+: .*)$/gm)]
        .map(([, file, line, text]) => ({ file: file.replaceAll('\\', '/'), line: Number(line), text: text.trim() }))
      // Failing without naming a file means that the check itself did not work.
      resolve(stopped || (code !== 0 && !problems.length) ? null : problems.filter(({ file }) => !file.startsWith('.next/')))
    })
  }).finally(() => clearTimeout(timer))
  return { done, stop }
}

/** Problems that were not there before. Lines move when code changes, so they are not compared. */
export function newProblems(before, after) {
  const key = ({ file, text }) => `${file} ${text}`
  const old = before.map(key)
  return after.filter((problem) => {
    const at = old.indexOf(key(problem))
    if (at >= 0) old.splice(at, 1)
    return at < 0
  })
}
