import { spawn } from 'node:child_process'
import path from 'node:path'
import { PROTECTED_PATTERNS } from './secrets.js'

// Set when this tool itself is started from inside Claude Code; they would confuse a new session.
const PARENT_SESSION = /^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|CLAUDE_CODE_(CHILD|SESSION|MESSAGING|ENTRYPOINT|STARTER).*)$/

/** CLAUDE.md files above the copy belong to other projects. */
function parentNotes(copy) {
  const files = []
  for (let dir = path.dirname(copy); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const folder = dir.slice(path.parse(dir).root.length).replaceAll('\\', '/')
    for (const name of ['CLAUDE.md', 'CLAUDE.local.md', '.claude/CLAUDE.md']) files.push(`**/${folder}/${name}`)
  }
  return files
}

function claudeArgs(copy, model, rules) {
  const settings = {
    claudeMdExcludes: parentNotes(copy),
    autoMemoryEnabled: false,
    permissions: {
      deny: ['Read(.env*)', 'Edit(.env*)', 'Read(.npmrc)', 'Read(.yarnrc*)', ...PROTECTED_PATTERNS.map((pattern) => `Edit(${pattern})`)],
      blockReadsOutsideWorkingDirectories: true,
      blockWritesOutsideWorkingDirectories: true,
    },
  }
  return [
    '-p', '--output-format', 'json', '--no-session-persistence', '--model', model,
    // No commands, no web, no user hooks or plugins, and no files outside the copy.
    '--restricted', '--strict-mcp-config', '--disable-slash-commands', '--tools', 'Read,Edit,Grep,Glob',
    '--permission-mode', 'acceptEdits', '--permission-prompts', 'none',
    '--settings', JSON.stringify(settings), '--append-system-prompt', rules,
  ]
}

/** Runs Claude Code inside the copy. command is the program as a list; tests replace it. */
export function runClaudeCode({ copy, command, model, rules, prompt, signal }) {
  return new Promise((resolve, reject) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !PARENT_SESSION.test(name)))
    const child = spawn(command[0], [...command.slice(1), ...claudeArgs(copy, model, rules)], { cwd: copy, env, windowsHide: true })
    let output = ''
    let errors = ''
    const stop = () => child.kill()
    signal.addEventListener('abort', stop)
    child.stdout.setEncoding('utf8').on('data', (text) => { output += text })
    child.stderr.setEncoding('utf8').on('data', (text) => { errors += text })
    child.stdin.on('error', () => {}) // reported by the exit below
    child.on('error', (error) => {
      reject(new Error(error.code === 'ENOENT' ? 'Claude Code was not found on this computer. Choose another AI, or use Copy prompt.' : error.message))
    })
    child.on('close', () => {
      signal.removeEventListener('abort', stop)
      if (signal.aborted) return reject(signal.reason)
      let result
      try { result = JSON.parse(output) } catch { return reject(new Error(errors.trim().slice(0, 500) || 'Claude stopped without an answer.')) }
      if (result.is_error || typeof result.result !== 'string') return reject(new Error(result.result || `Claude stopped early (${result.subtype}).`))
      resolve(result.result)
    })
    child.stdin.end(prompt)
  })
}
