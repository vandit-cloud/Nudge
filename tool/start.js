#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import { existsSync, realpathSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createAi } from './ai.js'
import { createSettings } from './ai-settings.js'
import { createHistory, HISTORY } from './history.js'
import { createOriginal } from './original.js'
import { serveOverlay } from './project-info.js'
import { runNext } from './run-next.js'
import { runVite } from './run-vite.js'
import { looksSecret } from './secrets.js'

const COPIES = fileURLToPath(new URL('../.copies/', import.meta.url))
const NOT_COPIED = new Set(['node_modules', '.git', '.next', 'dist', 'build', '.copies'])

/** In a Git project, only files Git would list: this also leaves out everything the owner ignores. */
async function filesToCopy(source) {
  const git = spawnSync('git', ['ls-files', '-coz', '--exclude-standard'], {
    cwd: source, encoding: 'utf8', maxBuffer: 1e8, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  })
  const files = git.status === 0 && git.stdout ? git.stdout.split('\0').filter(Boolean) : []
  if (!files.length) {
    const walk = async (dir) => {
      for (const entry of await fs.readdir(path.join(source, dir), { withFileTypes: true })) {
        if (NOT_COPIED.has(entry.name)) continue
        const file = path.join(dir, entry.name)
        if (entry.isDirectory()) await walk(file)
        else files.push(file)
      }
    }
    await walk('')
  }
  return files.filter((f) => !f.split(/[\\/]/).some((part) => NOT_COPIED.has(part)) && existsSync(path.join(source, f)))
}

/** Refreshes the working copy. Installed packages in the copy are kept, so restarts are quick. */
async function copyProject(source, copy, envFile) {
  const files = await filesToCopy(source)
  await fs.mkdir(copy, { recursive: true })
  for (const name of await fs.readdir(copy)) {
    if (name !== 'node_modules') await fs.rm(path.join(copy, name), { recursive: true, force: true })
  }
  for (const file of files.filter((f) => !looksSecret(f))) {
    await fs.cp(path.join(source, file), path.join(copy, file))
  }
  // Its own repository, so ignore rules of folders above do not apply. Tailwind skips ignored files.
  spawnSync('git', ['init', '-q'], { cwd: copy })
  if (envFile) await fs.copyFile(envFile, path.join(copy, '.env'))
  else if (existsSync(path.join(source, '.env'))) {
    console.log('This project has a .env file. It was not copied, because it may point to live data.\nTo give the copy its own settings, use: --env <file>')
  }
}

const isRunning = (pid) => {
  try { process.kill(pid, 0); return true } catch (error) { return error.code === 'EPERM' }
}

/** One session per copy: a second one would replace the files under the first. */
async function claim(copy) {
  const lock = `${copy}.lock`
  await fs.mkdir(COPIES, { recursive: true })
  const owner = existsSync(lock) ? Number(await fs.readFile(lock, 'utf8')) : 0
  if (owner && isRunning(owner)) throw new Error('This project is already open in Nudge. Use that window, or stop it first.')
  await fs.rm(lock, { force: true })
  await fs.writeFile(lock, String(process.pid), { flag: 'wx' })
  const release = () => rmSync(lock, { force: true })
  process.on('exit', release)
  return release
}

/** Installs packages, unless the copy already has exactly these. */
async function install(dir) {
  const lock = ['pnpm-lock.yaml', 'yarn.lock', 'package-lock.json'].find((f) => existsSync(path.join(dir, f)))
  const manager = { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn' }[lock] ?? 'npm'
  const hash = createHash('sha1').update(await fs.readFile(path.join(dir, 'package.json')))
  if (lock) hash.update(await fs.readFile(path.join(dir, lock)))
  const wanted = hash.digest('hex')
  const marker = path.join(dir, 'node_modules/.nudge-installed')
  if (existsSync(marker) && await fs.readFile(marker, 'utf8') === wanted) return

  console.log(`Installing packages in the copy with ${manager}...`)
  await new Promise((resolve, reject) => {
    spawn(`${manager} install`, { cwd: dir, stdio: 'inherit', shell: true })
      .on('error', reject)
      .on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${manager} install failed`))))
  })
  await fs.writeFile(marker, wanted)
}

/**
 * env: settings file for the copy. prepare(copy): extra steps before the app starts, such as a test database.
 * label: keeps a second, separate copy of the same project. model: a Claude Code model
 * to start with. settingsFile, backups, histories, claude and quiet: replaced by tests.
 */
export async function start(projectPath, { env, prepare, label, model, claude, settingsFile, backups, histories = HISTORY, quiet } = {}) {
  const source = path.resolve(projectPath)
  if (!existsSync(path.join(source, 'package.json'))) throw new Error(`No package.json in ${source}`)
  const { dependencies, devDependencies } = JSON.parse(await fs.readFile(path.join(source, 'package.json'), 'utf8'))
  const packages = { ...dependencies, ...devDependencies }
  const run = packages.next ? runNext : packages.vite ? runVite : null
  if (!run) throw new Error('This beta supports Next.js and Vite projects only.')

  const id = createHash('sha1').update(source).digest('hex').slice(0, 6)
  const copy = path.join(COPIES, [path.basename(source), id, label].filter(Boolean).join('-'))
  const settings = createSettings({ file: settingsFile, model })
  const release = await claim(copy)
  try {
    await copyProject(source, copy, env)
    await install(copy)
    await prepare?.(copy)
    const name = path.basename(source)
    const history = createHistory(path.join(histories, `${name}-${id}.json`))
    const ai = createAi(copy, { settings, claude, history, quiet })
    const original = createOriginal({ source, id: `${name}-${id}`, ai, backups })
    const overlay = await serveOverlay(copy, { ai, settings, original, history, name })
    const app = await run(copy, overlay.url)
    return { copy, url: app.url, recover: overlay.url.replace('overlay.js', 'recover'), ready: ai.ready, stop: async () => { ai.stop(); overlay.close(); await app.stop(); release() } }
  } catch (error) {
    release()
    throw error
  }
}

// The real path, because an installed command starts this file through a link.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({ options: { env: { type: 'string' }, model: { type: 'string' } }, allowPositionals: true })
    if (!positionals[0]) throw new Error('Usage: nudge <path to a React project> [--env <settings file for the copy>] [--model <sonnet, opus or haiku>]')
    const { url, copy, recover } = await start(positionals[0], values)
    console.log(`\nOpen ${url}\nWorking copy: ${copy}\nYour original project changes only if you press Apply to project and confirm. If a change stops your app from opening, roll it back here: ${recover}\nPress Ctrl+C to stop.`)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
