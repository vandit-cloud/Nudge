import fs from 'node:fs/promises'
import path from 'node:path'
import { isProtected, looksSecret, mayHoldLogin } from './secrets.js'

const CLOSED = new Set(['node_modules', '.git', '.next', '.nudge', 'dist', 'build'])
const TEXT_FILE = /\.([cm]?[jt]sx?|css|scss|json|html|md|mdx)$/
const MAX_CHARS = 60_000
const MAX_MATCHES = 50

const text = (description) => ({ type: 'string', description })
const line = (description) => ({ type: 'integer', description })
const schema = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false })

/** What an AI connected by API key may do: read, search and edit files in one folder. Nothing else exists for it. */
export const TOOLS = [
  {
    name: 'read_file',
    description: 'Read a source file. Lines are numbered; the numbers are not part of the file.',
    parameters: schema({
      path: text('Path from the project folder, such as src/app/page.tsx'),
      start_line: line('First line to read. Leave out to start at the top.'),
      end_line: line('Last line to read. Leave out to read to the end.'),
    }, ['path']),
  },
  {
    name: 'search',
    description: `Find exact text in the project's source files. Returns up to ${MAX_MATCHES} matching lines with their file and line number.`,
    parameters: schema({ text: text('The exact text to find, on one line') }, ['text']),
  },
  {
    name: 'edit_file',
    description: 'Replace text in an existing file. old_text must appear exactly once, so include enough surrounding text.',
    parameters: schema({
      path: text('Path from the project folder'),
      old_text: text('The exact text to replace, without line numbers'),
      new_text: text('The text to put in its place'),
    }, ['path', 'old_text', 'new_text']),
  },
]

export function createFileTools(folder) {
  async function open(file, { edit = false } = {}) {
    if (typeof file !== 'string' || !file) throw new Error('path is missing.')
    // On Windows a colon after the name opens hidden parts of a file.
    if (path.relative(folder, path.resolve(folder, file)).includes(':')) throw new Error('That path is outside the project folder.')
    const root = await fs.realpath(folder)
    const wanted = path.resolve(root, file)
    // Follow links first, so a link inside the folder cannot lead out of it.
    const full = await fs.realpath(wanted).catch(() => { throw new Error(`There is no file ${file}.`) })
    const inside = path.relative(root, full)
    const parts = inside.split(path.sep)
    if (!inside || parts[0] === '..' || path.isAbsolute(inside)) throw new Error('That path is outside the project folder.')
    if (parts.some((part) => CLOSED.has(part)) || [full, wanted].some((f) => looksSecret(f) || mayHoldLogin(f))) throw new Error('That file is not available.')
    if (edit && isProtected(inside)) throw new Error('That file runs by itself, so it cannot be changed here. Leave this change out and say so.')
    return full
  }

  async function* sourceFiles(dir) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (CLOSED.has(entry.name) || looksSecret(entry.name)) continue
      if (entry.isDirectory()) yield* sourceFiles(full)
      else if (entry.isFile() && TEXT_FILE.test(entry.name) && entry.name !== 'package-lock.json') yield full
    }
  }

  const actions = {
    async read_file({ path: file, start_line: start = 1, end_line: end = Infinity }) {
      const lines = (await fs.readFile(await open(file), 'utf8')).split(/\r?\n/)
      const from = Math.max(1, Number(start) || 1)
      const numbered = lines.slice(from - 1, Number(end) || undefined).map((content, i) => `${from + i}\t${content}`).join('\n')
      if (numbered.length <= MAX_CHARS) return numbered || '(no lines here)'
      return `${numbered.slice(0, MAX_CHARS)}\n(Cut off here. The file has ${lines.length} lines; read the rest with start_line.)`
    },

    async search({ text: wanted }) {
      if (typeof wanted !== 'string' || !wanted.trim()) throw new Error('text is missing.')
      const found = []
      for await (const full of sourceFiles(folder)) {
        const lines = (await fs.readFile(full, 'utf8')).split(/\r?\n/)
        for (const [i, content] of lines.entries()) {
          if (!content.includes(wanted)) continue
          if (found.length === MAX_MATCHES) return `${found.join('\n')}\n(More matches exist. Search for something more specific.)`
          found.push(`${path.relative(folder, full).replaceAll('\\', '/')}:${i + 1}: ${content.trim().slice(0, 200)}`)
        }
      }
      return found.join('\n') || 'No matches.'
    },

    async edit_file({ path: file, old_text: from, new_text: to }) {
      if (typeof from !== 'string' || !from || typeof to !== 'string') throw new Error('old_text and new_text are both needed.')
      const full = await open(file, { edit: true })
      const code = await fs.readFile(full, 'utf8')
      const ending = code.includes('\r\n') ? '\r\n' : '\n'
      const parts = code.split(from.replace(/\r?\n/g, ending))
      if (parts.length === 1) throw new Error('old_text was not found. Read the file again and copy the text exactly.')
      if (parts.length > 2) throw new Error(`old_text appears ${parts.length - 1} times. Include more surrounding text.`)
      await fs.writeFile(full, parts.join(to.replace(/\r?\n/g, ending)))
      return 'Edited.'
    },
  }

  /** Runs one tool call. Problems come back as text, so the AI can correct itself. */
  return async (name, input) => {
    try {
      if (!Object.hasOwn(actions, name)) throw new Error(`There is no tool called ${name}.`)
      if (!input || typeof input !== 'object') throw new Error('The tool input was not valid JSON.')
      return { text: await actions[name](input), failed: false }
    } catch (error) {
      return { text: error.message, failed: true }
    }
  }
}
