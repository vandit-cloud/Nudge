import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'

const LABELS = new URL('./labels.js', import.meta.url).href

const LOADER = `const path = require('node:path')
module.exports = function (code) {
  const done = this.async()
  const { root, overlayUrl } = this.getOptions()
  const file = path.relative(root, this.resourcePath).replaceAll('\\\\', '/')
  import(${JSON.stringify(LABELS)})
    .then(({ addLabels }) => addLabels(code, file, overlayUrl))
    .then((out) => done(null, out.code, out.map), done)
}
`

/** Wraps the copy's Next.js config. The project's own settings stay in next.config.original. */
async function wrapConfig(copy, overlayUrl) {
  await fs.mkdir(path.join(copy, '.nudge'), { recursive: true })
  await fs.writeFile(path.join(copy, '.nudge/loader.cjs'), LOADER)
  const ext = ['ts', 'mts', 'mjs', 'js'].find((e) => existsSync(path.join(copy, `next.config.${e}`)))
  if (ext) await fs.rename(path.join(copy, `next.config.${ext}`), path.join(copy, `next.config.original.${ext}`))
  const { type } = JSON.parse(await fs.readFile(path.join(copy, 'package.json'), 'utf8'))
  const commonjs = ext === 'js' && type !== 'module'
  const from = /ts$/.test(ext) ? './next.config.original' : `./next.config.original.${ext}`
  const read = !ext ? 'const original = {}' : commonjs ? `const original = require('${from}')` : `import original from '${from}'`
  const rule = {
    condition: { not: 'foreign' },
    loaders: [{ loader: './.nudge/loader.cjs', options: { root: copy, overlayUrl } }],
  }
  await fs.writeFile(path.join(copy, `next.config.${ext ?? 'mjs'}`), `${/ts$/.test(ext) ? '// @ts-nocheck\n' : ''}${read}
const rule = ${JSON.stringify(rule)}
${commonjs ? 'module.exports =' : 'export default'} async (phase, context) => {
  const config = typeof original === 'function' ? await original(phase, context) : original
  return {
    ...config,
    turbopack: {
      ...config.turbopack,
      root: ${JSON.stringify(copy)},
      rules: { ...config.turbopack?.rules, '*.tsx': { ...rule, as: '*.tsx' }, '*.jsx': { ...rule, as: '*.jsx' } },
    },
  }
}
`)
}

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer().on('error', reject).listen(0, '127.0.0.1', () => {
    const { port } = probe.address()
    probe.close(() => resolve(port))
  })
})

export async function runNext(copy, overlayUrl) {
  await wrapConfig(copy, overlayUrl)
  const port = await freePort()
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-p', port, '-H', '127.0.0.1'], {
    cwd: copy,
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1' },
  })
  const stop = () => {
    if (child.exitCode !== null) return
    // Next.js starts helper processes; on Windows they outlive a plain kill.
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'])
    else child.kill()
  }
  process.on('exit', stop)
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit())

  const deadline = Date.now() + 60_000
  while (true) {
    const open = await new Promise((resolve) => {
      const socket = net.connect(port, '127.0.0.1', () => { socket.destroy(); resolve(true) }).on('error', () => resolve(false))
    })
    if (child.exitCode !== null) throw new Error('Next.js stopped while starting. See the message above.')
    if (open) return { url: `http://127.0.0.1:${port}/`, stop }
    if (Date.now() > deadline) { stop(); throw new Error('Next.js did not start within a minute.') }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
}
