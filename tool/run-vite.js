import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { addLabels } from './labels.js'

function labelPlugin(root, overlayUrl) {
  return {
    name: 'nudge',
    enforce: 'pre',
    apply: 'serve',
    transform(code, id) {
      const file = id.split('?')[0]
      if (!/\.[jt]sx$/.test(file) || file.includes('/node_modules/')) return
      return addLabels(code, path.relative(root, file).replaceAll('\\', '/'))
    },
    transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: overlayUrl }, injectTo: 'body' }],
  }
}

/** Uses the project's own Vite, so its version and config behave as they normally do. */
export async function runVite(copy, overlayUrl) {
  const vite = path.dirname(createRequire(path.join(copy, 'package.json')).resolve('vite/package.json'))
  const { createServer } = await import(pathToFileURL(path.join(vite, 'dist/node/index.js')).href)
  process.chdir(copy)
  const server = await createServer({
    root: copy,
    plugins: [labelPlugin(copy, overlayUrl)],
    server: { host: '127.0.0.1', open: false },
  })
  await server.listen()
  return { url: `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`, stop: () => server.close() }
}
