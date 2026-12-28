import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { readSource } from './labels.js'
import { PROVIDERS } from './providers.js'

// Tailwind's own colours. Tailwind 4 puts the ones a project uses in the page as --color-... values.
const PALETTE = /^(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}$/
const COLOUR_CLASS = /(?<![\w-])(?:bg|text|border|ring|fill|stroke)-([a-z][a-z0-9-]*)/g

const IGNORED = new Set(['node_modules', 'dist', 'build'])

async function* sourceFiles(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!IGNORED.has(entry.name) && !entry.name.startsWith('.')) yield* sourceFiles(full)
    } else if (/\.([jt]sx|css)$/.test(entry.name)) yield full
  }
}

/** The project's own colours: those named in its theme, then Tailwind's, each most used first. */
function projectColours(theme, used) {
  const byUse = (names) => names.sort((a, b) => (used.get(b) ?? 0) - (used.get(a) ?? 0))
  const plain = { white: '#ffffff', black: '#000000' }
  const others = [...used.keys()].filter((name) => !theme.has(name) && (PALETTE.test(name) || Object.hasOwn(plain, name)))
  return [
    ...byUse([...theme.keys()]).map((name) => ({ name, value: theme.get(name) })),
    ...byUse(others).map((name) => ({ name, value: plain[name] ?? `var(--color-${name})` })),
  ]
}

/** What one source file adds to the project's info. */
function readFacts(code, file) {
  if (file.endsWith('.css')) {
    return { theme: [...code.matchAll(/--color-([\w-]+)\s*:\s*([^;{}]+);/g)].map(([, name, value]) => [name, value.trim()]).filter(([, value]) => value !== 'initial') }
  }
  const { tags, components, listText } = readSource(code, file)
  return { colours: [...code.matchAll(COLOUR_CLASS)].map(([, name]) => name), tags: tags.map(({ name }) => name), components, listText }
}

/**
 * What the overlay cannot see in the page: use counts, where components are written, list entries, colours.
 * known remembers each file, so that only changed files are read again: file -> { time, size, facts }.
 */
export async function projectInfo(root, known = new Map()) {
  const info = { uses: {}, written: {}, listText: {} }
  const theme = new Map()
  const used = new Map()
  const files = await Array.fromAsync(sourceFiles(root))
  const all = await Promise.all(files.map(async (full) => {
    const file = path.relative(root, full).replaceAll('\\', '/')
    try {
      const { mtimeMs: time, size } = await fs.stat(full)
      const before = known.get(file)
      if (before?.time === time && before.size === size) return [file, before]
      return [file, { time, size, facts: readFacts(await fs.readFile(full, 'utf8'), file) }]
    } catch (error) {
      console.warn(`Could not read ${file}: ${error.message}`)
      return null // not remembered, so it is tried again next time
    }
  }))
  known.clear() // forgets deleted files
  for (const [file, entry] of all.filter(Boolean)) {
    known.set(file, entry)
    const { theme: colours, colours: classes, tags, components, listText } = entry.facts
    if (colours) {
      for (const [name, value] of colours) theme.set(name, value)
      continue
    }
    for (const name of classes) used.set(name, (used.get(name) ?? 0) + 1)
    for (const name of tags) info.uses[name] = (info.uses[name] ?? 0) + 1
    for (const [name, line] of Object.entries(components)) {
      // Two components with one name: better to give no location than a wrong one.
      info.written[name] = name in info.written ? null : `${file}:${line}`
    }
    if (Object.keys(listText).length) info.listText[file] = listText
  }
  info.colours = projectColours(theme, used)
  return info
}

const providerList = JSON.stringify(Object.entries(PROVIDERS).map(([id, p]) => ({
  id, name: p.name, starts: p.key?.source, noKey: p.noKey, custom: p.custom,
})))

async function readBody(req) {
  let body = ''
  for await (const chunk of req.setEncoding('utf8')) {
    body += chunk
    if (body.length > 200_000) throw new Error('That request is too large.')
  }
  return JSON.parse(body || '{}')
}

/**
 * Serves the overlay from its own port, so the app's login redirects cannot block it.
 * The random key and the origin check keep other websites from using it.
 *
 * The edited app can see that key, and it may load scripts from anywhere. So everything that writes
 * to the real project, handles AI keys or shows old prompts is only answered to Nudge's own pages.
 * The browser tells us which page is asking, and a script cannot change that.
 */
export async function serveOverlay(root, { ai, settings, original, history, name }) {
  const overlay = await fs.readFile(new URL('./overlay.js', import.meta.url))
  const read = (file) => fs.readFile(new URL(file, import.meta.url), 'utf8')
  const style = await read('./pages.css')
  const page = async (file) => (await read(file)).replace('/*STYLE*/', () => style)
  const pages = {
    '/settings': (await page('./settings.html')).replace('/*PROVIDERS*/', () => providerList),
    '/history': await page('./history.html'),
    '/apply': await page('./apply.html'),
    '/recover': await page('./recover.html'),
  }
  const ownPagesOnly = new Set(['/original/check', '/original/confirm', '/ais/add', '/ais/remove', '/history.json', '/applies.json'])
  const key = randomBytes(16).toString('hex')
  const known = new Map() // source files already read, see projectInfo
  const actions = {
    '/send': async (req) => {
      const { prompt, files } = await readBody(req)
      if (typeof prompt !== 'string' || !prompt.trim() || !Array.isArray(files)) throw new Error('The prompt is missing.')
      ai.send(prompt, files) // runs on; the overlay asks /job for progress
    },
    '/cancel': () => ai.cancel(),
    '/keep': () => ai.keep(),
    '/undo': () => ai.undo(),
    '/original/check': async (req) => original.check((await readBody(req)).action),
    '/original/confirm': async (req) => { const { action, token } = await readBody(req); const done = original.confirm(action, token); history.add({ kind: action, message: done.message }); return done },
    '/history/copied': async (req) => {
      const { prompt } = await readBody(req)
      if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('The prompt is missing.')
      history.add({ kind: 'copied', prompt })
    },
    '/ais/select': async (req) => { settings.select(await readBody(req)); return settings.list() },
    '/ais/add': async (req) => { await settings.add(await readBody(req)); return settings.list() },
    '/ais/remove': async (req) => { settings.remove(await readBody(req)); return settings.list() },
  }
  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin
    const url = new URL(req.url, 'http://localhost')
    const local = (address) => /^(http:\/\/)?(localhost|127\.0\.0\.1):\d+$/.test(address ?? '')
    if (!local(req.headers.host) || url.searchParams.get('key') !== key) return res.writeHead(403).end()
    if (req.method === 'GET' && Object.hasOwn(pages, url.pathname)) {
      // Pages of their own, so keys and old prompts never enter the app being edited.
      return res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors http://127.0.0.1:* http://localhost:*",
      }).end(pages[url.pathname])
    }
    const own = origin ? origin === `http://${req.headers.host}` : req.method === 'GET' && req.headers['sec-fetch-site'] === 'same-origin'
    if (!own && (!local(origin) || ownPagesOnly.has(url.pathname))) return res.writeHead(403).end()
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin)
    const json = (data) => res.setHeader('Content-Type', 'application/json').end(JSON.stringify(data))
    try {
      if (req.method === 'POST' && Object.hasOwn(actions, url.pathname)) {
        json(await actions[url.pathname](req) ?? ai.job)
      } else if (req.method !== 'GET') res.writeHead(405).end()
      else if (url.pathname === '/overlay.js') {
        res.setHeader('Content-Type', 'text/javascript').end(overlay)
      } else if (url.pathname === '/project.json') { ai.pageOpened(); json(await projectInfo(root, known)) }
      else if (url.pathname === '/job') json(ai.job)
      else if (url.pathname === '/original') json(original.summary())
      else if (url.pathname === '/ais') json(settings.list())
      else if (url.pathname === '/applies.json') json({ project: name, applies: original.applies() })
      else if (url.pathname === '/history.json') json({ project: name, entries: history.list() })
      else res.writeHead(404).end()
    } catch (error) {
      console.error(error.message)
      if (!res.headersSent) res.statusCode = 500
      json({ status: 'failed', message: error.message })
    }
  })
  await new Promise((resolve, reject) => server.on('error', reject).listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}/overlay.js?key=${key}`, close: () => server.close() }
}
